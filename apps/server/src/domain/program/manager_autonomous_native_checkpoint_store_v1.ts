import {readModeledSeasonOperatingReferenceV1,type ModeledSeasonOperatingVoucherPortsV1,type ModeledSeasonOperatingReferenceV1} from './manager_modeled_operating_reference_v1.js';
import {validModeledSpringBandNQualificationV1,unsupportedWorkDependencyV1,validModeledHarvestExhaustionV1,validHarvestExhaustionResourceIdentityV1,validCurrentHarvestExhaustionCompositeSnapshotV1,type AutonomousSimulatedResourceSnapshotV1,validModeledNTopQualificationV1,validModeledHarvestQualificationV1,validEngineeringWorkQualificationV1,type EngineeringWorkQualificationV1,engineeringWorkKindV1,engineeringWorkCandidateV1,engineeringWorkUnitV1,type EngineeringWorkKindV1,type EngineeringWorkCandidateV1} from './manager_autonomous_season_plan_v1.js';
import {assertDurableProductConsentV1,type ProductFieldWriteTurnV1} from '../../services/manager_autonomous_product_host_epoch_v1.js';
import {projectSimulatedNTopReviewSlotV1,type SimulatedNTopReviewInputV1} from './manager_simulated_n_top_review_slot_v1.js';
import {projectManagerSimulatedHarvestTechnicalReviewV1,projectManagerSimulatedHarvestDecisionHoldV1,type SimulatedHarvestTechnicalReviewInputV1} from '../../services/manager_simulated_harvest_reference_v1.js';
import {verifySimulatedHarvestRawBindingV1} from '../../services/manager_simulated_harvest_raw_binding_v1.js';
import {projectManagerModeledSowingThermalV1,type SimulatedSowingThermalInputV1} from '../../services/manager_simulated_sowing_thermal_v1.js';
import {admitSimulatedScenarioObservationV1,simulatedScenarioCalendarDigestV1,validateSimulatedScenarioHistoryIntegrityV1,type SimulatedScenarioCalendarV1,type SimulatedScenarioEventV1,type SimulatedScenarioAdmissionV1,type SimulatedScenarioHistoryV1} from '../../services/manager_simulated_scenario_calendar_v1.js';
import {readManagerSimulatedHarvestObservationV1,validateSimulatedHarvestObservationIntegrityV1,type SimulatedHarvestBindingV1,type SimulatedHarvestObservationV1} from '../../services/manager_simulated_harvest_observation_v1.js';
// Shared original FOP autonomous checkpoint persistence. Private TEST_ONLY
// background host only; not a public write API or a second planning model.
// The ordinary Program reader can show only an exact, sanitized last record.
import type {Pool,PoolClient} from 'pg';
import {AsyncLocalStorage} from 'node:async_hooks';
import {digest,sha256} from '../field/soil_csv_p2_v1.js';
import type {ManagerAuthorityV1} from '../../auth/manager_authority_v1.js';
import {semanticHashV1} from '../twin_runtime/canonical_identity_v1.js';
import type {ProgramFactV1} from './manager_field_program_v1.js';
import {validAutonomousClosedHourCycleProofV1,nextAutonomousClosedHourCycleV1,nextGenericAutonomousClosedHourCycleV1,genericModeledDailyDepthV1,validAutonomousSowingTransitionProofV1,validGenericSowingEffectRefV1,type AutonomousClosedHourCycleProofV1,type AutonomousSowingTransitionProofV1,type AutonomousVirtualIrrigationReceiptV1,type AutonomousVirtualReservationV1,type CapabilityPartitionRefV1,type CombinedIrrigationFootprintV1,type ModelSelection} from '../../services/manager_autonomous_virtual_irrigation_v1.js';
import {validAutonomousEnvironmentReferenceV1,unavailableAutonomousEnvironmentV1,type AutonomousEnvironmentReferenceV1,type AutonomousReferenceCheckpointV1 as Checkpoint} from '../../services/manager_autonomous_reference_loop_v1.js';
import {nativeAutonomousDispatchAdmissionV1} from '../../services/manager_autonomous_native_dispatch_v1.js';
import type {PreparedSimulatedMeasureV1,ObservedSimulatedMeasureReceiptV1,ModeledMeasurePreclaimBudgetV1} from '../../services/manager_simulated_measure_receipt_v1.js';
import {modeledMeasurePreclaimBudgetCurrentV1,modeledMeasurePreclaimBudgetReasonV1,validatePreparedSimulatedMeasureIntegrityV1,validateObservedSimulatedMeasureReceiptIntegrityV1,validModeledSowingSourceProofV1,retainedModeledSowingProofV1,retainedModeledSpringBandNProofV1,validJointPInPlanV1,retainedJointSideBandPProofV1,retainedJointPRunPlacementV1,retainedJointReceiptPairsV1} from '../../services/manager_simulated_measure_receipt_v1.js';
import {type projectManitobaSimulatedHarvestWindowV1} from '../../services/manager_simulated_manitoba_harvest_window_v1.js';
import {prepareSimulatedHarvestDeviceEffectV1,validateSimulatedHarvestDeviceEffectV1,type SimulatedHarvestDeviceStateV1,type SimulatedHarvestDeviceClaimV1,type SimulatedHarvestDeviceRunV1,type SimulatedHarvestDeviceEffectV1} from '../../services/manager_simulated_harvest_device_effect_v1.js';
type HarvestModelWindow=Extract<ReturnType<typeof projectManitobaSimulatedHarvestWindowV1>,{status:'TEST_ONLY_CONDITIONAL_HARVEST_WINDOW'}>;
export type GenericModeledHarvestPolicyV1={generic_harvest_approval_ref?:string;generic_harvest_observation_approval_ref?:string;generic_harvest_world_ref?:string;generic_harvest_max_operations?:number;generic_harvest_max_total_kg?:number;generic_harvest_cost_semantics?:'UNKNOWN_TEST_ONLY_NO_FINANCIAL_AUTHORITY'};
export function validGenericModeledHarvestPolicyV1(v:GenericModeledHarvestPolicyV1):boolean{
 const x=v.generic_harvest_approval_ref,ids=[x,v.generic_harvest_observation_approval_ref,v.generic_harvest_world_ref];
 return x===undefined?[v.generic_harvest_observation_approval_ref,v.generic_harvest_world_ref,v.generic_harvest_max_operations,v.generic_harvest_max_total_kg,v.generic_harvest_cost_semantics].every(x=>x===undefined):
 ids.every(x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x))&&new Set(ids).size===3&&Number.isSafeInteger(v.generic_harvest_max_operations)&&v.generic_harvest_max_operations!>=1&&v.generic_harvest_max_operations!<=16&&Number.isSafeInteger(v.generic_harvest_max_total_kg)&&v.generic_harvest_max_total_kg!>0&&v.generic_harvest_max_total_kg!<=1e9&&v.generic_harvest_cost_semantics==='UNKNOWN_TEST_ONLY_NO_FINANCIAL_AUTHORITY';
}
export function genericHarvestPolicyIdentityV1(v:GenericModeledHarvestPolicyV1){return [v.generic_harvest_approval_ref??null,v.generic_harvest_observation_approval_ref??null,v.generic_harvest_world_ref??null,v.generic_harvest_max_operations??null,v.generic_harvest_max_total_kg??null,v.generic_harvest_cost_semantics??null];}
type HarvestModelClaimRecord={claim:SimulatedHarvestDeviceClaimV1;window:HarvestModelWindow;before_state:SimulatedHarvestDeviceStateV1;qualification:EngineeringWorkQualificationV1;
 checkpoint_revision:number;source_event_ref:string;plan_semantic_sha256:string;source_science_sha256:string;resource_source_ref:string;work_approval_ref:string;observation_approval_ref:string;combination_evidence?:CapabilityPartitionRefV1};
export type HarvestModelCurrentPortsV1={minimumExecutionBudgetMs?:(tx:Pick<PoolClient,'query'>,w:HarvestModelWindow,state:SimulatedHarvestDeviceStateV1)=>Promise<number|null>;grantCurrent:()=>boolean;windowCurrent:(tx:Pick<PoolClient,'query'>,w:HarvestModelWindow)=>Promise<boolean>;stateCurrent:(tx:Pick<PoolClient,'query'>,state:SimulatedHarvestDeviceStateV1)=>Promise<boolean>;runCurrent:(tx:Pick<PoolClient,'query'>,run:SimulatedHarvestDeviceRunV1)=>Promise<boolean>};
type HarvestModelRecordOptions={claim_ref:string;binding:SimulatedHarvestBindingV1;current:()=>boolean;observationCurrent:()=>boolean};
export type GenericModelCombinationPolicyV1={generic_model_combination_approval_ref?:string;generic_model_combination_resource_policy?:'SERIAL_EXACT_CURRENT_RESOURCE_PARTITION_TEST_ONLY'};
export function genericModelCombinationIdentityV1(v:GenericModelCombinationPolicyV1){return [v.generic_model_combination_approval_ref??null,v.generic_model_combination_resource_policy??null];}
export function validGenericModelCombinationPolicyV1(v:GenericModelCombinationPolicyV1&GenericModeledIrrigationPolicyV1&GenericModeledHarvestPolicyV1){
 const ref=v.generic_model_combination_approval_ref,both=!!v.generic_model_approval_ref&&!!v.generic_harvest_approval_ref;
 return both?typeof ref==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(ref)&&new Set([ref,v.generic_model_approval_ref,v.generic_harvest_approval_ref,v.generic_harvest_observation_approval_ref,v.generic_harvest_world_ref]).size===5&&v.generic_model_combination_resource_policy==='SERIAL_EXACT_CURRENT_RESOURCE_PARTITION_TEST_ONLY':ref===undefined&&v.generic_model_combination_resource_policy===undefined;
}
export type GenericCapabilityResourcePartitionV1={
 scope:Scope;actor_id:string;consent_ref:string;combination_approval_ref:string;checkpoint_revision:number;
 source_event_ref:string;source_observed_at_ms:number;plan_semantic_sha256:string;source_science_sha256:string;resource_source_ref:string;
 observed_at_ms:number;valid_until_ms:number;last_irrigation_receipt_id:string|null;last_harvest_receipt_id:string|null;
 irrigation:CombinedIrrigationFootprintV1&{device_bound_at_ms:number};
 harvest:{resource_ref:string;world_ref:string;device_bindings:{device_id:string;bound_at_ms:number}[]};
 semantics:'INDEPENDENT_CURRENT_CAPABILITY_RESOURCE_PARTITION_TEST_ONLY';test_only:true;production_hold:true;physical_execution:false;action_authority:false;content_sha256:string;
};
export const genericCapabilityPartitionFactIdV1=(r:GenericCapabilityResourcePartitionV1)=>'capability-partition-'+r.content_sha256;
export type GenericModeledIrrigationPolicyV1={generic_model_approval_ref?:string;generic_model_allowed_kinds?:readonly ['IRRIGATION'];generic_model_max_cost?:number;generic_model_currency?:'EUR'|'CNY'};
export function validGenericModeledIrrigationPolicyV1(v:GenericModeledIrrigationPolicyV1):boolean{
 return v.generic_model_approval_ref===undefined?v.generic_model_allowed_kinds===undefined&&v.generic_model_max_cost===undefined&&v.generic_model_currency===undefined:
  typeof v.generic_model_approval_ref==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v.generic_model_approval_ref)&&Array.isArray(v.generic_model_allowed_kinds)&&v.generic_model_allowed_kinds.length===1&&v.generic_model_allowed_kinds[0]==='IRRIGATION'&&typeof v.generic_model_max_cost==='number'&&Number.isFinite(v.generic_model_max_cost)&&v.generic_model_max_cost>=0&&v.generic_model_max_cost<=1e12&&['EUR','CNY'].includes(v.generic_model_currency??'');
}
export type GenericCapabilitySetPolicyV1={generic_capability_set_approval_ref?:string;generic_capability_kinds?:readonly ('SOWING'|'IRRIGATION'|'HARVEST'|'SPRING_BAND_N'|'P_SIDE_BAND_SYNC')[];generic_spring_band_n_approval_ref?:string;generic_joint_side_band_p_approval_ref?:string};
export function genericCapabilitySetIdentityV1(v:GenericCapabilitySetPolicyV1){return [v.generic_capability_set_approval_ref??null,v.generic_capability_kinds??null,v.generic_spring_band_n_approval_ref??null,v.generic_joint_side_band_p_approval_ref??null];}
// Explicitly admit only the capability set currently independently proved.
// The array is a set of authorized work kinds, NOT a phase schedule.
export function validGenericCapabilitySetPolicyV1(v:GenericCapabilitySetPolicyV1&GenericModeledIrrigationPolicyV1&GenericModeledHarvestPolicyV1&GenericModelCombinationPolicyV1&{generic_sowing_approval_ref?:string}){
 const ref=v.generic_capability_set_approval_ref,k=v.generic_capability_kinds;
 if(ref===undefined)return k===undefined&&v.generic_spring_band_n_approval_ref===undefined&&v.generic_joint_side_band_p_approval_ref===undefined&&!(v.generic_sowing_approval_ref&&(v.generic_model_approval_ref||v.generic_harvest_approval_ref));
 const band=v.generic_spring_band_n_approval_ref,water=v.generic_model_approval_ref,joint=v.generic_joint_side_band_p_approval_ref,harvest=v.generic_harvest_approval_ref;
 const expected=['SOWING',...(band!==undefined?['SPRING_BAND_N']:[]),...(water!==undefined?['IRRIGATION']:[]),...(joint!==undefined?['P_SIDE_BAND_SYNC']:[]),...(harvest!==undefined?['HARVEST']:[])];
 const permits=[ref,v.generic_sowing_approval_ref,...(band!==undefined?[band]:[]),...(water!==undefined?[water]:[]),...(joint!==undefined?[joint]:[]),...(harvest!==undefined?[harvest,v.generic_harvest_observation_approval_ref,v.generic_harvest_world_ref]:[]),...(v.generic_model_combination_approval_ref!==undefined?[v.generic_model_combination_approval_ref]:[])];
 return expected.length>=2&&permits.every(v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v))&&Array.isArray(k)&&k.length===expected.length&&new Set(k).size===expected.length&&expected.every(kind=>(k as readonly string[]).includes(kind))&&validGenericModeledHarvestPolicyV1(v)&&validGenericModelCombinationPolicyV1(v)&&new Set(permits).size===permits.length;
}
export type GenericModeledSowingEffectEvidenceV1={scope:Scope;actor_id:string;consent_ref:string;model_sowing_approval_ref:string;receipt_id:string;receipt_sha256:string;device_id:string;device_bound_at_ms:number;stock_before:number;stock_after:number;stock_before_ref:string;stock_after_ref:string;placement_token_ref:string;placed_count_ref:string;placement_event_ref:string;observed_at_ms:number;retained_at_ms:number;semantics:'INDEPENDENT_MODELED_SEED_STOCK_AND_PLACEMENT_NOT_ACTUAL';test_only:true;production_hold:true;physical_execution:false;action_authority:false;content_sha256:string};
export const genericModeledSowingEffectFactIdV1=(v:GenericModeledSowingEffectEvidenceV1)=>'model-sowing-effect-'+v.content_sha256;
export type ProductModeledWorkLimitV1={candidate_id:'SOWING_REFERENCE'|'N_BASE_REFERENCE'|'P_BASE_REFERENCE'|EngineeringWorkCandidateV1;kind:'SOWING'|'BASE_FERTILIZATION'|EngineeringWorkKindV1;quantity_unit:'SEEDS'|'KG_PRODUCT'|'KG_HARVEST_CAPACITY';engineering_source_ref?:string;max_quantity:number;currency:'EUR'|'CNY';max_cost:number};
export function validProductModeledWorkLimitsV1(limits:unknown):limits is ProductModeledWorkLimitV1[]{return Array.isArray(limits)&&limits.length<=4&&new Set(limits.map(x=>x?.candidate_id)).size===limits.length&&limits.every(x=>x&&((x.engineering_source_ref===undefined&&x.candidate_id==='SOWING_REFERENCE'&&x.kind==='SOWING'&&x.quantity_unit==='SEEDS'&&Number.isSafeInteger(x.max_quantity))||(x.engineering_source_ref===undefined&&['N_BASE_REFERENCE','P_BASE_REFERENCE'].includes(x.candidate_id)&&x.kind==='BASE_FERTILIZATION'&&x.quantity_unit==='KG_PRODUCT')||(engineeringWorkKindV1(x.kind)&&x.candidate_id===engineeringWorkCandidateV1(x.kind)&&x.quantity_unit===engineeringWorkUnitV1(x.kind)&&typeof x.engineering_source_ref==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x.engineering_source_ref)))&&Number.isFinite(x.max_quantity)&&x.max_quantity>0&&['EUR','CNY'].includes(x.currency)&&Number.isFinite(x.max_cost)&&x.max_cost>=0);}
// An ordinary isolated pre-sowing run has exactly these two existing work
// limits; quantities are authorization ceilings, never chosen doses.
export function validProductGenericSowingWorkLimitsV1(limits:unknown,band=false,joint=false):limits is ProductModeledWorkLimitV1[]{
 if(!validProductModeledWorkLimitsV1(limits)||limits.length!==1+Number(band)+Number(joint)||!limits.some(x=>x.candidate_id==='SOWING_REFERENCE'&&x.kind==='SOWING'))return false;
 return limits.some(x=>x.candidate_id==='N_BASE_REFERENCE'&&x.kind==='BASE_FERTILIZATION')===band&&limits.some(x=>x.candidate_id==='P_BASE_REFERENCE'&&x.kind==='BASE_FERTILIZATION')===joint;
}
export function validProductPreseasonWorkLimitsV1(limits:unknown):limits is ProductModeledWorkLimitV1[]{
 return validProductModeledWorkLimitsV1(limits)&&limits.length===2&&limits.some(x=>x.candidate_id==='N_BASE_REFERENCE'&&x.kind==='BASE_FERTILIZATION')&&limits.some(x=>x.candidate_id==='SOWING_REFERENCE'&&x.kind==='SOWING');
}
export function validProductSeasonNTopWorkLimitsV1(limits:unknown):limits is ProductModeledWorkLimitV1[]{
 return validProductModeledWorkLimitsV1(limits)&&limits.length===3&&validProductPreseasonWorkLimitsV1(limits.filter(x=>!engineeringWorkKindV1(x.kind)))&&limits.some(x=>x.candidate_id==='TEST_ONLY_N_TOP_WORK'&&x.kind==='TOP_DRESSING_SIMULATION');
}
export function currentPreseasonBaseSatisfiedV1(plan:Checkpoint['plan_review'],receipts:readonly ObservedSimulatedMeasureReceiptV1[]):boolean{
 if(!plan)return false;
 const base=plan.lines.filter(x=>x.candidate_id==='N_BASE_REFERENCE');
 // Unknown/missing science does not mean zero requirement. A retained
 // verified same-plan base application or an explicit current zero does.
 return receipts.some(r=>r.prepared.candidate_id==='N_BASE_REFERENCE'&&r.prepared.program_fact_id===plan.program_fact_id&&scopeMatch(r.prepared.scope,{...plan.scope,program_fact_id:plan.program_fact_id})&&validateObservedSimulatedMeasureReceiptIntegrityV1(r))||
  base.length===1&&base[0].measure.kind==='BASE_FERTILIZATION'&&base[0].status==='NO_WORK_NEEDED'&&base[0].required_quantity===0&&base[0].action_authority===false;
}
type Scope=Checkpoint['scope']&{program_fact_id:string};
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'] as const;
const source='fop/autonomous/native-checkpoint/test-only/v1',type='fop_autonomous_native_checkpoint_test_only_v1';
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(v);
function need(v:unknown,code='NATIVE_CHECKPOINT_INTEGRITY'):asserts v{if(!v)throw Error(code);}
const scopeMatch=(a:Checkpoint['scope'],b:Scope)=>keys.slice(0,6).every(k=>id(a?.[k as keyof Checkpoint['scope']])&&a[k as keyof Checkpoint['scope']]===b[k]);
const key=(scope:Scope,approval:string,rev:number)=>'fop_native_checkpoint_'+digest([keys.map(k=>scope[k]),approval,rev]);
type Stored={scope:Scope;approval_ref:string;valid_until_ms:number;checkpoint:Checkpoint;test_only:true;physical_execution:false;action_authority:false};
function validCheckpoint(x:Checkpoint,scope:Scope,approval:string,until:number,continuousReference=false){
 need(x&&scopeMatch(x.scope,scope)&&x.approval_ref===approval&&x.test_only===true&&x.production_hold===true&&x.physical_execution===false&&x.action_authority===false&&Number.isSafeInteger(x.revision)&&x.revision>0&&Number.isSafeInteger(x.checked_at_ms)&&x.checked_at_ms>0&&['WAIT','REVIEW_REQUIRED','AWAITING_AUTHORIZATION','STOPPED'].includes(x.state)&&/^[A-Z0-9_]{1,128}$/.test(x.reason)&&Array.isArray(x.candidate_ids)&&x.candidate_ids.length<=128&&x.candidate_ids.every(id)&&(x.source_event_ref===null||id(x.source_event_ref))&&(x.program_fact_id===null||x.program_fact_id===scope.program_fact_id));
 if(x.state==='STOPPED')need(x.next_check_at_ms===null&&!x.candidate_ids.length&&!x.plan_review&&!x.last_plan_review&&!x.draft_result&&!x.environment_reference,'NATIVE_CHECKPOINT_STOPPED_HAS_ACTION');
 else need(Number.isSafeInteger(x.next_check_at_ms)&&x.next_check_at_ms!>=x.checked_at_ms&&x.next_check_at_ms!<=until&&x.checked_at_ms<=until,'NATIVE_CHECKPOINT_WINDOW');
 if(x.environment_reference)need((continuousReference||x.state==='WAIT'&&!x.candidate_ids.length)&&x.state!=='STOPPED'&&validAutonomousEnvironmentReferenceV1(x.environment_reference,x.scope,scope.program_fact_id,x.checked_at_ms),'PRODUCT_ENVIRONMENT_REFERENCE_INVALID');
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
export type NativeAutonomousStatusV1={environment_reference?:AutonomousEnvironmentReferenceV1;lane?:'NATIVE_SIMULATION_TEST_ONLY'|'ISOLATED_MODEL_TEST_ONLY';model_receipt?:{operation_count?:number;water_m3:number;estimated_cost:number;currency:'EUR'|'CNY';actual_cost:null;native_receipt:false};state:Checkpoint['state'];reason:string;checked_at_ms:number;next_check_at_ms:number|null;recorded_revision:number;freshness:'LAST_RECORDED'|'CHECK_OVERDUE'|'AUTHORIZATION_WINDOW_ENDED'|'STOPPED';test_only:true;action_authority:false;physical_execution:false};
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
type ScenarioHarvestDecisionHold=ReturnType<typeof projectManagerSimulatedHarvestDecisionHoldV1>;
type ScenarioReviewHold={review:'N_TOP'|'HARVEST';modeled_day:string;reason:string;input_sha256:string;harvest_decision?:ScenarioHarvestDecisionHold;checked_at_ms?:number;next_check_at_ms?:number;test_only:true;physical_execution:false;action_authority:false};
type ScenarioNTopReference=Extract<ReturnType<typeof projectSimulatedNTopReviewSlotV1>,{status:'CONDITIONAL_REVIEW_SLOT'}>;
export type ScenarioNTopEvidenceV1=Pick<SimulatedNTopReviewInputV1,'stage'|'sample'|'credits'|'access'>;
export type ScenarioNTopSourceV1=Pick<SimulatedNTopReviewInputV1,'preview'|'science'|'expected_science_result_sha256'|'plan'|'resources'>;
type ScenarioHarvestReference=Extract<ReturnType<typeof projectManagerSimulatedHarvestTechnicalReviewV1>,{status:'TECHNICAL_HARVEST_REVIEW'}>;
type ScenarioThermalReference=Extract<ReturnType<typeof projectManagerModeledSowingThermalV1>,{status:'SIMULATED_THERMAL_MODEL_REFERENCE'}>;
export type ProductScenarioCalendarEventV1=Omit<SimulatedScenarioEventV1,'rows'|'binding'>&{raw_fact_ids:string[]};
// This is a reconciliation projection of the verified original journal, not
// a production close grant. Wet-grain transfer is not drying/storage/sale.
export type AutonomousSeasonCompletionReviewV1={
 status:'HOLD'|'MODEL_SEASON_COMPLETION_REFERENCE'; reasons:string[]; completed_modeled_batches:number; observed_modeled_wet_grain_kg:number;
 last_retained_standing_wet_kg:number|null; last_retained_transport_loaded_kg:number|null; last_retained_downstream_reserved_kg:number|null;
 state_observed_at_ms:number|null; state_valid_until_ms:number|null; state_freshness:'RETAINED_ONLY'|'EXPIRED'|'UNKNOWN';
 prior_plan_or_consent_activity_unreconciled:boolean; actual_harvest_kg:null; actual_cost:null; actual_revenue:null; financial_status:'INDEPENDENT_ACTUAL_VOUCHERS_NOT_ESTABLISHED';
 modeled_operating_reference?:ModeledSeasonOperatingReferenceV1; modeled_completion_evidence_sha256:string|null; modeled_stored_dry_grain_kg:number|null; current_season_close_authority:false; next_check_at_ms:number|null; test_only:true; physical_execution:false; action_authority:false
};
// Independently authorized model custody evidence. A provider reads the
// retained route observations, not manager reports or this FOP's own claim.
// A single exact evidence record may bind all observations in the model world.
export type ModeledSeasonCompletionEvidenceV1={
 scope:Scope;actor_id:string;consent_ref:string;world_ref:string;approval_ref:string;checkpoint_revision:number;
 plan_semantic_sha256:string;science_sha256:string;resource_source_ref:string;
 native_harvest_resource_source_ref?:string;native_harvest_resource_snapshot_sha256?:string;prior_operations_sha256?:string;
 last_harvest_state_sha256:string;remaining_work_status:'NO_REMAINING_SUPPORTED_WORK_IN_COMPLETE_MODEL_SCOPE';observed_at_ms:number;valid_until_ms:number;
 semantics:'INDEPENDENT_MODELED_SEASON_COMPLETION_EVIDENCE_NOT_ACTUAL';test_only:true;physical_execution:false;action_authority:false;
 batches:readonly {batch_ref:string;receipt_id:string;effect_sha256:string;wet_mass_kg:number;transport_received_at_ms:number;drying_finished_at_ms:number;stored_at_ms:number;dry_mass_kg:number;water_removed_kg:number;route_source_refs:readonly [string,string,string]}[];
 content_sha256:string
};
export type ModeledSeasonCompletionPortsV1={
 operatingVoucher?:ModeledSeasonOperatingVoucherPortsV1;
 readCurrentCompositeResourceSnapshot?:(tx:Pick<PoolClient,'query'>,scope:Scope,checkpoint:Checkpoint)=>Promise<AutonomousSimulatedResourceSnapshotV1|null>;
 // Exact independent owner/source admission and current raw route/plan/operating
 // model proof verification, under the caller's original transaction.
 readCurrent:(tx:Pick<PoolClient,'query'>,scope:Scope,consent_ref:string)=>Promise<{fact_id:string;evidence:ModeledSeasonCompletionEvidenceV1}|null>;
 assertCurrent:(tx:Pick<PoolClient,'query'>,fact_id:string,evidence:ModeledSeasonCompletionEvidenceV1)=>Promise<boolean>;
};
export async function readModeledSeasonCompletionEvidenceV1(tx:Pick<PoolClient,'query'>,p:ModeledSeasonCompletionPortsV1,i:{
 scope:Scope;actor_id:string;consent_ref:string;world_ref:string;checkpoint:Checkpoint;clock:()=>number;grantCurrent:()=>boolean;
 effects:readonly SimulatedHarvestDeviceEffectV1[];observations:readonly SimulatedHarvestObservationV1[];expected_prior_operations_sha256?:string
}){
 try{
  const hash=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v),nonnegativeInt=(v:unknown)=>Number.isSafeInteger(v)&&Number(v)>=0;
  const cp=i.checkpoint,plan=cp.plan_review,last=i.effects.at(-1)?.after_state;
  if(!i.grantCurrent()||!last||last.recoverable_standing_wet_kg!==0||!plan||cp.state==='STOPPED'||plan.status!=='REFERENCE_ARRANGEMENT'||plan.resource_status!=='SIMULATED_RESOURCE_REFERENCE_CURRENT'||!plan.lines.length||
   plan.lines.some(l=>l.status!=='NO_WORK_NEEDED')||!hash(plan.source_science_sha256)||!id(plan.resource_source_ref)||i.effects.length!==i.observations.length||!i.effects.length)return null;
  const identity=plan.harvest_exhaustion_resource_identity,exhaustion=plan.harvest_exhaustion;
  const compositeCurrent=async()=>identity===undefined||!!exhaustion&&!!p.readCurrentCompositeResourceSnapshot&&validCurrentHarvestExhaustionCompositeSnapshotV1(plan,exhaustion,await p.readCurrentCompositeResourceSnapshot(tx,i.scope,cp),i.clock());
  if(!await compositeCurrent()||!i.grantCurrent())return null;
  const v=await p.readCurrent(tx,i.scope,i.consent_ref);if(!v||!id(v.fact_id)||!await p.assertCurrent(tx,v.fact_id,v.evidence))return null;
  const x=v.evidence,now=i.clock(),{content_sha256,...body}=x;
  if(i.expected_prior_operations_sha256===undefined?x.prior_operations_sha256!==undefined:!hash(i.expected_prior_operations_sha256)||x.prior_operations_sha256!==i.expected_prior_operations_sha256)return null;
  if(identity!==undefined){
   if(!validModeledHarvestExhaustionV1(exhaustion,i.scope,i.scope.program_fact_id,now)||!validHarvestExhaustionResourceIdentityV1(plan,exhaustion)||exhaustion.last_harvest_state_sha256!==last.content_sha256||x.native_harvest_resource_source_ref!==identity.native_harvest_resource_source_ref||x.native_harvest_resource_snapshot_sha256!==identity.native_harvest_resource_snapshot_sha256)return null;
  }else if(x.native_harvest_resource_source_ref!==undefined||x.native_harvest_resource_snapshot_sha256!==undefined||exhaustion&&!validHarvestExhaustionResourceIdentityV1(plan,exhaustion))return null;
  if(!hash(content_sha256)||digest(body)!==content_sha256||!keys.every(k=>x.scope[k]===i.scope[k])||x.actor_id!==i.actor_id||x.consent_ref!==i.consent_ref||x.world_ref!==i.world_ref||!id(x.approval_ref)||x.checkpoint_revision!==cp.revision||x.plan_semantic_sha256!==plan.semantic_sha256||x.science_sha256!==plan.source_science_sha256||x.resource_source_ref!==plan.resource_source_ref||
   x.last_harvest_state_sha256!==last.content_sha256||x.remaining_work_status!=='NO_REMAINING_SUPPORTED_WORK_IN_COMPLETE_MODEL_SCOPE'||x.semantics!=='INDEPENDENT_MODELED_SEASON_COMPLETION_EVIDENCE_NOT_ACTUAL'||x.test_only!==true||x.physical_execution!==false||x.action_authority!==false||!nonnegativeInt(x.observed_at_ms)||!nonnegativeInt(x.valid_until_ms)||x.observed_at_ms>now||now>=x.valid_until_ms||!Array.isArray(x.batches)||x.batches.length!==i.effects.length)return null;
  const rows=(await tx.query("SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE fact_id=$1 LIMIT 2",[v.fact_id])).rows;
  if(rows.length!==1||rows[0].source!=='test-only/independent-season-completion/v1'||rows[0].record_json?.type!=='modeled_season_completion_evidence_v1'||digest(rows[0].record_json?.payload)!==digest(x)||new Date(rows[0].occurred_at).getTime()!==x.observed_at_ms)return null;
  const refs=new Set<string>(),batches=new Set<string>();let stored=0;
  for(const b of x.batches){
   const e=i.effects.find(e=>e.batch_ref===b.batch_ref),o=i.observations.find(o=>o.batch_ref===b.batch_ref);
   if(!e||!o||!scopeMatch(e.scope,i.scope)||!scopeMatch(o.scope,i.scope)||e.program_fact_id!==i.scope.program_fact_id||o.program_fact_id!==i.scope.program_fact_id||e.world_ref!==i.world_ref||batches.has(b.batch_ref)||!validateSimulatedHarvestDeviceEffectV1(e)||!validateSimulatedHarvestObservationIntegrityV1(o)||o.receipt_id!==b.receipt_id||e.content_sha256!==b.effect_sha256||e.simulated_grain_mass_kg!==b.wet_mass_kg||o.simulated_grain_mass_kg!==b.wet_mass_kg||
    ![b.wet_mass_kg,b.dry_mass_kg,b.water_removed_kg,b.transport_received_at_ms,b.drying_finished_at_ms,b.stored_at_ms].every(nonnegativeInt)||b.dry_mass_kg<=0||b.dry_mass_kg+b.water_removed_kg!==b.wet_mass_kg||
    b.transport_received_at_ms<e.observed_at_ms||b.drying_finished_at_ms<=b.transport_received_at_ms||b.stored_at_ms<=b.drying_finished_at_ms||b.stored_at_ms>x.observed_at_ms||!Array.isArray(b.route_source_refs)||b.route_source_refs.length!==3)return null;
   batches.add(b.batch_ref);for(const r of b.route_source_refs){if(!id(r)||refs.has(r))return null;refs.add(r);}
   // Each independent route observation must be retained under the same
   // model scope/consent, exact batch, stage, device and measured quantity.
   const routeRows=(await tx.query("SELECT fact_id FROM public.facts WHERE source='test-only/independent-harvest-route-observation/v1' AND record_json->>'type'='modeled_harvest_route_observation_v1' AND record_json#>>'{payload,scope,tenant_id}'=$1 AND record_json#>>'{payload,consent_ref}'=$2 AND record_json#>>'{payload,world_ref}'=$3 AND record_json#>>'{payload,batch_ref}'=$4 LIMIT 4",[i.scope.tenant_id,i.consent_ref,i.world_ref,b.batch_ref])).rows;
   if(routeRows.length!==3||routeRows.some(r=>!b.route_source_refs.includes(r.fact_id)))return null;
   const stages=[['TRANSPORT_RECEIVED',e.after_state.transport_id,b.transport_received_at_ms,b.wet_mass_kg],['DRYING_FINISHED',e.after_state.dryer_id,b.drying_finished_at_ms,b.dry_mass_kg],['STORAGE_RECEIVED',e.after_state.dry_storage_id,b.stored_at_ms,b.dry_mass_kg]] as const;
   for(let k=0;k<3;k++){const r=(await tx.query("SELECT source,record_json,occurred_at FROM public.facts WHERE fact_id=$1 LIMIT 2",[b.route_source_refs[k]])).rows,raw=r[0]?.record_json?.payload;
    if(r.length!==1||r[0].source!=='test-only/independent-harvest-route-observation/v1'||r[0].record_json?.type!=='modeled_harvest_route_observation_v1'||!raw||!keys.every(z=>raw.scope?.[z]===i.scope[z])||raw.consent_ref!==i.consent_ref||raw.approval_ref!==x.approval_ref||raw.world_ref!==i.world_ref||raw.batch_ref!==b.batch_ref||raw.kind!==stages[k][0]||raw.device_id!==stages[k][1]||raw.observed_at_ms!==stages[k][2]||raw.mass_kg!==stages[k][3]||new Date(r[0].occurred_at).getTime()!==stages[k][2]||raw.test_only!==true||raw.physical_execution!==false||raw.action_authority!==false)return null;
   }
   stored+=b.dry_mass_kg;if(!Number.isSafeInteger(stored))return null;
  }
  const modeledOperatingReference=await readModeledSeasonOperatingReferenceV1(tx,p.operatingVoucher,x,i.clock,i.grantCurrent);
  return i.grantCurrent()&&i.clock()<x.valid_until_ms&&await p.assertCurrent(tx,v.fact_id,x)&&await compositeCurrent()&&i.grantCurrent()&&i.clock()<x.valid_until_ms?{content_sha256,stored_dry_kg:stored,...(modeledOperatingReference?{modeledOperatingReference}:{})}:null;
 }catch{return null;}
}
export type IsolatedAutonomousModelReadPortV1={
 mode:'TEST_ONLY';source_lane:'SIMULATED_DEV_ONLY';
 read:(input:{scope:Scope;actor_id:string})=>Promise<{continuous_reference?:true;scope:Scope;approval_ref:string;valid_until_ms:number;checkpoint:Checkpoint;receipt:AutonomousVirtualIrrigationReceiptV1|null;receipts?:AutonomousVirtualIrrigationReceiptV1[];work_receipts?:ObservedSimulatedMeasureReceiptV1[];work_pending?:boolean;model_pending?:boolean;harvest_observations?:SimulatedHarvestObservationV1[];harvest_pending?:boolean;season_completion_review?:AutonomousSeasonCompletionReviewV1;calendar_history?:SimulatedScenarioHistoryV1;scenario_thermal?:ScenarioThermalReference|null;scenario_harvest_review?:ScenarioHarvestReference|null;scenario_n_top_review?:ScenarioNTopReference|null;scenario_review_holds?:ScenarioReviewHold[];test_only:true;physical_execution:false}|null>;
};
// Read projection only: the durable prior checkpoint remains immutable.
// A source that was current at the historical check must not be described
// as current after its independent reference lease/forecast has expired.
export function projectCurrentAutonomousEnvironmentReferenceV1(r:AutonomousEnvironmentReferenceV1,scope:Checkpoint['scope'],program:string,now:number):AutonomousEnvironmentReferenceV1{
 return validAutonomousEnvironmentReferenceV1(r,scope,program,now)?structuredClone(r):unavailableAutonomousEnvironmentV1();
}
export async function readIsolatedAutonomousModelStatusV1(port:IsolatedAutonomousModelReadPortV1,grant:ManagerAuthorityV1,p:ProgramFactV1,now=Date.now()):Promise<NativeAutonomousStatusV1|null>{
 if(port.mode!=='TEST_ONLY'||port.source_lane!=='SIMULATED_DEV_ONLY')return null;
 const scope:Scope={tenant_id:p.payload.tenant_id,project_id:p.payload.project_id,group_id:p.payload.group_id,field_id:p.payload.field_id,season_id:p.payload.season_id,program_id:p.payload.program_id,program_fact_id:p.fact_id};
 need(grant.action==='READ_FIELD_PROGRAM'&&keys.slice(0,4).every(k=>grant[k as keyof ManagerAuthorityV1]===scope[k]),'ISOLATED_MODEL_READ_SCOPE_DENIED');
 try{
  const b=await port.read({scope,actor_id:grant.actor_id});if(!b)return null;
  need(b.test_only===true&&b.physical_execution===false&&keys.every(k=>b.scope[k]===scope[k])&&id(b.approval_ref)&&Number.isSafeInteger(b.valid_until_ms),'ISOLATED_MODEL_SCOPE');
  const x=b.checkpoint;validCheckpoint(x,scope,b.approval_ref,b.valid_until_ms,b.continuous_reference===true);
  let model_receipt:NativeAutonomousStatusV1['model_receipt'];
  const receipts=b.receipts??(b.receipt?[b.receipt]:[]);
  if(receipts.length){
   need(receipts.length<=32&&new Set(receipts.map(r=>r.receipt_id)).size===receipts.length,'ISOLATED_MODEL_RECEIPT_DUPLICATE');
   for(const r of receipts){const c=r.cost,m=r.simulation;
   need(r.test_only===true&&r.production_hold===true&&r.physical_execution===false&&r.formal_eligible===false&&r.native_receipt===false&&r.actual_consumption===false&&scopeMatch(r.scope,scope)&&r.program_fact_id===scope.program_fact_id&&r.approval_ref===b.approval_ref&&id(r.receipt_id)&&id(r.grant_ref)&&id(r.source_event_ref)&&r.receipt_id==='sim-'+digest([keys.slice(0,6).map(k=>scope[k]),r.approval_ref,r.grant_ref,p.fact_id,r.source_event_ref])&&m.status==='SIMULATED_MODEL_RESULT_TEST_ONLY'&&m.actual_metered_volume_l===null&&m.physical_execution===false&&c.actual_cost===null&&['EUR','CNY'].includes(c.currency)&&[c.modeled_water_m3,c.unit_price_per_m3,c.modeled_total].every(n=>Number.isFinite(n)&&n>=0)&&Math.abs(c.modeled_water_m3-m.simulated_calculated_volume_l/1000)<1e-9&&Math.round(c.modeled_water_m3*c.unit_price_per_m3*100)/100===c.modeled_total,'ISOLATED_MODEL_RECEIPT_INVALID');
   }
   const currency=receipts[0].cost.currency;need(receipts.every(r=>r.cost.currency===currency),'ISOLATED_MODEL_CURRENCY_MISMATCH');
   model_receipt={water_m3:receipts.reduce((sum,r)=>sum+r.cost.modeled_water_m3,0),estimated_cost:Math.round(receipts.reduce((sum,r)=>sum+r.cost.modeled_total,0)*100)/100,currency,actual_cost:null,native_receipt:false,...(b.receipts?{operation_count:receipts.length}:{})};
  }
  const freshness=x.state==='STOPPED'?'STOPPED':now>=b.valid_until_ms?'AUTHORIZATION_WINDOW_ENDED':x.next_check_at_ms!==null&&now>x.next_check_at_ms+5000?'CHECK_OVERDUE':'LAST_RECORDED';
  const environment_reference=x.environment_reference?projectCurrentAutonomousEnvironmentReferenceV1(x.environment_reference,x.scope,scope.program_fact_id,now):undefined;
  const reason=x.reason==='PUBLIC_ENVIRONMENT_REFERENCE_ONLY_RECHECK'&&environment_reference?.status==='WEATHER_REFERENCE_UNAVAILABLE'?'PUBLIC_ENVIRONMENT_UNAVAILABLE_RECHECK':x.reason;
  return {lane:'ISOLATED_MODEL_TEST_ONLY',state:x.state,reason,...(environment_reference?{environment_reference}:{}),checked_at_ms:x.checked_at_ms,next_check_at_ms:x.next_check_at_ms,recorded_revision:x.revision,freshness,test_only:true,action_authority:false,physical_execution:false,...(model_receipt?{model_receipt}:{})};
 }catch{return null;}
}

// Ordinary product isolated MODEL journal. This is not the private native
// dispatch checkpoint admission, and cannot extend that gate. All records
// are explicitly synthetic, append-only, independently scoped to one consent.
// Each independent event is claimed at most once. Unknown claims freeze subsequent
// model work; bounded consent caps cumulative volume and number of operations.
const productModelSource='fop/autonomous/product-model/test-only/v1',productModelType='fop_autonomous_product_model_test_only_v1';
type ModelEvent={kind:'CHECKPOINT';revision:number;checkpoint:Checkpoint}|{kind:'CLAIM';receipt_id:string;reservation?:AutonomousVirtualReservationV1}|{kind:'RECEIPT';receipt:AutonomousVirtualIrrigationReceiptV1}|{kind:'WORK_CLAIM';prepared:PreparedSimulatedMeasureV1}|{kind:'WORK_RECEIPT';receipt:ObservedSimulatedMeasureReceiptV1}|{kind:'HARVEST_MODEL_CLAIM';model:HarvestModelClaimRecord}|{kind:'HARVEST_MODEL_EFFECT';effect:SimulatedHarvestDeviceEffectV1;run:SimulatedHarvestDeviceRunV1}|{kind:'HARVEST_OBSERVATION';receipt:SimulatedHarvestObservationV1;model_claim_ref?:string;effect_sha256?:string}|{kind:'SCENARIO_DAY';ordinal:number;admission:SimulatedScenarioAdmissionV1}|{kind:'SCENARIO_THERMAL';result:ScenarioThermalReference;history_sha256:string;history_count:number}|{kind:'SCENARIO_HARVEST_REVIEW';result:ScenarioHarvestReference;input:SimulatedHarvestTechnicalReviewInputV1;history_sha256:string;history_count:number}|{kind:'SCENARIO_N_TOP_REVIEW';result:ScenarioNTopReference;input:SimulatedNTopReviewInputV1;history_sha256:string;history_count:number}|{kind:'SCENARIO_REVIEW_HOLD';result:ScenarioReviewHold;history_sha256:string;history_count:number};
type ModelBody={scope:Scope;approval_ref:string;event:ModelEvent;test_only:true;physical_execution:false;action_authority:false};
export function createIsolatedAutonomousProductJournalV1(config:{pool:Pool;scope:Scope;actor_id:string;approval_ref:string;valid_until_ms:number;max_model_water_m3:number;max_model_operations?:number;multi_cycle_approval_ref?:string;preseason_work_approval_ref?:string;generic_sowing_approval_ref?:string;season_work_approval_ref?:string;n_top_work_approval_ref?:string;interval_ms?:number;reference_only?:true;continuous_reference?:true;manual_work_request_approval_ref?:string;work_limits?:ProductModeledWorkLimitV1[];harvest_observation_limit?:number;harvest_crop_code?:string;scenario_calendar?:SimulatedScenarioCalendarV1;scenario_not_before_ms?:number;require_product_consent_journal?:true;fieldWriteTurn?:ProductFieldWriteTurnV1;seasonCompletionEvidence?:ModeledSeasonCompletionPortsV1;host_epoch?:{assertCurrent:(c:Pick<PoolClient,'query'>)=>Promise<void>;assertOwner:(c:Pick<PoolClient,'query'>)=>Promise<void>};grantCurrent:()=>boolean;clock:()=>number;mode:'TEST_ONLY';source_lane:'SIMULATED_DEV_ONLY';isolated_database:true;external_sources_disabled:true;production_hold:true}&GenericModeledIrrigationPolicyV1&GenericModeledHarvestPolicyV1&GenericModelCombinationPolicyV1&GenericCapabilitySetPolicyV1){
 const scope=structuredClone(config.scope),approval=config.approval_ref,until=config.valid_until_ms;
 need(config.mode==='TEST_ONLY'&&config.source_lane==='SIMULATED_DEV_ONLY'&&config.isolated_database===true&&config.external_sources_disabled===true&&config.production_hold===true&&process.env.NODE_ENV!=='production'&&keys.every(k=>id(scope[k]))&&id(approval)&&id(config.actor_id)&&Number.isSafeInteger(until)&&Number.isFinite(config.max_model_water_m3)&&config.max_model_water_m3>=0,'PRODUCT_MODEL_JOURNAL_SCOPE');
 const limit=config.max_model_operations??1;need(Number.isSafeInteger(limit)&&limit>=0&&limit<=32,'PRODUCT_MODEL_OPERATION_LIMIT');
 const harvestLimit=config.harvest_observation_limit??0;need(Number.isSafeInteger(harvestLimit)&&harvestLimit>=0&&harvestLimit<=16&&(harvestLimit>0?id(config.harvest_crop_code):config.harvest_crop_code===undefined),'PRODUCT_HARVEST_OBSERVATION_LIMIT');
 const top=config.n_top_work_approval_ref,harvest=config.generic_harvest_approval_ref,combination=config.generic_model_combination_approval_ref;
 need(validGenericModelCombinationPolicyV1(config)&&(combination===undefined||combination!==approval),'PRODUCT_GENERIC_MODEL_COMBINATION_ADMISSION_REQUIRED');
 need(validGenericModeledHarvestPolicyV1(config)&&(harvest===undefined||config.require_product_consent_journal===true&&harvest!==approval&&config.generic_harvest_observation_approval_ref!==approval&&(combination!==undefined?limit>0&&config.max_model_water_m3>0:limit===0&&config.max_model_water_m3===0)&&harvestLimit>=config.generic_harvest_max_operations!&&config.reference_only===undefined&&config.continuous_reference===undefined&&config.multi_cycle_approval_ref===undefined&&config.preseason_work_approval_ref===undefined&&config.season_work_approval_ref===undefined&&config.n_top_work_approval_ref===undefined&&(combination!==undefined||config.generic_model_approval_ref===undefined)&&!config.scenario_calendar&&(!config.work_limits?.length||config.generic_capability_set_approval_ref!==undefined&&config.generic_sowing_approval_ref!==undefined)&&Number.isSafeInteger(config.scenario_not_before_ms)&&until-config.scenario_not_before_ms!>=3000&&until-config.scenario_not_before_ms!<=(combination!==undefined||config.generic_capability_set_approval_ref!==undefined?86400000:3600000)&&Number.isSafeInteger(config.interval_ms)&&config.interval_ms!>=Math.max(5000,config.generic_capability_set_approval_ref!==undefined?Math.ceil((until-config.scenario_not_before_ms!)/3000):5000)&&config.interval_ms!<=60000), 'PRODUCT_GENERIC_HARVEST_POLICY_REQUIRED');
 need(config.manual_work_request_approval_ref===undefined||id(config.manual_work_request_approval_ref)&&config.manual_work_request_approval_ref!==approval&&config.reference_only===true&&config.continuous_reference===true&&config.require_product_consent_journal===true,'PRODUCT_MANUAL_REQUEST_ADMISSION_REQUIRED');
 need(config.continuous_reference===undefined||config.continuous_reference===true&&config.reference_only===true&&config.require_product_consent_journal===true,'PRODUCT_CONTINUOUS_REFERENCE_ADMISSION_REQUIRED');
 const workLimits=structuredClone(config.work_limits??[]);need(validProductModeledWorkLimitsV1(workLimits)&&(!workLimits.some(w=>engineeringWorkKindV1(w.kind))||top!==undefined&&validProductSeasonNTopWorkLimitsV1(workLimits)||limit===0&&config.max_model_water_m3===0&&harvestLimit===0&&!config.scenario_calendar&&workLimits.every(w=>engineeringWorkKindV1(w.kind)))&&(config.reference_only===true?limit===0&&config.max_model_water_m3===0&&workLimits.length===0&&harvestLimit===0&&!config.scenario_calendar:limit===0?config.max_model_water_m3===0&&(workLimits.length>0||harvestLimit>0):config.max_model_water_m3>0),'PRODUCT_WORK_LIMITS');
 const preseason=config.preseason_work_approval_ref,season=config.season_work_approval_ref,sowing=config.generic_sowing_approval_ref,capabilitySet=config.generic_capability_set_approval_ref,band=config.generic_spring_band_n_approval_ref,joint=config.generic_joint_side_band_p_approval_ref;
 need(validGenericCapabilitySetPolicyV1(config)&&(capabilitySet===undefined||config.generic_harvest_world_ref!==approval&&capabilitySet!==approval&&(band===undefined||band!==approval)&&(joint===undefined||joint!==approval)&&config.require_product_consent_journal===true),'PRODUCT_GENERIC_CAPABILITY_SET_ADMISSION_REQUIRED');
 need(joint!==undefined||!workLimits.some(w=>w.candidate_id==='P_BASE_REFERENCE'),'PRODUCT_JOINT_P_ADMISSION_REQUIRED');
 need(sowing===undefined||id(sowing)&&sowing!==approval&&config.require_product_consent_journal===true&&(config.generic_model_approval_ref!==undefined?limit>0&&config.max_model_water_m3>0:limit===0&&config.max_model_water_m3===0)&&(harvest===undefined?harvestLimit===0:capabilitySet!==undefined&&harvestLimit>=config.generic_harvest_max_operations!)&&validProductGenericSowingWorkLimitsV1(workLimits,band!==undefined,joint!==undefined)&&preseason===undefined&&season===undefined&&top===undefined&&(harvest===undefined||capabilitySet!==undefined)&&(combination===undefined||capabilitySet!==undefined)&&!config.scenario_calendar&&config.reference_only===undefined&&config.continuous_reference===undefined&&config.multi_cycle_approval_ref===undefined&&(capabilitySet!==undefined||config.generic_model_approval_ref===undefined),'PRODUCT_GENERIC_SOWING_ADMISSION_REQUIRED');
 need(top===undefined||id(top)&&top!==approval&&top!==season&&top!==preseason&&!!season&&validProductSeasonNTopWorkLimitsV1(workLimits),'PRODUCT_N_TOP_MODELED_ADMISSION_REQUIRED');
 const validCombinedWork=top===undefined?validProductPreseasonWorkLimitsV1(workLimits):validProductSeasonNTopWorkLimitsV1(workLimits);
 need(season===undefined||id(season)&&season!==approval&&season!==preseason&&id(preseason)&&config.require_product_consent_journal===true&&limit===1&&config.max_model_water_m3>0&&validCombinedWork&&config.multi_cycle_approval_ref===undefined&&config.reference_only===undefined&&!!config.scenario_calendar&&harvestLimit===0&&Number.isSafeInteger(config.scenario_not_before_ms)&&until-config.scenario_not_before_ms!>=7200000&&until-config.scenario_not_before_ms!<=10800000&&Number.isSafeInteger(config.interval_ms)&&config.interval_ms!>=5000&&config.interval_ms!<=60000,'PRODUCT_COMBINED_SEASON_ADMISSION_REQUIRED');
 need(preseason===undefined||id(preseason)&&preseason!==approval&&config.require_product_consent_journal===true&&(season!==undefined||limit===0&&config.max_model_water_m3===0&&!config.scenario_calendar)&&validCombinedWork&&config.multi_cycle_approval_ref===undefined&&config.reference_only===undefined&&harvestLimit===0,'PRODUCT_PRESEASON_WORK_ADMISSION_REQUIRED');
 const multi=config.multi_cycle_approval_ref,generic=config.generic_model_approval_ref;
 need(validGenericModeledIrrigationPolicyV1(config)&&(generic===undefined||generic!==approval&&multi===undefined&&season===undefined&&preseason===undefined&&top===undefined&&config.reference_only===undefined&&config.continuous_reference===undefined&&!config.scenario_calendar&&(capabilitySet!==undefined||workLimits.length===0)&&(combination!==undefined||harvestLimit===0)&&limit>0&&config.max_model_water_m3>0&&config.require_product_consent_journal===true&&Number.isSafeInteger(config.scenario_not_before_ms)&&until-config.scenario_not_before_ms!>=3000&&until-config.scenario_not_before_ms!<=86400000&&Number.isSafeInteger(config.interval_ms)&&config.interval_ms!>=Math.max(5000,Math.ceil((until-config.scenario_not_before_ms!)/3000))&&config.interval_ms!<=60000),'PRODUCT_GENERIC_MODELED_POLICY_REQUIRED');
 const costCap=config.generic_model_max_cost??0,currency=config.generic_model_currency;
 const sameCombinedEvidence=(a:AutonomousVirtualReservationV1|undefined,r:AutonomousVirtualIrrigationReceiptV1)=>combination===undefined?!a?.combination_evidence&&!a?.combined_irrigation_footprint&&!r.combination_evidence&&!r.combined_irrigation_footprint:!!a?.combination_evidence&&!!a.combined_irrigation_footprint&&digest(a.combination_evidence)===digest(r.combination_evidence)&&digest(a.combined_irrigation_footprint)===digest(r.combined_irrigation_footprint)&&a.combined_irrigation_footprint.resource_ref===r.resource_ref&&a.combined_irrigation_footprint.facility_ref===r.model_selection?.facility_ref&&a.combined_irrigation_footprint.device_binding_ref===r.model_selection?.device_binding_ref&&a.combined_irrigation_footprint.device_id===r.simulation.declared_test_binding.device_id&&a.combined_irrigation_footprint.valve_id===r.simulation.declared_test_binding.valve_id;
 const sameGenericCost=(reservation:AutonomousVirtualReservationV1|undefined,r:AutonomousVirtualIrrigationReceiptV1)=>generic!==undefined?reservation?.generic_model_approval_ref===generic&&r.generic_model_approval_ref===generic&&digest(reservation.generic_cost)===digest({currency:r.cost.currency,modeled_total:r.cost.modeled_total,unit_price_per_m3:r.cost.unit_price_per_m3,price_ref:r.cost.price_ref}):reservation?.generic_model_approval_ref===undefined&&reservation?.generic_cost===undefined&&r.generic_model_approval_ref===undefined;
 const validGenericReservation=(r:AutonomousVirtualReservationV1|undefined,prior:readonly AutonomousVirtualIrrigationReceiptV1[])=>{
  const v=r?.generic_cost;
  return !!r&&r.generic_model_approval_ref===generic&&!!v&&v.currency===currency&&id(v.price_ref)&&Number.isFinite(v.unit_price_per_m3)&&v.unit_price_per_m3>=0&&Number.isFinite(v.modeled_total)&&v.modeled_total>=0&&v.modeled_total===Math.round(r.water_m3*v.unit_price_per_m3*100)/100&&prior.reduce((n,x)=>n+x.cost.modeled_total,0)+v.modeled_total<=costCap+1e-7&&prior.every(x=>x.cost.currency===currency);
 };
 // Retain the original 3602-revision hard fence. At >=5s cadence a 3h
 // maximum yields <=2160 periodic checks plus bounded native source/effect
 // events; this independent approval is not a generic runtime extension.
 need(multi===undefined||id(multi)&&multi!==approval&&limit===2&&config.require_product_consent_journal===true&&Number.isSafeInteger(config.scenario_not_before_ms)&&until-config.scenario_not_before_ms!>=7200000&&until-config.scenario_not_before_ms!<=10800000&&Number.isSafeInteger(config.interval_ms)&&config.interval_ms!>=5000&&config.interval_ms!<=60000&&config.reference_only===undefined&&!config.scenario_calendar&&workLimits.length===0&&harvestLimit===0,'PRODUCT_MULTI_CYCLE_ADMISSION_REQUIRED');
 const calendar=config.scenario_calendar?structuredClone(config.scenario_calendar):null,calendarHash=calendar?simulatedScenarioCalendarDigestV1(calendar):null;
 need(!calendar||scopeMatch(calendar.scope,scope)&&calendar.program_fact_id===scope.program_fact_id&&Number.isSafeInteger(config.scenario_not_before_ms)&&config.scenario_not_before_ms!<until,'PRODUCT_SCENARIO_CALENDAR_SCOPE');
 const grant=()=>config.clock()<until&&config.grantCurrent();
 const eventId=(e:ModelEvent)=>'fop_product_model_'+digest([keys.map(k=>scope[k]),approval,e.kind,e.kind==='CHECKPOINT'?e.revision:e.kind==='SCENARIO_DAY'?e.ordinal:e.kind==='SCENARIO_REVIEW_HOLD'?[e.result.review,e.result.modeled_day,e.result.reason,...(e.result.harvest_decision?[e.result.harvest_decision.technical_review_sha256]:[])]:e.kind==='SCENARIO_N_TOP_REVIEW'?e.result.review_sha256:(e.kind==='SCENARIO_THERMAL'||e.kind==='SCENARIO_HARVEST_REVIEW')?e.result.result_sha256:e.kind==='HARVEST_MODEL_CLAIM'?e.model.claim.claim_ref:e.kind==='HARVEST_MODEL_EFFECT'?e.effect.claim_ref:e.kind==='WORK_CLAIM'?e.prepared.receipt_id:(e.kind==='WORK_RECEIPT'||e.kind==='HARVEST_OBSERVATION')?e.receipt.receipt_id:limit===1?0:e.kind==='CLAIM'?e.receipt_id:e.receipt.receipt_id]);
 const qbase="source=$1 AND record_json->>'type'=$2 AND "+keys.map((k,i)=>"record_json#>>'{payload,"+k+"}'=$"+(i+3)).join(' AND ')+" AND record_json#>>'{payload,approval_ref}'=$10";
 const qp=[productModelSource,productModelType,...keys.map(k=>scope[k]),approval];
 const decoded=(row:any):ModelEvent=>{
  const p=row?.record_json?.payload,b=p?.body as ModelBody|undefined;
  need(row?.source===productModelSource&&row.record_json?.type===productModelType&&b&&b.test_only===true&&b.action_authority===false&&b.physical_execution===false&&p.body_sha256===digest(b)&&keys.every(k=>b.scope?.[k]===scope[k]&&p[k]===scope[k])&&b.approval_ref===approval&&p.approval_ref===approval&&p.kind===b.event.kind&&row.fact_id===eventId(b.event),'PRODUCT_MODEL_JOURNAL_INTEGRITY');
  return b.event;
 };
 // Bind a supplied provider reader to precisely the current original
 // transaction invocation. A stale/released client or a different pool
 // cannot stand in for the original FIELD lock / scoped read snapshot.
 const transactionReadContext=new AsyncLocalStorage<{client:PoolClient;active:boolean}>();
 function connection<T>(fn:(c:PoolClient)=>Promise<T>,write=false):Promise<T>{
  const run=async()=>{const c=await config.pool.connect();
  try{
   if(write){await c.query('BEGIN');await c.query("SET LOCAL lock_timeout='5s'");const locked=await c.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 FOR UPDATE',keys.slice(0,4).map(k=>scope[k]));need(locked.rows.length===1,'PRODUCT_MODEL_FIELD_LOCK');}else await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
   const context={client:c,active:true};let result:T;
   try{result=await transactionReadContext.run(context,()=>fn(c));}finally{context.active=false;}
   await c.query('COMMIT');return result;
  }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}};
  return write&&config.fieldWriteTurn?config.fieldWriteTurn.run(run):run();
 }
 async function latestCheckpoint(c:PoolClient){
  const rows=(await c.query("SELECT fact_id,source,record_json FROM public.facts WHERE "+qbase+" AND record_json#>>'{payload,kind}'='CHECKPOINT' ORDER BY (record_json#>>'{payload,body,event,revision}')::int DESC LIMIT 2",qp)).rows;
  if(!rows.length)return null;const newest=decoded(rows[0]);need(newest.kind==='CHECKPOINT'&&newest.revision===newest.checkpoint.revision);validCheckpoint(newest.checkpoint,scope,approval,until,config.continuous_reference===true);
  if(rows.length===2){const old=decoded(rows[1]);need(old.kind==='CHECKPOINT'&&old.revision===newest.revision-1);validCheckpoint(old.checkpoint,scope,approval,until,config.continuous_reference===true);}
  return newest.checkpoint;
 }
 const validCycleSelection=(s:ModelSelection|undefined)=>!!s&&s.semantics==='BOUNDED_SINGLE_FACILITY_MODELED_OPERATION_NOT_PRESCRIPTION'&&s.test_only===true&&s.production_hold===true&&s.physical_execution===false&&s.action_authority===false&&
  [s.facility_ref,s.support_ref,s.efficiency_approval_ref,s.device_binding_ref,s.resource_source_ref].every(id)&&[s.support_sha256,s.device_binding_sha256,s.source_science_sha256].every(h=>typeof h==='string'&&/^(sha256:)?[a-f0-9]{64}$/.test(h))&&
  [s.net_upper_bound_mm,s.gross_upper_bound_mm,s.plan_daily_limit_mm,s.selected_gross_depth_mm].every(n=>Number.isFinite(n)&&n>0)&&s.selected_gross_depth_mm<=Math.min(s.gross_upper_bound_mm,s.plan_daily_limit_mm);
 // Verify exact original modeled time/quantity. The virtual end is neither
 // a wall-clock completion nor authority to use a stale evidence window.
 const validCombinedModelTiming=(r:AutonomousVirtualIrrigationReceiptV1)=>{
  const m=r.simulation,t=m.virtual_execution_time,w=m.approved_window,depth=m.approved_depth_mm,area=m.virtual_coverage.area_m2,flow=m.declared_test_binding.flow_lpm;
  const duration=depth*area/flow*60;
  return m.depth_basis==='GROSS_APPLIED'&&[depth,area,flow,duration].every(x=>Number.isFinite(x)&&x>0)&&m.simulated_duration_sec===duration&&m.gross_target_l===depth*area&&
   Math.abs(m.simulated_calculated_volume_l-m.gross_target_l)<=Math.max(1e-9,m.gross_target_l*1e-12)&&Number.isSafeInteger(t.start_ts)&&Number.isSafeInteger(t.end_ts)&&Number.isSafeInteger(w.start_ts)&&Number.isSafeInteger(w.end_ts)&&
   w.start_ts<=t.start_ts&&t.end_ts-t.start_ts===Math.ceil(duration*1000)&&t.end_ts<=w.end_ts&&w.end_ts<=until;
 };
 const sameCycleReservation=(c:AutonomousVirtualReservationV1|undefined,r:AutonomousVirtualIrrigationReceiptV1)=>digest(c?.cycle_proof??null)===digest(r.cycle_proof??null)&&digest(c?.sowing_transition_proof??null)===digest(r.sowing_transition_proof??null)&&digest(c?.generic_sowing_effect_proof??null)===digest(r.generic_sowing_effect_proof??null)&&digest(c?.model_selection??null)===digest(r.cycle_proof?r.model_selection??null:null);
 // Read the actual independently retained D26 seedbed effect from the
 // same journal and exact scope. A caller's receipt ID or a virtual date
 // cannot prove the sowing effect, nor can it grant irrigation authority.
 async function verifiedCombinedSowing(c:PoolClient,proof:AutonomousSowingTransitionProofV1|undefined,cycle:AutonomousClosedHourCycleProofV1|undefined,currentOnly=false){
  if(season===undefined||!validAutonomousSowingTransitionProofV1(proof,cycle))return false;
  const w=await workOperations(c),sown=w.receipts.filter(r=>r.prepared.kind==='SOWING'),h=await calendarHistory(c);
  if(w.pending.length||sown.length!==1||!validAutonomousSowingTransitionProofV1(proof,cycle,sown[0].receipt_id,sown[0].simulated_observed_at_ms)||!h)return false;
  const admit=h.admissions.filter(a=>a.kind==='SOWING_RECEIPT'&&a.sowing_receipt_id===sown[0].receipt_id);
  if(admit.length!==1||admit[0].wall_observed_at_ms!==sown[0].simulated_observed_at_ms||!h.admissions.some(a=>a.kind==='OBSERVATION'&&a.source_event_ref===cycle!.source_event_ref&&a.modeled_day>admit[0].modeled_day&&a.wall_observed_at_ms>=proof.sowing_effect_retained_at_ms))return false;
  if(currentOnly){
   const t=await latestScenarioThermal(c);
   if(!t||t.modeled_sowing_receipt.receipt_id!==sown[0].receipt_id||t.calendar.logical_as_of.slice(0,10)!==h.admissions.at(-1)?.modeled_day||!t.stage.resolved_biological_stage||t.stage.resolved_biological_stage==='R6_OR_LATER_MODEL_ESTIMATE')return false;
  }
  const rows=(await c.query('SELECT source,record_json,occurred_at FROM public.facts WHERE fact_id=$1 LIMIT 2',[proof.sowing_effect_ref])).rows,r=rows[0],e=r?.record_json?.payload;
  if(rows.length!==1||r.source!=='test-only/independent-seedbed-effect/v1'||r.record_json?.type!=='simulated_seedbed_work_effect_v1'||!e)return false;
  const {source_sha256,...body}=e,occurred=r.occurred_at instanceof Date?r.occurred_at.getTime():Date.parse(r.occurred_at);
  return source_sha256===proof.sowing_effect_sha256&&source_sha256===digest(body)&&e.source_ref===proof.sowing_effect_ref&&keys.every(k=>e.scope?.[k]===scope[k])&&e.approval_ref===approval&&e.receipt_id===sown[0].receipt_id&&e.receipt_sha256===digest(sown[0])&&e.work_kind==='SOWING'&&e.field_transition==='NOT_SOWN_TO_SIMULATED_SOWING_OBSERVED'&&
   e.normalized_receipt_ref===admit[0].source_event_ref&&Date.parse(e.actual_retained_at)===proof.sowing_effect_retained_at_ms&&occurred===proof.sowing_effect_retained_at_ms&&e.test_only===true&&e.production_hold===true&&e.physical_execution===false&&e.action_authority===false&&e.formal_eligible===false&&e.source_lane==='SIMULATED_DEV_ONLY';
 }
 async function previousCapabilitySetActivity(c:PoolClient){
  if(capabilitySet===undefined)return false;
  return (await c.query("SELECT fact_id FROM public.facts WHERE source=$1 AND record_json->>'type'=$2 AND "+keys.slice(0,5).map((k,i)=>"record_json#>>'{payload,"+k+"}'=$"+(i+3)).join(' AND ')+" AND (record_json#>>'{payload,approval_ref}'<>$8 OR record_json#>>'{payload,program_fact_id}'<>$9) AND record_json#>>'{payload,kind}' IN ('CLAIM','RECEIPT','WORK_CLAIM','WORK_RECEIPT','HARVEST_MODEL_CLAIM','HARVEST_MODEL_EFFECT','HARVEST_OBSERVATION') LIMIT 1",[productModelSource,productModelType,...keys.slice(0,5).map(k=>scope[k]),approval,scope.program_fact_id])).rows.length!==0;
 }
 async function verifiedSpringBandNEffects(c:PoolClient,receipts:readonly ObservedSimulatedMeasureReceiptV1[],current:boolean,through=Infinity){
  if(band===undefined)return true;
  for(const r of receipts.filter(r=>r.prepared.kind==='BASE_FERTILIZATION')){
   const p=r.prepared,q=p.model_spring_band_n,run=r.model_spring_band_n_run;if(!q||!run)return false;
   const rows=(await c.query("SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE source='test-only/independent-modeled-spring-band-n-effect/v1' AND record_json#>>'{payload,receipt_id}'=$1 LIMIT 2",[r.receipt_id])).rows,z=rows[0],e=z?.record_json?.payload;
   if(rows.length!==1||z.record_json?.type!=='modeled_spring_band_n_effect_v1'||!e)return false;const {content_sha256,...body}=e,at=(v:any)=>new Date(v).getTime();
   if(content_sha256!==digest(body)||z.fact_id!=='model-spring-band-n-effect-'+content_sha256||!keys.every(k=>e.scope?.[k]===scope[k])||e.actor_id!==config.actor_id||e.consent_ref!==approval||e.model_work_approval_ref!==band||e.receipt_id!==r.receipt_id||e.receipt_sha256!==digest(r)||e.run_sha256!==run.content_sha256||e.device_id!==p.device_id||e.device_bound_at_ms!==p.device_bound_at_ms||e.product_lot_ref!==q.product_lot_ref||e.placement!=='SPRING_BANDED_MODEL'||!Number.isFinite(e.stock_before)||!Number.isFinite(e.stock_after)||e.stock_after<0||Math.abs(e.stock_before-e.stock_after-r.simulated_observed_quantity)>1e-7||!nonnegativeInt(e.observed_at_ms)||!nonnegativeInt(e.retained_at_ms)||e.observed_at_ms<r.simulated_observed_at_ms||e.retained_at_ms<e.observed_at_ms||e.retained_at_ms>through||current&&e.retained_at_ms>config.clock()||at(z.occurred_at)!==e.retained_at_ms||e.semantics!=='INDEPENDENT_MODELED_SPRING_BAND_N_STOCK_PLACEMENT_NOT_ACTUAL'||e.test_only!==true||e.production_hold!==true||e.physical_execution!==false||e.action_authority!==false)return false;
   const rw=(await c.query('SELECT occurred_at FROM public.facts WHERE fact_id=$1 LIMIT 2',[eventId({kind:'WORK_RECEIPT',receipt:r})])).rows;if(rw.length!==1||at(rw[0].occurred_at)>e.observed_at_ms)return false;
   const expected=[[e.stock_before_ref,'stock_quantity','kg',e.stock_before],[e.stock_after_ref,'stock_quantity','kg',e.stock_after],[e.placement_token_ref,'placement_receipt_token','sha256',digest(r)],[e.applied_quantity_ref,'modeled_applied_product_kg','kg',r.simulated_observed_quantity]] as const;
   const ids=[...expected.map(x=>x[0]),e.application_event_ref];if(!ids.every(id)||new Set(ids).size!==5)return false;const src=(await c.query('SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[ids])).rows;if(src.length!==5)return false;
   for(const [ref,metric,unit,value] of expected){const x=src.find(x=>x.fact_id===ref),j=x?.record_json,v=j?.payload,t=v?.ts_ms;if(!x||x.source!=='device_simulator_v1'||j.type!=='raw_telemetry_v1'||j.entity?.tenant_id!==scope.tenant_id||j.entity?.device_id!==e.device_id||!nonnegativeInt(t)||t<e.device_bound_at_ms||at(x.occurred_at)!==t||x.fact_id!=='raw_'+sha256([scope.tenant_id,e.device_id,metric,t].join('|'))||v.telemetry_id!==x.fact_id.slice(4)||v.source!==x.source||v.metric!==metric||v.unit!==unit||v.value!==value||v.source_lane!=='SIMULATED_DEV_ONLY'||v.is_simulated!==true||v.formal_eligible!==false||(ref===e.stock_before_ref?t>p.prepared_at_ms:t!==e.observed_at_ms))return false;}
   const obs=src.find(x=>x.fact_id===e.application_event_ref),j=obs?.record_json,v=j?.payload;if(!obs||obs.source!=='simulator'||j?.type!=='device_observation_v1'||!keys.slice(0,4).every(k=>j.entity?.[k]===scope[k])||j.entity?.device_id!==e.device_id||v?.source_fact_id!==e.applied_quantity_ref||v.metric!=='modeled_applied_product_kg'||v.unit!=='kg'||v.value!==r.simulated_observed_quantity||v.observed_at_ts_ms!==e.observed_at_ms||at(obs.occurred_at)!==e.observed_at_ms||obs.fact_id!=='obs_'+sha256([scope.tenant_id,scope.field_id,e.device_id,v.metric,e.observed_at_ms,e.applied_quantity_ref].join('|'))||v.source_lane!=='SIMULATED_DEV_ONLY'||v.dev_source!=='DEVICE_SIMULATOR_V1'||v.is_simulated!==true||v.formal_eligible!==false)return false;
   if(current){const binding=(await c.query('SELECT field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2 LIMIT 2',[scope.tenant_id,p.device_id])).rows;if(binding.length!==1||binding[0].field_id!==scope.field_id||Number(binding[0].bound_ts_ms)!==p.device_bound_at_ms||!grant())return false;}
  }return true;
 }
 async function verifiedJointPEffect(c:PoolClient,r:ObservedSimulatedMeasureReceiptV1,current:boolean,through=Infinity){
  const p=r.prepared,j=p.joint_side_band_p?.qualification;if(!j)return !r.joint_side_band_p;
  if(!r.joint_side_band_p||!r.model_sowing_run?.joint_side_band_p_run)return false;
  const rows=(await c.query("SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE source='test-only/independent-modeled-joint-side-band-p-effect/v1' AND record_json#>>'{payload,receipt_id}'=$1 LIMIT 2",[r.receipt_id])).rows,z=rows[0],e=z?.record_json?.payload;
  if(rows.length!==1||z.record_json?.type!=='modeled_joint_side_band_p_effect_v1'||!e)return false;const {content_sha256,...body}=e,at=(v:any)=>new Date(v).getTime();
  if(content_sha256!==digest(body)||z.fact_id!=='model-joint-side-band-p-effect-'+content_sha256||!keys.every(k=>e.scope?.[k]===scope[k])||e.actor_id!==config.actor_id||e.consent_ref!==approval||e.model_joint_side_band_p_approval_ref!==joint||e.receipt_id!==r.receipt_id||e.receipt_sha256!==digest(r)||e.run_sha256!==r.model_sowing_run.content_sha256||e.qualification_sha256!==j.content_sha256||e.p_device_id!==j.p_device_id||e.p_device_bound_at_ms!==j.p_device_bound_at_ms||e.p_product_lot_ref!==j.p_product_lot_ref||e.placement!=='SIDE_BANDED_MODEL'||!Number.isFinite(e.stock_before)||!Number.isFinite(e.stock_after)||e.stock_after<0||Math.abs(e.stock_before-e.stock_after-r.joint_side_band_p.quantity)>1e-7||!nonnegativeInt(e.observed_at_ms)||!nonnegativeInt(e.retained_at_ms)||e.observed_at_ms<r.simulated_observed_at_ms||e.retained_at_ms<e.observed_at_ms||e.retained_at_ms>through||current&&e.retained_at_ms>config.clock()||at(z.occurred_at)!==e.retained_at_ms||e.semantics!=='INDEPENDENT_MODELED_JOINT_SIDE_BAND_P_STOCK_PLACEMENT_NOT_ACTUAL'||e.test_only!==true||e.production_hold!==true||e.physical_execution!==false||e.action_authority!==false)return false;
  const rw=(await c.query('SELECT occurred_at FROM public.facts WHERE fact_id=$1 LIMIT 2',[eventId({kind:'WORK_RECEIPT',receipt:r})])).rows;if(rw.length!==1||at(rw[0].occurred_at)>e.observed_at_ms)return false;
  const expected=[[e.stock_before_ref,'stock_quantity','kg',e.stock_before],[e.stock_after_ref,'stock_quantity','kg',e.stock_after],[e.placement_token_ref,'placement_receipt_token','sha256',digest(r)],[e.applied_quantity_ref,'modeled_applied_product_kg','kg',r.joint_side_band_p.quantity]] as const;
  const ids=[...expected.map(x=>x[0]),e.application_event_ref];if(!ids.every(id)||new Set(ids).size!==5)return false;const src=(await c.query('SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[ids])).rows;if(src.length!==5)return false;
  for(const [ref,metric,unit,value] of expected){const x=src.find(x=>x.fact_id===ref),n=x?.record_json,v=n?.payload,t=v?.ts_ms;if(!x||x.source!=='device_simulator_v1'||n.type!=='raw_telemetry_v1'||n.entity?.tenant_id!==scope.tenant_id||n.entity?.device_id!==e.p_device_id||!nonnegativeInt(t)||t<e.p_device_bound_at_ms||at(x.occurred_at)!==t||x.fact_id!=='raw_'+sha256([scope.tenant_id,e.p_device_id,metric,t].join('|'))||v.telemetry_id!==x.fact_id.slice(4)||v.source!==x.source||v.metric!==metric||v.unit!==unit||v.value!==value||v.source_lane!=='SIMULATED_DEV_ONLY'||v.is_simulated!==true||v.formal_eligible!==false||(ref===e.stock_before_ref?t>p.prepared_at_ms:t!==e.observed_at_ms))return false;}
  const obs=src.find(x=>x.fact_id===e.application_event_ref),n=obs?.record_json,v=n?.payload;if(!obs||obs.source!=='simulator'||n?.type!=='device_observation_v1'||!keys.slice(0,4).every(k=>n.entity?.[k]===scope[k])||n.entity?.device_id!==e.p_device_id||v?.source_fact_id!==e.applied_quantity_ref||v.metric!=='modeled_applied_product_kg'||v.unit!=='kg'||v.value!==r.joint_side_band_p.quantity||v.observed_at_ts_ms!==e.observed_at_ms||at(obs.occurred_at)!==e.observed_at_ms||obs.fact_id!=='obs_'+sha256([scope.tenant_id,scope.field_id,e.p_device_id,v.metric,e.observed_at_ms,e.applied_quantity_ref].join('|'))||v.source_lane!=='SIMULATED_DEV_ONLY'||v.dev_source!=='DEVICE_SIMULATOR_V1'||v.is_simulated!==true||v.formal_eligible!==false)return false;
  if(current){const bs=(await c.query('SELECT field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2 LIMIT 2',[scope.tenant_id,j.p_device_id])).rows;if(bs.length!==1||bs[0].field_id!==scope.field_id||Number(bs[0].bound_ts_ms)!==j.p_device_bound_at_ms||!grant())return false;}
  return true;
 }
 async function verifiedSowingSettlement(c:PoolClient,r:ObservedSimulatedMeasureReceiptV1,ref:AutonomousSowingTransitionProofV1|undefined,current:boolean,through=Infinity){
  const rows=(await c.query("SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE source='test-only/independent-modeled-sowing-effect/v1' AND record_json#>>'{payload,receipt_id}'=$1 LIMIT 2",[r.receipt_id])).rows,row=rows[0],e=row?.record_json?.payload as GenericModeledSowingEffectEvidenceV1|undefined;
  if(rows.length!==1||!e||ref&&row.fact_id!==ref.sowing_effect_ref||row.fact_id!==genericModeledSowingEffectFactIdV1(e)||row.record_json?.type!=='modeled_sowing_effect_proof_v1')return null;
  const {content_sha256,...body}=e,p=r.prepared,at=(x:any)=>new Date(x).getTime();
  if(ref&&content_sha256!==ref.sowing_effect_sha256||content_sha256!==digest(body)||!keys.every(k=>e.scope?.[k]===scope[k])||e.actor_id!==config.actor_id||e.consent_ref!==approval||e.model_sowing_approval_ref!==sowing||e.receipt_sha256!==digest(r)||e.device_id!==p.device_id||e.device_bound_at_ms!==p.device_bound_at_ms||e.receipt_id!==r.receipt_id||e.semantics!=='INDEPENDENT_MODELED_SEED_STOCK_AND_PLACEMENT_NOT_ACTUAL'||e.test_only!==true||e.production_hold!==true||e.physical_execution!==false||e.action_authority!==false||![e.stock_before,e.stock_after,e.observed_at_ms,e.retained_at_ms].every(nonnegativeInt)||e.stock_before-e.stock_after!==r.simulated_observed_quantity||e.observed_at_ms<r.simulated_observed_at_ms||e.retained_at_ms<e.observed_at_ms||ref&&e.retained_at_ms!==ref.sowing_effect_retained_at_ms||e.retained_at_ms>=through||current&&e.retained_at_ms>config.clock()||at(row.occurred_at)!==e.retained_at_ms)return null;
  const committed=(await c.query('SELECT occurred_at FROM public.facts WHERE fact_id=$1 LIMIT 2',[eventId({kind:'WORK_RECEIPT',receipt:r})])).rows;if(committed.length!==1||at(committed[0].occurred_at)>e.observed_at_ms)return null;
  const ids=[e.stock_before_ref,e.stock_after_ref,e.placement_token_ref,e.placed_count_ref,e.placement_event_ref];if(!ids.every(id)||new Set(ids).size!==ids.length)return null;
  const raw=(await c.query('SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[ids])).rows;
  if(raw.length!==5)return null;
  const expected=[[e.stock_before_ref,'stock_quantity','seed',e.stock_before],[e.stock_after_ref,'stock_quantity','seed',e.stock_after],[e.placement_token_ref,'placement_receipt_token','sha256',digest(r)],[e.placed_count_ref,'modeled_placed_seed_count','seed',r.simulated_observed_quantity]] as const;
  for(const [ref,metric,unit,value] of expected){const x=raw.find(x=>x.fact_id===ref),j=x?.record_json,v=j?.payload,t=v?.ts_ms;if(!x||x.source!=='device_simulator_v1'||j?.type!=='raw_telemetry_v1'||j.entity?.tenant_id!==scope.tenant_id||j.entity?.device_id!==e.device_id||!nonnegativeInt(t)||t<e.device_bound_at_ms||at(x.occurred_at)!==t||x.fact_id!=='raw_'+sha256([scope.tenant_id,e.device_id,metric,t].join('|'))||v.telemetry_id!==x.fact_id.slice(4)||v.source!==x.source||v.metric!==metric||v.unit!==unit||v.value!==value||v.source_lane!=='SIMULATED_DEV_ONLY'||v.is_simulated!==true||v.formal_eligible!==false||(ref===e.stock_before_ref?t>p.prepared_at_ms:t!==e.observed_at_ms))return null;}
  const x=raw.find(x=>x.fact_id===e.placement_event_ref),j=x?.record_json,v=j?.payload;if(!x||x.source!=='simulator'||j?.type!=='device_observation_v1'||!keys.slice(0,4).every(k=>j.entity?.[k]===scope[k])||j.entity?.device_id!==e.device_id||v.source_fact_id!==e.placed_count_ref||v.metric!=='modeled_placed_seed_count'||v.unit!=='seed'||v.value!==r.simulated_observed_quantity||v.observed_at_ts_ms!==e.observed_at_ms||at(x.occurred_at)!==e.observed_at_ms||x.fact_id!=='obs_'+sha256([scope.tenant_id,scope.field_id,e.device_id,v.metric,e.observed_at_ms,e.placed_count_ref].join('|'))||v.source_lane!=='SIMULATED_DEV_ONLY'||v.dev_source!=='DEVICE_SIMULATOR_V1'||v.is_simulated!==true||v.formal_eligible!==false)return null;
  if(current){const bind=(await c.query('SELECT field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2 LIMIT 2',[scope.tenant_id,e.device_id])).rows;if(bind.length!==1||bind[0].field_id!==scope.field_id||Number(bind[0].bound_ts_ms)!==e.device_bound_at_ms||!grant())return null;}
  return e;
 }
 async function verifiedPriorSeasonWaterEffects(c:PoolClient){
  const prior=await operations(c);if(prior.pending.length)return null;
  const verified:{receipt_id:string;receipt_sha256:string;effect_ack_at_ms:number}[]=[];
  for(const receipt of prior.receipts){
   const ack=await retainedGenericEffectThrough(c,receipt,config.clock());if(ack===null)return null;
   verified.push({receipt_id:receipt.receipt_id,receipt_sha256:digest(receipt),effect_ack_at_ms:ack});
  }
  return verified;
 }
 const priorOperationsHash=(work:readonly ObservedSimulatedMeasureReceiptV1[],waterEffects:NonNullable<Awaited<ReturnType<typeof verifiedPriorSeasonWaterEffects>>>)=>digest({scope,approval,work_receipts:work.map(x=>({receipt_id:x.receipt_id,receipt_sha256:digest(x)})),water_effects:waterEffects});
 async function verifiedHarvestPriorSowing(c:PoolClient,source_event_ref:string){
  if(capabilitySet===undefined)return true as const;
  const work=await workOperations(c),sows=work.receipts.filter(r=>r.prepared.kind==='SOWING'),r=sows[0],p=r?.prepared;
  if(work.pending.length||sows.length!==1||!p?.model_sowing_proof||!r.model_sowing_run||await previousCapabilitySetActivity(c)||!await verifiedSpringBandNEffects(c,work.receipts,true,p.model_sowing_proof.observed_at_ms))return false;
  const rows=(await c.query('SELECT occurred_at FROM public.facts WHERE fact_id=$1 LIMIT 2',[source_event_ref])).rows,t=new Date(rows[0]?.occurred_at).getTime();
  if(rows.length!==1||!nonnegativeInt(t)||!await verifiedSowingSettlement(c,r,undefined,true,t)||!await verifiedJointPEffect(c,r,true,t-1))return false;
  const effects=await verifiedPriorSeasonWaterEffects(c);
  return effects!==null&&grant()?{prior_operations_sha256:priorOperationsHash(work.receipts,effects)}:false;
 }
 async function verifiedGenericSowingEffect(c:PoolClient,ref:AutonomousSowingTransitionProofV1|undefined,cycle:AutonomousClosedHourCycleProofV1|undefined,current:boolean){
  if(capabilitySet===undefined||!validGenericSowingEffectRefV1(ref,cycle))return false;
  const work=await workOperations(c),sows=work.receipts.filter(r=>r.prepared.kind==='SOWING'),r=sows[0];if(work.pending.length||sows.length!==1||band!==undefined&&!await verifiedSpringBandNEffects(c,work.receipts,current,r?.prepared.model_sowing_proof?.observed_at_ms??-1)||r?.receipt_id!==ref.sowing_receipt_id||!r.model_sowing_run||!r.prepared.model_sowing_proof)return false;
  const e=await verifiedSowingSettlement(c,r,ref,current,Date.parse(cycle!.logical_time)),p=r.prepared,at=(x:any)=>new Date(x).getTime();if(!e)return false;
  // The new current source must actually follow placement; an arbitrary
  // later logical hour or the original sow observation is not a new fact.
  const obs=(await c.query('SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE fact_id=$1 LIMIT 2',[cycle!.source_event_ref])).rows,o=obs[0],j2=o?.record_json,z=j2?.payload,t=z?.observed_at_ts_ms,d=j2?.entity?.device_id;
  if(obs.length!==1||o.source!=='simulator'||j2?.type!=='device_observation_v1'||!keys.slice(0,4).every(k=>j2.entity?.[k]===scope[k])||!id(d)||d===e.device_id||!nonnegativeInt(t)||t<=e.retained_at_ms||t>Date.parse(cycle!.logical_time)||at(o.occurred_at)!==t||z.metric!=='soil_moisture'||z.unit!=='%VWC'||!Number.isFinite(z.value)||z.value<0||z.value>100||z.dev_source!=='DEVICE_SIMULATOR_V1'||z.is_simulated!==true||z.formal_eligible!==false||!id(z.source_fact_id))return false;
  const rr=(await c.query('SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE fact_id=$1 LIMIT 2',[z.source_fact_id])).rows,a=rr[0],j3=a?.record_json,v3=j3?.payload;
  if(rr.length!==1||a.source!=='device_simulator_v1'||j3?.type!=='raw_telemetry_v1'||j3.entity?.tenant_id!==scope.tenant_id||j3.entity?.device_id!==d||at(a.occurred_at)!==t||v3.ts_ms!==t||a.fact_id!=='raw_'+sha256([scope.tenant_id,d,'soil_moisture',t].join('|'))||v3.telemetry_id!==a.fact_id.slice(4)||o.fact_id!=='obs_'+sha256([scope.tenant_id,scope.field_id,d,'soil_moisture',t,a.fact_id].join('|'))||v3.metric!=='soil_moisture'||v3.unit!=='%VWC'||v3.value!==z.value||v3.source!==a.source||v3.source_lane!=='SIMULATED_DEV_ONLY'||v3.is_simulated!==true||v3.formal_eligible!==false)return false;
  if(!await verifiedJointPEffect(c,r,current,t-1))return false;
  if(current){const cp=await latestCheckpoint(c),water=cp?.plan_review?.lines.filter(l=>l.candidate_id==='IRRIGATION_REVIEW');if(water?.length!==1||!id(water[0].resource_ref)||water[0].resource_ref===p.resource_ref||water[0].resource_ref===p.joint_side_band_p?.qualification.p_resource_ref||cp?.source_event_ref!==cycle!.source_event_ref)return false;const waterBinding=(await c.query('SELECT field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2 LIMIT 2',[scope.tenant_id,d])).rows;if(waterBinding.length!==1||waterBinding[0].field_id!==scope.field_id||Number(waterBinding[0].bound_ts_ms)>t)return false;const b=(await c.query('SELECT field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2 LIMIT 2',[scope.tenant_id,e.device_id])).rows;if(b.length!==1||b[0].field_id!==scope.field_id||Number(b[0].bound_ts_ms)!==e.device_bound_at_ms||!grant()||await previousCapabilitySetActivity(c))return false;}
  return true;
 }
 async function retainedGenericEffectThrough(c:PoolClient,r:AutonomousVirtualIrrigationReceiptV1,deadline:number){
  const receiptFact=eventId({kind:'RECEIPT',receipt:r});
  const rows=(await c.query("SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE source='test-only/independent-source-effect/v1' AND record_json#>>'{payload,receipt_id}'=$1 LIMIT 3",[r.receipt_id])).rows;
  const a=rows.find(x=>x.record_json?.type==='simulated_environment_effect_claim_v1'),z=rows.find(x=>x.record_json?.type==='simulated_environment_effect_result_v1'),p=a?.record_json?.payload,q=z?.record_json?.payload;
  if(rows.length!==2||!p||!q||!keys.every(k=>p.scope?.[k]===scope[k]&&q.scope?.[k]===scope[k])||!id(p.scope?.zone_id)||p.scope.zone_id!==q.scope.zone_id||p.receipt_fact_id!==receiptFact||p.receipt_sha256!==semanticHashV1(r)||q.receipt_id!==r.receipt_id||p.synthetic_effect_semantics!=='SIMULATED_EFFECTIVE_WATER_STORAGE_NOT_REAL_FIELD_RESPONSE'||p.test_only!==true||p.production_hold!==true||p.physical_execution!==false||!Number.isFinite(p.before_vwc_percent)||!Number.isFinite(p.after_vwc_percent)||p.after_vwc_percent<p.before_vwc_percent||p.after_vwc_percent>100)return null;
  const {observation_receipt,...rest}=q;
  if(digest(rest)!==digest(p)||a.fact_id!=='test-effect-'+semanticHashV1({scope:p.scope,receipt:r.receipt_id}).slice(7,39)||z.fact_id!==a.fact_id+'-result'||!id(observation_receipt?.observation_fact_id)||!id(observation_receipt?.raw_fact_id)||!Number.isFinite(Date.parse(observation_receipt?.actual_commit_ack_at))||Date.parse(observation_receipt.actual_commit_ack_at)>Math.min(config.clock(),deadline))return null;
  const at=(v:any)=>v instanceof Date?v.getTime():Date.parse(v);
  if(!(at(a.occurred_at)<=at(z.occurred_at)&&at(z.occurred_at)<=deadline))return null;
  const facts=(await c.query('SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[[observation_receipt.observation_fact_id,observation_receipt.raw_fact_id]])).rows;
  const obs=facts.find(x=>x.fact_id===observation_receipt.observation_fact_id),raw=facts.find(x=>x.fact_id===observation_receipt.raw_fact_id),o=obs?.record_json,d=raw?.record_json;
  const t=d?.payload?.ts_ms,device=d?.entity?.device_id,telemetry_id=sha256([scope.tenant_id,device,'soil_moisture',t].join('|'));
  if(!Number.isSafeInteger(t)||t<r.simulation.approved_window.start_ts||t>Date.parse(observation_receipt.actual_commit_ack_at)||Date.parse(observation_receipt.observed_at)!==t||raw?.fact_id!=='raw_'+telemetry_id||d?.payload?.telemetry_id!==telemetry_id||obs?.fact_id!=='obs_'+sha256([scope.tenant_id,scope.field_id,device,'soil_moisture',t,raw.fact_id].join('|'))||at(raw.occurred_at)!==t||at(obs.occurred_at)!==t||o?.payload?.observed_at_ts_ms!==t)return null;
  return facts.length===2&&raw.source==='device_simulator_v1'&&d?.payload?.source===raw.source&&d?.payload?.metric==='soil_moisture'&&o?.payload?.metric==='soil_moisture'&&obs.source==='simulator'&&o?.type==='device_observation_v1'&&keys.slice(0,4).every(k=>o.entity?.[k]===scope[k])&&o.payload?.source_fact_id===raw.fact_id&&o.payload?.unit==='%VWC'&&o.payload?.value===p.after_vwc_percent&&o.payload?.dev_source==='DEVICE_SIMULATOR_V1'&&o.payload?.is_simulated===true&&o.payload?.formal_eligible===false&&d?.type==='raw_telemetry_v1'&&d.entity?.tenant_id===scope.tenant_id&&d.entity?.device_id===o.entity?.device_id&&d.payload?.value===p.after_vwc_percent&&d.payload?.unit==='%VWC'&&d.payload?.is_simulated===true&&d.payload?.formal_eligible===false&&d.payload?.source_lane==='SIMULATED_DEV_ONLY'?Date.parse(observation_receipt.actual_commit_ack_at):null;
 }
 async function verifyPriorGenericEffect(c:PoolClient,r:AutonomousVirtualIrrigationReceiptV1,next:AutonomousClosedHourCycleProofV1){return await retainedGenericEffectThrough(c,r,Date.parse(next.logical_time))!==null;}
 async function operations(c:PoolClient){
  const rows=(await c.query("SELECT fact_id,source,record_json FROM public.facts WHERE "+qbase+" AND record_json#>>'{payload,kind}' IN ('CLAIM','RECEIPT') ORDER BY occurred_at,fact_id LIMIT "+(2*limit+1),qp)).rows.map(decoded);
  need(rows.length<=2*limit,'PRODUCT_MODEL_OPERATION_LIMIT');
  const claims=rows.filter((e):e is Extract<ModelEvent,{kind:'CLAIM'}>=>e.kind==='CLAIM');
  const receipts=rows.filter((e):e is Extract<ModelEvent,{kind:'RECEIPT'}>=>e.kind==='RECEIPT').map(e=>e.receipt);
  const byId=new Map(claims.map(x=>[x.receipt_id,x]));
  need(byId.size===claims.length&&claims.length<=limit&&new Set(receipts.map(r=>r.receipt_id)).size===receipts.length,'PRODUCT_MODEL_DUPLICATE');
  for(const r of receipts){validateReceipt(r);const claim=byId.get(r.receipt_id);need(claim&&(!claim.reservation||claim.reservation.source_event_ref===r.source_event_ref&&Math.abs(claim.reservation.water_m3-r.cost.modeled_water_m3)<1e-7)&&sameCycleReservation(claim.reservation,r)&&sameGenericCost(claim.reservation,r)&&sameCombinedEvidence(claim.reservation,r),'PRODUCT_MODEL_CLAIM_MISMATCH');}
  if(limit>1||generic!==undefined)need(claims.every(r=>r.reservation&&id(r.reservation.source_event_ref)&&Number.isFinite(r.reservation.water_m3)&&r.reservation.water_m3>0)&&new Set(claims.map(r=>r.reservation!.source_event_ref)).size===claims.length,'PRODUCT_MODEL_RESERVATION_INVALID');
  if(generic!==undefined){
   for(let i=0;i<receipts.length;i++){const r=receipts[i],prior=receipts.slice(0,i),claim=byId.get(r.receipt_id)!.reservation;
    need(validGenericReservation(claim,prior)&&sameGenericCost(claim,r)&&validCycleSelection(r.model_selection)&&validAutonomousClosedHourCycleProofV1(r.cycle_proof,r.source_event_ref,r.simulation.approved_window.start_ts)&&Date.parse(r.cycle_proof!.logical_time)>=config.scenario_not_before_ms!&&nextGenericAutonomousClosedHourCycleV1(r.cycle_proof!,prior)&&genericModeledDailyDepthV1(r.cycle_proof!,prior)+r.model_selection!.selected_gross_depth_mm<=r.model_selection!.plan_daily_limit_mm+1e-7&&!r.sowing_transition_proof&&(capabilitySet===undefined?!r.generic_sowing_effect_proof:await verifiedGenericSowingEffect(c,r.generic_sowing_effect_proof,r.cycle_proof!,false))&&r.simulation.approved_depth_mm===r.model_selection!.selected_gross_depth_mm&&validCombinedModelTiming(r),'PRODUCT_GENERIC_MODELED_RECEIPT_INVALID');
   }
   need(claims.every(c=>validCycleSelection(c.reservation?.model_selection)&&!!c.reservation?.cycle_proof&&c.reservation?.generic_model_approval_ref===generic&&!!c.reservation?.generic_cost&&!c.reservation?.sowing_transition_proof&&(capabilitySet===undefined?!c.reservation?.generic_sowing_effect_proof:validGenericSowingEffectRefV1(c.reservation?.generic_sowing_effect_proof,c.reservation?.cycle_proof))&&(combination!==undefined?!!c.reservation?.combination_evidence&&!!c.reservation?.combined_irrigation_footprint:!c.reservation?.combination_evidence&&!c.reservation?.combined_irrigation_footprint)),'PRODUCT_GENERIC_MODELED_RESERVATION_INVALID');
  }else if(multi!==undefined||season!==undefined){
   for(let i=0;i<receipts.length;i++){const r=receipts[i];need(validCycleSelection(r.model_selection)&&validAutonomousClosedHourCycleProofV1(r.cycle_proof,r.source_event_ref,r.simulation.approved_window.start_ts)&&Date.parse(r.cycle_proof!.logical_time)>=config.scenario_not_before_ms!&&r.simulation.approved_window.end_ts<=until&&r.simulation.approved_depth_mm===r.model_selection!.selected_gross_depth_mm&&nextAutonomousClosedHourCycleV1(r.cycle_proof!,receipts.slice(0,i))&&receipts.slice(0,i+1).reduce((n,x)=>n+x.simulation.approved_depth_mm,0)<=r.model_selection!.plan_daily_limit_mm+1e-7&&(season===undefined?r.sowing_transition_proof===undefined:validCombinedModelTiming(r)&&await verifiedCombinedSowing(c,r.sowing_transition_proof,r.cycle_proof)),'PRODUCT_MULTI_CYCLE_RECEIPT_INVALID');}
   need(claims.every(c=>validCycleSelection(c.reservation?.model_selection)&&!!c.reservation?.cycle_proof&&(season===undefined?c.reservation?.sowing_transition_proof===undefined:!!c.reservation?.sowing_transition_proof)),'PRODUCT_MULTI_CYCLE_RESERVATION_INVALID');
  }else need(claims.every(c=>c.reservation?.cycle_proof===undefined&&c.reservation?.sowing_transition_proof===undefined&&c.reservation?.model_selection===undefined)&&receipts.every(r=>r.cycle_proof===undefined&&r.sowing_transition_proof===undefined),'PRODUCT_MULTI_CYCLE_ADMISSION_REQUIRED');
  const pending=claims.filter(c=>!receipts.some(r=>r.receipt_id===c.receipt_id));
  const used=receipts.reduce((n,r)=>n+r.cost.modeled_water_m3,0);
  need(used<=config.max_model_water_m3+1e-7&&pending.length<=1&&(generic===undefined||pending.every(c=>validGenericReservation(c.reservation,receipts))),'PRODUCT_MODEL_BUDGET_CONFLICT');
  return {claims,receipts,pending,used};
 }
 const validateWork=(p:PreparedSimulatedMeasureV1)=>{
  const jp=p.joint_side_band_p,pl=workLimits.find(w=>w.candidate_id==='P_BASE_REFERENCE');
  need(p.candidate_id!=='P_BASE_REFERENCE'&&(jp===undefined||joint!==undefined&&p.kind==='SOWING'&&jp.qualification.model_joint_side_band_p_approval_ref===joint&&!!pl&&jp.qualification.p_quantity<=pl.max_quantity&&jp.modeled_cost<=pl.max_cost&&jp.currency===pl.currency),'PRODUCT_JOINT_P_WORK_INTEGRITY');
  const bound=workLimits.find(w=>w.candidate_id===p.candidate_id);
  need(sowing===undefined||p.kind!=='SOWING'?p.model_sowing_proof===undefined:!!p.model_sowing_proof&&validModeledSowingSourceProofV1(p.model_sowing_proof,p,p.prepared_at_ms,sowing),'PRODUCT_GENERIC_SOWING_SOURCE_PROOF_REQUIRED');
  need(band!==undefined&&p.kind==='BASE_FERTILIZATION'?validModeledSpringBandNQualificationV1(p.model_spring_band_n,scope,scope.program_fact_id,p.prepared_at_ms)&&p.model_spring_band_n.model_work_approval_ref===band:p.model_spring_band_n===undefined,'PRODUCT_MODELED_SPRING_BAND_N_SOURCE_REQUIRED');
  need(top!==undefined&&p.kind==='TOP_DRESSING_SIMULATION'?validModeledNTopQualificationV1(p.engineering_qualification)&&p.engineering_qualification!.model_work_approval_ref===top:!p.engineering_qualification?.model_qualification,'PRODUCT_N_TOP_MODELED_QUALIFICATION_REQUIRED');
  need(validatePreparedSimulatedMeasureIntegrityV1(p)&&!!bound&&scopeMatch(p.scope,scope)&&p.program_fact_id===scope.program_fact_id&&p.approval_ref===approval&&p.kind===bound.kind&&p.quantity_unit===bound.quantity_unit&&p.quantity<=bound.max_quantity&&p.engineering_qualification?.source_ref===bound.engineering_source_ref&&p.currency===bound.currency&&p.modeled_cost<=bound.max_cost&&p.valid_until_ms<=until,'PRODUCT_WORK_PREPARED_INTEGRITY');
 };
 async function workOperations(c:PoolClient){
  const rows=(await c.query("SELECT fact_id,source,record_json FROM public.facts WHERE "+qbase+" AND record_json#>>'{payload,kind}' IN ('WORK_CLAIM','WORK_RECEIPT') ORDER BY occurred_at,fact_id LIMIT "+(workLimits.length*2+1),qp)).rows.map(decoded);
  need(rows.length<=workLimits.length*2,'PRODUCT_WORK_LIMIT');
  const claims=rows.filter((x):x is Extract<ModelEvent,{kind:'WORK_CLAIM'}>=>x.kind==='WORK_CLAIM').map(x=>x.prepared);
  const receipts=rows.filter((x):x is Extract<ModelEvent,{kind:'WORK_RECEIPT'}>=>x.kind==='WORK_RECEIPT').map(x=>x.receipt);
  need(new Set(claims.map(x=>x.candidate_id)).size===claims.length&&new Set(receipts.map(x=>x.receipt_id)).size===receipts.length,'PRODUCT_WORK_DUPLICATE');
  for(const p of claims){validateWork(p);if(p.model_sowing_proof)need(await retainedModeledSowingProofV1(c,p.model_sowing_proof),'PRODUCT_GENERIC_SOWING_SOURCE_INTEGRITY');if(p.model_spring_band_n)need(await retainedModeledSpringBandNProofV1(c,p.model_spring_band_n),'PRODUCT_MODELED_SPRING_BAND_N_SOURCE_INTEGRITY');}
  for(const r of receipts){validateWork(r.prepared);need(validateObservedSimulatedMeasureReceiptIntegrityV1(r)&&claims.some(x=>x.receipt_id===r.receipt_id&&digest(x)===digest(r.prepared)),'PRODUCT_WORK_RECEIPT_INTEGRITY');if(r.prepared.model_sowing_proof)need(r.model_sowing_run&&await retainedModeledSowingProofV1(c,r.model_sowing_run),'PRODUCT_GENERIC_SOWING_RUN_INTEGRITY');if(r.prepared.joint_side_band_p)need(r.model_sowing_run&&await retainedJointPRunPlacementV1(c,r.model_sowing_run)&&await retainedJointReceiptPairsV1(c,r),'PRODUCT_JOINT_P_PLACEMENT_RUN_INTEGRITY');if(r.prepared.model_spring_band_n)need(r.model_spring_band_n_run&&await retainedModeledSpringBandNProofV1(c,r.model_spring_band_n_run),'PRODUCT_MODELED_SPRING_BAND_N_RUN_INTEGRITY');}
  const pending=claims.filter(p=>!receipts.some(r=>r.receipt_id===p.receipt_id));need(pending.length<=1,'PRODUCT_WORK_PENDING_CONFLICT');
  return {claims,receipts,pending};
 }
 const validHarvest=(r:SimulatedHarvestObservationV1)=>validateSimulatedHarvestObservationIntegrityV1(r)&&scopeMatch(r.scope,scope)&&r.program_fact_id===scope.program_fact_id&&r.crop_code===config.harvest_crop_code&&r.simulated_observed_at_ms<=until;
 async function harvestObservations(c:PoolClient){
  const rows=(await c.query("SELECT fact_id,source,record_json FROM public.facts WHERE "+qbase+" AND record_json#>>'{payload,kind}'='HARVEST_OBSERVATION' ORDER BY occurred_at,fact_id LIMIT "+(harvestLimit+1),qp)).rows.map(decoded);
  need(rows.length<=harvestLimit,'PRODUCT_HARVEST_OBSERVATION_LIMIT');
  const results=rows.map(e=>{need(e.kind==='HARVEST_OBSERVATION'&&validHarvest(e.receipt),'PRODUCT_HARVEST_OBSERVATION_INTEGRITY');return e.receipt;});
  need(new Set(results.map(r=>r.receipt_id)).size===results.length,'PRODUCT_HARVEST_DUPLICATE');return results;
 }
 const modelFlags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false} as const;
 const modelSafe=(v:object)=>Object.entries(modelFlags).every(([k,x])=>(v as Record<string,unknown>)[k]===x);
 const hash=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
 const nonnegativeInt=(v:unknown):v is number=>Number.isSafeInteger(v)&&Number(v)>=0;
 const signed=(v:{content_sha256:string})=>{const {content_sha256,...body}=v;return hash(content_sha256)&&digest(body)===content_sha256;};
 function validHarvestWindow(w:HarvestModelWindow){
  try{const {result_sha256,...body}=w;return hash(result_sha256)&&digest(body)===result_sha256&&modelSafe(w)&&scopeMatch(w.scope,scope)&&w.program_fact_id===scope.program_fact_id&&w.status==='TEST_ONLY_CONDITIONAL_HARVEST_WINDOW'&&w.qualification==='TEST_ONLY_BOUNDED_TECHNICAL_OPERATION_MODEL'&&w.scientific_qualification==='NOT_ESTABLISHED'&&w.harvest_schedule_established===false&&w.modeled_harvest_mass_kg===null&&w.actual_harvest_mass_kg===null&&w.modeled_harvest_effect_established===false&&w.crop_code===config.harvest_crop_code&&w.region==='CA-MB'&&w.product_type==='GRAIN_MAIZE'&&nonnegativeInt(w.wall_as_of_ms)&&nonnegativeInt(w.valid_until_ms)&&w.valid_until_ms>w.wall_as_of_ms&&Number.isFinite(w.moisture_upper_bound_pct)&&w.moisture_upper_bound_pct>=0&&w.moisture_upper_bound_pct<30&&[w.equipment_device_id,w.transport_device_id,w.wet_receiving_device_id,w.dryer_device_id,w.dry_storage_device_id].every(id)&&[w.wet_route_capacity_kg,w.transport_capacity_kg,w.wet_receiving_capacity_kg,w.dryer_capacity_kg,w.dry_storage_capacity_kg].every(x=>Number.isFinite(x)&&x>0);}
  catch{return false;}
 }
 function validHarvestState(s:SimulatedHarvestDeviceStateV1,w:HarvestModelWindow,now:number){
  try{return signed(s)&&modelSafe(s)&&scopeMatch(s.scope,scope)&&s.program_fact_id===scope.program_fact_id&&s.world_ref===config.generic_harvest_world_ref&&hash(s.world_initial_source_sha256)&&s.device_id===w.equipment_device_id&&s.transport_id===w.transport_device_id&&s.wet_receiving_id===w.wet_receiving_device_id&&s.dryer_id===w.dryer_device_id&&s.dry_storage_id===w.dry_storage_device_id&&s.semantics==='INDEPENDENT_VIRTUAL_RECOVERABLE_STANDING_GRAIN_STOCK_NOT_YIELD_FORECAST'&&nonnegativeInt(s.revision)&&nonnegativeInt(s.observed_at_ms)&&nonnegativeInt(s.valid_until_ms)&&s.observed_at_ms<=now&&now<s.valid_until_ms&&s.combine_ready===true&&Number.isFinite(s.combine_throughput_kg_per_hour)&&s.combine_throughput_kg_per_hour>0&&[s.simulated_grain_moisture_pct,s.simulated_moisture_uncertainty_pct].every(x=>Number.isFinite(x)&&x>=0&&x<=100)&&s.simulated_grain_moisture_pct+s.simulated_moisture_uncertainty_pct<=w.moisture_upper_bound_pct&&[s.recoverable_standing_wet_kg,s.transport_free_kg,s.transport_loaded_kg,s.wet_receiving_unreserved_kg,s.dryer_unreserved_kg,s.dry_storage_unreserved_kg,s.downstream_reserved_kg].every(nonnegativeInt)&&s.transport_free_kg<=w.transport_capacity_kg&&s.wet_receiving_unreserved_kg<=w.wet_receiving_capacity_kg&&s.dryer_unreserved_kg<=w.dryer_capacity_kg&&s.dry_storage_unreserved_kg<=w.dry_storage_capacity_kg;}
  catch{return false;}
 }
 const harvestClaimRef=(world:string,revision:number)=>'harvest-model-'+digest([keys.map(k=>scope[k]),approval,world,revision]);
 function validHarvestModelClaim(m:HarvestModelClaimRecord){
  const c=m.claim,w=m.window,s=m.before_state,q=m.qualification;
  return !!harvest&&(combination===undefined?m.combination_evidence===undefined:!!m.combination_evidence&&id(m.combination_evidence.fact_id)&&hash(m.combination_evidence.content_sha256))&&m.work_approval_ref===harvest&&m.observation_approval_ref===config.generic_harvest_observation_approval_ref&&signed(c)&&modelSafe(c)&&scopeMatch(c.scope,scope)&&c.program_fact_id===scope.program_fact_id&&c.approval_ref===approval&&c.claim_ref===harvestClaimRef(c.world_ref,s.revision)&&c.world_ref===s.world_ref&&c.device_id===s.device_id&&c.window_sha256===w.result_sha256&&c.before_state_sha256===s.content_sha256&&nonnegativeInt(c.max_transfer_kg)&&c.max_transfer_kg>0&&c.max_transfer_kg<=config.generic_harvest_max_total_kg!&&nonnegativeInt(c.started_at_ms)&&nonnegativeInt(c.latest_finish_ms)&&c.started_at_ms>=config.scenario_not_before_ms!&&c.started_at_ms>=w.wall_as_of_ms&&c.latest_finish_ms>c.started_at_ms&&c.latest_finish_ms<=Math.min(until,w.valid_until_ms,s.valid_until_ms)&&validHarvestWindow(w)&&validHarvestState(s,w,c.started_at_ms)&&
   validModeledHarvestQualificationV1(q)&&validEngineeringWorkQualificationV1(q,scope,scope.program_fact_id,c.started_at_ms)&&q.model_work_approval_ref===harvest&&q.source_event_ref===m.source_event_ref&&q.harvest_world_ref===c.world_ref&&q.harvest_window_sha256===w.result_sha256&&q.harvest_state_sha256===s.content_sha256&&q.evidence_sha256===w.result_sha256&&c.max_transfer_kg<=Math.min(q.quantity,s.recoverable_standing_wet_kg,s.transport_free_kg,s.wet_receiving_unreserved_kg,s.dryer_unreserved_kg,s.dry_storage_unreserved_kg,w.wet_route_capacity_kg,s.combine_throughput_kg_per_hour*(c.latest_finish_ms-c.started_at_ms)/3600000)&&c.latest_finish_ms<=Math.min(q.valid_until_ms,q.window.end_ms)&&nonnegativeInt(m.checkpoint_revision)&&m.checkpoint_revision>0&&id(m.source_event_ref)&&hash(m.plan_semantic_sha256)&&hash(m.source_science_sha256)&&id(m.resource_source_ref);
 }
 async function harvestModelOperations(c:PoolClient){
  const rows=(await c.query("SELECT fact_id,source,record_json FROM public.facts WHERE "+qbase+" AND record_json#>>'{payload,kind}' IN ('HARVEST_MODEL_CLAIM','HARVEST_MODEL_EFFECT') ORDER BY occurred_at,fact_id LIMIT "+((config.generic_harvest_max_operations??0)*2+1),qp)).rows.map(decoded);
  need(rows.length<=(config.generic_harvest_max_operations??0)*2,'PRODUCT_GENERIC_HARVEST_LIMIT');
  const models=rows.filter((e):e is Extract<ModelEvent,{kind:'HARVEST_MODEL_CLAIM'}>=>e.kind==='HARVEST_MODEL_CLAIM').map(e=>e.model).sort((a,b)=>a.before_state.revision-b.before_state.revision);
  const effects=rows.filter((e):e is Extract<ModelEvent,{kind:'HARVEST_MODEL_EFFECT'}>=>e.kind==='HARVEST_MODEL_EFFECT').sort((a,b)=>a.effect.before_state.revision-b.effect.before_state.revision);
  need(new Set(models.map(m=>m.claim.claim_ref)).size===models.length&&new Set(models.map(m=>m.source_event_ref)).size===models.length&&new Set(effects.map(e=>e.effect.claim_ref)).size===effects.length,'PRODUCT_GENERIC_HARVEST_DUPLICATE');
  const observed=(await c.query("SELECT fact_id,source,record_json FROM public.facts WHERE "+qbase+" AND record_json#>>'{payload,kind}'='HARVEST_OBSERVATION' ORDER BY occurred_at,fact_id LIMIT "+(harvestLimit+1),qp)).rows.map(decoded);
  need(observed.length<=harvestLimit,'PRODUCT_HARVEST_OBSERVATION_LIMIT');
  const observations=observed.filter((e):e is Extract<ModelEvent,{kind:'HARVEST_OBSERVATION'}>=>e.kind==='HARVEST_OBSERVATION');
  let used=0;const pending:HarvestModelClaimRecord[]=[];
  for(const [i,m] of models.entries()){
   const cpRows=(await c.query("SELECT fact_id,source,record_json FROM public.facts WHERE "+qbase+" AND record_json#>>'{payload,kind}'='CHECKPOINT' AND record_json#>>'{payload,body,event,revision}'=$11 LIMIT 2",[...qp,String(m.checkpoint_revision)])).rows.map(decoded);
   const cp=cpRows[0]?.kind==='CHECKPOINT'?cpRows[0].checkpoint:null,l=cp?.plan_review?.lines.filter(x=>x.candidate_id==='TEST_ONLY_HARVEST_WORK');
   need(cpRows.length===1&&cp?.source_event_ref===m.source_event_ref&&cp.plan_review?.semantic_sha256===m.plan_semantic_sha256&&cp.plan_review?.source_science_sha256===m.source_science_sha256&&cp.plan_review?.resource_source_ref===m.resource_source_ref&&l?.length===1&&l[0].status==='CONDITIONAL_SCHEDULE_REFERENCE'&&digest(l[0].engineering_qualification)===digest(m.qualification)&&l[0].proposed_window&&m.claim.started_at_ms>=l[0].proposed_window.start_ms&&m.claim.latest_finish_ms<=l[0].proposed_window.end_ms,'PRODUCT_GENERIC_HARVEST_PLAN_LINEAGE');
   need(validHarvestModelClaim(m)&&(!i?m.before_state.revision===0:!!models[i-1]&&effects.some(e=>e.effect.claim_ref===models[i-1].claim.claim_ref&&digest(e.effect.after_state)===digest(m.before_state))&&observations.some(e=>e.model_claim_ref===models[i-1].claim.claim_ref))&&used+m.claim.max_transfer_kg<=config.generic_harvest_max_total_kg!,'PRODUCT_GENERIC_HARVEST_WORLD_CAS');
   const e=effects.find(e=>e.effect.claim_ref===m.claim.claim_ref),o=observations.filter(e=>e.model_claim_ref===m.claim.claim_ref);
   need(o.length<=1,'PRODUCT_GENERIC_HARVEST_OBSERVATION_DUPLICATE');
   if(e){
    const p=prepareSimulatedHarvestDeviceEffectV1({state:m.before_state,claim:m.claim,window:m.window,run:e.run},{grantCurrent:()=>true,windowCurrent:()=>true,claimCurrent:()=>true,stateCurrent:()=>true,runCurrent:()=>true,readCommittedEffect:()=>null});
    need(p.status==='SIMULATED_HARVEST_EFFECT_PREPARED'&&digest(p.effect)===digest(e.effect)&&validateSimulatedHarvestDeviceEffectV1(e.effect),'PRODUCT_GENERIC_HARVEST_EFFECT_INTEGRITY');
    used+=e.effect.simulated_grain_mass_kg;
    if(o.length)need(harvestObservationMatches(e.effect,o[0].receipt)&&o[0].effect_sha256===e.effect.content_sha256,'PRODUCT_GENERIC_HARVEST_OBSERVATION_INTEGRITY');
   }else need(!o.length,'PRODUCT_GENERIC_HARVEST_EFFECT_REQUIRED');
   if(!o.length)pending.push(m);
  }
  need(effects.every(e=>models.some(m=>m.claim.claim_ref===e.effect.claim_ref))&&observations.every(o=>!!o.model_claim_ref&&models.some(m=>m.claim.claim_ref===o.model_claim_ref))&&pending.length<=1&&used<=config.generic_harvest_max_total_kg!,'PRODUCT_GENERIC_HARVEST_PENDING');
  return {models,effects,observations,pending,used};
 }
 function harvestObservationMatches(e:SimulatedHarvestDeviceEffectV1,r:SimulatedHarvestObservationV1){
  return validHarvest(r)&&r.device_id===e.device_id&&r.batch_ref===e.batch_ref&&r.simulated_observed_at_ms===e.observed_at_ms&&r.simulated_grain_mass_kg===e.simulated_grain_mass_kg&&r.simulated_moisture_pct===e.simulated_grain_moisture_pct&&r.modeled_revenue===null&&r.price_status==='PRICE_UNKNOWN';
 }
 // Read a retained independent Asset/provider partition under the EXISTING
 // field lock. Both identities remain independently current, and shared or
 // unknown resources are never guessed disjoint. This adds no work grant.
 async function currentCapabilityPartition(c:PoolClient,ref:CapabilityPartitionRefV1|undefined,cp:Checkpoint|null,o:Awaited<ReturnType<typeof operations>>,h:Awaited<ReturnType<typeof harvestModelOperations>>){
  if(combination===undefined)return ref===undefined?null:false;
  if(!ref||!id(ref.fact_id)||!hash(ref.content_sha256)||!cp||!cp.plan_review||!id(cp.source_event_ref)||cp.state==='STOPPED')return false;
  const rows=(await c.query('SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE fact_id=$1 LIMIT 2',[ref.fact_id])).rows,row=rows[0],p=row?.record_json?.payload as GenericCapabilityResourcePartitionV1|undefined;
  if(rows.length!==1||row.source!=='test-only/independent-capability-resource-partition/v1'||row.record_json?.type!=='simulated_capability_resource_partition_v1'||!p)return false;
  const {content_sha256,...body}=p,now=config.clock(),i=p.irrigation,g=p.harvest,plan=cp.plan_review;
  if(content_sha256!==digest(body)||content_sha256!==ref.content_sha256||row.fact_id!==genericCapabilityPartitionFactIdV1(p)||new Date(row.occurred_at).getTime()!==p.observed_at_ms||
   !keys.every(k=>p.scope?.[k]===scope[k])||p.actor_id!==config.actor_id||p.consent_ref!==approval||p.combination_approval_ref!==combination||p.checkpoint_revision!==cp.revision||
   p.source_event_ref!==cp.source_event_ref||p.plan_semantic_sha256!==plan.semantic_sha256||p.source_science_sha256!==plan.source_science_sha256||p.resource_source_ref!==plan.resource_source_ref||
   plan.resource_status!=='SIMULATED_RESOURCE_REFERENCE_CURRENT'||p.semantics!=='INDEPENDENT_CURRENT_CAPABILITY_RESOURCE_PARTITION_TEST_ONLY'||p.test_only!==true||p.production_hold!==true||p.physical_execution!==false||p.action_authority!==false||
   !nonnegativeInt(p.source_observed_at_ms)||!nonnegativeInt(p.observed_at_ms)||!nonnegativeInt(p.valid_until_ms)||p.source_observed_at_ms>p.observed_at_ms||p.observed_at_ms>now||p.valid_until_ms>until||now>=p.valid_until_ms||
   !i||!g||g.world_ref!==config.generic_harvest_world_ref||![i.resource_ref,i.facility_ref,i.device_binding_ref,i.device_id,i.valve_id,g.resource_ref,g.world_ref].every(id)||
   !nonnegativeInt(i.device_bound_at_ms)||!Array.isArray(g.device_bindings)||g.device_bindings.length!==5||new Set(g.device_bindings.map(b=>b.device_id)).size!==5||g.device_bindings.some(b=>!id(b.device_id)||!nonnegativeInt(b.bound_at_ms)))return false;
  const waterIds=new Set([i.resource_ref,i.facility_ref,i.device_binding_ref,i.device_id,i.valve_id]);
  if([g.resource_ref,g.world_ref,...g.device_bindings.map(b=>b.device_id)].some(x=>waterIds.has(x)))return false;
  // Re-read exact current binding versions for every participating device.
  const devices=[{device_id:i.device_id,bound_at_ms:i.device_bound_at_ms},...g.device_bindings];
  for(const b of devices){const r=(await c.query('SELECT field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2 LIMIT 2',[scope.tenant_id,b.device_id])).rows;
   if(r.length!==1||r[0].field_id!==scope.field_id||Number(r[0].bound_ts_ms)!==b.bound_at_ms||b.bound_at_ms>p.observed_at_ms)return false;}
  // The current trigger must be actual retained isolated raw/normalized
  // source custody, not a synthetic phase label or a manager-entered date.
  const rs=(await c.query('SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE fact_id=$1 LIMIT 2',[p.source_event_ref])).rows,r=rs[0],j=r?.record_json,d=j?.payload,entity=j?.entity;
  if(rs.length!==1||!d||!entity||entity.tenant_id!==scope.tenant_id||!id(entity.device_id)||d.is_simulated!==true||d.formal_eligible!==false||new Date(r.occurred_at).getTime()!==p.source_observed_at_ms)return false;
  if(j.type==='raw_telemetry_v1'){const rawId=sha256([scope.tenant_id,entity.device_id,d.metric,d.ts_ms].join('|'));if(r.fact_id!=='raw_'+rawId||d.telemetry_id!==rawId||d.ts_ms!==p.source_observed_at_ms||d.source_lane!=='SIMULATED_DEV_ONLY')return false;}
  else if(j.type==='device_observation_v1'){const oid=sha256([scope.tenant_id,scope.field_id,entity.device_id,d.metric,d.observed_at_ts_ms,d.source_fact_id].join('|'));if(r.fact_id!=='obs_'+oid||!keys.slice(0,4).every(k=>entity[k]===scope[k])||d.observed_at_ts_ms!==p.source_observed_at_ms||d.dev_source!=='DEVICE_SIMULATOR_V1')return false;
   const rr=(await c.query('SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE fact_id=$1 LIMIT 2',[d.source_fact_id])).rows,raw=rr[0],v=raw?.record_json?.payload,re=raw?.record_json?.entity,t=sha256([scope.tenant_id,entity.device_id,d.metric,p.source_observed_at_ms].join('|'));
   if(rr.length!==1||raw.fact_id!=='raw_'+t||raw.record_json?.type!=='raw_telemetry_v1'||re?.tenant_id!==scope.tenant_id||re?.device_id!==entity.device_id||new Date(raw.occurred_at).getTime()!==p.source_observed_at_ms||v?.telemetry_id!==t||v.ts_ms!==p.source_observed_at_ms||v.metric!==d.metric||v.unit!==d.unit||v.value!==d.value||v.is_simulated!==true||v.formal_eligible!==false||v.source_lane!=='SIMULATED_DEV_ONLY')return false;
  }
  else return false;
  const sourceBind=(await c.query('SELECT field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2 LIMIT 2',[scope.tenant_id,entity.device_id])).rows;
  if(sourceBind.length!==1||sourceBind[0].field_id!==scope.field_id||Number(sourceBind[0].bound_ts_ms)>p.source_observed_at_ms)return false;
  const lastWater=o.receipts.at(-1),lastHarvest=h.observations.at(-1)?.receipt;
  if(p.last_irrigation_receipt_id!==(lastWater?.receipt_id??null)||p.last_harvest_receipt_id!==(lastHarvest?.receipt_id??null))return false;
  const waterAck=lastWater?await retainedGenericEffectThrough(c,lastWater,p.source_observed_at_ms):null;
  if(lastWater&&waterAck===null||lastHarvest&&lastHarvest.simulated_observed_at_ms>p.source_observed_at_ms)return false;
  return {proof:p,waterAck,harvestObservedAt:lastHarvest?.simulated_observed_at_ms??null};
 }
 async function previousCombinationActivity(c:PoolClient){
  if(combination===undefined)return false;
  const base="source=$1 AND record_json->>'type'=$2 AND "+keys.slice(0,6).map((k,i)=>"record_json#>>'{payload,"+k+"}'=$"+(i+3)).join(' AND ');
  return (await c.query("SELECT fact_id FROM public.facts WHERE "+base+" AND record_json#>>'{payload,approval_ref}'<>$9 AND record_json#>>'{payload,kind}' IN ('CLAIM','HARVEST_MODEL_CLAIM','HARVEST_OBSERVATION') LIMIT 1",[productModelSource,productModelType,...keys.slice(0,6).map(k=>scope[k]),approval])).rows.length!==0;
 }
 async function calendarHistory(c:PoolClient){
  if(!calendar||!calendarHash)return null;
  const rows=(await c.query("SELECT fact_id,source,record_json FROM public.facts WHERE "+qbase+" AND record_json#>>'{payload,kind}'='SCENARIO_DAY' ORDER BY (record_json#>>'{payload,body,event,ordinal}')::int LIMIT 4097",qp)).rows.map(decoded);
  need(rows.length<=4096,'PRODUCT_SCENARIO_LIMIT');
  const admissions=rows.map((e,i)=>{need(e.kind==='SCENARIO_DAY'&&e.ordinal===i+1&&e.admission.approval_ref===approval,'PRODUCT_SCENARIO_ORDER');return e.admission;});
  const h={calendar_sha256:calendarHash,admissions,history_sha256:digest([calendarHash,admissions])};
  need(validateSimulatedScenarioHistoryIntegrityV1(calendar,h),'PRODUCT_SCENARIO_HISTORY_INTEGRITY');return h;
 }
 async function latestScenarioThermal(c:PoolClient){
  if(!calendar)return null;
  const rows=(await c.query("SELECT fact_id,source,record_json FROM public.facts WHERE "+qbase+" AND record_json#>>'{payload,kind}'='SCENARIO_THERMAL' ORDER BY occurred_at DESC,fact_id DESC LIMIT 1",qp)).rows;
  if(!rows.length)return null;
  const e=decoded(rows[0]);need(e.kind==='SCENARIO_THERMAL','PRODUCT_SCENARIO_THERMAL_KIND');
  const {result_sha256,...body}=e.result;
  need(result_sha256===digest(body)&&scopeMatch(body.scope,scope)&&body.program_fact_id===scope.program_fact_id&&body.actual_sowing_established===false&&body.stage_authority===null&&body.action_authority===false,'PRODUCT_SCENARIO_THERMAL_INTEGRITY');
  const h=await calendarHistory(c);
  need(h&&Number.isSafeInteger(e.history_count)&&e.history_count>0&&e.history_count<=h.admissions.length&&digest([h.calendar_sha256,h.admissions.slice(0,e.history_count)])===e.history_sha256&&h.admissions.slice(0,e.history_count).some(a=>a.kind==='SOWING_RECEIPT'&&a.sowing_receipt_id===body.modeled_sowing_receipt.receipt_id)&&h.admissions[e.history_count-1]?.modeled_day===body.calendar.logical_as_of.slice(0,10),'PRODUCT_SCENARIO_THERMAL_SCOPE');
  // The thermal reference may be from an earlier completed modeled day.
  return e.result;
 }
 async function latestScenarioHarvestReview(c:PoolClient){
  if(!calendar)return null;
  const rows=(await c.query("SELECT fact_id,source,record_json FROM public.facts WHERE "+qbase+" AND record_json#>>'{payload,kind}'='SCENARIO_HARVEST_REVIEW' ORDER BY occurred_at DESC,fact_id DESC LIMIT 1",qp)).rows;
  if(!rows.length)return null;
  const e=decoded(rows[0]);need(e.kind==='SCENARIO_HARVEST_REVIEW','PRODUCT_SCENARIO_HARVEST_REVIEW_KIND');
  const {result_sha256,...body}=e.result;
  need(digest(projectManagerSimulatedHarvestTechnicalReviewV1(e.input))===digest(e.result),'PRODUCT_SCENARIO_HARVEST_REVIEW_REPLAY');
  need(result_sha256===digest(body)&&scopeMatch(body.scope,scope)&&body.program_fact_id===scope.program_fact_id&&body.test_only===true&&body.production_hold===true&&body.harvest_schedule_established===false&&body.actual_harvest_established===false&&body.physical_execution===false&&body.action_authority===false,'PRODUCT_SCENARIO_HARVEST_REVIEW_INTEGRITY');
  const h=await calendarHistory(c);
  need(h&&Number.isSafeInteger(e.history_count)&&e.history_count>0&&e.history_count<=h.admissions.length&&digest([h.calendar_sha256,h.admissions.slice(0,e.history_count)])===e.history_sha256&&h.admissions[e.history_count-1]?.modeled_day===body.logical_day,'PRODUCT_SCENARIO_HARVEST_REVIEW_HISTORY');
  return e.result;
 }
 async function latestScenarioNTopRecord(c:PoolClient){
  if(!calendar)return null;
  const rows=(await c.query("SELECT fact_id,source,record_json FROM public.facts WHERE "+qbase+" AND record_json#>>'{payload,kind}'='SCENARIO_N_TOP_REVIEW' ORDER BY occurred_at DESC,fact_id DESC LIMIT 1",qp)).rows;
  if(!rows.length)return null;
  const e=decoded(rows[0]);need(e.kind==='SCENARIO_N_TOP_REVIEW','PRODUCT_SCENARIO_N_TOP_REVIEW_KIND');
  const {review_sha256,...body}=e.result;
  need(digest(projectSimulatedNTopReviewSlotV1(e.input))===digest(e.result),'PRODUCT_SCENARIO_N_TOP_REVIEW_REPLAY');
  need(review_sha256===digest(body)&&scopeMatch(body.scope,scope)&&body.program_fact_id===scope.program_fact_id&&body.test_only===true&&body.production_hold===true&&body.application_schedule_established===false&&body.physical_execution===false&&body.action_authority===false,'PRODUCT_SCENARIO_N_TOP_REVIEW_INTEGRITY');
  const h=await calendarHistory(c);
  need(h&&Number.isSafeInteger(e.history_count)&&e.history_count>0&&e.history_count<=h.admissions.length&&digest([h.calendar_sha256,h.admissions.slice(0,e.history_count)])===e.history_sha256&&h.admissions[e.history_count-1]?.modeled_day===body.modeled_day,'PRODUCT_SCENARIO_N_TOP_REVIEW_HISTORY');
  return {review:e.result,review_input:e.input};
 }
 async function latestScenarioNTopReview(c:PoolClient){return (await latestScenarioNTopRecord(c))?.review??null;}
 async function scenarioReviewHolds(c:PoolClient){
  if(!calendar)return [];
  const h=await calendarHistory(c),rows=(await c.query("SELECT fact_id,source,record_json FROM public.facts WHERE "+qbase+" AND record_json#>>'{payload,kind}'='SCENARIO_REVIEW_HOLD' ORDER BY occurred_at,fact_id LIMIT 4097",qp)).rows;
  need(rows.length<=4096,'PRODUCT_SCENARIO_REVIEW_HOLD_LIMIT');
  const out:ScenarioReviewHold[]=[];
  for(const row of rows){const e=decoded(row);need(e.kind==='SCENARIO_REVIEW_HOLD'&&e.result.test_only===true&&e.result.physical_execution===false&&e.result.action_authority===false&&['N_TOP','HARVEST'].includes(e.result.review)&&/^[A-Z0-9_]{1,128}$/.test(e.result.reason)&&/^[a-f0-9]{64}$/.test(e.result.input_sha256)&&h&&e.history_count>0&&e.history_count<=h.admissions.length&&digest([h.calendar_sha256,h.admissions.slice(0,e.history_count)])===e.history_sha256&&h.admissions[e.history_count-1]?.modeled_day===e.result.modeled_day,'PRODUCT_SCENARIO_REVIEW_HOLD_INTEGRITY');
   const v=e.result,d=v.harvest_decision;
   if(d){
    need(v.review==='HARVEST'&&Number.isSafeInteger(v.checked_at_ms)&&Number.isSafeInteger(v.next_check_at_ms)&&v.checked_at_ms!>0&&v.checked_at_ms!<=v.next_check_at_ms!&&v.next_check_at_ms!<=until,'PRODUCT_SCENARIO_HARVEST_DECISION_HOLD_INVALID');
    let reference:ScenarioHarvestReference|null=null;
    if(d.technical_review_sha256){
     const rr=(await c.query("SELECT fact_id,source,record_json FROM public.facts WHERE "+qbase+" AND record_json#>>'{payload,kind}'='SCENARIO_HARVEST_REVIEW' AND record_json#>>'{payload,body,event,result,result_sha256}'=$11 LIMIT 2",[...qp,d.technical_review_sha256])).rows;
     need(rr.length===1,'PRODUCT_SCENARIO_HARVEST_DECISION_REFERENCE_MISSING');const ref=decoded(rr[0]);
     need(ref.kind==='SCENARIO_HARVEST_REVIEW'&&ref.result.logical_day===v.modeled_day&&ref.history_count<=e.history_count&&digest([h.calendar_sha256,h.admissions.slice(0,ref.history_count)])===ref.history_sha256&&digest(projectManagerSimulatedHarvestTechnicalReviewV1(ref.input))===digest(ref.result),'PRODUCT_SCENARIO_HARVEST_DECISION_REFERENCE_INVALID');reference=ref.result;
    }
    need(digest(projectManagerSimulatedHarvestDecisionHoldV1({technical_reference:reference,raw_hold_reason:reference?null:v.reason}))===digest(d)&&d.reason===v.reason,'PRODUCT_SCENARIO_HARVEST_DECISION_HOLD_INVALID');
   }else need(v.checked_at_ms===undefined&&v.next_check_at_ms===undefined,'PRODUCT_SCENARIO_REVIEW_HOLD_TIME_INVALID');
   out.push(v);
  }
  return out;
 }
 async function recordScenarioReviewHold(c:PoolClient,h:SimulatedScenarioHistoryV1,review:ScenarioReviewHold['review'],reason:string,input:unknown,decision?:ScenarioHarvestDecisionHold,sourceCurrent?:()=>boolean){
  const modeled_day=h.admissions.at(-1)?.modeled_day;need(modeled_day&&grant()&&/^[A-Z0-9_]{1,128}$/.test(reason),'PRODUCT_SCENARIO_REVIEW_HOLD_INVALID');
  // A persistent condition is not a new event on every background tick.
  if((await scenarioReviewHolds(c)).some(r=>r.review===review&&r.modeled_day===modeled_day&&r.reason===reason&&digest(r.harvest_decision??null)===digest(decision??null)))return;
  need(!sourceCurrent||sourceCurrent(),'PRODUCT_SCENARIO_REVIEW_SOURCE_CHANGED');
  await append(c,{kind:'SCENARIO_REVIEW_HOLD',result:{review,modeled_day,reason,input_sha256:digest(input),...(decision?{harvest_decision:decision,checked_at_ms:config.clock(),next_check_at_ms:Math.min(until,config.clock()+Math.max(1000,config.interval_ms??1000))}:{}),test_only:true,physical_execution:false,action_authority:false},history_sha256:h.history_sha256,history_count:h.admissions.length});
  need(!sourceCurrent||sourceCurrent(),'PRODUCT_SCENARIO_REVIEW_SOURCE_CHANGED');
 }
 // For the normal product host, require the exact durable consent under the
 // same per-field write lock. A stop from another process cannot be bypassed
 // by a stale in-memory grant. Terminal checkpoint persistence is permitted
 // only as a no-action record after revocation.
 async function assertDurableProductConsent(c:PoolClient){
  if(!config.require_product_consent_journal)return;
  const consent=await assertDurableProductConsentV1(c,{scope,approval_ref:approval,actor_id:config.actor_id,valid_until_ms:until,now_ms:config.clock()});
  need(consent.multi_cycle_approval_ref===multi&&(multi===undefined||multi!==consent.owner_ref&&consent.max_model_operations===2&&consent.max_model_water_m3===config.max_model_water_m3&&consent.created_at_ms===config.scenario_not_before_ms&&consent.interval_ms===config.interval_ms),'PRODUCT_MULTI_CYCLE_CONSENT_MISMATCH');
  need(consent.generic_sowing_approval_ref===sowing&&(sowing===undefined||sowing!==consent.owner_ref&&(generic!==undefined||consent.max_model_operations===0&&consent.max_model_water_m3===0)&&digest(consent.work_limits)===digest(workLimits)),'PRODUCT_GENERIC_SOWING_CONSENT_MISMATCH');
  need(digest(genericCapabilitySetIdentityV1(consent))===digest(genericCapabilitySetIdentityV1(config))&&(capabilitySet===undefined||capabilitySet!==consent.owner_ref&&(band===undefined||band!==consent.owner_ref)&&(joint===undefined||joint!==consent.owner_ref)),'PRODUCT_GENERIC_CAPABILITY_SET_CONSENT_MISMATCH');
  need(consent.preseason_work_approval_ref===preseason&&(preseason===undefined||preseason!==consent.owner_ref&&(season!==undefined||consent.max_model_operations===0&&consent.max_model_water_m3===0)&&digest(consent.work_limits)===digest(workLimits)),'PRODUCT_PRESEASON_WORK_CONSENT_MISMATCH');
  need(consent.season_work_approval_ref===season&&(season===undefined||season!==consent.owner_ref&&consent.max_model_operations===1&&consent.max_model_water_m3===config.max_model_water_m3&&consent.created_at_ms===config.scenario_not_before_ms&&consent.interval_ms===config.interval_ms&&digest(consent.scenario_calendar)===calendarHash),'PRODUCT_COMBINED_SEASON_CONSENT_MISMATCH');
  need(consent.generic_model_approval_ref===generic&&digest([consent.generic_model_allowed_kinds??null,consent.generic_model_max_cost??null,consent.generic_model_currency??null])===digest([config.generic_model_allowed_kinds??null,config.generic_model_max_cost??null,config.generic_model_currency??null])&&(generic===undefined||generic!==consent.owner_ref&&consent.max_model_operations===limit&&consent.max_model_water_m3===config.max_model_water_m3&&consent.created_at_ms===config.scenario_not_before_ms&&consent.interval_ms===config.interval_ms),'PRODUCT_GENERIC_MODELED_CONSENT_MISMATCH');
  need(digest(genericModelCombinationIdentityV1(consent))===digest(genericModelCombinationIdentityV1(config))&&(combination===undefined||combination!==consent.owner_ref),'PRODUCT_GENERIC_COMBINATION_CONSENT_MISMATCH');
  need(digest(genericHarvestPolicyIdentityV1(consent))===digest(genericHarvestPolicyIdentityV1(config))&&(harvest===undefined||harvest!==consent.owner_ref&&config.generic_harvest_observation_approval_ref!==consent.owner_ref&&consent.harvest_observation_limit===harvestLimit&&consent.harvest_crop_code===config.harvest_crop_code&&consent.max_model_operations===limit&&consent.max_model_water_m3===config.max_model_water_m3&&consent.created_at_ms===config.scenario_not_before_ms&&consent.interval_ms===config.interval_ms),'PRODUCT_GENERIC_HARVEST_CONSENT_MISMATCH');
  need(consent.manual_work_request_approval_ref===config.manual_work_request_approval_ref&&(config.manual_work_request_approval_ref===undefined||config.manual_work_request_approval_ref!==consent.owner_ref),'PRODUCT_MANUAL_REQUEST_CONSENT_MISMATCH');
  need(consent.continuous_reference===config.continuous_reference&&(config.continuous_reference===undefined||consent.reference_only===true&&consent.max_model_operations===0&&consent.max_model_water_m3===0),'PRODUCT_CONTINUOUS_REFERENCE_CONSENT_MISMATCH');
  need(consent.n_top_work_approval_ref===top&&(top===undefined||top!==consent.owner_ref&&digest(consent.work_limits)===digest(workLimits)),'PRODUCT_N_TOP_MODELED_CONSENT_MISMATCH');
  need(config.grantCurrent(),'PRODUCT_DURABLE_CONSENT_NOT_CURRENT');
 }
 // A standalone historical read uses its original repeatable snapshot for
 // every fact and proof. A same-host lease renewal committed on another
 // connection is intentionally invisible in that snapshot. Only if the
 // *final* epoch assertion reports NOT_CURRENT, release the read-only
 // transaction and reprove the same durable consent and exact original
 // host epoch once from a fresh snapshot. Never renew/acquire authority,
 // retry a write, accept a replaced host, or escape a supplied transaction.
 async function standaloneHistoricalRead<T>(read:(c:PoolClient)=>Promise<T|null>):Promise<T|null>{
  const original=await connection(async c=>{
   const value=await read(c);if(value===null)return null;
   await assertDurableProductConsent(c);
   let recheck=false;
   try{await config.host_epoch?.assertCurrent(c);}catch(e){
    if(!(e instanceof Error)||e.message!=='PRODUCT_HOST_EPOCH_NOT_CURRENT'||!config.host_epoch||!grant())throw e;
    recheck=true;
   }
   return grant()?{value,recheck}:null;
  });
  if(!original)return null;
  if(original.recheck){
   // Do not return an old work/receipt snapshot merely because the epoch
   // is current again. The same original read must prove the latest facts
   // in the fresh snapshot too; a new claim or checkpoint must be visible.
   const fresh=await connection(async c=>{
    const value=await read(c);if(value===null)return null;
    await assertDurableProductConsent(c);await config.host_epoch!.assertCurrent(c);
    return grant()?value:null;
   });
   return grant()?fresh:null;
  }
  return grant()?original.value:null;
 }
 async function append(c:PoolClient,event:ModelEvent){
  if(harvest!==undefined||combination!==undefined)need(config.host_epoch,'PRODUCT_HARVEST_HOST_FENCE_REQUIRED');
  if(event.kind!=='CHECKPOINT'||event.checkpoint.state!=='STOPPED'){await assertDurableProductConsent(c);await config.host_epoch?.assertCurrent(c);}else await config.host_epoch?.assertOwner(c);
  const body:ModelBody={scope,approval_ref:approval,event,test_only:true,physical_execution:false,action_authority:false};
  const record={type:productModelType,payload:{...scope,approval_ref:approval,kind:event.kind,body,body_sha256:digest(body)}};
  const q=await c.query("INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,clock_timestamp(),$2,$3::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id",[eventId(event),productModelSource,JSON.stringify(record)]);need(q.rowCount===1,'PRODUCT_MODEL_JOURNAL_CAS');
 }
 const validateReceipt=(r:AutonomousVirtualIrrigationReceiptV1)=>need((r.modeled_window_end_ms===undefined?r.authorization_window_end_ms===undefined:Number.isSafeInteger(r.modeled_window_end_ms)&&Number.isSafeInteger(r.authorization_window_end_ms)&&r.authorization_window_end_ms!<=until&&r.modeled_window_end_ms!<=r.authorization_window_end_ms!+86400000)&&r.test_only===true&&r.production_hold===true&&r.physical_execution===false&&r.formal_eligible===false&&r.native_receipt===false&&r.actual_consumption===false&&scopeMatch(r.scope,scope)&&r.program_fact_id===scope.program_fact_id&&r.approval_ref===approval&&id(r.receipt_id)&&id(r.grant_ref)&&id(r.source_event_ref)&&r.receipt_id==='sim-'+digest([keys.slice(0,6).map(k=>scope[k]),r.approval_ref,r.grant_ref,scope.program_fact_id,r.source_event_ref])&&r.simulation.status==='SIMULATED_MODEL_RESULT_TEST_ONLY'&&r.simulation.actual_metered_volume_l===null&&r.cost.actual_cost===null&&['EUR','CNY'].includes(r.cost.currency)&&Number.isFinite(r.cost.unit_price_per_m3)&&r.cost.unit_price_per_m3>=0&&Math.round(r.cost.modeled_water_m3*r.cost.unit_price_per_m3*100)/100===r.cost.modeled_total&&Number.isFinite(r.cost.modeled_water_m3)&&r.cost.modeled_water_m3>=0&&r.cost.modeled_water_m3<=config.max_model_water_m3&&Math.abs(r.cost.modeled_water_m3-r.simulation.simulated_calculated_volume_l/1000)<1e-9,'PRODUCT_MODEL_RECEIPT_INTEGRITY');
 async function modeledTopCurrentInJournal(c:PoolClient,p:PreparedSimulatedMeasureV1,receipts:readonly ObservedSimulatedMeasureReceiptV1[]){
  const q=p.engineering_qualification,h=await calendarHistory(c),r=await latestScenarioNTopReview(c);
  if(!q||!validModeledNTopQualificationV1(q)||!h||!r||q.model_work_approval_ref!==top||q.calendar_sha256!==h.calendar_sha256||q.modeled_day!==h.admissions.at(-1)?.modeled_day||q.modeled_day!==r.modeled_day||q.review_sha256!==r.review_sha256||q.quantity!==r.reference_quantity||q.quantity_unit!==r.quantity_unit||!h.admissions.some(a=>a.kind==='SOWING_RECEIPT')||!receipts.some(x=>x.prepared.kind==='SOWING'))return false;
  if(!h.admissions.some(a=>a.kind==='OBSERVATION'&&a.modeled_day===q.modeled_day&&a.source_event_ref===q.source_event_ref)||!h.admissions.some(a=>a.kind==='OBSERVATION'&&a.modeled_day===q.modeled_day&&a.source_event_ref===p.source_event_ref))return false;
  return true;
 }
 // Historical scope includes other versions and consents within the same
 // actual field/season. Do not sum or reopen their budgets by reading them.
 async function seasonCompletionReview(c:PoolClient,cp:Checkpoint,h:Awaited<ReturnType<typeof harvestModelOperations>>,pending:boolean):Promise<AutonomousSeasonCompletionReviewV1>{
  const other=await c.query("SELECT fact_id FROM public.facts WHERE source=$1 AND record_json->>'type'=$2 AND "+keys.slice(0,5).map((k,i)=>"record_json#>>'{payload,"+k+"}'=$"+(i+3)).join(' AND ')+" AND (record_json#>>'{payload,approval_ref}'<>$8 OR record_json#>>'{payload,program_id}'<>$9 OR record_json#>>'{payload,program_fact_id}'<>$10) AND record_json#>>'{payload,kind}' IN ('CLAIM','RECEIPT','WORK_CLAIM','WORK_RECEIPT','HARVEST_MODEL_CLAIM','HARVEST_MODEL_EFFECT','HARVEST_OBSERVATION') LIMIT 1",[productModelSource,productModelType,...keys.slice(0,5).map(k=>scope[k]),approval,scope.program_id,scope.program_fact_id]);
  const prior=other.rows.length!==0,latest=h.effects.at(-1)?.effect.after_state??null,now=config.clock();
  // Use observations rather than effects: pending/unobserved transfer is
  // unknown and reserves its resources; it is not a completed batch.
  const reasons:string[]=[];
  if(pending||h.pending.length)reasons.push('UNRESOLVED_WORK_OR_HARVEST_CLAIM');
  if(prior)reasons.push('PRIOR_PLAN_OR_CONSENT_ACTIVITY_RECONCILIATION_REQUIRED');
  if(!latest)reasons.push('INDEPENDENT_HARVEST_COMPLETION_UNKNOWN');
  const complete=await (async()=>{
   if(prior||pending||h.pending.length||!config.seasonCompletionEvidence||!config.host_epoch||!grant())return null;
   const priorProof=capabilitySet!==undefined&&h.models.length?await verifiedHarvestPriorSowing(c,h.models[0].source_event_ref):null;
   if(capabilitySet!==undefined&&(!priorProof||priorProof===true))return null;
   try{await assertDurableProductConsent(c);await config.host_epoch.assertCurrent(c);
    const r=await readModeledSeasonCompletionEvidenceV1(c,config.seasonCompletionEvidence,{scope,actor_id:config.actor_id,consent_ref:approval,world_ref:config.generic_harvest_world_ref!,checkpoint:cp,clock:config.clock,grantCurrent:grant,effects:h.effects.map(e=>e.effect),observations:h.observations.map(o=>o.receipt),...(priorProof&&priorProof!==true?{expected_prior_operations_sha256:priorProof.prior_operations_sha256}:{})});
    await assertDurableProductConsent(c);await config.host_epoch.assertCurrent(c);return grant()?r:null;
   }catch{return null;}
  })();
  if(latest&&latest.recoverable_standing_wet_kg>0)reasons.push('MODELED_STANDING_STOCK_REMAINS');
  if(!complete&&latest&&(latest.transport_loaded_kg>0||latest.downstream_reserved_kg>0))reasons.push('MODELED_TRANSPORT_DRYING_STORAGE_NOT_COMPLETED');
  if(!complete&&latest&&now>=latest.valid_until_ms)reasons.push('RETAINED_MODEL_STATE_EXPIRED');
  if(!complete)reasons.push('CURRENT_NO_REMAINING_WORK_NOT_ESTABLISHED');
  if(complete?.modeledOperatingReference?.status==='MODEL_OPERATING_PENDING_REFERENCE')reasons.push(...complete.modeledOperatingReference.pending_reasons);
  else if(complete&&!complete.modeledOperatingReference&&config.seasonCompletionEvidence?.operatingVoucher)reasons.push('INDEPENDENT_SALE_COVERAGE_INCOMPLETE','INDEPENDENT_COST_VOUCHER_NOT_ESTABLISHED');
  reasons.push('ACTUAL_HARVEST_AND_FINANCIAL_VOUCHERS_NOT_ESTABLISHED','INDEPENDENT_SEASON_CLOSE_AUTHORITY_NOT_ESTABLISHED');
  return {status:complete?'MODEL_SEASON_COMPLETION_REFERENCE':'HOLD',reasons,completed_modeled_batches:h.observations.length,observed_modeled_wet_grain_kg:h.observations.reduce((n,x)=>n+x.receipt.simulated_grain_mass_kg,0),
   last_retained_standing_wet_kg:latest?.recoverable_standing_wet_kg??null,last_retained_transport_loaded_kg:latest?.transport_loaded_kg??null,last_retained_downstream_reserved_kg:latest?.downstream_reserved_kg??null,
   state_observed_at_ms:latest?.observed_at_ms??null,state_valid_until_ms:latest?.valid_until_ms??null,state_freshness:!latest?'UNKNOWN':now>=latest.valid_until_ms?'EXPIRED':'RETAINED_ONLY',
   ...(complete?.modeledOperatingReference?{modeled_operating_reference:complete.modeledOperatingReference}:{}),   prior_plan_or_consent_activity_unreconciled:prior,actual_harvest_kg:null,actual_cost:null,actual_revenue:null,financial_status:'INDEPENDENT_ACTUAL_VOUCHERS_NOT_ESTABLISHED',modeled_completion_evidence_sha256:complete?.content_sha256??null,modeled_stored_dry_grain_kg:complete?.stored_dry_kg??null,current_season_close_authority:false,next_check_at_ms:cp.state==='STOPPED'||now>=until?null:cp.next_check_at_ms,test_only:true,physical_execution:false,action_authority:false};
 }
 async function readModelState(c:PoolClient):ReturnType<IsolatedAutonomousModelReadPortV1['read']>{
  const checkpoint=await latestCheckpoint(c);if(!checkpoint)return null;const op=await operations(c),work=await workOperations(c),h=harvest!==undefined?await harvestModelOperations(c):null;return {scope,approval_ref:approval,valid_until_ms:until,...(config.continuous_reference?{continuous_reference:true as const}:{}),checkpoint,receipt:op.receipts.at(-1)??null,model_pending:op.pending.length>0||!!h?.pending.length||!!(combination&&op.receipts.length&&await retainedGenericEffectThrough(c,op.receipts.at(-1)!,config.clock())===null),...(h?{harvest_pending:h.pending.length>0,season_completion_review:await seasonCompletionReview(c,checkpoint,h,op.pending.length>0||work.pending.length>0||!!(combination&&op.receipts.length&&await retainedGenericEffectThrough(c,op.receipts.at(-1)!,config.clock())===null))}:{}),...(limit>1?{receipts:op.receipts}:{}),...(workLimits.length?{work_receipts:work.receipts,work_pending:work.pending.length>0}:{}),...(harvestLimit?{harvest_observations:await harvestObservations(c)}:{}),...(calendar?{calendar_history:(await calendarHistory(c))!,scenario_thermal:await latestScenarioThermal(c),scenario_harvest_review:await latestScenarioHarvestReview(c),scenario_n_top_review:await latestScenarioNTopReview(c),scenario_review_holds:await scenarioReviewHolds(c)}:{}),test_only:true,physical_execution:false};
 }
 const readPort:IsolatedAutonomousModelReadPortV1={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',async read(input){
  if(!keys.every(k=>input.scope[k]===scope[k])||input.actor_id!==config.actor_id)return null;
  return connection(readModelState);
 }};
 return Object.freeze({readPort,
  // Stop only the existing finite model consent. This transaction holds
  // the original field lock shared with claims, revoke and host epoch.
  // The product owns its ORIGINAL terminal write; no farm-season state
  // or actual financial fact is changed here.
  async finalizeModelSeasonReference(revision:number,writeTerminal:(tx:PoolClient,review:AutonomousSeasonCompletionReviewV1)=>Promise<boolean>){
   if(!harvest||!config.seasonCompletionEvidence||!config.host_epoch||!grant())return null;
   return connection(async c=>{
    const cp=await latestCheckpoint(c);
    if(!cp||cp.revision!==revision||cp.state==='STOPPED'||!cp.plan_review?.harvest_exhaustion||!grant())return null;
    const o=await operations(c),work=await workOperations(c),h=await harvestModelOperations(c),proof=cp.plan_review.harvest_exhaustion,last=h.effects.at(-1)?.effect.after_state;
    if(!validModeledHarvestExhaustionV1(proof,scope,scope.program_fact_id,config.clock())||proof.consent_ref!==approval||proof.model_work_approval_ref!==harvest||proof.world_ref!==config.generic_harvest_world_ref||proof.valid_until_ms>until||!last||last.recoverable_standing_wet_kg!==0||last.content_sha256!==proof.last_harvest_state_sha256||last.revision!==proof.state_revision||!validHarvestExhaustionResourceIdentityV1(cp.plan_review,proof)||h.models.length!==h.observations.length)return null;
    if(o.pending.length||work.pending.length||h.pending.length||combination&&o.receipts.length&&await retainedGenericEffectThrough(c,o.receipts.at(-1)!,config.clock())===null)return null;
    const r=await seasonCompletionReview(c,cp,h,false);
    if(r.status!=='MODEL_SEASON_COMPLETION_REFERENCE'||!r.modeled_completion_evidence_sha256||!grant())return null;
    // Crop exhaustion and completed storage are not completion of an
    // independently admitted operating scope. Keep the original finite
    // consent alive for current cost/sale document rechecks. A harvest-only
    // scope without an operating port keeps its original physical reference.
    if(config.seasonCompletionEvidence?.operatingVoucher&&r.modeled_operating_reference?.status!=='MODEL_OPERATING_REFERENCE')return null;
    await assertDurableProductConsent(c);await config.host_epoch!.assertCurrent(c);
    if(!grant())return null;
    // The terminal record and exact verified review are written under this
    // same lock. If another terminal was accepted, fail closed; no replay.
    const retained={...r,next_check_at_ms:null};
    need(await writeTerminal(c,retained),'PRODUCT_MODEL_SEASON_TERMINAL_CONFLICT');
    return retained;
   },true);
  },
  // Current scoped non-water receipt/effect read over the ORIGINAL journal.
  // A pending water claim does not erase an already verified sow/base
  // receipt. Do not repeatedly rebuild unrelated thermal/harvest history
  // while an independently authorized model grant is being revalidated.
  async readRetainedCoupledSowingCheckpoint(input:{scope:Scope;actor_id:string;revision:number;checkpoint_sha256:string}){
   if(joint===undefined||!config.host_epoch||!keys.every(k=>input.scope[k]===scope[k])||input.actor_id!==config.actor_id||!grant()||!Number.isSafeInteger(input.revision)||input.revision<1||!/^[a-f0-9]{64}$/.test(input.checkpoint_sha256))return null;
   try{return await connection(async c=>{
    await assertDurableProductConsent(c);await config.host_epoch!.assertCurrent(c);
    const latest=await latestCheckpoint(c);if(!latest||latest.state==='STOPPED'||latest.revision<input.revision)return null;
    const rows=(await c.query("SELECT fact_id,source,record_json FROM public.facts WHERE "+qbase+" AND record_json#>>'{payload,kind}'='CHECKPOINT' AND record_json#>>'{payload,body,event,revision}'=$"+(qp.length+1),[...qp,String(input.revision)])).rows;
    if(rows.length!==1)return null;
    const v=decoded(rows[0]);if(v.kind!=='CHECKPOINT'||v.revision!==input.revision||v.checkpoint.revision!==input.revision||digest(v.checkpoint)!==input.checkpoint_sha256)return null;
    validCheckpoint(v.checkpoint,scope,approval,until,config.continuous_reference===true);
    await assertDurableProductConsent(c);await config.host_epoch!.assertCurrent(c);
    return grant()?structuredClone(v.checkpoint):null;
   });}catch{return null;}
  },
  async readCurrentSettledSowingOrigin(input:{scope:Scope;actor_id:string},tx?:Pick<PoolClient,'query'>){
   if(capabilitySet===undefined||harvest===undefined||!config.host_epoch||!keys.every(k=>input.scope[k]===scope[k])||input.actor_id!==config.actor_id||!grant())return null;
   const context=transactionReadContext.getStore();
   // Inside an original transaction, omission or an external client is
   // not permission to open a second transaction or renew the field lock.
   if(tx!==undefined?(!context?.active||context.client!==tx):context?.active)return null;
   const read=async(c:PoolClient)=>{
    await assertDurableProductConsent(c);await config.host_epoch!.assertCurrent(c);
    const w=await workOperations(c),sows=w.receipts.filter(r=>r.prepared.kind==='SOWING'),r=sows[0],p=r?.prepared;
    if(w.pending.length||sows.length!==1||!p?.model_sowing_proof||!r.model_sowing_run||await previousCapabilitySetActivity(c)||!await verifiedSpringBandNEffects(c,w.receipts,true,p.model_sowing_proof.observed_at_ms))return null;
    const e=await verifiedSowingSettlement(c,r,undefined,true);if(!e||!await verifiedJointPEffect(c,r,true))return null;
    const waterEffects=await verifiedPriorSeasonWaterEffects(c);if(waterEffects===null)return null;
    // This binds verified historical model work/effects, never a current
    // irrigation/harvest device authority or an actual physical effect.
    const prior_operations_sha256=priorOperationsHash(w.receipts,waterEffects);
    return grant()?{receipt:structuredClone(r),sowing_effect_ref:genericModeledSowingEffectFactIdV1(e),sowing_effect_sha256:e.content_sha256,sowing_effect_retained_at_ms:e.retained_at_ms,modeled_seed_placement_effect_verified:true as const,modeled_p_placement_effect_verified:r.prepared.joint_side_band_p?true:null,prior_operations_verified:true as const,prior_operations_sha256,test_only:true as const,physical_execution:false as const}:null;
   };
   try{
    if(tx===undefined)return await standaloneHistoricalRead(read);
    const value=await read(context!.client);if(!value)return null;
    // A supplied original transaction must keep all original live checks
    // inside that very transaction, never open a second connection.
    await assertDurableProductConsent(context!.client);await config.host_epoch.assertCurrent(context!.client);
    return grant()?value:null;
   }catch{return null;}
  },
  async readCurrentJointPModeledEffectState(input:{scope:Scope;actor_id:string}){
   if(joint===undefined||!config.host_epoch||!keys.every(k=>input.scope[k]===scope[k])||input.actor_id!==config.actor_id||!grant())return null;
   try{return await connection(async c=>{await assertDurableProductConsent(c);await config.host_epoch!.assertCurrent(c);const w=await workOperations(c),r=w.receipts.filter(r=>r.prepared.joint_side_band_p);return r.length===1&&!w.pending.length&&!!await verifiedSowingSettlement(c,r[0],undefined,true)&&await verifiedJointPEffect(c,r[0],true)?{receipt_id:r[0].receipt_id,modeled_seed_placement_effect_verified:true as const,modeled_p_placement_effect_verified:true as const,actual_consumption:false as const}:null;});}catch{return null;}
  },
  async readCurrentSpringBandNEffectState(input:{scope:Scope;actor_id:string}){
   if(band===undefined||!config.host_epoch||!keys.every(k=>input.scope[k]===scope[k])||input.actor_id!==config.actor_id||!grant())return null;
   try{return await connection(async c=>{await assertDurableProductConsent(c);await config.host_epoch!.assertCurrent(c);const w=await workOperations(c),r=w.receipts.filter(r=>r.prepared.model_spring_band_n);return r.length===1&&!w.pending.length&&await verifiedSpringBandNEffects(c,r,true)?{receipt_id:r[0].receipt_id,modeled_placement_effect_verified:true as const,actual_consumption:false as const}:null;});}catch{return null;}
  },
  // The active provider-facing full read has a distinct current authority
  // check; the ordinary historical readPort remains unchanged.
  // Scheduler-only current read: validate the ORIGINAL claims, receipts and
  // water-effect barrier, but do not project unrelated calendar or closure.
  // No action authority, cached state, or historical-consent substitution.
  async readCurrentSchedulerState(input:{scope:Scope;actor_id:string}){
   if(capabilitySet===undefined||!config.host_epoch||!config.require_product_consent_journal||!keys.every(k=>input.scope[k]===scope[k])||input.actor_id!==config.actor_id||!grant()||transactionReadContext.getStore()?.active)return null;
   try{return await connection(async c=>{
    await assertDurableProductConsent(c);await config.host_epoch!.assertCurrent(c);
    const checkpoint=await latestCheckpoint(c);if(!checkpoint||checkpoint.state==='STOPPED')return null;
    const op=await operations(c),work=await workOperations(c),h=harvest!==undefined?await harvestModelOperations(c):null;
    const model_pending=op.pending.length>0||!!h?.pending.length||!!(combination&&op.receipts.length&&await retainedGenericEffectThrough(c,op.receipts.at(-1)!,config.clock())===null);
    await assertDurableProductConsent(c);await config.host_epoch!.assertCurrent(c);
    return grant()?{scope,approval_ref:approval,valid_until_ms:until,checkpoint,receipt:op.receipts.at(-1)??null,receipts:op.receipts,work_receipts:work.receipts,model_pending,work_pending:work.pending.length>0,harvest_pending:!!h?.pending.length,test_only:true as const,physical_execution:false as const}:null;
   });}catch{return null;}
  },
  async readCurrentActiveModelState(input:{scope:Scope;actor_id:string}){
   if(capabilitySet===undefined||!config.host_epoch||!config.require_product_consent_journal||!keys.every(k=>input.scope[k]===scope[k])||input.actor_id!==config.actor_id||!grant()||transactionReadContext.getStore()?.active)return null;
   try{return await connection(async c=>{
    await assertDurableProductConsent(c);await config.host_epoch!.assertCurrent(c);
    const r=await readModelState(c);if(!r||r.checkpoint.state==='STOPPED')return null;
    await assertDurableProductConsent(c);await config.host_epoch!.assertCurrent(c);
    return grant()?structuredClone(r):null;
   });}catch{return null;}
  },
  async readWaterReceiptState(input:{scope:Scope;actor_id:string}){
   if(generic===undefined||!config.host_epoch||!config.require_product_consent_journal||!keys.every(k=>input.scope[k]===scope[k])||input.actor_id!==config.actor_id||!grant()||transactionReadContext.getStore()?.active)return null;
   try{return await connection(async c=>{
    await assertDurableProductConsent(c);await config.host_epoch!.assertCurrent(c);
    const checkpoint=await latestCheckpoint(c);if(!checkpoint||checkpoint.state==='STOPPED'||await previousCapabilitySetActivity(c))return null;
    const o=await operations(c),work=await workOperations(c),h=harvest!==undefined?await harvestModelOperations(c):null;
    const water_effect_pending_receipt_ids:string[]=[];
    for(const r of o.receipts)if(await retainedGenericEffectThrough(c,r,config.clock())===null)water_effect_pending_receipt_ids.push(r.receipt_id);
    await assertDurableProductConsent(c);await config.host_epoch!.assertCurrent(c);
    return grant()?{scope,approval_ref:approval,valid_until_ms:until,checkpoint,receipt:o.receipts.at(-1)??null,receipts:o.receipts,water_claim_pending:o.pending.length>0,work_pending:work.pending.length>0,harvest_pending:!!h?.pending.length,water_effect_pending_receipt_ids,test_only:true as const,physical_execution:false as const}:null;
   });}catch{return null;}
  },
  async readWorkReceiptState(input:{scope:Scope;actor_id:string}){
   if(!config.require_product_consent_journal||!keys.every(k=>input.scope[k]===scope[k])||input.actor_id!==config.actor_id||!grant()||transactionReadContext.getStore()?.active)return null;
   try{return await standaloneHistoricalRead(async c=>{
    await assertDurableProductConsent(c);await config.host_epoch?.assertCurrent(c);
    const checkpoint=await latestCheckpoint(c);if(!checkpoint||checkpoint.state==='STOPPED')return null;
    const work=await workOperations(c);
    return grant()?{scope,approval_ref:approval,valid_until_ms:until,checkpoint,work_receipts:work.receipts,work_pending:work.pending.length>0,test_only:true as const,physical_execution:false as const}:null;
   });}catch{return null;}
  },
  async readCurrentNTopReviewRecord(){
   if(!top||!grant())return null;
   try{return await connection(async c=>{
    await assertDurableProductConsent(c);await config.host_epoch?.assertCurrent(c);
    const record=await latestScenarioNTopRecord(c),history=await calendarHistory(c);
    if(!record||!history||history.admissions.at(-1)?.modeled_day!==record.review.modeled_day)return null;
    await assertDurableProductConsent(c);await config.host_epoch?.assertCurrent(c);
    return grant()?record:null;
   });}catch{return null;}
  },
  // Only a trusted isolated composition supplies raw IDs, never a browser.
  // Read bytes and current binding here; the caller cannot inject observation data.
  async admitCalendarEvents(events:ProductScenarioCalendarEventV1[],as_of_modeled_day:string){
   need(calendar&&calendarHash&&grant()&&Array.isArray(events)&&events.length>0&&events.length<=128,'PRODUCT_SCENARIO_ADMISSION_REQUIRED');
   return connection(async c=>{
    let prior=await calendarHistory(c);
    const work=await workOperations(c);
    for(const e of events){
     need(grant()&&Array.isArray(e.raw_fact_ids)&&e.raw_fact_ids.length>=3&&e.raw_fact_ids.length<=66&&new Set(e.raw_fact_ids).size===e.raw_fact_ids.length&&e.raw_fact_ids.every(id),'PRODUCT_SCENARIO_RAW_IDS');
     const rows=(await c.query('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[e.raw_fact_ids])).rows;
     const binding=(await c.query('SELECT tenant_id,field_id,device_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2',[scope.tenant_id,e.device_id])).rows;
     need(rows.length===e.raw_fact_ids.length&&binding.length===1,'PRODUCT_SCENARIO_RAW_SCOPE');
     const b=binding[0],sowing_receipt=e.kind==='SOWING_RECEIPT'?work.receipts.find(r=>r.prepared.kind==='SOWING'):undefined;
     const {raw_fact_ids,...event}=e;
     const selected=admitSimulatedScenarioObservationV1({calendar:calendar!,expected_calendar_sha256:calendarHash!,window:{scope,program_fact_id:scope.program_fact_id,approval_ref:approval,not_before_ms:config.scenario_not_before_ms!,valid_until_ms:until,test_only:true,production_hold:true,physical_execution:false,action_authority:false},wall_now_ms:config.clock(),grant_current:grant(),as_of_modeled_day,prior,event:{...event,rows,binding:{tenant_id:b.tenant_id,field_id:b.field_id,device_id:b.device_id,bound_at_ms:Number(b.bound_ts_ms)}},...(sowing_receipt?{sowing_receipt}:{})});
     if(selected.status==='HOLD')throw Error(selected.reason);
     if(selected.status==='ADMITTED'){need(grant(),'PRODUCT_SCENARIO_GRANT_REVOKED');await append(c,{kind:'SCENARIO_DAY',ordinal:selected.history.admissions.length,admission:selected.admission});}
     prior=selected.history;
    }
    need(grant(),'PRODUCT_SCENARIO_GRANT_REVOKED');
    return prior!;
   },true);
  },
  readCalendarHistory:()=>connection(calendarHistory),
  async projectCalendarThermal(input:Omit<SimulatedSowingThermalInputV1,'receipt'>){
   need(calendar&&grant(),'PRODUCT_SCENARIO_THERMAL_ADMISSION_REQUIRED');
   return connection(async c=>{
    const h=await calendarHistory(c),receipt=(await workOperations(c)).receipts.find(r=>r.prepared.kind==='SOWING'),sown=h?.admissions.find(a=>a.kind==='SOWING_RECEIPT');
    if(!h||!receipt||!sown||sown.sowing_receipt_id!==receipt.receipt_id||input.calendar.modeled_sowing_day!==sown.modeled_day||input.calendar.sowing_admission_sha256!==sown.admission_sha256||h.admissions.at(-1)?.modeled_day!==input.calendar.logical_as_of.slice(0,10)||!scopeMatch(input.scope,scope)||input.program_fact_id!==scope.program_fact_id||input.crop_code!==calendar!.crop_code||input.calendar.local_time_zone!=='UTC')throw Error('PRODUCT_SCENARIO_THERMAL_SCOPE');
    for(const d of input.history.days){
     const a=h.admissions.find(a=>a.kind==='OBSERVATION'&&a.primary_raw_fact_id===d.raw_fact_ref&&a.modeled_day>d.local_date&&a.raw_refs.includes(d.raw_fact_ref+':'+d.raw_fact_sha256));
     need(a&&a.modeled_day<=input.calendar.logical_as_of.slice(0,10),'PRODUCT_SCENARIO_THERMAL_HISTORY_NOT_ADMITTED');
     // Verify both independently retained extrema from the exact admitted raw
     // values. A source adapter may not fabricate max from the min or vice versa.
     const ids=a.raw_refs.map(r=>r.split(':')[0]),rr=(await c.query('SELECT fact_id,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[ids])).rows;
     const min=rr.filter(r=>r.record_json?.payload?.metric==='daily_min_temp_f'),max=rr.filter(r=>r.record_json?.payload?.metric==='daily_max_temp_f');
     need(min.length===1&&max.length===1&&min[0].record_json.payload.value===d.min_temp_f&&max[0].record_json.payload.value===d.max_temp_f&&min[0].record_json.payload.unit==='degF'&&max[0].record_json.payload.unit==='degF'&&a.raw_refs.includes(min[0].fact_id+':'+digest([d.min_temp_f,'degF',a.wall_observed_at_ms]))&&a.raw_refs.includes(max[0].fact_id+':'+digest([d.max_temp_f,'degF',a.wall_observed_at_ms])),'PRODUCT_SCENARIO_THERMAL_RAW_VALUE_MISMATCH');
    }
    const p=projectManagerModeledSowingThermalV1({...input,receipt});if(p.status==='HOLD')return p;
    need(grant(),'PRODUCT_SCENARIO_GRANT_REVOKED');
    const previous=await latestScenarioThermal(c);
    if(previous)need(previous.cultivar_id===p.cultivar_id&&previous.policy_reference.content_sha256===p.policy_reference.content_sha256&&previous.calendar.sowing_admission_sha256===p.calendar.sowing_admission_sha256&&previous.calendar.logical_as_of<=p.calendar.logical_as_of,'PRODUCT_SCENARIO_THERMAL_POLICY_OR_TIME_CHANGED');
    if(previous?.result_sha256!==p.result_sha256)await append(c,{kind:'SCENARIO_THERMAL',result:p,history_sha256:h.history_sha256,history_count:h.admissions.length});
    return p;
   },true);
  },

  // Recompute the harvest reference only on the current exact admitted raw
  // day, using the original sowing receipt and previously verified thermal
  // input. It is a technical review and never a harvest command.
  async projectCalendarHarvestReview(input:Omit<SimulatedHarvestTechnicalReviewInputV1,'thermal'|'wall_as_of_ms'>&{thermal:Omit<SimulatedSowingThermalInputV1,'receipt'>},sourceCurrent?:()=>boolean,decisionReview=false){
   need(calendar&&grant(),'PRODUCT_SCENARIO_HARVEST_REVIEW_ADMISSION_REQUIRED');
   need((season===undefined||typeof sourceCurrent==='function')&&(!sourceCurrent||sourceCurrent()),'HARVEST_REFERENCE_SOURCE_PERMISSION_NOT_CURRENT');
   return connection(async c=>{
    const h=await calendarHistory(c),work=await workOperations(c),receipt=work.receipts.find(r=>r.prepared.kind==='SOWING'),thermal=await latestScenarioThermal(c);
    need(h&&receipt&&thermal&&input.source.valid_until_ms<=until&&input.source.approved_at_ms>=config.scenario_not_before_ms!&&scopeMatch(input.scope,scope)&&input.program_fact_id===scope.program_fact_id&&input.logical_day===h.admissions.at(-1)?.modeled_day,'PRODUCT_SCENARIO_HARVEST_REVIEW_SCOPE');
    const polygon=(await c.query('SELECT updated_ts_ms,polygon_geojson_json FROM public.field_polygon_v1 WHERE tenant_id=$1 AND field_id=$2',[scope.tenant_id,scope.field_id])).rows,program=(await c.query('SELECT record_json FROM public.facts WHERE fact_id=$1',[scope.program_fact_id])).rows;
    need(polygon.length===1&&digest(polygon[0])===input.boundary_sha256&&program.length===1&&program[0].record_json?.payload?.crop_code===input.crop_code&&program[0].record_json?.payload?.targets?.yield_target_basis?.product_type===input.product_type,'PRODUCT_SCENARIO_HARVEST_REVIEW_BOUNDARY_OR_PRODUCT_CHANGED');
    const checked={...input,wall_as_of_ms:config.clock(),thermal:{...input.thermal,receipt}};
    const projected=projectManagerModeledSowingThermalV1(checked.thermal);
    need(projected.status==='SIMULATED_THERMAL_MODEL_REFERENCE'&&projected.result_sha256===thermal.result_sha256,'PRODUCT_SCENARIO_HARVEST_REVIEW_THERMAL_NOT_CURRENT');
    const relevant=h.admissions.filter(a=>a.kind==='OBSERVATION'&&a.modeled_day===input.logical_day&&[...input.kernel.samples.map(v=>v.raw_fact_ref),input.phenology.sample_ref,input.access.source_ref,input.weather.source_ref,input.equipment.source_ref].includes(a.primary_raw_fact_id));
    const ids=[...new Set(relevant.flatMap(a=>a.raw_refs.map(r=>r.split(':')[0])))],devices=[...new Set(relevant.map(a=>a.device_id))];
    const rows=(await c.query('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[ids])).rows,bindings=(await c.query('SELECT tenant_id,field_id,device_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=ANY($2::text[])',[scope.tenant_id,devices])).rows.map(b=>({...b,bound_at_ms:Number(b.bound_ts_ms)}));
    need(rows.length===ids.length&&verifySimulatedHarvestRawBindingV1(checked,calendar!,h,rows,bindings),'PRODUCT_SCENARIO_HARVEST_REVIEW_RAW_NOT_CURRENT');
    const storedInput:SimulatedHarvestTechnicalReviewInputV1=JSON.parse(JSON.stringify(checked));
    const p=projectManagerSimulatedHarvestTechnicalReviewV1(storedInput);need(!sourceCurrent||sourceCurrent(),'HARVEST_REFERENCE_SOURCE_PERMISSION_NOT_CURRENT');if(p.status==='HOLD'){await recordScenarioReviewHold(c,h,'HARVEST',p.reason,checked,decisionReview?projectManagerSimulatedHarvestDecisionHoldV1({technical_reference:p}):undefined,sourceCurrent);return p;}
    need(grant(),'PRODUCT_SCENARIO_GRANT_REVOKED');
    const previous=await latestScenarioHarvestReview(c);
    if(previous)need(previous.logical_day<=p.logical_day&&previous.cultivar_id===p.cultivar_id&&previous.boundary_sha256===p.boundary_sha256,'PRODUCT_SCENARIO_HARVEST_REVIEW_SCOPE_CHANGED');
    need(!sourceCurrent||sourceCurrent(),'HARVEST_REFERENCE_SOURCE_PERMISSION_NOT_CURRENT');
    if(previous?.result_sha256!==p.result_sha256)await append(c,{kind:'SCENARIO_HARVEST_REVIEW',result:p,input:storedInput,history_sha256:h.history_sha256,history_count:h.admissions.length});
    need(!sourceCurrent||sourceCurrent(),'HARVEST_REFERENCE_SOURCE_PERMISSION_NOT_CURRENT');return p;
   },true);
  },

  // A current R6 modeled reference may require further technical evidence
  // or lack independent scientific scheduling/effect qualification. Retain
  // its explicit HOLD in the original journal, never a harvest work claim.
  async projectCalendarHarvestDecisionHold(input:{technical_review_sha256?:string|null;raw_hold_reason?:string|null},sourceCurrent?:()=>boolean){
   need(calendar&&grant(),'PRODUCT_SCENARIO_HARVEST_DECISION_ADMISSION_REQUIRED');
   return connection(async c=>{
    const h=await calendarHistory(c),thermal=await latestScenarioThermal(c),sown=(await workOperations(c)).receipts.find(r=>r.prepared.kind==='SOWING'),modeled_day=h?.admissions.at(-1)?.modeled_day;
    need(h&&modeled_day&&thermal&&sown&&thermal.modeled_sowing_receipt.receipt_id===sown.receipt_id&&thermal.calendar.logical_as_of.slice(0,10)===modeled_day&&thermal.stage.resolved_biological_stage==='R6_OR_LATER_MODEL_ESTIMATE','PRODUCT_SCENARIO_HARVEST_DECISION_THERMAL_NOT_CURRENT');
    let technical:ScenarioHarvestReference|null=null;
    if(input.technical_review_sha256){
     need(!input.raw_hold_reason&&(season===undefined||typeof sourceCurrent==='function')&&(!sourceCurrent||sourceCurrent()),'HARVEST_REFERENCE_SOURCE_PERMISSION_NOT_CURRENT');
     technical=await latestScenarioHarvestReview(c);
     need(technical&&technical.result_sha256===input.technical_review_sha256&&technical.logical_day===modeled_day&&technical.thermal_result_sha256===thermal.result_sha256,'PRODUCT_SCENARIO_HARVEST_DECISION_REFERENCE_NOT_CURRENT');
    }
    const decision=projectManagerSimulatedHarvestDecisionHoldV1({technical_reference:technical,raw_hold_reason:input.raw_hold_reason});
    need(grant()&&(!technical||!sourceCurrent||sourceCurrent()),'PRODUCT_SCENARIO_GRANT_OR_HARVEST_SOURCE_CHANGED');
    await recordScenarioReviewHold(c,h,'HARVEST',decision.reason,{thermal_sha256:thermal.result_sha256,technical_review_sha256:decision.technical_review_sha256,raw_hold_reason:input.raw_hold_reason??null},decision,technical?sourceCurrent:undefined);
    return decision;
   },true);
  },
  // A missing independent reference permission is not an agronomic stage
  // or zero requirement. Record a no-action reason only when the actual
  // same-day admitted N review role observations exist in this calendar.
  async projectCalendarNTopInputHold(reason:'N_TOP_REFERENCE_SOURCE_ADMISSION_REQUIRED'|'N_TOP_SOURCE_PERMISSION_NOT_CURRENT'|'N_TOP_REFERENCE_INPUTS_NOT_CURRENT'|'N_TOP_REFERENCE_PLAN_OR_RESOURCE_NOT_CURRENT'){
   need(calendar&&grant()&&['N_TOP_REFERENCE_SOURCE_ADMISSION_REQUIRED','N_TOP_SOURCE_PERMISSION_NOT_CURRENT','N_TOP_REFERENCE_INPUTS_NOT_CURRENT','N_TOP_REFERENCE_PLAN_OR_RESOURCE_NOT_CURRENT'].includes(reason),'PRODUCT_SCENARIO_N_TOP_INPUT_HOLD_INVALID');
   return connection(async c=>{
    const h=await calendarHistory(c),day=h?.admissions.at(-1)?.modeled_day,now=config.clock();
    if(!h||!day||!h.admissions.some(a=>a.kind==='SOWING_RECEIPT'))return null;
    const roles=['leaf_collar_count','sample_nmin','n_top_trafficable','n_top_weather_access'];const rows:SimulatedScenarioAdmissionV1[]=[];
    for(const metric of roles){
     const a=h.admissions.filter(x=>x.kind==='OBSERVATION'&&x.modeled_day===day&&x.primary_metric===metric).at(-1),binding=a&&calendar!.bindings.find(x=>x.device_id===a.device_id);
     if(!a||!binding||!binding.observations.some(x=>x.metric===metric)||a.wall_observed_at_ms>now||now-a.wall_observed_at_ms>=binding.max_age_ms)return null;
     const b=(await c.query('SELECT tenant_id,field_id,device_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2',[scope.tenant_id,a.device_id])).rows;
     if(b.length!==1||b[0].tenant_id!==scope.tenant_id||b[0].field_id!==scope.field_id||b[0].device_id!==a.device_id||Number(b[0].bound_ts_ms)!==a.device_bound_at_ms)return null;
     rows.push(a);
    }
    if(new Set(rows.map(x=>x.device_id)).size!==roles.length)return null;
    await recordScenarioReviewHold(c,h,'N_TOP',reason,{role_admission_sha256:rows.map(x=>x.admission_sha256)});
    return {status:'HOLD' as const,reason,test_only:true as const,physical_execution:false as const,action_authority:false as const};
   },true);
  },
  // The exact science/plan/resources are obtained by a fresh service-reader
  // call inside the controller. Only independent test evidence is supplied by
  // the simulator adapter; the journal rechecks its current raw bytes.
  async projectCalendarNTopReview(evidence:ScenarioNTopEvidenceV1,reference:ScenarioNTopSourceV1,sourceCurrent?:()=>boolean){
   need(calendar&&calendarHash&&grant(),'PRODUCT_SCENARIO_N_TOP_ADMISSION_REQUIRED');
   need((season===undefined||typeof sourceCurrent==='function')&&(!sourceCurrent||sourceCurrent()),'N_TOP_SOURCE_PERMISSION_NOT_CURRENT');
   return connection(async c=>{
    const h=await calendarHistory(c),now=config.clock(),work=await workOperations(c),day=h?.admissions.at(-1)?.modeled_day;
    need(h&&day&&calendar!.crop_code==='CORN'&&h.admissions.some(a=>a.kind==='SOWING_RECEIPT'),'PRODUCT_SCENARIO_N_TOP_HISTORY_REQUIRED');
    const readRaw=async(sourceRef:string,checks:{metric:string;unit:string;value:unknown}[])=>{
     const selected=h.admissions.filter(a=>a.source_event_ref===sourceRef&&a.modeled_day===day&&a.kind==='OBSERVATION');if(selected.length!==1)return false;
     const a=selected[0],b=calendar!.bindings.find(x=>x.device_id===a.device_id),row=(await c.query('SELECT tenant_id,field_id,device_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2',[scope.tenant_id,a.device_id])).rows;
     if(!b||row.length!==1||row[0].field_id!==scope.field_id||Number(row[0].bound_ts_ms)!==a.device_bound_at_ms||now<a.wall_observed_at_ms||now-a.wall_observed_at_ms>=b.max_age_ms)return false;
     const rows=(await c.query('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[a.raw_refs.map(r=>r.split(':')[0])])).rows;
     return checks.every(x=>rows.filter(r=>{const j=r.record_json,p=j?.payload;return r.source===b.source&&j.type==='raw_telemetry_v1'&&j.entity?.tenant_id===scope.tenant_id&&j.entity?.device_id===a.device_id&&p.source_lane==='SIMULATED_DEV_ONLY'&&p.is_simulated===true&&p.formal_eligible===false&&p.ts_ms===a.wall_observed_at_ms&&p.metric===x.metric&&p.unit===x.unit&&p.value===x.value&&a.raw_refs.includes(r.fact_id+':'+digest([x.value,x.unit,a.wall_observed_at_ms]));}).length===1);
    };
    const {stage,sample,credits,access}=evidence;
    need(await readRaw(stage.independent_observation_ref,[{metric:'leaf_collar_count',unit:'count',value:stage.leaf_collars},{metric:'exceptionally_cold_wet_spring',unit:'bool',value:true},{metric:'low_mineralization_concern',unit:'bool',value:true}])&&await readRaw(sample.independent_observation_ref,[{metric:'sample_nmin',unit:'kg_N/ha',value:sample.value},{metric:'sample_depth_top',unit:'cm',value:sample.depth_top_cm},{metric:'sample_depth_bottom',unit:'cm',value:sample.depth_bottom_cm},{metric:'sample_row_distance',unit:'cm',value:sample.distance_from_row_cm}]),'PRODUCT_SCENARIO_N_TOP_RAW_EVIDENCE_NOT_CURRENT');
    // For this bounded simulation the only effective credit is the original
    // base receipt already included in the later soil sample. Additional
    // post-sample credit needs its own independently verified ledger port.
    need(credits.entries.every(x=>x.kind==='BASE_N'&&x.disposition==='IN_SAMPLE_EXCLUDED')&&credits.other_committed_effective_n_kg_ha===0,'PRODUCT_SCENARIO_N_TOP_EXTERNAL_CREDIT_UNVERIFIED');
    need(access.windows.length===1&&await readRaw(access.field_access_ref.fact_id,[{metric:'n_top_trafficable',unit:'bool',value:true}])&&await readRaw(access.weather_ref.fact_id,[{metric:'n_top_weather_access',unit:'bool',value:true},{metric:'n_top_window_start',unit:'epoch_ms',value:access.windows[0].start_ms},{metric:'n_top_window_end',unit:'epoch_ms',value:access.windows[0].end_ms}]),'PRODUCT_SCENARIO_N_TOP_ACCESS_NOT_CURRENT');
    const checked:SimulatedNTopReviewInputV1={...reference,...evidence,scope,program_fact_id:scope.program_fact_id,crop_code:'CORN',calendar_sha256:calendarHash!,calendar:calendar!,timeline:h,as_of_modeled_day:day,wall_now_ms:now,grant_until_ms:until,grant_current:grant(),previous_base_receipts:work.receipts.filter(r=>r.prepared.kind==='BASE_FERTILIZATION')};
    // Persist only the JSON round-trippable exact input. The native preview
    // may contain optional undefined properties; the underlying science digest
    // and resulting reference must still verify after canonicalization.
    const storedInput:SimulatedNTopReviewInputV1=JSON.parse(JSON.stringify(checked));
    const p=projectSimulatedNTopReviewSlotV1(storedInput);need(!sourceCurrent||sourceCurrent(),'N_TOP_SOURCE_PERMISSION_NOT_CURRENT');if(p.status==='HOLD'){await recordScenarioReviewHold(c,h,'N_TOP',p.reason,checked,undefined,sourceCurrent);return p;}
    need(grant(),'PRODUCT_SCENARIO_GRANT_REVOKED');
    const previous=await latestScenarioNTopReview(c);
    if(previous)need(previous.modeled_day<=p.modeled_day,'PRODUCT_SCENARIO_N_TOP_TIME_CHANGED');
    need(!sourceCurrent||sourceCurrent(),'N_TOP_SOURCE_PERMISSION_NOT_CURRENT');
    if(previous?.review_sha256!==p.review_sha256)await append(c,{kind:'SCENARIO_N_TOP_REVIEW',result:p,input:storedInput,history_sha256:h.history_sha256,history_count:h.admissions.length});
    need(!sourceCurrent||sourceCurrent(),'N_TOP_SOURCE_PERMISSION_NOT_CURRENT');return p;
   },true);
  },

  checkpoint:{readCheckpoint:()=>connection(latestCheckpoint),async persist(expected:number,next:Checkpoint){
   validCheckpoint(next,scope,approval,until,config.continuous_reference===true);need(next.revision===expected+1&&next.revision<=3602,'PRODUCT_MODEL_CHECKPOINT_CAS');if(next.state!=='STOPPED')need(grant(),'PRODUCT_MODEL_GRANT_REVOKED');
   await connection(async c=>{const prev=await latestCheckpoint(c);need((prev?.revision??0)===expected&&prev?.state!=='STOPPED','PRODUCT_MODEL_CHECKPOINT_CAS');if(next.state!=='STOPPED')need(grant(),'PRODUCT_MODEL_GRANT_REVOKED');await append(c,{kind:'CHECKPOINT',revision:next.revision,checkpoint:next});},true);
  }},
  async claim(receiptId:string,reservation?:AutonomousVirtualReservationV1){
   if(!id(receiptId)||!grant()||capabilitySet!==undefined&&!config.host_epoch)return {status:'UNKNOWN' as const};
   return connection(async c=>{const o=await operations(c);
    const recorded=o.receipts.find(r=>r.receipt_id===receiptId);
    if(recorded)return sameCycleReservation(reservation,recorded)?{status:'RECORDED' as const,receipt:recorded}:{status:'UNKNOWN' as const};
    if(o.pending.length||o.claims.length>=limit||!grant()||capabilitySet!==undefined&&await previousCapabilitySetActivity(c)||(await workOperations(c)).pending.length||combination!==undefined&&((await harvestModelOperations(c)).pending.length||await previousCombinationActivity(c)))return {status:'UNKNOWN' as const};
    const checkpoint=limit>1||calendar||generic!==undefined?await latestCheckpoint(c):null;
    if(calendar){const h=await calendarHistory(c),last=h?.admissions.at(-1);if(!last||!h?.admissions.some(a=>a.kind==='SOWING_RECEIPT')||last.source_event_ref!==reservation?.source_event_ref)return {status:'UNKNOWN' as const};}
    if((limit>1||season!==undefined||generic!==undefined)&&(!checkpoint||checkpoint.state!=='REVIEW_REQUIRED'||checkpoint.reason!=='IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED'||checkpoint.source_event_ref!==reservation?.source_event_ref))return {status:'UNKNOWN' as const};
    if((limit>1||season!==undefined||generic!==undefined)&&(!reservation||!id(reservation.source_event_ref)||!Number.isFinite(reservation.water_m3)||reservation.water_m3<=0||o.used+reservation.water_m3>config.max_model_water_m3+1e-7||o.claims.some(c=>c.reservation?.source_event_ref===reservation.source_event_ref)))return {status:'UNKNOWN' as const};
    if(combination!==undefined){
     const partition=await currentCapabilityPartition(c,reservation?.combination_evidence,checkpoint,o,await harvestModelOperations(c)),f=reservation?.combined_irrigation_footprint;
     if(!partition||!f||!reservation?.cycle_proof||![f.resource_ref,f.facility_ref,f.device_binding_ref,f.device_id,f.valve_id].every(id)||!Object.entries(f).every(([k,v])=>partition.proof.irrigation[k as keyof CombinedIrrigationFootprintV1]===v)||
       f.facility_ref!==reservation.model_selection?.facility_ref||f.device_binding_ref!==reservation.model_selection?.device_binding_ref||checkpoint?.plan_review?.lines.filter(l=>l.candidate_id==='IRRIGATION_REVIEW'&&l.resource_ref===f.resource_ref).length!==1||
       partition.harvestObservedAt!==null&&Date.parse(reservation.cycle_proof.logical_time)<partition.harvestObservedAt)return {status:'UNKNOWN' as const};
    }else if(reservation?.combination_evidence||reservation?.combined_irrigation_footprint)return {status:'UNKNOWN' as const};
    if(generic!==undefined){
     const proof=reservation?.cycle_proof,m=reservation?.model_selection,p=checkpoint?.plan_review,last=o.receipts.at(-1);
     if(!reservation||!validGenericReservation(reservation,o.receipts)||!validAutonomousClosedHourCycleProofV1(proof,reservation.source_event_ref,config.clock())||Date.parse(proof.logical_time)<config.scenario_not_before_ms!||!nextGenericAutonomousClosedHourCycleV1(proof,o.receipts)||!validCycleSelection(m)||!p||p.source_science_sha256!==m!.source_science_sha256||p.resource_source_ref!==m!.resource_source_ref||genericModeledDailyDepthV1(proof,o.receipts)+m!.selected_gross_depth_mm>m!.plan_daily_limit_mm+1e-7||reservation.sowing_transition_proof!==undefined||(capabilitySet===undefined?reservation.generic_sowing_effect_proof!==undefined:!await verifiedGenericSowingEffect(c,reservation.generic_sowing_effect_proof,proof,true))||last&&!await verifyPriorGenericEffect(c,last,proof))return {status:'UNKNOWN' as const};
    }else if(multi!==undefined||season!==undefined){
     const proof=reservation?.cycle_proof,m=reservation?.model_selection,p=checkpoint?.plan_review;
     if(!reservation||!validAutonomousClosedHourCycleProofV1(proof,reservation.source_event_ref,config.clock())||Date.parse(proof.logical_time)<config.scenario_not_before_ms!||!nextAutonomousClosedHourCycleV1(proof,o.receipts)||!validCycleSelection(m)||!p||p.source_science_sha256!==m!.source_science_sha256||p.resource_source_ref!==m!.resource_source_ref||o.receipts.reduce((n,r)=>n+r.simulation.approved_depth_mm,0)+m!.selected_gross_depth_mm>m!.plan_daily_limit_mm+1e-7||(season===undefined?reservation.sowing_transition_proof!==undefined:!await verifiedCombinedSowing(c,reservation.sowing_transition_proof,proof,true)))return {status:'UNKNOWN' as const};
    }else if(reservation?.generic_model_approval_ref!==undefined||reservation?.generic_cost!==undefined||reservation?.cycle_proof!==undefined||reservation?.sowing_transition_proof!==undefined||reservation?.model_selection!==undefined)return {status:'UNKNOWN' as const};
    await append(c,{kind:'CLAIM',receipt_id:receiptId,...(reservation?{reservation}: {})});if(combination!==undefined)need(!!await currentCapabilityPartition(c,reservation?.combination_evidence,checkpoint,o,await harvestModelOperations(c)),'PRODUCT_GENERIC_COMBINATION_PARTITION_CHANGED');return {status:'CLAIMED' as const};
   },true);
  },
  async claimWork(prepared:PreparedSimulatedMeasureV1,sourceCurrent?:()=>boolean,preclaimBudget?:ModeledMeasurePreclaimBudgetV1){
   validateWork(prepared);if(sowing!==undefined&&!config.host_epoch||!grant()||config.clock()>=prepared.valid_until_ms||preclaimBudget&&!modeledMeasurePreclaimBudgetCurrentV1(prepared,preclaimBudget,config.clock()))return {status:'UNKNOWN' as const};
   return connection(async c=>{
    const w=await workOperations(c);
    const prior=w.receipts.find(r=>r.prepared.candidate_id===prepared.candidate_id);
    if(prior)return {status:'RECORDED' as const,receipt:prior};
    if(w.pending.length||(await operations(c)).pending.length||capabilitySet!==undefined&&((await operations(c)).claims.length>0||harvest!==undefined&&(await harvestModelOperations(c)).models.length>0||await previousCapabilitySetActivity(c))||!grant()||config.clock()>=prepared.valid_until_ms)return {status:'UNKNOWN' as const};
    const cp=await latestCheckpoint(c),line=cp?.plan_review?.lines.find(x=>x.candidate_id===prepared.candidate_id);
    if(line?.future_sowing_forecast_only!==undefined||line?.reason==='INDEPENDENT_FUTURE_SOWING_FORECAST_REFERENCE_ONLY_NOT_EXECUTION')return {status:'UNKNOWN' as const};
    const jointCurrent=!!prepared.joint_side_band_p&&!!cp?.plan_review&&validJointPInPlanV1(prepared.joint_side_band_p.qualification,cp.plan_review,prepared.source_event_ref,config.clock())&&await retainedJointSideBandPProofV1(c,prepared.joint_side_band_p.qualification);
    if(prepared.joint_side_band_p&&!jointCurrent||cp?.plan_review&&unsupportedWorkDependencyV1(cp.plan_review,prepared.candidate_id,jointCurrent))return {status:'UNKNOWN' as const};
    const isTop=top!==undefined&&prepared.kind==='TOP_DRESSING_SIMULATION';
    const isBand=band!==undefined&&prepared.kind==='BASE_FERTILIZATION',isSow=sowing!==undefined&&prepared.kind==='SOWING';
    if(isBand){const q=prepared.model_spring_band_n;if(w.receipts.some(r=>r.prepared.kind==='SOWING')||!sourceCurrent?.()||!validModeledSpringBandNQualificationV1(q,scope,scope.program_fact_id,config.clock())||q.model_work_approval_ref!==band||!await retainedModeledSpringBandNProofV1(c,q)||config.clock()+q.minimum_execution_budget_ms>=prepared.valid_until_ms)return {status:'UNKNOWN' as const};}
    if(isSow){
     const proof=prepared.model_sowing_proof;if(!proof||!await verifiedSpringBandNEffects(c,w.receipts,true,proof.observed_at_ms))return {status:'UNKNOWN' as const};
     if(!proof||!sourceCurrent?.()||!validModeledSowingSourceProofV1(proof,prepared,config.clock(),sowing)||!await retainedModeledSowingProofV1(c,proof)||config.clock()+proof.minimum_execution_budget_ms>=prepared.valid_until_ms)return {status:'UNKNOWN' as const};
     // No new same-season sowing via a Plan successor or reauthorization;
     // unknown/prior claim remains reserved and cannot be replayed.
     const older=await c.query("SELECT fact_id FROM public.facts WHERE source=$1 AND record_json->>'type'=$2 AND "+keys.slice(0,5).map((k,i)=>"record_json#>>'{payload,"+k+"}'=$"+(i+3)).join(' AND ')+" AND record_json#>>'{payload,kind}'='WORK_CLAIM' AND record_json#>>'{payload,body,event,prepared,candidate_id}'='SOWING_REFERENCE' LIMIT 1",[productModelSource,productModelType,...keys.slice(0,5).map(k=>scope[k])]);if(older.rows.length)return {status:'UNKNOWN' as const};
    }
    if(calendar){const h=await calendarHistory(c);if(!h?.admissions.some(a=>a.source_event_ref===prepared.source_event_ref&&a.modeled_day===h.admissions.at(-1)?.modeled_day))return {status:'UNKNOWN' as const};
     if(isTop){if(!sourceCurrent?.()||!await modeledTopCurrentInJournal(c,prepared,w.receipts)||!sourceCurrent())return {status:'UNKNOWN' as const};}
     else if(h.admissions.some(a=>a.kind==='SOWING_RECEIPT'))return {status:'UNKNOWN' as const};
    }
    if(!cp||cp.state==='STOPPED'||cp.source_event_ref!==prepared.source_event_ref||cp.plan_review?.semantic_sha256!==prepared.plan_semantic_sha256||cp.plan_review?.source_science_sha256!==prepared.science_sha256||cp.plan_review?.resource_source_ref!==prepared.resource_source_ref||line?.status!=='CONDITIONAL_SCHEDULE_REFERENCE'||digest(line.engineering_qualification??null)!==digest(prepared.engineering_qualification??null)||line.required_quantity!==prepared.quantity||line.quantity_unit!==prepared.quantity_unit||line.science_window_ref!==prepared.science_window_ref||digest(line.proposed_window)!==digest(prepared.proposed_window))return {status:'UNKNOWN' as const};
    if(isBand&&(digest(line.modeled_spring_band_n??null)!==digest(prepared.model_spring_band_n??null)||digest(line.measure)!==prepared.model_spring_band_n!.measure_sha256||!cp.plan_review.work_dependency_references?.some(d=>d.candidate_id===prepared.candidate_id&&d.relation==='BEFORE'&&d.content_sha256===prepared.model_spring_band_n!.dependency_sha256)))return {status:'UNKNOWN' as const};
    if(isSow&&(digest(line.measure)!==prepared.model_sowing_proof!.measure_sha256||cp.plan_review.lines.some(x=>x.candidate_id!==prepared.candidate_id&&['PREPARATION','SOWING'].includes(x.phase)&&x.status!=='NO_WORK_NEEDED'&&!(jointCurrent&&x.candidate_id==='P_BASE_REFERENCE'))))return {status:'UNKNOWN' as const};
    if(preseason!==undefined){
     if(!isTop&&(w.receipts.some(r=>r.prepared.kind==='SOWING')||prepared.kind==='SOWING'&&!currentPreseasonBaseSatisfiedV1(cp.plan_review,w.receipts)))return {status:'UNKNOWN' as const};
    }
    // Reauthorization of the same Program cannot silently repeat sowing or
    // the same base application. Prior unknown claims also prevent re-run.
    const previous=(await c.query("SELECT record_json FROM public.facts WHERE "+where+" AND record_json#>>'{payload,kind}'='WORK_CLAIM' AND record_json#>>'{payload,body,event,prepared,candidate_id}'=$10 LIMIT 1",[productModelSource,productModelType,...keys.map(k=>scope[k]),prepared.candidate_id])).rows;
    if(previous.length)return {status:'UNKNOWN' as const};
    if(isTop&&!sourceCurrent?.())return {status:'UNKNOWN' as const};
    const modelBudget=prepared.model_sowing_proof?.minimum_execution_budget_ms??prepared.model_spring_band_n?.minimum_execution_budget_ms;
    if(isSow||isBand){
     if(!sourceCurrent?.()||config.clock()+modelBudget!>=prepared.valid_until_ms)return {status:'UNKNOWN' as const};
     if(preclaimBudget&&!modeledMeasurePreclaimBudgetCurrentV1(prepared,preclaimBudget,config.clock()))return {status:'NO_NEW_CLAIM' as const,reason:modeledMeasurePreclaimBudgetReasonV1(prepared)};
     await c.query('SAVEPOINT modeled_sowing_claim_budget');
    }
    await append(c,{kind:'WORK_CLAIM',prepared});
    if(isSow||isBand){
     const sourceLive=!!sourceCurrent?.()&&grant()&&config.clock()+modelBudget!<prepared.valid_until_ms;
     const budgetLive=!preclaimBudget||modeledMeasurePreclaimBudgetCurrentV1(prepared,preclaimBudget,config.clock());
     if(!sourceLive||!budgetLive){await c.query('ROLLBACK TO SAVEPOINT modeled_sowing_claim_budget');await c.query('RELEASE SAVEPOINT modeled_sowing_claim_budget');return sourceLive?{status:'NO_NEW_CLAIM' as const,reason:modeledMeasurePreclaimBudgetReasonV1(prepared)}:{status:'UNKNOWN' as const};}
     await c.query('RELEASE SAVEPOINT modeled_sowing_claim_budget');
    }
    if(isTop)need(sourceCurrent?.()&&config.clock()<prepared.valid_until_ms,'PRODUCT_N_TOP_MODELED_WINDOW_EXPIRED');return {status:'CLAIMED' as const};
   },true);
  },
  // New typed capability uses the ORIGINAL field lock, current Plan
  // checkpoint, durable consent and host epoch. No old capacity receipt is
  // a harvest effect, and no proposed cap is a measured wet-grain mass.
  async claimHarvest(input:{source_event_ref:string;window:HarvestModelWindow;before_state:SimulatedHarvestDeviceStateV1;combination_evidence?:CapabilityPartitionRefV1},ports:HarvestModelCurrentPortsV1){
   if(harvest===undefined||!config.host_epoch||!grant()||!ports.grantCurrent())return {status:'UNKNOWN' as const,reason:'HARVEST_MODEL_AUTHORIZATION_NOT_CURRENT'};
   return connection(async c=>{
    const h=await harvestModelOperations(c),w=input.window,s=input.before_state,now=config.clock(),cp=await latestCheckpoint(c);
    const prior=h.models.find(m=>m.source_event_ref===input.source_event_ref||m.before_state.content_sha256===s.content_sha256);
    if(prior){const recorded=h.observations.find(o=>o.model_claim_ref===prior.claim.claim_ref);return recorded&&prior.source_event_ref===input.source_event_ref&&digest(prior.window)===digest(w)&&digest(prior.before_state)===digest(s)?{status:'RECORDED' as const,receipt:recorded.receipt}:{status:'UNKNOWN' as const,reason:'HARVEST_MODEL_PRIOR_CLAIM_UNRESOLVED_OR_CHANGED'};}
    if(h.pending.length||(await operations(c)).pending.length||(await workOperations(c)).pending.length||h.models.length>=config.generic_harvest_max_operations!||!grant()||!ports.grantCurrent())return {status:'UNKNOWN' as const,reason:'HARVEST_MODEL_PENDING_OR_LIMIT'};
    // Across consents never reset a virtual standing stock or consume an
    // unknown old claim. Independent cross-consent world migration is not
    // available in this narrow lane; even a completed prior consent needs
    // reconciliation before a new model world can be admitted.
    const priorConsent=(await c.query("SELECT fact_id FROM public.facts WHERE "+where+" AND record_json#>>'{payload,approval_ref}'<>$10 AND record_json#>>'{payload,kind}' IN ('HARVEST_MODEL_CLAIM','HARVEST_OBSERVATION') LIMIT 1",[productModelSource,productModelType,...keys.map(k=>scope[k]),approval])).rows;
    if(priorConsent.length||await previousCombinationActivity(c)||await previousCapabilitySetActivity(c))return {status:'UNKNOWN' as const,reason:'HARVEST_MODEL_PRIOR_CONSENT_RECONCILIATION_REQUIRED'};
    const plan=cp?.plan_review,line=plan?.lines.filter(x=>x.candidate_id==='TEST_ONLY_HARVEST_WORK'),l=line?.[0],q=l?.engineering_qualification;
    if(!cp||cp.state==='STOPPED'||cp.source_event_ref!==input.source_event_ref||!plan||plan.status!=='REFERENCE_ARRANGEMENT'||plan.resource_status!=='SIMULATED_RESOURCE_REFERENCE_CURRENT'||line?.length!==1||l?.status!=='CONDITIONAL_SCHEDULE_REFERENCE'||l.action_authority!==false||l.quantity_unit!=='KG_HARVEST_CAPACITY'||l.measure.kind!=='HARVEST_SIMULATION'||!l.proposed_window||!q||!validModeledHarvestQualificationV1(q)||l.science_window_ref!==q.contract_sha256||l.required_quantity!==q.quantity||typeof l.resource_available_quantity!=='number'||l.resource_available_quantity<q.quantity||l.shortfall_quantity!==0||!id(l.resource_ref)||!id(plan.resource_source_ref)||!hash(plan.source_science_sha256)||!hash(plan.semantic_sha256)||now<l.proposed_window.start_ms||now>=l.proposed_window.end_ms||!validHarvestWindow(w)||!validHarvestState(s,w,now)||(!h.models.length?s.revision!==0:!h.effects.some(e=>e.effect.claim_ref===h.models.at(-1)!.claim.claim_ref&&digest(e.effect.after_state)===digest(s))))return {status:'UNKNOWN' as const,reason:'HARVEST_MODEL_CURRENT_PLAN_WINDOW_OR_WORLD_REQUIRED'};
    if(capabilitySet!==undefined){
     const work=await workOperations(c),sows=work.receipts.filter(r=>r.prepared.kind==='SOWING'),r=sows[0],p=r?.prepared;
     if(work.pending.length||sows.length!==1||!p?.model_sowing_proof||!r.model_sowing_run||!await verifiedSpringBandNEffects(c,work.receipts,true,p.model_sowing_proof.observed_at_ms))return {status:'UNKNOWN' as const,reason:'HARVEST_MODEL_PRIOR_SOWING_EFFECT_NOT_CURRENT'};
     const rows=(await c.query('SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE fact_id=$1 LIMIT 2',[input.source_event_ref])).rows,z=rows[0],j=z?.record_json,v=j?.payload,device=j?.entity?.device_id,t=new Date(z?.occurred_at).getTime();
     if(rows.length!==1||!id(device)||j.entity?.tenant_id!==scope.tenant_id||!nonnegativeInt(t)||t>w.wall_as_of_ms||t>s.observed_at_ms||t>config.clock()||device===p.device_id||device===p.joint_side_band_p?.qualification.p_device_id||work.receipts.some(v=>v.prepared.device_id===device)||v?.is_simulated!==true||v?.formal_eligible!==false)return {status:'UNKNOWN' as const,reason:'HARVEST_MODEL_POST_SOWING_SOURCE_NOT_CURRENT'};
     const rawRef=j.type==='raw_telemetry_v1'?z.fact_id:j.type==='device_observation_v1'?v.source_fact_id:null;
     if(!id(rawRef))return {status:'UNKNOWN' as const,reason:'HARVEST_MODEL_POST_SOWING_SOURCE_NOT_CURRENT'};
     const rr=(await c.query('SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE fact_id=$1 LIMIT 2',[rawRef])).rows,raw=rr[0],x=raw?.record_json,y=x?.payload,token=sha256([scope.tenant_id,device,y?.metric,t].join('|'));
     if(rr.length!==1||raw.source!=='device_simulator_v1'||x.type!=='raw_telemetry_v1'||x.entity?.tenant_id!==scope.tenant_id||x.entity?.device_id!==device||new Date(raw.occurred_at).getTime()!==t||raw.fact_id!=='raw_'+token||y.telemetry_id!==token||y.ts_ms!==t||y.value!==v.value||y.unit!==v.unit||y.metric!==v.metric||y.is_simulated!==true||y.formal_eligible!==false||y.source_lane!=='SIMULATED_DEV_ONLY'||(j.type==='device_observation_v1'?z.source!=='simulator'||!keys.slice(0,4).every(k=>j.entity?.[k]===scope[k])||v.observed_at_ts_ms!==t||v.dev_source!=='DEVICE_SIMULATOR_V1'||z.fact_id!=='obs_'+sha256([scope.tenant_id,scope.field_id,device,v.metric,t,rawRef].join('|')):z.source!=='device_simulator_v1'))return {status:'UNKNOWN' as const,reason:'HARVEST_MODEL_POST_SOWING_SOURCE_NOT_CURRENT'};
     const bs=(await c.query('SELECT field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2 LIMIT 2',[scope.tenant_id,device])).rows;
     if(bs.length!==1||bs[0].field_id!==scope.field_id||Number(bs[0].bound_ts_ms)>t||!await verifiedSowingSettlement(c,r,undefined,true,t)||!await verifiedJointPEffect(c,r,true,t-1)||await verifiedPriorSeasonWaterEffects(c)===null||!grant()||!ports.grantCurrent())return {status:'UNKNOWN' as const,reason:'HARVEST_MODEL_PRIOR_SOWING_EFFECT_NOT_CURRENT'};
     // Distinct current harvest world/resource/device must not alias the
     // independently settled input materials or placement devices.
     const material=new Set(work.receipts.flatMap(v=>[v.prepared.resource_ref,v.prepared.device_id,...(v.prepared.joint_side_band_p?[v.prepared.joint_side_band_p.qualification.p_resource_ref,v.prepared.joint_side_band_p.qualification.p_device_id]:[])]));
     if([l.resource_ref,s.world_ref,s.device_id,s.transport_id,s.wet_receiving_id,s.dryer_id,s.dry_storage_id].some(v=>material.has(v)))return {status:'UNKNOWN' as const,reason:'HARVEST_MODEL_MATERIAL_RESOURCE_CONFLICT'};
    }
    const partition=await currentCapabilityPartition(c,input.combination_evidence,cp,await operations(c),h);
    if(partition===false||partition&&(!l||partition.proof.harvest.resource_ref!==l.resource_ref||partition.proof.harvest.world_ref!==s.world_ref||[s.device_id,s.transport_id,s.wet_receiving_id,s.dryer_id,s.dry_storage_id].some(id=>!partition.proof.harvest.device_bindings.some(b=>b.device_id===id))||partition.waterAck!==null&&(w.wall_as_of_ms<partition.waterAck||s.observed_at_ms<partition.waterAck)))return {status:'UNKNOWN' as const,reason:'HARVEST_MODEL_CAPABILITY_PARTITION_NOT_CURRENT'};
    if(!await ports.windowCurrent(c,w)||!await ports.stateCurrent(c,s)||!ports.grantCurrent()||!grant())return {status:'UNKNOWN' as const,reason:'HARVEST_MODEL_INDEPENDENT_SOURCE_NOT_CURRENT'};
    const start=config.clock(),end=Math.min(until,w.valid_until_ms,s.valid_until_ms,l.proposed_window.end_ms,q.valid_until_ms,q.window.end_ms,partition?partition.proof.valid_until_ms:Infinity);
    const max_transfer_kg=Math.floor(Math.min(config.generic_harvest_max_total_kg!-h.used,q.quantity,s.recoverable_standing_wet_kg,s.transport_free_kg,s.wet_receiving_unreserved_kg,s.dryer_unreserved_kg,s.dry_storage_unreserved_kg,w.wet_route_capacity_kg,s.combine_throughput_kg_per_hour*(end-start)/3600000));
    if(!nonnegativeInt(max_transfer_kg)||max_transfer_kg<=0||start<now||start>=end)return {status:'UNKNOWN' as const,reason:'HARVEST_MODEL_NO_CURRENT_CAPACITY'};
    const body={...modelFlags,scope:{tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id,season_id:scope.season_id,program_id:scope.program_id},program_fact_id:scope.program_fact_id,approval_ref:approval,claim_ref:harvestClaimRef(s.world_ref,s.revision),world_ref:s.world_ref,device_id:s.device_id,window_sha256:w.result_sha256,before_state_sha256:s.content_sha256,max_transfer_kg,started_at_ms:start,latest_finish_ms:end};
    const claim:SimulatedHarvestDeviceClaimV1={...body,content_sha256:digest(body)};
    const model:HarvestModelClaimRecord={claim,window:w,before_state:s,qualification:q,checkpoint_revision:cp.revision,source_event_ref:input.source_event_ref,plan_semantic_sha256:plan.semantic_sha256,source_science_sha256:plan.source_science_sha256!,resource_source_ref:plan.resource_source_ref!,work_approval_ref:harvest,observation_approval_ref:config.generic_harvest_observation_approval_ref!,...(input.combination_evidence?{combination_evidence:input.combination_evidence}:{})};
    if(!validHarvestModelClaim(model)||!await ports.windowCurrent(c,w)||!await ports.stateCurrent(c,s)||!ports.grantCurrent()||!grant()||config.clock()>=end)return {status:'UNKNOWN' as const,reason:'HARVEST_MODEL_CLAIM_ADMISSION_CHANGED'};
    // The independently registered device may declare a narrowly bounded
    // wall-time budget including its actual run and evidence verification.
    // It is never a new validity lease or a synthetic completion time.
    const enoughTime=async()=>{
     if(!ports.minimumExecutionBudgetMs)return true;
     const remaining=await ports.minimumExecutionBudgetMs(c,w,s);
     return nonnegativeInt(remaining)&&remaining>0&&grant()&&ports.grantCurrent()&&config.clock()+remaining<end;
    };
    if(!await enoughTime())return {status:'UNKNOWN' as const,reason:'HARVEST_MODEL_EXECUTION_BUDGET_NOT_CURRENT'};
    if(ports.minimumExecutionBudgetMs)await c.query('SAVEPOINT harvest_claim_time_budget');
    await append(c,{kind:'HARVEST_MODEL_CLAIM',model});if(combination!==undefined)need(!!await currentCapabilityPartition(c,model.combination_evidence,cp,await operations(c),h),'PRODUCT_GENERIC_COMBINATION_PARTITION_CHANGED');need(grant()&&ports.grantCurrent()&&config.clock()<end&&await ports.windowCurrent(c,w)&&await ports.stateCurrent(c,s)&&grant()&&ports.grantCurrent()&&config.clock()<end,'PRODUCT_HARVEST_CLAIM_REVOKED');
    // This is still the same transaction. If checks consumed the required
    // budget, roll back the provisional append; no durable unresolved
    // claim is created. A rollback/storage failure is still global.
    if(ports.minimumExecutionBudgetMs){
     if(!await enoughTime()){
      await c.query('ROLLBACK TO SAVEPOINT harvest_claim_time_budget');await c.query('RELEASE SAVEPOINT harvest_claim_time_budget');
      return {status:'UNKNOWN' as const,reason:'HARVEST_MODEL_CLAIM_EXECUTION_BUDGET_EXHAUSTED'};
     }
     await c.query('RELEASE SAVEPOINT harvest_claim_time_budget');
    }
    return {status:'CLAIMED' as const,claim};
   },true);
  },
  async commitHarvestEffect(claim_ref:string,run:SimulatedHarvestDeviceRunV1,ports:HarvestModelCurrentPortsV1){
   if(!harvest||!config.host_epoch||!grant()||!ports.grantCurrent())return {status:'HOLD' as const,reason:'HARVEST_MODEL_AUTHORIZATION_NOT_CURRENT'};
   return connection(async c=>{
    const h=await harvestModelOperations(c),m=h.pending.find(m=>m.claim.claim_ref===claim_ref),recorded=h.effects.find(e=>e.effect.claim_ref===claim_ref);
    if(recorded)return digest(recorded.run)===digest(run)?{status:'EFFECT_RECORDED' as const,effect:recorded.effect}:{status:'HOLD' as const,reason:'HARVEST_MODEL_REPLAY_CONFLICT'};
    if(!m||h.pending.length!==1||!await verifiedHarvestPriorSowing(c,m.source_event_ref)||combination!==undefined&&!await currentCapabilityPartition(c,m.combination_evidence,await latestCheckpoint(c),await operations(c),h)||!grant()||!ports.grantCurrent()||config.clock()>=m.claim.latest_finish_ms||run.completed_at_ms>config.clock()||!await ports.windowCurrent(c,m.window)||!await ports.stateCurrent(c,m.before_state)||!await ports.runCurrent(c,run))return {status:'HOLD' as const,reason:'HARVEST_MODEL_CLAIM_OR_RUN_NOT_CURRENT'};
    // The independent model is evaluated only after the original durable
    // claim + exact before-state CAS and trusted device progress read.
    const projected=prepareSimulatedHarvestDeviceEffectV1({state:m.before_state,claim:m.claim,window:m.window,run},{grantCurrent:()=>grant()&&ports.grantCurrent(),windowCurrent:w=>digest(w)===digest(m.window),claimCurrent:p=>digest(p)===digest(m.claim),stateCurrent:p=>digest(p)===digest(m.before_state),runCurrent:r=>digest(r)===digest(run),readCommittedEffect:()=>null});
    if(projected.status!=='SIMULATED_HARVEST_EFFECT_PREPARED'||h.used+projected.effect.simulated_grain_mass_kg>config.generic_harvest_max_total_kg!||!grant()||!ports.grantCurrent()||config.clock()>=m.claim.latest_finish_ms||!await ports.windowCurrent(c,m.window)||!await ports.stateCurrent(c,m.before_state)||!await ports.runCurrent(c,run))return {status:'HOLD' as const,reason:'HARVEST_MODEL_EFFECT_NOT_CURRENT'};
    await append(c,{kind:'HARVEST_MODEL_EFFECT',effect:projected.effect,run});if(combination!==undefined)need(!!await currentCapabilityPartition(c,m.combination_evidence,await latestCheckpoint(c),await operations(c),h),'PRODUCT_GENERIC_COMBINATION_PARTITION_CHANGED');
    need(grant()&&ports.grantCurrent()&&config.clock()<m.claim.latest_finish_ms&&await ports.windowCurrent(c,m.window)&&await ports.stateCurrent(c,m.before_state)&&await ports.runCurrent(c,run)&&await verifiedHarvestPriorSowing(c,m.source_event_ref),'PRODUCT_HARVEST_EFFECT_REVOKED');
    return {status:'EFFECT_RECORDED' as const,effect:projected.effect};
   },true);
  },
  async readHarvestModelState(input:{scope:Scope;actor_id:string}){
   if(!harvest||!config.host_epoch||!grant()||input.actor_id!==config.actor_id||!keys.every(k=>input.scope[k]===scope[k]))return null;
   try{return await connection(async c=>{await assertDurableProductConsent(c);await config.host_epoch?.assertCurrent(c);
    const h=await harvestModelOperations(c);await assertDurableProductConsent(c);await config.host_epoch?.assertCurrent(c);
    return grant()?{pending:h.pending[0]??null,effect:h.pending.length?h.effects.find(e=>e.effect.claim_ref===h.pending[0].claim.claim_ref)?.effect??null:null,after_state:h.effects.at(-1)?.effect.after_state??null,used_kg:h.used,completed_observations:h.observations.length,operation_count:h.models.length,test_only:true as const,physical_execution:false as const}:null;
   });}catch{return null;}
  },
  async recordHarvest(receipt:SimulatedHarvestObservationV1,model?:HarvestModelRecordOptions){
   if((harvest===undefined?!!model:!model||!config.host_epoch)||!harvestLimit||!validHarvest(receipt)||!grant()||receipt.simulated_observed_at_ms>config.clock())return {status:'HOLD' as const};
   return connection(async c=>{
    const cp=await latestCheckpoint(c);if(!cp||cp.state==='STOPPED'||!grant())return {status:'HOLD' as const};
    let linkedEffect:SimulatedHarvestDeviceEffectV1|undefined;
    if(model){
     const h=await harvestModelOperations(c),m=h.models.find(m=>m.claim.claim_ref===model.claim_ref),e=h.effects.find(e=>e.effect.claim_ref===model.claim_ref);
     if(!m||!e||!await verifiedHarvestPriorSowing(c,m.source_event_ref)||combination!==undefined&&!await currentCapabilityPartition(c,m.combination_evidence,cp,await operations(c),h)||!model.current()||!model.observationCurrent()||!harvestObservationMatches(e.effect,receipt))return {status:'HOLD' as const};
     const {price:_price,...binding}=model.binding;
     const observed=await readManagerSimulatedHarvestObservationV1({scope:receipt.scope,program_fact_id:receipt.program_fact_id,crop_code:receipt.crop_code,batch_ref:e.effect.batch_ref},{db:c,clock:config.clock,bindings:[binding],grantCurrent:async()=>grant()&&model.current()&&model.observationCurrent()});
     if(observed.status!=='SIMULATED_OBSERVED'||digest(observed.receipt)!==digest(receipt)||!model.current()||!model.observationCurrent())return {status:'HOLD' as const};
     linkedEffect=e.effect;
    }
    const observations=await harvestObservations(c),prior=observations.find(r=>r.receipt_id===receipt.receipt_id);
    // Idempotent batch; later price change is not a second harvest or sale.
    if(prior)return {status:prior.harvest_evidence_sha256===receipt.harvest_evidence_sha256?'RECORDED' as const:'HOLD' as const};
    if(observations.length>=harvestLimit)return {status:'HOLD' as const};
    if(calendar){const h=await calendarHistory(c),sown=h?.admissions.find(a=>a.kind==='SOWING_RECEIPT');if(!sown||!h?.admissions.some(a=>a.device_id===receipt.device_id&&a.modeled_day>sown.modeled_day&&a.wall_observed_at_ms===receipt.simulated_observed_at_ms&&Object.values(receipt.simulated_harvest_fact_refs).every(r=>a.raw_refs.includes(r))))return {status:'HOLD' as const};}
    const old=(await c.query("SELECT fact_id FROM public.facts WHERE "+where+" AND record_json#>>'{payload,kind}'='HARVEST_OBSERVATION' AND record_json#>>'{payload,body,event,receipt,receipt_id}'=$10 LIMIT 1",[productModelSource,productModelType,...keys.map(k=>scope[k]),receipt.receipt_id])).rows;
    if(old.length||!grant())return {status:'HOLD' as const};
    await append(c,{kind:'HARVEST_OBSERVATION',receipt,...(linkedEffect?{model_claim_ref:linkedEffect.claim_ref,effect_sha256:linkedEffect.content_sha256}:{})});if(model){
     const {price:_price,...binding}=model.binding;
     const rechecked=await readManagerSimulatedHarvestObservationV1({scope:receipt.scope,program_fact_id:receipt.program_fact_id,crop_code:receipt.crop_code,batch_ref:receipt.batch_ref},{db:c,clock:config.clock,bindings:[binding],grantCurrent:async()=>grant()&&model.current()&&model.observationCurrent()});
     const mh=capabilitySet===undefined?null:(await harvestModelOperations(c)).models.find(x=>x.claim.claim_ref===model.claim_ref);
     need(rechecked.status==='SIMULATED_OBSERVED'&&digest(rechecked.receipt)===digest(receipt)&&model.current()&&model.observationCurrent()&&grant()&&(capabilitySet===undefined||!!mh&&await verifiedHarvestPriorSowing(c,mh.source_event_ref)),'PRODUCT_HARVEST_OBSERVATION_REVOKED');
    }
    return {status:'RECORDED' as const};
   },true);
  },
  async finishWork(receipt:ObservedSimulatedMeasureReceiptV1,sourceCurrent?:()=>boolean){
   validateWork(receipt.prepared);need((sowing===undefined||!!config.host_epoch)&&validateObservedSimulatedMeasureReceiptIntegrityV1(receipt)&&grant()&&config.clock()<receipt.prepared.valid_until_ms,'PRODUCT_WORK_RECEIPT_INVALID');
   await connection(async c=>{const w=await workOperations(c);need(w.pending.length===1&&digest(w.pending[0])===digest(receipt.prepared)&&grant()&&config.clock()<receipt.prepared.valid_until_ms,'PRODUCT_WORK_CLAIM_MISMATCH');if(top!==undefined&&receipt.prepared.kind==='TOP_DRESSING_SIMULATION')need(sourceCurrent?.()&&await modeledTopCurrentInJournal(c,receipt.prepared,w.receipts)&&sourceCurrent(),'PRODUCT_N_TOP_MODELED_REVIEW_CHANGED');if(receipt.prepared.model_spring_band_n)need(sourceCurrent?.()&&receipt.model_spring_band_n_run&&validModeledSpringBandNQualificationV1(receipt.prepared.model_spring_band_n,scope,scope.program_fact_id,config.clock())&&await retainedModeledSpringBandNProofV1(c,receipt.prepared.model_spring_band_n)&&await retainedModeledSpringBandNProofV1(c,receipt.model_spring_band_n_run)&&sourceCurrent(),'PRODUCT_MODELED_SPRING_BAND_N_RUN_OR_SOURCE_CHANGED');if(receipt.prepared.model_sowing_proof)need(sourceCurrent?.()&&receipt.prepared.model_sowing_proof&&receipt.model_sowing_run&&validModeledSowingSourceProofV1(receipt.prepared.model_sowing_proof,receipt.prepared,config.clock(),sowing)&&await retainedModeledSowingProofV1(c,receipt.prepared.model_sowing_proof)&&await retainedModeledSowingProofV1(c,receipt.model_sowing_run)&&(!receipt.prepared.joint_side_band_p||await retainedJointPRunPlacementV1(c,receipt.model_sowing_run)&&await retainedJointReceiptPairsV1(c,receipt))&&sourceCurrent(),'PRODUCT_GENERIC_SOWING_RUN_OR_SOURCE_CHANGED');await append(c,{kind:'WORK_RECEIPT',receipt});if(receipt.prepared.model_sowing_proof||receipt.prepared.model_spring_band_n)need(sourceCurrent?.()&&grant()&&config.clock()<receipt.prepared.valid_until_ms,'PRODUCT_GENERIC_SOWING_WINDOW_EXPIRED');if(top!==undefined&&receipt.prepared.kind==='TOP_DRESSING_SIMULATION')need(sourceCurrent?.()&&grant()&&config.clock()<receipt.prepared.valid_until_ms,'PRODUCT_N_TOP_MODELED_WINDOW_EXPIRED');},true);
  },
  async finish(receipt:AutonomousVirtualIrrigationReceiptV1){validateReceipt(receipt);need(grant()&&(capabilitySet===undefined||!!config.host_epoch),'PRODUCT_MODEL_GRANT_REVOKED');await connection(async c=>{const o=await operations(c);const claim=o.pending[0];if(combination!==undefined){const h=await harvestModelOperations(c);need(!h.pending.length&&!!await currentCapabilityPartition(c,claim?.reservation?.combination_evidence,await latestCheckpoint(c),o,h),'PRODUCT_GENERIC_COMBINATION_PARTITION_CHANGED');}need(claim?.receipt_id===receipt.receipt_id&&(!claim.reservation||claim.reservation.source_event_ref===receipt.source_event_ref&&Math.abs(claim.reservation.water_m3-receipt.cost.modeled_water_m3)<1e-7)&&sameCycleReservation(claim.reservation,receipt)&&sameGenericCost(claim.reservation,receipt)&&sameCombinedEvidence(claim.reservation,receipt)&&o.used+receipt.cost.modeled_water_m3<=config.max_model_water_m3+1e-7&&grant(),'PRODUCT_MODEL_CLAIM_MISMATCH');if(generic!==undefined)need(validGenericReservation(claim.reservation,o.receipts)&&validCycleSelection(receipt.model_selection)&&validAutonomousClosedHourCycleProofV1(receipt.cycle_proof,receipt.source_event_ref,receipt.simulation.approved_window.start_ts)&&nextGenericAutonomousClosedHourCycleV1(receipt.cycle_proof,o.receipts)&&genericModeledDailyDepthV1(receipt.cycle_proof,o.receipts)+receipt.model_selection!.selected_gross_depth_mm<=receipt.model_selection!.plan_daily_limit_mm+1e-7&&receipt.simulation.approved_depth_mm===receipt.model_selection!.selected_gross_depth_mm&&!receipt.sowing_transition_proof&&(capabilitySet===undefined?!receipt.generic_sowing_effect_proof:await verifiedGenericSowingEffect(c,receipt.generic_sowing_effect_proof,receipt.cycle_proof!,true))&&validCombinedModelTiming(receipt)&&config.clock()<receipt.simulation.approved_window.end_ts,'PRODUCT_GENERIC_MODELED_RECEIPT_INVALID');else if(multi!==undefined||season!==undefined)need(validCycleSelection(receipt.model_selection)&&validAutonomousClosedHourCycleProofV1(receipt.cycle_proof,receipt.source_event_ref,receipt.simulation.approved_window.start_ts)&&nextAutonomousClosedHourCycleV1(receipt.cycle_proof,o.receipts)&&receipt.simulation.approved_depth_mm===receipt.model_selection!.selected_gross_depth_mm&&receipt.simulation.approved_window.end_ts<=until&&(season===undefined?receipt.sowing_transition_proof===undefined:validCombinedModelTiming(receipt)&&await verifiedCombinedSowing(c,receipt.sowing_transition_proof,receipt.cycle_proof,true)),'PRODUCT_MULTI_CYCLE_RECEIPT_INVALID');if(season!==undefined||generic!==undefined)need(config.clock()<receipt.simulation.approved_window.end_ts,'PRODUCT_COMBINED_MODELED_WINDOW_EXPIRED');await append(c,{kind:'RECEIPT',receipt});if(combination!==undefined)need(!!await currentCapabilityPartition(c,claim?.reservation?.combination_evidence,await latestCheckpoint(c),o,await harvestModelOperations(c)),'PRODUCT_GENERIC_COMBINATION_PARTITION_CHANGED');if(season!==undefined||generic!==undefined)need(config.clock()<receipt.simulation.approved_window.end_ts,'PRODUCT_COMBINED_MODELED_WINDOW_EXPIRED');},true);}
 });
}
