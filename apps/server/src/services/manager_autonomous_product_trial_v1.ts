
import {validVerifiedManualModeledEffectV1,type VerifiedManualModeledEffectV1} from '../domain/program/manager_manual_modeled_effect_v1.js';
import {validProductTrialModelCompletionReferenceV1,createProductHostEpochV1,createProductHostEpochMaintenanceV1,createProductFieldWriteTurnV1,type ProductFieldWriteTurnV1} from './manager_autonomous_product_host_epoch_v1.js';
import {createManagerAutonomousNativeReaderV1} from './manager_autonomous_native_reader_v1.js';
// Normal product lifecycle for the explicitly admitted isolated model only.
// The browser may consent/revoke a finite trial, never supply a credential,
// device binding, dose, provider or native/physical control authority.
import {selectBoundedVirtualIrrigationV1,validAutonomousClosedHourCycleProofV1,nextAutonomousClosedHourCycleV1,nextGenericAutonomousClosedHourCycleV1,validAutonomousSowingTransitionProofV1,validGenericSowingEffectRefV1,type AutonomousSowingTransitionProofV1,type AutonomousVirtualIrrigationReceiptV1,type CapabilityPartitionRefV1} from './manager_autonomous_virtual_irrigation_v1.js';
import {randomUUID} from 'node:crypto';
import type {Pool,PoolClient} from 'pg';
import type {ManagerAuthorityV1} from '../auth/manager_authority_v1.js';
import type {AutonomousNativeScopeV1 as Scope} from '../auth/manager_autonomous_service_authority_v1.js';
import {readCurrentManagerProgramV1,ProgramHoldV1,type ProgramFactV1} from '../domain/program/manager_field_program_v1.js';
import {digest,sha256} from '../domain/field/soil_csv_p2_v1.js';
import {readIsolatedAutonomousModelStatusV1,createIsolatedAutonomousProductJournalV1,validProductModeledWorkLimitsV1,validProductGenericSowingWorkLimitsV1,validProductPreseasonWorkLimitsV1,validProductSeasonNTopWorkLimitsV1,validGenericModeledIrrigationPolicyV1,type GenericModeledIrrigationPolicyV1,validGenericModeledHarvestPolicyV1,genericHarvestPolicyIdentityV1,type GenericModeledHarvestPolicyV1,type HarvestModelCurrentPortsV1,type ModeledSeasonCompletionPortsV1,type AutonomousSeasonCompletionReviewV1,validGenericModelCombinationPolicyV1,genericModelCombinationIdentityV1,type GenericModelCombinationPolicyV1,validGenericCapabilitySetPolicyV1,genericCapabilitySetIdentityV1,type GenericCapabilitySetPolicyV1,currentPreseasonBaseSatisfiedV1,type ProductModeledWorkLimitV1} from '../domain/program/manager_autonomous_native_checkpoint_store_v1.js';
import {prepareManagerSimulatedMeasureV1,verifyManagerSimulatedMeasureReceiptV1,validateObservedSimulatedMeasureReceiptIntegrityV1,currentEngineeringMeasureQualificationV1,type PreparedSimulatedMeasureV1,type ObservedSimulatedMeasureReceiptV1,type SimulatedMeasurePortsV1,type SimulatedMeasureConsentV1,type ModeledSowingSourceProofV1,type ModeledJointSideBandPQualificationV1,type PreparedModeledWorkPreflightV1,type ModeledMeasurePreclaimBudgetV1,validPreparedModeledWorkPreflightV1,modeledMeasurePreclaimBudgetCurrentV1,jointPreparedSelectionBudgetV1,modeledMeasurePreclaimBudgetReasonV1,projectCoupledWorkPreclaimDiagnosticV1} from './manager_simulated_measure_receipt_v1.js';
import {projectCommittedHarvestDeviceRawV1,consumeCommittedSimulatedHarvestEffectV1,type SimulatedHarvestDeviceClaimV1,type SimulatedHarvestDeviceRunV1} from './manager_simulated_harvest_device_effect_v1.js';
import {readManagerSimulatedHarvestObservationV1,type SimulatedHarvestPortsV1} from './manager_simulated_harvest_observation_v1.js';
import {simulatedScenarioCalendarDigestV1,simulatedEnvironmentalAdmissionsV1,projectSimulatedEnvironmentalObservationsV1,type SimulatedScenarioCalendarV1} from './manager_simulated_scenario_calendar_v1.js';
import {candidatePreconditionHoldV1,type CandidatePreconditionHoldV1} from './manager_autonomous_virtual_runtime_v1.js';
import {startManagerAutonomousNativeHostV1} from './manager_autonomous_native_host_v1.js';
import {readManagerSimulatedNTopInputsV1,type SimulatedNTopReferenceContextV1} from './manager_simulated_n_top_input_reader_v1.js';
import {prepareManagerModeledThermalInputFromAdmittedHistoryV1,type SimulatedCultivarThermalCatalogEntryV1,type SimulatedSowingThermalInputV1} from './manager_simulated_sowing_thermal_v1.js';
import {readManagerSimulatedHarvestReviewInputV1,SIMULATED_HARVEST_RAW_METRICS_V1,type SimulatedPreharvestRawSupportV1} from './manager_simulated_harvest_raw_binding_v1.js';
import type {SimulatedHarvestSourceAdmissionV1} from './manager_simulated_harvest_reference_v1.js';
import type {SimulatedScenarioHistoryV1,SimulatedScenarioAdmissionV1} from './manager_simulated_scenario_calendar_v1.js';
import {readManagerAutonomousMidseasonObservationV1,type MidseasonRawSourceAdmissionV1,type CurrentMidseasonObservationV1} from './manager_autonomous_midseason_source_v1.js';
import {validModeledNTopQualificationV1,validModeledHarvestQualificationV1,engineeringWorkKindV1,validEngineeringWorkQualificationV1,type EngineeringWorkQualificationV1,validModeledHarvestExhaustionV1,type ModeledSpringBandNQualificationV1,type ModeledHarvestExhaustionV1,type AutonomousSeasonPlanReviewV1} from '../domain/program/manager_autonomous_season_plan_v1.js';
import type {SimulatedCurrentThermalIdentityV1} from './manager_simulated_sowing_thermal_v1.js';
type HostConfig=Parameters<typeof startManagerAutonomousNativeHostV1>[0];
type Host=Awaited<ReturnType<typeof startManagerAutonomousNativeHostV1>>;
export type ManualWorkRequestScopeDisclosureV1={kind:'SOWING';quantity_unit:'SEEDS';max_quantity:number;approval_ref:string;semantics:'TEST_ONLY_HUMAN_WORK_REQUEST_SCOPE_NOT_EXECUTION_AUTHORITY';physical_execution:false;action_authority:false;test_only:true;production_hold:true};
type Scenario={scope:Scope;manual_work_request_scope?:ManualWorkRequestScopeDisclosureV1;actor_id:string;owner_ref:string;valid_until_ms:number;max_runtime_ms:number;interval_ms:number;max_model_water_m3:number;max_model_operations?:number;multi_cycle_approval_ref?:string;preseason_work_approval_ref?:string;generic_sowing_approval_ref?:string;season_work_approval_ref?:string;n_top_work_approval_ref?:string;reference_only?:true;continuous_reference?:true;manual_work_request_approval_ref?:string;work_limits?:ProductModeledWorkLimitV1[];harvest_observation_limit?:number;harvest_crop_code?:string;scenario_calendar?:SimulatedScenarioCalendarV1;mode:'TEST_ONLY';source_lane:'SIMULATED_DEV_ONLY';production_hold:true;physical_execution:false}&GenericModeledIrrigationPolicyV1&GenericModeledHarvestPolicyV1&GenericModelCombinationPolicyV1&GenericCapabilitySetPolicyV1;
export type ProductTrialConsentV1={scope:Scope;actor_id:string;approval_ref:string;owner_ref:string;created_at_ms:number;valid_until_ms:number;interval_ms:number;max_model_water_m3:number;max_model_operations?:number;multi_cycle_approval_ref?:string;preseason_work_approval_ref?:string;generic_sowing_approval_ref?:string;season_work_approval_ref?:string;n_top_work_approval_ref?:string;reference_only?:true;continuous_reference?:true;manual_work_request_approval_ref?:string;work_limits?:ProductModeledWorkLimitV1[];harvest_observation_limit?:number;harvest_crop_code?:string;scenario_calendar?:SimulatedScenarioCalendarV1;test_only:true;production_hold:true;physical_execution:false}&GenericModeledIrrigationPolicyV1&GenericModeledHarvestPolicyV1&GenericModelCombinationPolicyV1&GenericCapabilitySetPolicyV1;
type Journal=ReturnType<typeof createIsolatedAutonomousProductJournalV1>;
type HostEpoch=ReturnType<typeof createProductHostEpochV1>;
type RecoveryState=NonNullable<Awaited<ReturnType<Journal['readPort']['read']>>>;
type ScenarioJournalRead=Pick<Journal,'admitCalendarEvents'|'readCalendarHistory'|'readPort'|'readCurrentNTopReviewRecord'>;
// Existing isolated provider captures only raw observations and independently
// admitted science support/source catalog. The same product host owns phase,
// current scientific result and decision to refresh/clear its MCFT reader.
type ScenarioSciencePort={
 thermal_catalog:readonly SimulatedCultivarThermalCatalogEntryV1[];
 // Exact product-owned original thermal projection context, before actual
 // current root observation. This does not set a biological stage or Kc.
 setModeledThermal?:(value:{input:SimulatedSowingThermalInputV1;calendar:SimulatedScenarioCalendarV1;history:SimulatedScenarioHistoryV1}|null)=>void|Promise<void>;
 refreshPreseason?:(i:{current:{fact_id:string;ts_ms:number};previous:{fact_id:string;ts_ms:number}})=>Promise<void>;
 harvest_reference?:{source:SimulatedHarvestSourceAdmissionV1;support:SimulatedPreharvestRawSupportV1};
 harvest_reference_reader?:()=>Promise<{status:'READY';source:SimulatedHarvestSourceAdmissionV1;support:SimulatedPreharvestRawSupportV1}|{status:'HOLD';reason:string}>;
 harvestReferenceCurrent?:()=>boolean;
 harvest_decision_review?:true;
 refreshIrrigation:(i:{observation:{fact_id:string;ts_ms:number};modeledThermal:{input:SimulatedSowingThermalInputV1;calendar:SimulatedScenarioCalendarV1;history:SimulatedScenarioHistoryV1}})=>Promise<void>;
 clearIrrigation:()=>void;
};
type CurrentSeasonSciencePort={
 observation_admission:MidseasonRawSourceAdmissionV1;
 sourceCurrent:()=>boolean;
 refreshIrrigation:(i:{observation:CurrentMidseasonObservationV1;identity:SimulatedCurrentThermalIdentityV1})=>Promise<void>;
 clearIrrigation:()=>void;
};
// Trusted registered capability ports. FOP owns the original claim/fence,
// not the provider's model quantity. The provider independently reports
// actual modeled run completion and raw grain observations only.
export type GenericHarvestModelPortV1={
 bindCurrentSettledSowingOriginReader?:(reader:(tx?:Pick<PoolClient,'query'>)=>ReturnType<Journal['readCurrentSettledSowingOrigin']>)=>void;
 seasonCompletionEvidence?:ModeledSeasonCompletionPortsV1;
 readCurrentHarvestCompletionState?:(scope:Omit<Scope,'program_fact_id'>,program:string)=>Promise<ModeledHarvestExhaustionV1|null>;
 readCurrentQualificationBlockedByImmaturity?:(scope:Omit<Scope,'program_fact_id'>,program:string)=>Promise<boolean>;
 readCurrentQualifications:(scope:Omit<Scope,'program_fact_id'>,program:string)=>Promise<readonly EngineeringWorkQualificationV1[]>;
 readCurrentSelection:(checkpoint:Parameters<NonNullable<HostConfig['ports']['processScheduledWork']>>[0])=>Promise<Parameters<Journal['claimHarvest']>[0]|null>;
 current:HarvestModelCurrentPortsV1;observationCurrent:()=>boolean;
 runClaim:(claim:SimulatedHarvestDeviceClaimV1)=>Promise<SimulatedHarvestDeviceRunV1|null>;
 emitCommittedRaw:(raw:Extract<ReturnType<typeof projectCommittedHarvestDeviceRawV1>,{status:'SIMULATED_HARVEST_RAW_READY'}>)=>Promise<string|null>;
 observation:Omit<SimulatedHarvestPortsV1,'clock'|'grantCurrent'>;
};
type Prepared={reader:HostConfig['reader'];currentSeasonScience?:CurrentSeasonSciencePort;scenarioNutrition?:SimulatedNTopReferenceContextV1;scenarioNutritionReview?:true;scenarioNutritionCurrent?:()=>boolean;scenarioScience?:ScenarioSciencePort;refreshRawScience?:(journal:ScenarioJournalRead)=>Promise<void>;harvestObservation?:Omit<SimulatedHarvestPortsV1,'clock'|'grantCurrent'>;harvestModel?:GenericHarvestModelPortV1;capabilityCombination?:{readCurrentPartition:(checkpoint:Parameters<NonNullable<HostConfig['ports']['processScheduledWork']>>[0])=>Promise<CapabilityPartitionRefV1|null>};
 fieldWork?:{preflightPreparedModeledMeasure?:(work:PreparedSimulatedMeasureV1)=>Promise<PreparedModeledWorkPreflightV1|null>;bindCurrentSeasonJournalReader?:(reader:{read:()=>ReturnType<Journal['readPort']['read']>;readWorkReceiptState:()=>ReturnType<Journal['readWorkReceiptState']>;readWaterReceiptState:()=>ReturnType<Journal['readWaterReceiptState']>})=>void;bindCurrentCoupledJournalReader?:(reader:{readWorkReceiptState:()=>ReturnType<Journal['readWorkReceiptState']>;readCurrentSpringBandNEffectState:()=>ReturnType<Journal['readCurrentSpringBandNEffectState']>;readRetainedCheckpoint:(revision:number,sha256:string)=>ReturnType<Journal['readRetainedCoupledSowingCheckpoint']>})=>void;ports:Omit<SimulatedMeasurePortsV1,'grantCurrent'|'clock'>;assertModeledSowingProofCurrent?:(proof:ModeledSowingSourceProofV1)=>boolean;assertModeledJointSideBandPQualificationCurrent?:(q:ModeledJointSideBandPQualificationV1)=>boolean;readModeledJointPEffectCurrent?:(receipt:ObservedSimulatedMeasureReceiptV1)=>Promise<boolean>;assertModeledSpringBandNQualificationCurrent?:(q:ModeledSpringBandNQualificationV1)=>boolean;readModeledSpringBandNEffectCurrent?:(receipt:ObservedSimulatedMeasureReceiptV1)=>Promise<boolean>;verifyRetainedNRecovery?:(receipt:ObservedSimulatedMeasureReceiptV1)=>Promise<boolean>;assertModeledNTopQualificationCurrent?:(q:EngineeringWorkQualificationV1)=>boolean;assertSourceCurrent:(source_event_ref:string)=>Promise<boolean>;emitModeledDeviceReceipt:(work:PreparedSimulatedMeasureV1)=>Promise<string|null>;
 // Strict ordinary pre-season lane: independent modeled device/stock
 // effect is applied only after the existing receipt is durably verified.
 applyModeledReceipt?:(receipt:ObservedSimulatedMeasureReceiptV1)=>Promise<string|null>;
 confirmModeledReceiptEffect?:(receipt:ObservedSimulatedMeasureReceiptV1)=>Promise<boolean>;readModeledSowingEffectProof?:(receipt:ObservedSimulatedMeasureReceiptV1)=>Promise<AutonomousSowingTransitionProofV1|null>};
 ports:Omit<HostConfig['ports'],'checkpoint'|'virtual'|'processScheduledWork'>&{virtual:Pick<HostConfig['ports']['virtual'],'clock'|'grantCurrent'>;confirmModeledReceiptEffect?:(receipt:AutonomousVirtualIrrigationReceiptV1)=>Promise<boolean>};close:()=>void|Promise<void>};
export type ManagerAutonomousProductTrialCompositionV1={
 mode:'TEST_ONLY';source_lane:'SIMULATED_DEV_ONLY';isolated_database:true;external_sources_disabled:true;production_hold:true;
 // Trusted local owner directory, independent of request body and manager credentials.
 // Return a fresh exact, separately admitted synthetic scenario (or null).
 resolve:(scope:Scope,actor_id:string)=>Scenario|null;
 // This composition must use the existing separately verified SERVICE_ACCOUNT,
 // same original Program/native readers and durable model journal. Never a HUMAN token.
 prepare:(consent:ProductTrialConsentV1,isCurrent:()=>boolean)=>Promise<Prepared>;
 // Optional trusted boot recovery: enumerate only owner-configured exact
 // isolated scenarios; rehydrate device state from retained evidence.
 bindIsolatedManualAssignmentReader?:(read:(workId:string)=>Promise<Awaited<ReturnType<NonNullable<ReturnType<typeof createManagerAutonomousNativeReaderV1>['readCurrentManualAssignment']>>>>)=>void;
 recovery?:{list:()=>Array<{scope:Scope;actor_id:string;manual_work_id?:string}>|Promise<Array<{scope:Scope;actor_id:string;manual_work_id?:string}>>;prepare:(consent:ProductTrialConsentV1,isCurrent:()=>boolean,retained:RecoveryState)=>Promise<Prepared>};
};
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'] as const;
const validId=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
// Readback-only owner-authorized scope. Never copied to durable consent or
// consumed by the work writer; the separately issued manual lease owns that.
export function validManualWorkRequestScopeDisclosureV1(v:unknown,approval:unknown):v is ManualWorkRequestScopeDisclosureV1{
 if(!v||typeof v!=='object'||Array.isArray(v)||!validId(approval))return false;
 const r=v as ManualWorkRequestScopeDisclosureV1,expected=['kind','quantity_unit','max_quantity','approval_ref','semantics','physical_execution','action_authority','test_only','production_hold'];
 return Object.keys(r).length===expected.length&&expected.every(k=>Object.hasOwn(r,k))&&r.kind==='SOWING'&&r.quantity_unit==='SEEDS'&&Number.isSafeInteger(r.max_quantity)&&r.max_quantity>0&&r.max_quantity<=1e9&&r.approval_ref===approval&&r.semantics==='TEST_ONLY_HUMAN_WORK_REQUEST_SCOPE_NOT_EXECUTION_AUTHORITY'&&r.physical_execution===false&&r.action_authority===false&&r.test_only===true&&r.production_hold===true;
}
// Sanitized last check, not an executable request or historical capability.
// Only the exact *current* manual reference consent may project its original
// checkpoint. The underlying journal/field-scope checks have already run.
export function projectCurrentManualRequestReviewV1(consent:ProductTrialConsentV1,cp:RecoveryState['checkpoint']|null|undefined,now:number,current:boolean){
 if(!current||!consent.manual_work_request_approval_ref||consent.reference_only!==true||consent.continuous_reference!==true||consent.max_model_operations!==0||consent.max_model_water_m3!==0||consent.test_only!==true||consent.production_hold!==true||consent.physical_execution!==false||!Number.isSafeInteger(now)||now>=consent.valid_until_ms||!cp||cp.approval_ref!==consent.approval_ref||cp.program_fact_id!==consent.scope.program_fact_id||!same({...cp.scope,program_fact_id:cp.program_fact_id},consent.scope)||cp.state==='STOPPED'||cp.test_only!==true||cp.production_hold!==true||cp.physical_execution!==false||cp.action_authority!==false||!Number.isSafeInteger(cp.revision)||cp.revision<1||!Number.isSafeInteger(cp.checked_at_ms)||cp.checked_at_ms>now||cp.checked_at_ms<consent.created_at_ms)return null;
 const d=cp.draft_result;if(!d||(d.status!=='REFERENCE_DRAFT_HELD'&&d.status!=='MANUAL_WORK_REQUESTS_RECHECKED')||d.plan_revision!==cp.plan_review?.revision)return null;
 const holdCode=(x:unknown):x is string=>typeof x==='string'&&/^[A-Z0-9_]{1,128}$/.test(x);
 const flags={test_only:true as const,production_hold:true as const,physical_execution:false as const,action_authority:false as const,actual_consumption:null,actual_operating_result:null};
 const base={checkpoint_revision:cp.revision,checked_at_ms:cp.checked_at_ms,next_check_at_ms:cp.next_check_at_ms,plan_revision:d.plan_revision,semantics:'RECORDED_CHECKPOINT_NOT_EXECUTION_AUTHORITY' as const,...flags};
 if(d.status==='REFERENCE_DRAFT_HELD')return holdCode(d.reason)?{...base,status:d.status,retained_sowing_arrangement:null,work_ids:[],holds:[{candidate_id:null,reason:d.reason}]}:null;
 if(d.status!=='MANUAL_WORK_REQUESTS_RECHECKED'||d.action_authority!==false||d.physical_execution!==false||d.test_only!==true||!Array.isArray(d.work_ids)||d.work_ids.length>128||!d.work_ids.every(validId)||new Set(d.work_ids).size!==d.work_ids.length||!Array.isArray(d.holds)||d.holds.length>128||!d.holds.every(h=>validId(h?.candidate_id)&&holdCode(h?.reason)))return null;
 const retained=(d as typeof d&{retained_sowing_arrangement?:{basis_fact_id:string;plan_semantic_sha256:string}}).retained_sowing_arrangement;
 if(retained!==undefined&&(!validId(retained.basis_fact_id)||!/^[a-f0-9]{64}$/.test(retained.plan_semantic_sha256)||retained.plan_semantic_sha256!==cp.plan_review?.semantic_sha256))return null;
 const effects=d.verified_modeled_effects??[];
 if(!Array.isArray(effects)||effects.length>4||new Set(effects.map(e=>e.work_id)).size!==effects.length||new Set(effects.map(e=>e.operation_ref)).size!==effects.length||!effects.every(e=>validVerifiedManualModeledEffectV1(e,consent.scope,consent.actor_id,consent.manual_work_request_approval_ref!)&&e.operation_completed_at_ms<=cp.checked_at_ms))return null;
 const verified_modeled_effects=effects.map(e=>({status:e.status,semantics:e.semantics,work_id:e.work_id,...(e.worker_receipt?{worker_receipt:e.worker_receipt}:{review_event_id:e.review_event_id}),modeled_quantity:e.modeled_quantity,quantity_unit:e.quantity_unit,operation_completed_at_ms:e.operation_completed_at_ms,source_facts:e.source_facts,effect_sha256:e.effect_sha256,actual_quantity:null,actual_cost:null,actual_operating_fact_written:false,test_only:true,production_hold:true,physical_execution:false,action_authority:false}));
 return {...base,status:d.status,verified_modeled_effects,retained_sowing_arrangement:retained?{basis_fact_id:retained.basis_fact_id,plan_semantic_sha256:retained.plan_semantic_sha256}:null,work_ids:[...d.work_ids],holds:d.holds.map(h=>({candidate_id:h.candidate_id,reason:h.reason}))};
}

const same=(a:Scope,b:Scope)=>keys.every(k=>validId(a?.[k])&&a[k]===b?.[k]);
// Initial post-work cold recovery is deliberately only the exact N-before-
// sowing edge. A previously started or unknown work is not recoverable here;
// neither a water/harvest world nor completed seed/P is silently rebuilt.
export function retainedSettledManualRecoveryEffectV1(consent:ProductTrialConsentV1,cp:RecoveryState['checkpoint']|null|undefined,workId:unknown,now:number):VerifiedManualModeledEffectV1|null{
 if(!validId(workId))return null;
 const projected=projectCurrentManualRequestReviewV1(consent,cp,now,true),d=cp?.draft_result;
 if(projected?.status!=='MANUAL_WORK_REQUESTS_RECHECKED'||d?.status!=='MANUAL_WORK_REQUESTS_RECHECKED'||projected.work_ids.length!==0||projected.holds.length!==1||projected.holds[0].candidate_id!=='SOWING_REFERENCE'||projected.holds[0].reason!=='MANUAL_REQUEST_MODELED_EFFECT_VERIFIED_NOT_ACTUAL'||d.verified_modeled_effects?.length!==1)return null;
 const e=d.verified_modeled_effects[0];return e.work_id===workId&&e.quantity_unit==='SEEDS'?e:null;
}
export function recoverableCompletedSpringBandNReceiptV1(c:ProductTrialConsentV1,r:RecoveryState|null):ObservedSimulatedMeasureReceiptV1|null{
 if(!r||!c.generic_sowing_approval_ref||!c.generic_spring_band_n_approval_ref||c.generic_harvest_approval_ref||c.generic_model_approval_ref||c.max_model_operations!==0||c.max_model_water_m3!==0||
  c.test_only!==true||c.production_hold!==true||c.physical_execution!==false||!same(r.scope,c.scope)||r.approval_ref!==c.approval_ref||r.test_only!==true||r.physical_execution!==false||
  !r.checkpoint||r.checkpoint.state==='STOPPED'||r.checkpoint.approval_ref!==c.approval_ref||!validId(r.checkpoint.program_fact_id)||!same({...r.checkpoint.scope,program_fact_id:r.checkpoint.program_fact_id},c.scope)||r.model_pending!==false||r.work_pending!==false||r.receipt||r.harvest_pending||r.harvest_observations?.length||r.season_completion_review||!Array.isArray(r.work_receipts)||r.work_receipts.length!==1)return null;
 const n=r.work_receipts[0],w=n?.prepared,q=w?.model_spring_band_n;
 return w&&w.candidate_id==='N_BASE_REFERENCE'&&w.kind==='BASE_FERTILIZATION'&&same({...w.scope,program_fact_id:w.program_fact_id},c.scope)&&w.approval_ref===c.approval_ref&&q?.consent_ref===c.approval_ref&&q.model_work_approval_ref===c.generic_spring_band_n_approval_ref&&validateObservedSimulatedMeasureReceiptIntegrityV1(n)?n:null;
}
// A receipt is not an independent effect. The normal generic preseason
// Plan marks settlement only after its original journal/effect readback;
// joint P belongs to the same sowing receipt, not a second work request.
export function projectAutonomousWorkReferenceReadbackV1(candidate_id:string,status:string,shortfall_quantity:number|null,workResults:readonly {candidate_id:string;joint_side_band_p?:{candidate_id:string;synchronized_operation:boolean}}[],settled:readonly string[]|undefined,genericSowing:boolean){
 if(!genericSowing||!['N_BASE_REFERENCE','SOWING_REFERENCE','P_BASE_REFERENCE'].includes(candidate_id))return {status:workResults.some(w=>w.candidate_id===candidate_id)?'SIMULATED_COMPLETED':status,shortfall_quantity};
 const matched=workResults.filter(w=>candidate_id==='P_BASE_REFERENCE'?w.candidate_id==='SOWING_REFERENCE'&&w.joint_side_band_p?.candidate_id===candidate_id&&w.joint_side_band_p.synchronized_operation===true:w.candidate_id===candidate_id);
 if(!matched.length)return {status,shortfall_quantity};
 // A known receipt awaits the separate effect, not another material order.
 return {status:matched.length===1&&settled?.includes(candidate_id)?'SIMULATED_EFFECT_VERIFIED':'SIMULATED_RECEIPT_AWAITING_EFFECT',shortfall_quantity:null};
}
const harvestPolicyCopy=(g:GenericModeledHarvestPolicyV1&GenericModelCombinationPolicyV1)=>g.generic_harvest_approval_ref?{generic_harvest_approval_ref:g.generic_harvest_approval_ref,generic_harvest_observation_approval_ref:g.generic_harvest_observation_approval_ref,generic_harvest_world_ref:g.generic_harvest_world_ref,generic_harvest_max_operations:g.generic_harvest_max_operations,generic_harvest_max_total_kg:g.generic_harvest_max_total_kg,generic_harvest_cost_semantics:g.generic_harvest_cost_semantics,...(g.generic_model_combination_approval_ref?{generic_model_combination_approval_ref:g.generic_model_combination_approval_ref,generic_model_combination_resource_policy:g.generic_model_combination_resource_policy}:{})}:{};
const source='fop/autonomous/product-consent/test-only/v1',type='fop_autonomous_product_consent_test_only_v1';
const fail=(status:400|404|409|503,code:string):never=>{throw new ProgramHoldV1(status,code);};
const scoped=(p:ProgramFactV1):Scope=>({tenant_id:p.payload.tenant_id,project_id:p.payload.project_id,group_id:p.payload.group_id,field_id:p.payload.field_id,season_id:p.payload.season_id,program_id:p.payload.program_id,program_fact_id:p.fact_id});
type Stored={consent:ProductTrialConsentV1;event:'CONSENT'|'TERMINAL';reason:string|null;model_completion_reference?:AutonomousSeasonCompletionReviewV1};
type Live={consent:ProductTrialConsentV1;current:boolean;host?:Host;prepared?:Prepared;journal?:Journal;epoch?:HostEpoch;fieldWriteTurn?:ProductFieldWriteTurnV1;epochRenewInFlight?:Promise<unknown>;epochMaintenance?:ReturnType<typeof createProductHostEpochMaintenanceV1>;recovered?:RecoveryState;recoveredManualEffect?:VerifiedManualModeledEffectV1;terminal?:boolean;state:'STARTING'|'RUNNING'|'STOPPING'|'STOPPED'|'HOLD';reason:string|null;outcome?:{status:string;reason:string|null;candidate_hold?:CandidatePreconditionHoldV1}};
const key=(scope:Scope)=>JSON.stringify(keys.slice(0,4).map(k=>scope[k]));
const exact=(a:ManagerAuthorityV1,s:Scope)=>keys.slice(0,4).every(k=>a[k as keyof ManagerAuthorityV1]===s[k]);
const validScenario=(s:Scenario|null,scope:Scope,actor:string,now:number):s is Scenario=>!!s&&validGenericCapabilitySetPolicyV1(s)&&(s.generic_capability_set_approval_ref===undefined||s.generic_capability_set_approval_ref!==s.owner_ref&&(s.generic_spring_band_n_approval_ref===undefined||s.generic_spring_band_n_approval_ref!==s.owner_ref)&&(s.generic_joint_side_band_p_approval_ref===undefined||s.generic_joint_side_band_p_approval_ref!==s.owner_ref))&&(s.generic_sowing_approval_ref===undefined||validId(s.generic_sowing_approval_ref)&&s.generic_sowing_approval_ref!==s.owner_ref&&s.interval_ms>=5000&&(s.generic_model_approval_ref!==undefined?s.max_model_operations!>0&&s.max_model_water_m3>0:s.max_model_operations===0&&s.max_model_water_m3===0)&&validProductGenericSowingWorkLimitsV1(s.work_limits,s.generic_spring_band_n_approval_ref!==undefined,s.generic_joint_side_band_p_approval_ref!==undefined)&&!s.preseason_work_approval_ref&&!s.season_work_approval_ref&&!s.n_top_work_approval_ref&&(s.generic_capability_set_approval_ref!==undefined||!s.generic_model_approval_ref)&&(!s.generic_harvest_approval_ref||!!s.generic_capability_set_approval_ref)&&(!s.generic_model_combination_approval_ref||!!s.generic_capability_set_approval_ref)&&!s.multi_cycle_approval_ref&&(!s.harvest_observation_limit||!!s.generic_harvest_approval_ref&&!!s.generic_capability_set_approval_ref)&&!s.scenario_calendar&&!s.reference_only&&!s.continuous_reference)&&(s.manual_work_request_scope===undefined||s.reference_only===true&&s.continuous_reference===true&&s.max_model_operations===0&&s.max_model_water_m3===0&&validManualWorkRequestScopeDisclosureV1(s.manual_work_request_scope,s.manual_work_request_approval_ref))&&same(s.scope,scope)&&s.actor_id===actor&&validId(s.owner_ref)&&s.mode==='TEST_ONLY'&&s.source_lane==='SIMULATED_DEV_ONLY'&&s.production_hold===true&&s.physical_execution===false&&Number.isSafeInteger(s.valid_until_ms)&&s.valid_until_ms>now&&Number.isSafeInteger(s.max_runtime_ms)&&s.max_runtime_ms>=3000&&validGenericModeledIrrigationPolicyV1(s)&&validGenericModeledHarvestPolicyV1(s)&&validGenericModelCombinationPolicyV1(s)&&(s.generic_model_combination_approval_ref===undefined||s.generic_model_combination_approval_ref!==s.owner_ref)&&(s.generic_harvest_approval_ref===undefined||s.generic_harvest_approval_ref!==s.owner_ref&&s.generic_harvest_observation_approval_ref!==s.owner_ref&&(s.generic_model_combination_approval_ref!==undefined?s.max_model_operations!>0&&s.max_model_water_m3>0:s.max_model_operations===0&&s.max_model_water_m3===0)&&s.harvest_observation_limit!>=s.generic_harvest_max_operations!&&s.interval_ms>=5000&&(s.generic_model_combination_approval_ref!==undefined||s.generic_model_approval_ref===undefined)&&s.multi_cycle_approval_ref===undefined&&s.preseason_work_approval_ref===undefined&&s.season_work_approval_ref===undefined&&s.n_top_work_approval_ref===undefined&&s.reference_only===undefined&&s.continuous_reference===undefined&&(!s.work_limits?.length||!!s.generic_capability_set_approval_ref&&!!s.generic_sowing_approval_ref)&&!s.scenario_calendar)&&(s.generic_model_approval_ref!==undefined?validId(s.generic_model_approval_ref)&&s.generic_model_approval_ref!==s.owner_ref&&s.max_runtime_ms<=86400000&&s.interval_ms>=Math.max(5000,Math.ceil(s.max_runtime_ms/3000))&&s.max_model_operations!==undefined&&s.max_model_operations>0&&s.max_model_water_m3>0&&s.reference_only===undefined&&s.continuous_reference===undefined&&s.multi_cycle_approval_ref===undefined&&s.preseason_work_approval_ref===undefined&&s.season_work_approval_ref===undefined&&s.n_top_work_approval_ref===undefined&&!s.scenario_calendar&&(s.generic_capability_set_approval_ref!==undefined||!s.work_limits?.length)&&(s.generic_model_combination_approval_ref!==undefined||!s.harvest_observation_limit):s.season_work_approval_ref!==undefined?validId(s.season_work_approval_ref)&&s.season_work_approval_ref!==s.owner_ref&&s.season_work_approval_ref!==s.preseason_work_approval_ref&&validId(s.preseason_work_approval_ref)&&s.multi_cycle_approval_ref===undefined&&s.max_runtime_ms>=7200000&&s.max_runtime_ms<=10800000&&s.interval_ms>=5000&&s.max_model_operations===1&&s.max_model_water_m3>0&&s.reference_only===undefined&&!!s.scenario_calendar&&!s.harvest_observation_limit&&(s.n_top_work_approval_ref===undefined?validProductPreseasonWorkLimitsV1(s.work_limits):validProductSeasonNTopWorkLimitsV1(s.work_limits)):s.multi_cycle_approval_ref===undefined?s.max_runtime_ms<=(s.generic_harvest_approval_ref&&s.generic_capability_set_approval_ref?86400000:3600000)&&(!s.generic_harvest_approval_ref||!s.generic_capability_set_approval_ref||s.interval_ms>=Math.max(5000,Math.ceil(s.max_runtime_ms/3000))):validId(s.multi_cycle_approval_ref)&&s.multi_cycle_approval_ref!==s.owner_ref&&s.max_runtime_ms>=7200000&&s.max_runtime_ms<=10800000&&s.interval_ms>=5000&&s.max_model_operations===2&&s.max_model_water_m3>0&&s.reference_only===undefined&&!s.scenario_calendar&&!s.work_limits?.length&&!s.harvest_observation_limit)&&Number.isSafeInteger(s.interval_ms)&&s.interval_ms>=1000&&s.interval_ms<=60000&&Number.isFinite(s.max_model_water_m3)&&s.max_model_water_m3>=0&&(s.max_model_operations===undefined||Number.isSafeInteger(s.max_model_operations)&&s.max_model_operations>=0&&s.max_model_operations<=32)&&(s.preseason_work_approval_ref===undefined||validId(s.preseason_work_approval_ref)&&s.preseason_work_approval_ref!==s.owner_ref&&s.multi_cycle_approval_ref===undefined&&(s.season_work_approval_ref!==undefined||s.max_model_operations===0&&s.max_model_water_m3===0&&!s.scenario_calendar)&&s.reference_only===undefined&&!s.harvest_observation_limit&&(s.n_top_work_approval_ref===undefined?validProductPreseasonWorkLimitsV1(s.work_limits):validProductSeasonNTopWorkLimitsV1(s.work_limits)))&&(s.work_limits===undefined||validProductModeledWorkLimitsV1(s.work_limits)&&(s.generic_joint_side_band_p_approval_ref!==undefined||!s.work_limits.some(w=>w.candidate_id==='P_BASE_REFERENCE')))&&(s.harvest_observation_limit===undefined?s.harvest_crop_code===undefined:Number.isSafeInteger(s.harvest_observation_limit)&&s.harvest_observation_limit>0&&s.harvest_observation_limit<=16&&validId(s.harvest_crop_code))&&(!s.scenario_calendar||keys.slice(0,6).every(k=>s.scenario_calendar!.scope[k as keyof SimulatedScenarioCalendarV1['scope']]===scope[k])&&s.scenario_calendar.program_fact_id===scope.program_fact_id&&!!simulatedScenarioCalendarDigestV1(s.scenario_calendar))&&(s.n_top_work_approval_ref===undefined||validId(s.n_top_work_approval_ref)&&s.n_top_work_approval_ref!==s.owner_ref&&s.n_top_work_approval_ref!==s.season_work_approval_ref&&s.n_top_work_approval_ref!==s.preseason_work_approval_ref&&!!s.season_work_approval_ref&&validProductSeasonNTopWorkLimitsV1(s.work_limits))&&(!s.work_limits?.some(w=>engineeringWorkKindV1(w.kind))||s.n_top_work_approval_ref!==undefined||s.max_model_operations===0&&s.max_model_water_m3===0&&!s.scenario_calendar&&!s.harvest_observation_limit&&s.work_limits.every(w=>engineeringWorkKindV1(w.kind)))&&(s.manual_work_request_approval_ref===undefined||validId(s.manual_work_request_approval_ref)&&s.manual_work_request_approval_ref!==s.owner_ref&&s.reference_only===true&&s.continuous_reference===true)&&(s.continuous_reference===undefined||s.continuous_reference===true&&s.reference_only===true)&&(s.reference_only===true?s.max_model_operations===0&&s.max_model_water_m3===0&&!s.work_limits?.length&&!s.harvest_observation_limit&&!s.scenario_calendar:s.reference_only===undefined&&((s.max_model_operations??1)===0?s.max_model_water_m3===0&&(!!s.work_limits?.length||!!s.harvest_observation_limit):s.max_model_water_m3>0));
// Read-only guard used both for a cached reference refresh and immediately
// before the existing model grant is consumed. A retained admission is not
// evidence that the currently bound device or raw source remains accessible.
export async function verifyManagerAutonomousCurrentSoilAdmissionV1(db:Pick<PoolClient,'query'>,calendar:SimulatedScenarioCalendarV1,admission:SimulatedScenarioAdmissionV1,now:number):Promise<boolean>{
 try{
  const {admission_sha256,...body}=admission,b=calendar.bindings.find(b=>b.device_id===admission.device_id);
  if(admission.kind!=='OBSERVATION'||admission.primary_metric!=='soil_moisture'||admission_sha256!==digest(body)||digest(admission.scope)!==digest(calendar.scope)||
   admission.program_fact_id!==calendar.program_fact_id||admission.crop_code!==calendar.crop_code||admission.calendar_sha256!==simulatedScenarioCalendarDigestV1(calendar)||admission.source_lane!=='SIMULATED_DEV_ONLY'||admission.test_only!==true||admission.production_hold!==true||admission.physical_execution!==false||admission.action_authority!==false||
   !b||!b.observations.some(m=>m.metric==='soil_moisture'&&m.unit==='%VWC')||!Number.isSafeInteger(now)||admission.wall_observed_at_ms>now||now-admission.wall_observed_at_ms>=b.max_age_ms)return false;
  const binding=(await db.query('SELECT tenant_id,field_id,device_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2',[calendar.scope.tenant_id,b.device_id])).rows;
  if(binding.length!==1||binding[0].tenant_id!==calendar.scope.tenant_id||binding[0].field_id!==calendar.scope.field_id||binding[0].device_id!==b.device_id||Number(binding[0].bound_ts_ms)!==admission.device_bound_at_ms)return false;
  const rows=(await db.query('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=$1',[admission.primary_raw_fact_id])).rows,r=rows[0],j=r?.record_json,p=j?.payload,id=sha256([calendar.scope.tenant_id,b.device_id,'soil_moisture',admission.wall_observed_at_ms].join('|'));
  return rows.length===1&&r.fact_id==='raw_'+id&&r.source===b.source&&j?.type==='raw_telemetry_v1'&&j.schema_version===1&&j.entity?.tenant_id===calendar.scope.tenant_id&&j.entity?.device_id===b.device_id&&p?.source===b.source&&p.source_lane==='SIMULATED_DEV_ONLY'&&p.is_simulated===true&&p.formal_eligible===false&&p.evidence_level==='DEBUG'&&p.telemetry_id===id&&p.ts_ms===admission.wall_observed_at_ms&&Date.parse(j.occurred_at)===p.ts_ms&&p.metric==='soil_moisture'&&p.unit==='%VWC'&&typeof p.value==='number'&&Number.isFinite(p.value)&&p.value>=0&&p.value<=100&&admission.raw_refs.includes(r.fact_id+':'+digest([p.value,p.unit,p.ts_ms]));
 }catch{return false;}
}
// A conditional planning reference is not a current coupled execution
// release. Only the original coupled-release planning/closure contract
// requires this release before the independent source reader; every eligible line
// still uses the original live source check and the later full prepare.
export async function readScheduledModeledWorkSourceHoldV1(requiresCoupledRelease:boolean,line:AutonomousSeasonPlanReviewV1['lines'][number],sourceEventRef:string,assertSourceCurrent:(ref:string)=>Promise<boolean>){
 if(requiresCoupledRelease){
  if(line.future_sowing_forecast_only!==undefined||line.reason==='INDEPENDENT_FUTURE_SOWING_FORECAST_REFERENCE_ONLY_NOT_EXECUTION')return 'SCIENTIFIC_TIMING_NOT_CURRENT' as const;
  const release=line.current_coupled_sowing_release;
  if(!release||line.candidate_id!=='SOWING_REFERENCE'||line.measure.kind!=='SOWING'||line.reason!=='CURRENT_OBSERVED_COUPLED_SOWING_REFERENCE_NOT_EXECUTION'||release.source_event_ref!==sourceEventRef||release.reference_sha256!==line.science_window_ref)return 'CURRENT_COUPLED_REFERENCE_SCOPE_NOT_CURRENT' as const;
 }
 return await assertSourceCurrent(sourceEventRef)?null:'SIMULATED_WORK_SOURCE_CHANGED' as const;
}

// Per-invocation TEST_ONLY timings. Never retain scope, readings, permission or returned rows.
function engineeringReadTimingV1(){
 const started=performance.now();
 const ms:Record<'pre_consent_ms'|'pre_origin_ms'|'immaturity_ms'|'provider_ms'|'post_consent_ms'|'post_origin_ms',number|null>={
  pre_consent_ms:null,pre_origin_ms:null,immaturity_ms:null,provider_ms:null,post_consent_ms:null,post_origin_ms:null
 };
 async function measure<T>(key:keyof typeof ms,read:()=>Promise<T>):Promise<T>{
  const at=performance.now();
  try{return await read();}
  finally{ms[key]=(ms[key]??0)+Math.ceil(performance.now()-at);}
 }
 function finish(rowCount:number|null){
  try{
   const elapsed_ms=Math.ceil(performance.now()-started);
   if(elapsed_ms<1000)return; // same slow-read floor as the native plan observer
   console.log('LOCAL_AUTONOMOUS_ENGINEERING_QUALIFICATION_TIMING',JSON.stringify({
    elapsed_ms,...ms,provider_row_count:rowCount,test_only:true,diagnostic_only:true,
    action_authority:false,independent_work_outcome_proof:false
   }));
  }catch{/* diagnostics must not replace a result or a thrown error */}
 }
 return {measure,finish};
}

// Absence of a prepared current harvest worker is only a negative hint.
// Never read unrelated durable consent/origin if it cannot supply any
// reference. A positive hint retains the original independent read checks.
export async function readPreparedHarvestReferenceScopeCurrentV1(prepared:()=>boolean,readConsent:()=>Promise<boolean>,readSettledOrigin?:()=>Promise<unknown>,knownImmature?:()=>Promise<boolean>):Promise<boolean>{
 if(!prepared()||!await readConsent())return false;
 // A separately current negative-only source cannot authorize any work.
 // Avoid a complete harvest-native settlement read solely to return no
 // qualification. Keep the original consent lifecycle recheck; positive
 // and unknown source cases still traverse every original gate.
 if(knownImmature){let negative=false;try{negative=await knownImmature()===true;}catch{/* unknown */}if(negative){await readConsent();return false;}}
 return !readSettledOrigin||!!await readSettledOrigin();
}
// Empty results cannot supply a qualification. Keep the actual consent
// read (it also owns lifecycle fail-closed state), and omit only the
// redundant final settled-origin read on a real, empty provider array.
export async function readReturnedEngineeringReferenceScopeCurrentV1(rows:unknown,readConsent:()=>Promise<boolean>,readSettledOrigin?:()=>Promise<unknown>):Promise<boolean>{
 if(!await readConsent())return false;
 if(Array.isArray(rows)&&rows.length===0)return false;
 return !readSettledOrigin||!!await readSettledOrigin();
}
// A read-only query may return an old same-host epoch while its independent
// renewal committed before that lease expired. Recheck the exact original
// durable consent and epoch in a fresh read transaction once, never renew,
// reacquire or accept the expired snapshot. All other denials stay terminal.
export async function readMixedProductHostConsentCurrentV1(check:()=>Promise<boolean>,current:()=>boolean):Promise<boolean>{
 try{return await check()&&current();}catch(e){
  if(!(e instanceof Error)||e.message!=='PRODUCT_HOST_EPOCH_NOT_CURRENT'||!current())return false;
  try{return await check()&&current();}catch{return false;}
 }
}
export function createManagerAutonomousProductTrialV1(pool:Pool,config:ManagerAutonomousProductTrialCompositionV1,clock=Date.now){
 if(config.mode!=='TEST_ONLY'||config.source_lane!=='SIMULATED_DEV_ONLY'||config.isolated_database!==true||config.external_sources_disabled!==true||config.production_hold!==true||typeof config.resolve!=='function'||typeof config.prepare!=='function'||process.env.NODE_ENV==='production')throw Error('PRODUCT_TRIAL_ISOLATION_REQUIRED');
 const live=new Map<string,Live>(),locks=new Set<string>();
 let closing=false;
 const scenario=(s:Scope,actor:string)=>{try{const x=config.resolve(s,actor);return validScenario(x,s,actor,clock())?structuredClone(x):null;}catch{return null;}};
 const current=(l:Live)=>{if(!l.current||closing)return false;const s=scenario(l.consent.scope,l.consent.actor_id),c=l.consent;return l.current&&!closing&&!!s&&s.owner_ref===c.owner_ref&&s.multi_cycle_approval_ref===c.multi_cycle_approval_ref&&s.preseason_work_approval_ref===c.preseason_work_approval_ref&&s.generic_sowing_approval_ref===c.generic_sowing_approval_ref&&s.season_work_approval_ref===c.season_work_approval_ref&&s.n_top_work_approval_ref===c.n_top_work_approval_ref&&s.generic_model_approval_ref===c.generic_model_approval_ref&&digest(genericHarvestPolicyIdentityV1(s))===digest(genericHarvestPolicyIdentityV1(c))&&digest(genericModelCombinationIdentityV1(s))===digest(genericModelCombinationIdentityV1(c))&&digest(genericCapabilitySetIdentityV1(s))===digest(genericCapabilitySetIdentityV1(c))&&digest([s.generic_model_allowed_kinds??null,s.generic_model_max_cost??null,s.generic_model_currency??null])===digest([c.generic_model_allowed_kinds??null,c.generic_model_max_cost??null,c.generic_model_currency??null])&&s.valid_until_ms>=c.valid_until_ms&&(c.multi_cycle_approval_ref===undefined&&c.season_work_approval_ref===undefined&&c.continuous_reference===undefined&&c.generic_model_approval_ref===undefined&&c.generic_harvest_approval_ref===undefined&&c.generic_sowing_approval_ref===undefined||s.max_runtime_ms>=c.valid_until_ms-c.created_at_ms&&s.interval_ms===c.interval_ms)&&s.max_model_water_m3>=c.max_model_water_m3&&(s.max_model_operations??1)>=(c.max_model_operations??1)&&s.reference_only===c.reference_only&&s.continuous_reference===c.continuous_reference&&s.manual_work_request_approval_ref===c.manual_work_request_approval_ref&&digest(s.work_limits??[])===digest(c.work_limits??[])&&s.harvest_observation_limit===c.harvest_observation_limit&&s.harvest_crop_code===c.harvest_crop_code&&digest(s.scenario_calendar??null)===digest(c.scenario_calendar??null)&&clock()<c.valid_until_ms;};
 const connected=async<T>(fn:(c:PoolClient)=>Promise<T>)=>{const c=await pool.connect();try{return await fn(c);}finally{c.release();}};
 const epochFor=(c:ProductTrialConsentV1,fieldWriteTurn?:ProductFieldWriteTurnV1)=>createProductHostEpochV1({fieldWriteTurn,pool,scope:c.scope,approval_ref:c.approval_ref,actor_id:c.actor_id,valid_until_ms:c.valid_until_ms,lease_duration_ms:Math.min(60000,Math.max(30000,c.interval_ms*3)),clock,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true});
 const journalFor=(c:ProductTrialConsentV1,isCurrent:()=>boolean,epoch?:HostEpoch,seasonCompletionEvidence?:ModeledSeasonCompletionPortsV1,fieldWriteTurn?:ProductFieldWriteTurnV1)=>createIsolatedAutonomousProductJournalV1({pool,scope:c.scope,actor_id:c.actor_id,approval_ref:c.approval_ref,valid_until_ms:c.valid_until_ms,max_model_water_m3:c.max_model_water_m3,max_model_operations:c.max_model_operations,multi_cycle_approval_ref:c.multi_cycle_approval_ref,preseason_work_approval_ref:c.preseason_work_approval_ref,generic_sowing_approval_ref:c.generic_sowing_approval_ref,generic_capability_set_approval_ref:c.generic_capability_set_approval_ref,generic_capability_kinds:c.generic_capability_kinds,generic_spring_band_n_approval_ref:c.generic_spring_band_n_approval_ref,generic_joint_side_band_p_approval_ref:c.generic_joint_side_band_p_approval_ref,season_work_approval_ref:c.season_work_approval_ref,n_top_work_approval_ref:c.n_top_work_approval_ref,generic_model_approval_ref:c.generic_model_approval_ref,generic_model_allowed_kinds:c.generic_model_allowed_kinds,generic_model_max_cost:c.generic_model_max_cost,generic_model_currency:c.generic_model_currency,...harvestPolicyCopy(c),interval_ms:c.interval_ms,reference_only:c.reference_only,continuous_reference:c.continuous_reference,manual_work_request_approval_ref:c.manual_work_request_approval_ref,work_limits:c.work_limits,harvest_observation_limit:c.harvest_observation_limit,harvest_crop_code:c.harvest_crop_code,scenario_calendar:c.scenario_calendar,scenario_not_before_ms:c.created_at_ms,require_product_consent_journal:true,fieldWriteTurn,...(seasonCompletionEvidence?{seasonCompletionEvidence}:{}),...(epoch?{host_epoch:epoch}:{}),grantCurrent:isCurrent,clock,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true});
 const encode=(b:Stored)=>({type,payload:{...b.consent.scope,approval_ref:b.consent.approval_ref,event:b.event,body:b,body_sha256:digest(b)}});
 const factId=(b:Stored)=>'fop_product_trial_'+digest([b.consent.scope,b.consent.approval_ref,b.event]);
 const insert=async(c:Pick<PoolClient,'query'>,b:Stored)=>{const q=await c.query("INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,clock_timestamp(),$2,$3::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id",[factId(b),source,JSON.stringify(encode(b))]);return q.rowCount===1;};
 const latest=async(c:Pick<PoolClient,'query'>,scope:Scope):Promise<Stored|null>=>{
  const values=[source,type,...keys.map(k=>scope[k])];
  const rows=(await c.query("SELECT fact_id,source,record_json FROM public.facts WHERE source=$1 AND record_json->>'type'=$2 AND "+keys.map((k,i)=>"record_json#>>'{payload,"+k+"}'=$"+(i+3)).join(' AND ')+
  " ORDER BY occurred_at DESC,(record_json#>>'{payload,event}'='TERMINAL') DESC,fact_id DESC LIMIT 1",values)).rows;
  if(!rows.length)return null;const row=rows[0],p=row.record_json?.payload,b=p?.body as Stored|undefined;
  if(row.source!==source||!b||!['CONSENT','TERMINAL'].includes(b.event)||!same(b.consent.scope,scope)||p.body_sha256!==digest(b)||p.approval_ref!==b.consent.approval_ref||row.fact_id!==factId(b)||!validId(b.consent.approval_ref)||b.consent.test_only!==true||b.consent.production_hold!==true||b.consent.physical_execution!==false)fail(409,'PRODUCT_TRIAL_JOURNAL_INVALID');
  if(!validProductTrialModelCompletionReferenceV1(b,scope))fail(409,'PRODUCT_MODEL_SEASON_TERMINAL_INTEGRITY');
  return b!;
 };
 // Stop/terminal writes use the same field lock as model claims, so a
 // competing process cannot introduce a later claim after durable revoke.
 const persistentTerminal=async(c:ProductTrialConsentV1,reason:string,expectedEpoch?:HostEpoch,fieldWriteTurn?:ProductFieldWriteTurnV1)=>{const run=()=>connected(async db=>{
  try{await db.query('BEGIN');await db.query("SET LOCAL lock_timeout='5s'");const lock=await db.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 FOR UPDATE',keys.slice(0,4).map(k=>c.scope[k]));if(lock.rows.length!==1)throw Error('TRIAL_FIELD_LOCK');await expectedEpoch?.assertOwner(db);await insert(db,{consent:c,event:'TERMINAL',reason});await db.query('COMMIT');}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}
 });return fieldWriteTurn?fieldWriteTurn.run(run):run();};
 // Only the first actual authority loss is recorded, using bounded
 // existing diagnostic fields. Do not conflate a read failure with
 // observed manager revocation or a science/provider timeout.
 const currentDenials=new WeakSet<Live>();
 const currentFailureReason=(e:unknown)=>{const code=(e as {code?:unknown})?.code;
  const known=new Set(['PRODUCT_DURABLE_CONSENT_NOT_CURRENT','PRODUCT_HOST_EPOCH_NOT_CURRENT','PRODUCT_HOST_EPOCH_EXPIRED_DURING_RENEWAL','PRODUCT_HOST_EPOCH_OWNER_REVOKED','PRODUCT_HOST_EPOCH_FIELD_LOCK','PRODUCT_HOST_EPOCH_SEQUENCE','PRODUCT_HOST_EPOCH_INTEGRITY','PRODUCT_HOST_EPOCH_CAS','PRODUCT_FIELD_WRITE_TURN_REENTRANT','PRODUCT_TRIAL_JOURNAL_INVALID']);
  return e instanceof Error&&known.has(e.message)?e.message:code==='55P03'?'FIELD_LOCK_TIMEOUT':code==='57014'?'DATABASE_QUERY_CANCELLED':'CURRENT_AUTHORITY_READ_UNAVAILABLE';};
 const localFailureReason=(l:Live)=>clock()>=l.consent.valid_until_ms?'ORIGINAL_CONSENT_WINDOW_ENDED':'LOCAL_POLICY_OR_STATE_NOT_CURRENT';
 const noteCurrentDenial=(l:Live,phase:'HOST_RENEWAL'|'READ_ONLY_CURRENT',reason:string)=>{
  if(closing||!l.current||currentDenials.has(l)||!l.consent.generic_capability_set_approval_ref)return;
  currentDenials.add(l);
  console.log('LOCAL_AUTONOMOUS_HOST_CURRENT_DENIED',JSON.stringify({phase,reason,checked_at_ms:clock(),remaining_ms:Math.max(0,l.consent.valid_until_ms-clock()),test_only:true,action_authority:false,physical_execution:false}));
 };
 const liveUnderConsent=async(l:Live)=>{
  if(!current(l)){noteCurrentDenial(l,'HOST_RENEWAL',localFailureReason(l));return false;}
  let reason='DURABLE_LATEST_CONSENT_NOT_CURRENT';
  try{
   const r=await connected(c=>latest(c,l.consent.scope));
   if(r?.event==='CONSENT'&&digest(r.consent)===digest(l.consent)&&current(l)&&l.epoch){
    reason='ORIGINAL_HOST_EPOCH_RENEWAL_REJECTED';
    // Concurrent heartbeat and normal reader checks may share one *same
    // live consent* renewal; never share state across actors or epochs.
    if(l.fieldWriteTurn){
     if(!l.epochRenewInFlight){const pending=l.epoch.renew(()=>current(l),code=>noteCurrentDenial(l,'HOST_RENEWAL',code));l.epochRenewInFlight=pending;void pending.finally(()=>{if(l.epochRenewInFlight===pending)l.epochRenewInFlight=undefined;}).catch(()=>{});}
     if(await l.epochRenewInFlight){
      if(current(l))return true;
      reason='HOST_LOCAL_STATE_CHANGED_AFTER_RENEWAL';
     }
    }else if(await l.epoch.renew())return true;
   }
  }catch(e){reason=currentFailureReason(e);}
  noteCurrentDenial(l,'HOST_RENEWAL',reason);
  l.current=false;if(l.state==='RUNNING')l.state='STOPPING';return false;
 };
 // Mixed capability readers do not renew or acquire a field write lock
 // for each read. The original independent maintenance owns renewal.
 // Every invocation still checks exact durable latest consent and epoch
 // before and after, on the same scoped read-only transaction.
 const readConsentWithoutRenewal=async(l:Live)=>{
  if(!current(l)||!l.epoch){noteCurrentDenial(l,'READ_ONLY_CURRENT',!l.epoch?'ORIGINAL_HOST_EPOCH_UNAVAILABLE':localFailureReason(l));return false;}
  let reason='READ_ONLY_CURRENT_NOT_ESTABLISHED';
  const active=await readMixedProductHostConsentCurrentV1(()=>connected(async db=>{
   try{
    await db.query('BEGIN READ ONLY');
    const sameConsent=async()=>{const r=await latest(db,l.consent.scope);return r?.event==='CONSENT'&&digest(r.consent)===digest(l.consent)&&current(l);};
    if(!await sameConsent())throw Error('PRODUCT_DURABLE_CONSENT_NOT_CURRENT');
    await l.epoch!.assertCurrent(db);
    if(!await sameConsent())throw Error('PRODUCT_DURABLE_CONSENT_NOT_CURRENT');
    await l.epoch!.assertCurrent(db);
    await db.query('COMMIT');
    return current(l);
   }catch(e){reason=currentFailureReason(e);await db.query('ROLLBACK').catch(()=>{});throw e;}
  }),()=>current(l));
  if(!active)noteCurrentDenial(l,'READ_ONLY_CURRENT',current(l)?reason:localFailureReason(l));
  return active;
 };
 const readUnderConsent=async(l:Live)=>{
  if(!l.consent.generic_capability_set_approval_ref||!l.epochMaintenance)return liveUnderConsent(l);
  if(await readConsentWithoutRenewal(l))return true;
  l.current=false;if(l.state==='RUNNING')l.state='STOPPING';return false;
 };
 const maintainEpoch=(l:Live)=>{
  if(!l.consent.generic_harvest_approval_ref&&!l.consent.generic_sowing_approval_ref)return;
  l.epochMaintenance=createProductHostEpochMaintenanceV1({interval_ms:5000,renewCurrent:()=>liveUnderConsent(l),onLost:()=>{l.current=false;if(l.state==='RUNNING'||l.state==='STARTING')l.state='STOPPING';}});
  l.epochMaintenance.start();
 };
 const finish=async(l:Live,reason:string,hold=false)=>{
  if(l.terminal)return;l.terminal=true;l.current=false;l.state=hold?'HOLD':'STOPPED';l.reason=reason;
  await l.epochMaintenance?.stop();
  try{await persistentTerminal(l.consent,reason,l.epoch,l.fieldWriteTurn);}catch{l.state='HOLD';l.reason='TRIAL_TERMINAL_JOURNAL_UNAVAILABLE';}
  try{await l.prepared?.close();}catch{/* no further work */ }
 };
 const launch=async(l:Live)=>{
  try{
   const prepared=l.recovered?await config.recovery!.prepare(structuredClone(l.consent),()=>current(l),structuredClone(l.recovered)):await config.prepare(structuredClone(l.consent),()=>current(l));l.prepared=prepared;
   const c=l.consent,originalReader=prepared.reader;
   const harvestModel=c.generic_harvest_approval_ref?prepared.harvestModel:undefined,combination=c.generic_model_combination_approval_ref?prepared.capabilityCombination:undefined;
   const nutrition=c.scenario_calendar&&prepared.scenarioNutrition?structuredClone(prepared.scenarioNutrition):null;
   const calendarScience=c.scenario_calendar&&prepared.scenarioScience?prepared.scenarioScience:null;
   // Existing in-season intake uses independently reported chronology and the
   // original retained thermal service, not a fabricated old sowing receipt.
   const currentSeason=!c.scenario_calendar&&prepared.currentSeasonScience?prepared.currentSeasonScience:null;
   const currentSeasonAdmission=currentSeason?structuredClone(currentSeason.observation_admission):null;
   let currentMidObservation:CurrentMidseasonObservationV1|null=null,currentMidKey:string|null=null;
   const readMidObservation=async()=>currentSeason&&currentSeasonAdmission&&currentSeason.sourceCurrent()?
    connected(db=>readManagerAutonomousMidseasonObservationV1(db,currentSeasonAdmission,c,clock())).catch(()=>null):null;
   const midStillCurrent=async()=>!!currentMidObservation&&digest(await readMidObservation())===digest(currentMidObservation);
   const clearMid=()=>{currentMidObservation=null;currentMidKey=null;currentSeason?.clearIrrigation();};
   const catalog=calendarScience?structuredClone(calendarScience.thermal_catalog):[];
   let harvestReference=calendarScience?.harvest_reference?structuredClone(calendarScience.harvest_reference):null;
   const legacyHarvest=harvestReference;
   const harvestDecision=calendarScience?.harvest_decision_review===true,nutritionReview=prepared.scenarioNutritionReview===true;
   // These are independent reference permissions, not the modeled-work
   // consent or an assertion from a simulated observation. Missing or
   // revoked sources cannot interrupt unrelated current production work.
   const referenceCurrent=(source:(()=>boolean)|undefined,exists:boolean)=>{try{return exists&&current(l)&&(source?source()===true:c.season_work_approval_ref===undefined);}catch{return false;}};
   const nutritionCurrent=()=>referenceCurrent(prepared.scenarioNutritionCurrent,!!nutrition);
   const harvestCurrent=()=>referenceCurrent(calendarScience?.harvestReferenceCurrent,!!harvestReference);
   let thermalInput:Omit<SimulatedSowingThermalInputV1,'receipt'>|null=null,thermalKey:string|null=null,currentStage:string|null=null,currentIrrigationRef:string|null=null,lastHarvestKey:string|null=null,lastPreseasonRef:string|null=null;
   let currentIrrigationAdmission:SimulatedScenarioAdmissionV1|null=null;
   const clearIrrigation=()=>{currentIrrigationRef=null;currentIrrigationAdmission=null;calendarScience?.clearIrrigation();};
   // Cached references never bypass current device binding or raw custody.
   // Recheck before using a previously composed result and again immediately
   // before consuming its scoped finite modeled operation grant.
   const soilCurrent=(admission:SimulatedScenarioAdmissionV1|null)=>c.scenario_calendar&&admission?
    connected(db=>verifyManagerAutonomousCurrentSoilAdmissionV1(db,c.scenario_calendar!,admission,clock())).catch(()=>false):Promise.resolve(false);
   let currentNTop:Awaited<ReturnType<typeof readManagerSimulatedNTopInputsV1>>=null,lastReviewed:string|null=null,lastNutritionHold:string|null=null;
   const originalBasis=originalReader.sources.basis;
   const qualificationLimits=c.work_limits?.filter(w=>engineeringWorkKindV1(w.kind))??[];
   const readEngineering=harvestModel?.readCurrentQualifications??prepared.fieldWork?.ports.readEngineeringQualifications;
   if(originalReader.planning?.readEngineeringQualifications||originalReader.planning?.readModeledHarvestExhaustion||originalReader.planning?.readSettledCandidateIds||qualificationLimits.length&&(!readEngineering||!originalReader.planning||originalReader.draftAuthority))throw Error('INDEPENDENT_ENGINEERING_WORK_ADMISSION_REQUIRED');
   const scopedEngineering:NonNullable<typeof readEngineering>=async(scope,program)=>{
    if(c.n_top_work_approval_ref&&!nutritionCurrent()||!qualificationLimits.length&&!harvestModel||!readEngineering||!same({...scope,program_fact_id:program},c.scope))return [];
    const mixedHarvest=!!c.generic_harvest_approval_ref&&!!c.generic_capability_set_approval_ref;
    const timer=engineeringReadTimingV1();
    let count:number|null=null;
    try{
     const origin=()=>journal.readCurrentSettledSowingOrigin({scope:c.scope,actor_id:c.actor_id});
     if(!await readPreparedHarvestReferenceScopeCurrentV1(
      ()=>!mixedHarvest||harvestModel?.current.grantCurrent()===true,
      ()=>timer.measure('pre_consent_ms',()=>readUnderConsent(l)),
      mixedHarvest?()=>timer.measure('pre_origin_ms',origin):undefined,
      mixedHarvest&&harvestModel?.readCurrentQualificationBlockedByImmaturity?
       ()=>timer.measure('immaturity_ms',()=>harvestModel.readCurrentQualificationBlockedByImmaturity!(scope,program)):undefined
     ))return [];
     const rows=await timer.measure('provider_ms',()=>readEngineering(scope,program));
     count=Array.isArray(rows)?rows.length:null;
     if(!await readReturnedEngineeringReferenceScopeCurrentV1(
      rows,()=>timer.measure('post_consent_ms',()=>readUnderConsent(l)),
      mixedHarvest?()=>timer.measure('post_origin_ms',origin):undefined
     ))return [];
     return rows.filter(q=>q&&rows.filter(r=>r?.candidate_id===q.candidate_id).length===1&&validEngineeringWorkQualificationV1(q,scope,program,clock())&&(harvestModel?validModeledHarvestQualificationV1(q)&&q.model_work_approval_ref===c.generic_harvest_approval_ref&&q.harvest_world_ref===c.generic_harvest_world_ref&&q.quantity<=c.generic_harvest_max_total_kg!:((c.n_top_work_approval_ref?validModeledNTopQualificationV1(q)&&q.model_work_approval_ref===c.n_top_work_approval_ref:!q.model_qualification)&&qualificationLimits.some(w=>w.candidate_id===q.candidate_id&&w.kind===q.kind&&w.engineering_source_ref===q.source_ref&&w.quantity_unit===q.quantity_unit&&q.quantity<=w.max_quantity))));
    }finally{timer.finish(count);}
   };
   const reader:HostConfig['reader']={...originalReader,
    // Only the live mixed TEST_ONLY host's existing maintenance. Never wait
    // while the shared PG pool is exhausted; the original fail-closed checks
    // still apply. No extra lease, source authority, or new scheduler.
    ...(c.generic_capability_set_approval_ref&&l.epochMaintenance?{cooperateCurrentHost:async()=>{
      if(!current(l))throw Error('PRODUCT_DURABLE_CONSENT_NOT_CURRENT');
      if(pool.waitingCount===0&&(pool.idleCount>0||pool.totalCount<(pool.options.max??10))){
       if(!await l.epochMaintenance!.cooperate()||!current(l))throw Error('PRODUCT_HOST_EPOCH_NOT_CURRENT');
      }else await new Promise<void>(resume=>setImmediate(resume));
    }}:{}),...(qualificationLimits.length||harvestModel||c.generic_sowing_approval_ref?{planning:{...originalReader.planning!,...(qualificationLimits.length||harvestModel?{readEngineeringQualifications:scopedEngineering}:{}),...(harvestModel?.readCurrentHarvestCompletionState?{readModeledHarvestExhaustion:async(scope,program)=>{
      if(!same({...scope,program_fact_id:program},c.scope)||!await readPreparedHarvestReferenceScopeCurrentV1(()=>!c.generic_capability_set_approval_ref||harvestModel.current.grantCurrent()===true,()=>readUnderConsent(l))||!harvestModel.current.grantCurrent()||!harvestModel.observationCurrent())return null;
      const proof=await harvestModel.readCurrentHarvestCompletionState!(scope,program),prior=await journal.readHarvestModelState({scope:c.scope,actor_id:c.actor_id});
      if(!validModeledHarvestExhaustionV1(proof,scope,program,clock())||proof.consent_ref!==c.approval_ref||proof.model_work_approval_ref!==c.generic_harvest_approval_ref||proof.world_ref!==c.generic_harvest_world_ref||proof.valid_until_ms>c.valid_until_ms||
       !prior||prior.pending||!prior.after_state||prior.operation_count!==prior.completed_observations||prior.after_state.recoverable_standing_wet_kg!==0||prior.after_state.content_sha256!==proof.last_harvest_state_sha256||prior.after_state.revision!==proof.state_revision||!await readUnderConsent(l)||!harvestModel.current.grantCurrent()||!harvestModel.observationCurrent())return null;
      return proof;
     }}:{}),...(c.n_top_work_approval_ref||c.generic_sowing_approval_ref?{readSettledCandidateIds:async()=>{
      // Completion is independent of a later top-dress qualification. Only
      // the current consent's original journal and independent device
      // effect may supply already-settled references to the same Plan.
      if(!await readUnderConsent(l)||!prepared.fieldWork?.confirmModeledReceiptEffect)return [];
      const state=await journal.readWorkReceiptState({scope:c.scope,actor_id:c.actor_id});
      if(!state||state.work_pending)return [];
      const settled:string[]=[];
      for(const r of state.work_receipts){
       const id=r.prepared.candidate_id;
       if(!['N_BASE_REFERENCE','SOWING_REFERENCE'].includes(id)||state.work_receipts.filter(v=>v.prepared.candidate_id===id).length!==1||!await prepared.fieldWork.confirmModeledReceiptEffect(r))continue;
       if(r.prepared.joint_side_band_p){
        if(id!=='SOWING_REFERENCE'||!c.generic_joint_side_band_p_approval_ref||!await prepared.fieldWork.readModeledJointPEffectCurrent?.(r)||!await journal.readCurrentJointPModeledEffectState({scope:c.scope,actor_id:c.actor_id}))continue;
        settled.push('P_BASE_REFERENCE');
       }
       settled.push(id);
      }
      return await readUnderConsent(l)?settled:[];
     }}:{})}}:{}),...(c.reference_only?{environmentReference:c.continuous_reference?'RETAINED_AND_SCIENCE_TEST_ONLY' as const:'RETAINED_ONLY_TEST_ONLY' as const}:{}),getCredential:async()=>await readUnderConsent(l)?originalReader.getCredential():null,
    ...(nutrition||currentSeason?{sources:{...originalReader.sources,basis:{...originalBasis,async readProductionScienceInputs(a,p,e,tr,mode,pins){
     const selected=currentNTop;
     if(mode==='CURRENT'&&selected&&nutritionCurrent()&&p.fact_id===c.scope.program_fact_id&&(e as {decision_cutoff?:string})?.decision_cutoff&&selected.issued_at<=(e as {decision_cutoff:string}).decision_cutoff){
      if(!nutritionCurrent())throw Error('TRIAL_N_TOP_SOURCE_CHANGED');
      // Keep independently valid current irrigation inputs when both
      // references coexist. Replace any prior/base N input with the exact
      // current N_TOP source; never combine two competing N references.
      const original=c.season_work_approval_ref?await originalBasis.readProductionScienceInputs?.(a,p,e,tr,mode,pins)??null:null;
      if(!nutritionCurrent())throw Error('TRIAL_N_TOP_SOURCE_CHANGED');
      return {inputs:{...(original?.inputs??{}),...structuredClone(selected.inputs)},selection:[...(original?.selection.filter(r=>!r.role.startsWith('nitrogen.'))??[]),...structuredClone(selected.selection)],assertCurrent(){if(currentNTop!==selected||!nutritionCurrent())throw Error('TRIAL_N_TOP_SOURCE_CHANGED');original?.assertCurrent();}};
     }
     const result=await originalBasis.readProductionScienceInputs?.(a,p,e,tr,mode,pins)??null;
     if(currentSeason&&mode==='CURRENT'){
      // This independent current-season admission supplies a current water
      // reference only. Old pre-sowing/base or other unadmitted facts cannot
      // be turned into new work for the already established crop.
      const observed=currentMidObservation;
      if(!observed||!result?.inputs.irrigation)return null;
      return {inputs:{irrigation:result.inputs.irrigation},selection:result.selection.filter(r=>r.role.startsWith('irrigation.')),assertCurrent(){if(currentMidObservation!==observed||!current(l))throw Error('TRIAL_CURRENT_SEASON_SOURCE_CHANGED');result.assertCurrent();}};
     }
     return result;
    }}}}:{})};
   if(c.generic_model_combination_approval_ref?!combination||typeof combination.readCurrentPartition!=='function':!!prepared.capabilityCombination)throw Error('GENERIC_CAPABILITY_COMBINATION_ADAPTER_REQUIRED');
   if(c.generic_harvest_approval_ref?!harvestModel||!originalReader.planning||originalReader.draftAuthority||prepared.fieldWork&&!c.generic_capability_set_approval_ref||prepared.harvestObservation||prepared.scenarioScience||prepared.scenarioNutrition||prepared.scenarioNutritionReview||prepared.currentSeasonScience||prepared.refreshRawScience:!!prepared.harvestModel)throw Error('GENERIC_HARVEST_MODEL_ADAPTER_REQUIRED');
   if(c.generic_model_approval_ref&&(!originalReader.planning||originalReader.draftAuthority||prepared.fieldWork&&!c.generic_capability_set_approval_ref||prepared.harvestObservation||prepared.scenarioScience||prepared.scenarioNutrition||prepared.scenarioNutritionReview||typeof prepared.ports.confirmModeledReceiptEffect!=='function'))throw Error('GENERIC_MODELED_IRRIGATION_ADAPTER_REQUIRED');
   if(c.manual_work_request_approval_ref?originalReader.manualRequest?.authority.permit_approval_ref!==c.manual_work_request_approval_ref:!!originalReader.manualRequest)throw Error('MANUAL_REQUEST_INDEPENDENT_ADAPTER_REQUIRED');
   if(c.continuous_reference&&(originalReader.planning?.readEngineeringQualifications||originalReader.planning?.readSettledCandidateIds))throw Error('CONTINUOUS_REFERENCE_ONLY_NO_QUALIFICATION_ADAPTER');
   if(c.reference_only&&(prepared.fieldWork||prepared.harvestObservation||prepared.scenarioScience||prepared.scenarioNutrition||prepared.scenarioNutritionReview||prepared.currentSeasonScience||prepared.refreshRawScience||reader.draftAuthority))throw Error('REFERENCE_ONLY_EXECUTION_ADAPTER_DENIED');
   if(c.harvest_observation_limit&&!prepared.harvestObservation&&!harvestModel)throw Error('TRIAL_HARVEST_OBSERVATION_ADAPTER_REQUIRED');
   if(c.n_top_work_approval_ref&&typeof prepared.fieldWork?.assertModeledNTopQualificationCurrent!=='function')throw Error('MODELED_N_TOP_CURRENT_PROOF_ADAPTER_REQUIRED');
   if(c.work_limits?.length&&!prepared.fieldWork)throw Error('TRIAL_WORK_ADAPTER_REQUIRED');
   const strictPreseason=c.preseason_work_approval_ref!==undefined,genericSowing=c.generic_sowing_approval_ref!==undefined,capabilitySet=c.generic_capability_set_approval_ref!==undefined,bandN=c.generic_spring_band_n_approval_ref!==undefined,jointP=c.generic_joint_side_band_p_approval_ref!==undefined,strictWork=strictPreseason||genericSowing,combinedSeason=c.season_work_approval_ref!==undefined;
   if(strictWork&&(!prepared.fieldWork?.applyModeledReceipt||!prepared.fieldWork?.confirmModeledReceiptEffect||prepared.currentSeasonScience||!combinedSeason&&prepared.scenarioScience||prepared.harvestObservation))throw Error('PRESEASON_DURABLE_EFFECT_ADAPTER_REQUIRED');
   if(genericSowing&&(!prepared.fieldWork?.ports.readCurrentModeledSowingProof||!prepared.fieldWork.ports.readCurrentModeledSowingRun||!prepared.fieldWork.assertModeledSowingProofCurrent||!originalReader.planning||originalReader.draftAuthority||originalReader.manualRequest||prepared.scenarioScience||prepared.currentSeasonScience||prepared.refreshRawScience))throw Error('GENERIC_SOWING_INDEPENDENT_SOURCE_RUN_ADAPTER_REQUIRED');
   if(capabilitySet&&c.generic_model_approval_ref&&!prepared.fieldWork?.readModeledSowingEffectProof)throw Error('GENERIC_CAPABILITY_SET_EFFECT_ADAPTER_REQUIRED');
   if(bandN&&(!originalReader.planning?.readModeledSpringBandNQualification||!prepared.fieldWork?.ports.readCurrentModeledSpringBandNQualification||!prepared.fieldWork.ports.readCurrentModeledSpringBandNRun||!prepared.fieldWork.assertModeledSpringBandNQualificationCurrent||!prepared.fieldWork.readModeledSpringBandNEffectCurrent)||!bandN&&originalReader.planning?.readModeledSpringBandNQualification)throw Error('GENERIC_SPRING_BAND_N_ADAPTER_REQUIRED');
   if(jointP&&(!prepared.fieldWork?.assertModeledJointSideBandPQualificationCurrent||!prepared.fieldWork.readModeledJointPEffectCurrent))throw Error('GENERIC_JOINT_SIDE_BAND_P_ADAPTER_REQUIRED');
   if(combinedSeason&&(!calendarScience?.setModeledThermal||!prepared.refreshRawScience||!c.scenario_calendar))throw Error('COMBINED_SEASON_NATIVE_CALENDAR_SOURCE_REQUIRED');
   if(!await liveUnderConsent(l)||!same(reader.authority.scope,c.scope)||reader.authority.approval_ref!==c.approval_ref||reader.authority.valid_until_ms<c.valid_until_ms)throw Error('TRIAL_SERVICE_SCOPE_MISMATCH');
   const journal=journalFor(c,()=>current(l),l.epoch,harvestModel?.seasonCompletionEvidence,l.fieldWriteTurn);l.journal=journal;
   if(prepared.fieldWork?.bindCurrentSeasonJournalReader){
    if(!capabilitySet||!genericSowing)throw Error('GENERIC_CURRENT_SEASON_JOURNAL_ADAPTER_REQUIRED');
    const input={scope:c.scope,actor_id:c.actor_id};
    prepared.fieldWork.bindCurrentSeasonJournalReader(Object.freeze({
     read:async()=>current(l)?journal.readCurrentActiveModelState(input):null,
     readWorkReceiptState:async()=>current(l)?journal.readWorkReceiptState(input):null,
     readWaterReceiptState:async()=>current(l)?journal.readWaterReceiptState(input):null
    }));
   }

   if(harvestModel&&capabilitySet){
    if(typeof harvestModel.bindCurrentSettledSowingOriginReader!=='function')throw Error('GENERIC_HARVEST_SETTLED_SOWING_ORIGIN_ADAPTER_REQUIRED');
    // The origin reader itself rechecks the actual durable consent and
    // host epoch inside the original snapshot / field transaction; do not
    // invoke liveUnderConsent here (it renews through a separate write turn).
    harvestModel.bindCurrentSettledSowingOriginReader(async tx=>current(l)?journal.readCurrentSettledSowingOrigin({scope:c.scope,actor_id:c.actor_id},tx):null);
   }

   // The trusted provider may inspect the existing journal only under this
   // active finite consent and actual host epoch. It cannot mint a lease.
   if(originalReader.planning?.readCurrentCoupledSowingRelease||prepared.fieldWork?.bindCurrentCoupledJournalReader){
    if(!jointP||!originalReader.planning?.readCurrentCoupledSowingRelease||!prepared.fieldWork?.bindCurrentCoupledJournalReader||originalReader.planning.readRetainedCoupledSowingCheckpoint||!reader.planning)throw Error('GENERIC_COUPLED_CURRENT_JOURNAL_ADAPTER_REQUIRED');
    const readRetainedCheckpoint=async(revision:number,sha256:string)=>await liveUnderConsent(l)?journal.readRetainedCoupledSowingCheckpoint({scope:c.scope,actor_id:c.actor_id,revision,checkpoint_sha256:sha256}):null;
    reader.planning={...reader.planning,readRetainedCoupledSowingCheckpoint:readRetainedCheckpoint};
    prepared.fieldWork.bindCurrentCoupledJournalReader(Object.freeze({readRetainedCheckpoint,readWorkReceiptState:async()=>await liveUnderConsent(l)?journal.readWorkReceiptState({scope:c.scope,actor_id:c.actor_id}):null,readCurrentSpringBandNEffectState:async()=>await liveUnderConsent(l)?journal.readCurrentSpringBandNEffectState({scope:c.scope,actor_id:c.actor_id}):null}));
   }

   if(l.recovered?.work_receipts?.length&&genericSowing){
    // Same retained prior receipt, after epoch acquisition and independent
    // adapter binding, before any scheduler tick or device operation.
    const n=recoverableCompletedSpringBandNReceiptV1(c,l.recovered),state=await journal.readWorkReceiptState({scope:c.scope,actor_id:c.actor_id});
    if(!n||!state||state.work_pending||state.work_receipts.length!==1||digest(state.work_receipts[0])!==digest(n)||
     !await prepared.fieldWork?.readModeledSpringBandNEffectCurrent?.(n)||jointP&&!await prepared.fieldWork?.verifyRetainedNRecovery?.(n)||!await liveUnderConsent(l))throw Error('TRIAL_RECOVERY_RECONCILIATION_REQUIRED');
   }
   const scienceReader=c.scenario_calendar||currentSeason?createManagerAutonomousNativeReaderV1(c.n_top_work_approval_ref?{...reader,planning:originalReader.planning}:reader):null;
   // The existing durable sowing receipt plus its actual independent effects
   // and calendar admission are mandatory before the same consent can use
   // its separate modeled water ceiling. No manual phase or authorization.
   const combinedSowing=async()=>{
    if(!combinedSeason)return null;
    const r=await journal.readWorkReceiptState({scope:c.scope,actor_id:c.actor_id}),receipts=r?.work_receipts??[],sown=receipts.filter(x=>x.prepared.kind==='SOWING');
    if(!r||r.work_pending||sown.length!==1)return null;
    const h=await journal.readCalendarHistory();
    if(h?.admissions.filter(a=>a.kind==='SOWING_RECEIPT'&&a.sowing_receipt_id===sown[0].receipt_id).length!==1)return null;
    for(const prior of receipts)if(!await liveUnderConsent(l)||!await prepared.fieldWork!.confirmModeledReceiptEffect!(prior))return null;
    return sown[0];
   };

   // The existing product refresh owns N review selection. The isolated
   // world adapter only admits raw telemetry; it cannot choose the day,
   // construct the reference, or authorize work.
   const refresh=prepared.refreshRawScience||nutrition||nutritionReview||calendarScience||currentSeason?async()=>{
    if(!await liveUnderConsent(l))throw Error('TRIAL_AUTHORITY_CHANGED');
    await prepared.refreshRawScience?.({admitCalendarEvents:journal.admitCalendarEvents,readCalendarHistory:journal.readCalendarHistory,readPort:journal.readPort,readCurrentNTopReviewRecord:journal.readCurrentNTopReviewRecord});
    if(!await liveUnderConsent(l))throw Error('TRIAL_AUTHORITY_CHANGED');
    if(currentSeason&&scienceReader){
     const observation=await readMidObservation(),identity=await scienceReader.readCurrentThermalIdentity();
     // The exact saved active intake is read back on the authorized scope;
     // the provider is not allowed to choose a synthetic sowing date.
     const reported=identity?await connected(async db=>{
      const rows=(await db.query('SELECT source,record_json FROM public.facts WHERE fact_id=$1',[c.scope.program_fact_id])).rows,p=rows[0]?.record_json?.payload;
      if(rows.length!==1||rows[0].source!=='manager/field-program/v1'||!keys.slice(0,6).every(k=>p?.[k]===c.scope[k])||p.crop_code!==identity.crop_code||!['DRAFT','ACTIVE'].includes(p.status))return null;
      const s=p.manager_reported_sowing,today=new Date(clock()).toISOString().slice(0,10);
      if(!s||typeof s.earliest_date!=='string'||s.earliest_date!==s.latest_date||s.earliest_date<identity.season_start||s.latest_date>identity.season_end||s.latest_date>today||today>identity.season_end)return null;
      return s as {earliest_date:string;latest_date:string};
     }):null;
     if(!observation||!identity||!reported){clearMid();if(!currentSeason.sourceCurrent())throw Error('CURRENT_SEASON_SOURCE_UNAVAILABLE');}
     else{
      const k=digest([observation,identity,reported]);
      if(k!==currentMidKey){clearMid();if(await liveUnderConsent(l)){
       await currentSeason.refreshIrrigation({observation,identity});
       currentMidObservation=observation;currentMidKey=k;
      }}
     }
    }
    const recorded=c.scenario_calendar&&(nutrition||calendarScience)?await journal.readPort.read({scope:c.scope,actor_id:c.actor_id}):null;
    const calendar=c.scenario_calendar,history=recorded?.calendar_history??(calendar&&calendarScience?await journal.readCalendarHistory():null);
    if(calendarScience&&calendar&&history&&scienceReader){
     const receipt=recorded?.work_receipts?.find(r=>r.prepared.kind==='SOWING');
     const latest=history.admissions.at(-1),sowing=history.admissions.find(a=>a.kind==='SOWING_RECEIPT');
     if(!receipt||!latest||!sowing||sowing.sowing_receipt_id!==receipt.receipt_id||latest.modeled_day<=sowing.modeled_day){
      thermalInput=null;thermalKey=null;currentStage=null;clearIrrigation();
      if(combinedSeason)await calendarScience.setModeledThermal!(null);
      // Before independently verified sowing, the original preseason science
      // receives the latest same-day admitted raw temperature pair. A receipt
      // reported by an external simulator is never a sowing authorization.
      if(!sowing&&latest&&calendarScience.refreshPreseason){
       const bindings=calendar.bindings.filter(b=>b.observations.some(m=>m.metric==='soil_temperature'&&m.unit==='celsius'));
       const observations=bindings.length===1?history.admissions.filter(a=>a.kind==='OBSERVATION'&&a.device_id===bindings[0].device_id&&a.modeled_day===latest.modeled_day&&a.primary_metric==='soil_temperature').slice(-2):[];
       if(observations.length===2&&observations.every(a=>a.wall_observed_at_ms<=clock()&&clock()-a.wall_observed_at_ms<bindings[0].max_age_ms)&&lastPreseasonRef!==observations[1].source_event_ref&&await liveUnderConsent(l)){
        const [previous,current]=observations.map(a=>({fact_id:a.source_event_ref,ts_ms:a.wall_observed_at_ms}));
        await calendarScience.refreshPreseason({current,previous});lastPreseasonRef=current.fact_id;
       }
      }
     }else{
      const identity=await scienceReader.readCurrentThermalIdentity();
      // Only complete, current admitted temperature days and selected exact
      // crop/label/Skill can change the retained thermal reference; do not
      // reconstruct eighty unchanged days on every timer tick.
      const nextKey=digest([identity,latest.modeled_day,sowing.admission_sha256,catalog,history.admissions.filter(a=>a.primary_metric==='daily_min_temp_f'||a.primary_metric==='daily_max_temp_f').map(a=>a.admission_sha256)]);
      if(!identity||thermalKey!==nextKey){
       thermalInput=null;thermalKey=null;currentStage=null;clearIrrigation();
       const t=await connected(db=>prepareManagerModeledThermalInputFromAdmittedHistoryV1({identity,calendar,history,catalog,readRawFacts:async ids=>(await db.query('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[ids])).rows}));
       if(t.status==='SIMULATED_THERMAL_INPUT_READY'&&await liveUnderConsent(l)){
        const projection=await journal.projectCalendarThermal(t.input);
        if(projection.status==='SIMULATED_THERMAL_MODEL_REFERENCE'){thermalInput=t.input;thermalKey=nextKey;currentStage=projection.stage.resolved_biological_stage;}
       }
      }
      if(combinedSeason)await calendarScience.setModeledThermal!(thermalInput?{input:{...thermalInput,receipt},calendar,history}:null);
      if(!thermalInput){clearIrrigation();}
      else if(currentStage==='R6_OR_LATER_MODEL_ESTIMATE'){
       clearIrrigation();
       if((legacyHarvest||calendarScience.harvest_reference_reader||harvestDecision)&&await liveUnderConsent(l)){
        let rawHoldReason:string|null=null;
        if(calendarScience.harvest_reference_reader){
         // Live independent source/rights admission, not a pre-fed
         // positive technical result. Ambiguous dual providers fail closed.
         harvestReference=null;
         if(legacyHarvest)rawHoldReason='HARVEST_REFERENCE_SOURCE_AMBIGUOUS';
         else try{
          const admission=await calendarScience.harvest_reference_reader();
          if(admission?.status==='READY')harvestReference=structuredClone({source:admission.source,support:admission.support});
          else if(admission?.status==='HOLD'&&/^[A-Z][A-Z0-9_]{1,127}$/.test(admission.reason))rawHoldReason=admission.reason;
          else rawHoldReason='HARVEST_RAW_SOURCE_ADMISSION_REQUIRED';
         }catch{rawHoldReason='HARVEST_REFERENCE_SOURCE_UNAVAILABLE';}
        }
        const metrics=new Set<string>(Object.values(SIMULATED_HARVEST_RAW_METRICS_V1).map(x=>x[0]));
        const key=digest([thermalKey,history.admissions.filter(a=>a.modeled_day===latest.modeled_day&&metrics.has(a.primary_metric)).map(a=>a.admission_sha256),harvestCurrent(),harvestReference,rawHoldReason]);
        if(key!==lastHarvestKey){
         if(harvestReference&&harvestCurrent()){
          const permitted=harvestReference;
          const r=await connected(db=>readManagerSimulatedHarvestReviewInputV1({db,calendar,history,thermal:thermalInput!,...permitted,wall_now_ms:clock(),valid_until_ms:c.valid_until_ms,grant_current:harvestCurrent()}));
          if(r.status==='READY'&&harvestCurrent()&&await liveUnderConsent(l)){
           try{
            const v=await journal.projectCalendarHarvestReview(r.input,harvestCurrent,harvestDecision);
            if(harvestDecision&&v.status==='TECHNICAL_HARVEST_REVIEW'&&harvestCurrent())await journal.projectCalendarHarvestDecisionHold({technical_review_sha256:v.result_sha256},harvestCurrent);
           }catch(e){if(harvestCurrent())throw e;if(harvestDecision&&await liveUnderConsent(l))await journal.projectCalendarHarvestDecisionHold({raw_hold_reason:'HARVEST_REFERENCE_SOURCE_PERMISSION_NOT_CURRENT'});}
          }else if(harvestDecision&&await liveUnderConsent(l))await journal.projectCalendarHarvestDecisionHold({raw_hold_reason:harvestCurrent()&&r.status==='HOLD'?r.reason:'HARVEST_REFERENCE_SOURCE_PERMISSION_NOT_CURRENT'});
         }else if(harvestDecision)await journal.projectCalendarHarvestDecisionHold({raw_hold_reason:rawHoldReason??(harvestReference?'HARVEST_REFERENCE_SOURCE_PERMISSION_NOT_CURRENT':'HARVEST_RAW_SOURCE_ADMISSION_REQUIRED')});
         lastHarvestKey=key;
        }
       }
      }else if(currentStage){
       const bindings=calendar.bindings.filter(b=>b.observations.some(m=>m.metric==='soil_moisture'&&m.unit==='%VWC'));
       const soil=bindings.length===1?history.admissions.filter(a=>a.kind==='OBSERVATION'&&a.modeled_day===latest.modeled_day&&a.device_id===bindings[0].device_id&&a.primary_metric==='soil_moisture').at(-1):null;
       if(!soil||!await soilCurrent(soil)){clearIrrigation();}
       else if(currentIrrigationRef!==soil.source_event_ref){
        clearIrrigation();
        if(await liveUnderConsent(l)){
         // The already existing MCFT service validates exact raw measurement,
         // admitted support and current scientific model. The provider does
         // not choose the threshold, stage or derived crop-water requirement.
         await calendarScience.refreshIrrigation({observation:{fact_id:soil.source_event_ref,ts_ms:soil.wall_observed_at_ms},modeledThermal:{input:{...thermalInput,receipt},calendar,history}});
         currentIrrigationRef=soil.source_event_ref;currentIrrigationAdmission=soil;
        }
       }
      }
     }
    }
    if((nutrition||nutritionReview)&&calendar&&scienceReader?.readCurrentNTopReference){
     currentNTop=null;
     const day=history?.admissions.at(-1)?.modeled_day;
     const relevant=!!history&&['leaf_collar_count','sample_nmin','n_top_trafficable','n_top_weather_access'].every(metric=>history.admissions.some(a=>a.kind==='OBSERVATION'&&a.modeled_day===day&&a.primary_metric===metric));
     const inputHold=async(reason:Parameters<Journal['projectCalendarNTopInputHold']>[0])=>{
      if(!nutritionReview||!relevant||!await liveUnderConsent(l))return;
      const key=digest([day,reason,history!.history_sha256]);if(lastNutritionHold===key)return;
      await journal.projectCalendarNTopInputHold(reason);lastNutritionHold=key;
     };
     if(history&&recorded&&currentStage!=='R6_OR_LATER_MODEL_ESTIMATE'&&(!nutritionReview||relevant)&&nutritionCurrent()){
      const next=await connected(async db=>{
       const rows=(await db.query('SELECT source,record_json FROM public.facts WHERE fact_id=$1',[c.scope.program_fact_id])).rows,p=rows[0]?.record_json?.payload;
       if(rows.length!==1||rows[0].source!=='manager/field-program/v1'||!keys.slice(0,6).every(k=>p?.[k]===c.scope[k])||p.crop_code!==c.scenario_calendar!.crop_code||!nutritionCurrent())return null;
       return readManagerSimulatedNTopInputsV1({db,calendar:c.scenario_calendar!,history,previous_work:recorded.work_receipts??[],planned_area_ha:p.targets?.planned_area_ha,wall_now_ms:clock(),valid_until_ms:c.valid_until_ms,reference_context:nutrition!});
      });
      if(nutritionCurrent())currentNTop=next;
     }
     if(currentNTop&&nutritionCurrent()&&await liveUnderConsent(l)){
      const selected=currentNTop;
      const reference=await scienceReader.readCurrentNTopReference();
      if(reference&&nutritionCurrent()&&currentNTop===selected&&await liveUnderConsent(l)){
       const reviewKey=digest([selected.key,reference.resources.source_ref]);
       if(lastReviewed!==reviewKey){
        try{
         const result=await journal.projectCalendarNTopReview(selected.evidence,reference,nutritionCurrent);
         if(result.status==='CONDITIONAL_REVIEW_SLOT'||nutritionReview)lastReviewed=reviewKey;
        }catch(e){if(nutritionCurrent())throw e;currentNTop=null;lastReviewed=null;await inputHold('N_TOP_SOURCE_PERMISSION_NOT_CURRENT');}
       }
      }else if(!nutritionCurrent()){currentNTop=null;lastReviewed=null;await inputHold('N_TOP_SOURCE_PERMISSION_NOT_CURRENT');}
      else await inputHold('N_TOP_REFERENCE_PLAN_OR_RESOURCE_NOT_CURRENT');
     }else if(currentStage!=='R6_OR_LATER_MODEL_ESTIMATE'){
      lastReviewed=null;
      await inputHold(!nutrition?'N_TOP_REFERENCE_SOURCE_ADMISSION_REQUIRED':!nutritionCurrent()?'N_TOP_SOURCE_PERMISSION_NOT_CURRENT':'N_TOP_REFERENCE_INPUTS_NOT_CURRENT');
     }
    }
    if(!current(l))throw Error('TRIAL_AUTHORITY_CHANGED');
   }:undefined;
   // The product, not a browser event or external fixture, owns worker start and its durable journal.
   const combinedWaterGrantCurrent=async(g:Parameters<Prepared['ports']['virtual']['grantCurrent']>[0],check?:Parameters<Prepared['ports']['virtual']['grantCurrent']>[1])=>{
    const started=clock();
    const hold=(reason:string)=>{console.log('D27_COMBINED_GRANT_CURRENT_HOLD',JSON.stringify({reason,elapsed_ms:clock()-started,test_only:true,physical_execution:false}));return false;};
    if(!await liveUnderConsent(l))return hold('DURABLE_CONSENT_OR_HOST_EPOCH_NOT_CURRENT');
    if(!await combinedSowing())return hold('VERIFIED_SOW_WORK_OR_RESOURCE_EFFECT_NOT_CURRENT');
    if(g.approval_ref!==c.approval_ref||g.allowed_gross_depth_mm*g.area_m2/1000>c.max_model_water_m3)return hold('MODELED_WATER_CONSENT_MISMATCH');
    if(!currentIrrigationRef||!currentStage||currentStage==='R6_OR_LATER_MODEL_ESTIMATE'||!await soilCurrent(currentIrrigationAdmission))return hold('CURRENT_SOIL_OR_STAGE_NOT_ESTABLISHED');
    if(!await prepared.ports.virtual.grantCurrent(g,check))return hold('CURRENT_ASSET_SOURCE_OR_WINDOW_NOT_ESTABLISHED');
    return true;
   };
   let pinnedGenericSowingEffect:{receipt:ObservedSimulatedMeasureReceiptV1;ref:AutonomousSowingTransitionProofV1}|null=null;
   const genericSowingEffectCurrent=async()=>!capabilitySet||!!pinnedGenericSowingEffect&&digest(await prepared.fieldWork!.readModeledSowingEffectProof!(pinnedGenericSowingEffect.receipt))===digest(pinnedGenericSowingEffect.ref);
   // Before enabling even a reference loop, independently re-read the
   // exact retained work and current effect using the original authority.
   if(l.recoveredManualEffect&&!await createManagerAutonomousNativeReaderV1(reader).verifySettledManualRecovery?.(l.recoveredManualEffect))throw Error('TRIAL_RECOVERY_RECONCILIATION_REQUIRED');
   l.host=await startManagerAutonomousNativeHostV1({mode:'TEST_ONLY',production_hold:true,reader,approval_ref:c.approval_ref,valid_until_ms:c.valid_until_ms,interval_ms:c.interval_ms,...(c.reference_only?{reference_only:true as const}:{}),...(c.continuous_reference?{continuous_reference:true as const}:{}),...(c.manual_work_request_approval_ref?{manual_work_request:true as const}:{}),...(c.generic_harvest_approval_ref?{generic_harvest_reference:{approval_ref:c.generic_harvest_approval_ref,world_ref:c.generic_harvest_world_ref!,max_total_kg:c.generic_harvest_max_total_kg!,irrigation_also_admitted:!!c.generic_model_approval_ref,...(capabilitySet?{other_work_also_admitted:true as const}:{})}}:{}),...(refresh?{refreshRawScience:refresh}:{}),ports:{
    ...prepared.ports,checkpoint:journal.checkpoint,
    ...((harvestModel||c.work_limits?.length&&prepared.fieldWork||c.harvest_observation_limit&&prepared.harvestObservation)?{processScheduledWork:async(checkpoint,isOpen,mode)=>{
     if(mode==='FINALIZATION_ONLY'&&(!harvestModel||!checkpoint.plan_review?.harvest_exhaustion))return {handled:true,followup:null};
     if(!isOpen()||!await liveUnderConsent(l))return {handled:true,followup:null};
     // A mixed capability set only enters the harvest path on its exact
     // typed current reference (or exhaustion). Ordinary field/irrigation
     // evaluation remains available when independently safe.
     const schedulerState=async()=>capabilitySet?journal.readCurrentSchedulerState({scope:c.scope,actor_id:c.actor_id}):journal.readPort.read({scope:c.scope,actor_id:c.actor_id});
     let mixedState:Awaited<ReturnType<typeof journal.readCurrentSchedulerState>>=null;
     if(harvestModel&&capabilitySet){
      const started=performance.now();const all=mixedState=await journal.readCurrentSchedulerState({scope:c.scope,actor_id:c.actor_id});
      if(performance.now()-started>=1000)console.log('LOCAL_AUTONOMOUS_SCHEDULER_READ_TIMING',JSON.stringify({elapsed_ms:Math.ceil(performance.now()-started),revision:checkpoint.revision,current:all?.checkpoint.revision===checkpoint.revision,test_only:true}));
      if(all?.checkpoint.revision!==checkpoint.revision){
       console.log('LOCAL_AUTONOMOUS_SCHEDULER_CURRENT_STATE_HOLD',JSON.stringify({reason:all?'CHECKPOINT_REVISION_NOT_CURRENT':'CURRENT_SCHEDULER_STATE_UNAVAILABLE',checkpoint_revision:checkpoint.revision,current_revision:all?.checkpoint.revision??null,test_only:true,action_authority:false,physical_execution:false}));
       return {handled:true,followup:null};
      }
      if(!all||all.model_pending||all.work_pending||all.harvest_pending){l.outcome={status:'HOLD',reason:'GENERIC_CAPABILITY_PENDING_RECONCILIATION_REQUIRED'};return {handled:true,followup:null};}
      const hline=checkpoint.plan_review?.lines.find(x=>x.candidate_id==='TEST_ONLY_HARVEST_WORK');
      if(hline?.status==='CONDITIONAL_SCHEDULE_REFERENCE'&&checkpoint.reason==='IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED'&&hline.engineering_qualification?.source_event_ref===checkpoint.source_event_ref){l.outcome={status:'HOLD',reason:'GENERIC_CAPABILITY_MULTIPLE_ELIGIBLE_REFERENCES_RECHECK'};return {handled:true,followup:null};}
     }
     if(harvestModel&&(!capabilitySet||checkpoint.reason==='HARVEST_MODEL_CURRENT_REFERENCE_REVIEW'||checkpoint.reason==='HARVEST_MODEL_STOCK_EXHAUSTED_RECHECK_ROUTE')){
      // The original host serializes a scoped, explicitly admitted model
      // work kind. Never manufacture a second operation to repair a pending
      // run/effect or observe a capacity declaration as wet grain.
      const held=(reason:string)=>{l.outcome={status:'HOLD',reason};return {handled:true,followup:null};};
      const deferUnclaimed=async(reason:string)=>{
       if(!combination)return held(reason);
       const r=await schedulerState();
       const token=await reader.getCredential();if(!r||r.model_pending||r.work_pending||r.harvest_pending||!token||!await reader.authority.grantCurrent(token)||!await liveUnderConsent(l))return held('GENERIC_CAPABILITY_PENDING_RECONCILIATION_REQUIRED');
       // No harvest claim accepted. The existing irrigation path may
       // independently test its own science, resource, permissions and
       // current retained partition; no new operation is selected here.
       l.outcome={status:'HOLD',reason};return {handled:false,followup:null};
      };
      const currentHarvest=()=>isOpen()&&current(l)&&harvestModel.current.grantCurrent()&&harvestModel.observationCurrent();
      const serviceCurrent=async()=>{const token=await reader.getCredential();return !!token&&await reader.authority.grantCurrent(token)&&currentHarvest();};
      if(!await serviceCurrent())return combination?await deferUnclaimed('HARVEST_MODEL_INDEPENDENT_GRANT_NOT_CURRENT'):held('HARVEST_MODEL_INDEPENDENT_GRANT_NOT_CURRENT');
      const prior=await journal.readHarvestModelState({scope:c.scope,actor_id:c.actor_id});
      if(!prior||prior.pending)return held('HARVEST_MODEL_RECEIPT_RECONCILIATION_REQUIRED');
      if(checkpoint.plan_review?.harvest_exhaustion&&harvestModel.seasonCompletionEvidence){
       const completed=await journal.finalizeModelSeasonReference(checkpoint.revision,async(tx,review)=>{
        if(!currentHarvest()||!isOpen())return false;
        return insert(tx,{consent:c,event:'TERMINAL',reason:'MODEL_SEASON_COMPLETION_REFERENCE',model_completion_reference:review});
       });
       if(completed){l.current=false;l.state='STOPPING';l.reason='MODEL_SEASON_COMPLETION_REFERENCE';l.outcome={status:'MODEL_SEASON_COMPLETION_REFERENCE',reason:null};return {handled:true,followup:null,terminal_reason:'MODEL_SEASON_COMPLETION_REFERENCE' as const};}
       // Exhaustion is not a schedule. Independent work or source issues
       // may still change; keep normal periodic checks without a harvest claim.
      }
      if(mode==='FINALIZATION_ONLY')return held('HARVEST_MODEL_COMPLETION_PROOF_NOT_CURRENT');
      if(!combination&&(prior.operation_count>=c.generic_harvest_max_operations!||prior.used_kg>=c.generic_harvest_max_total_kg!))return held('HARVEST_MODEL_CUMULATIVE_LIMIT_REACHED');
      if(combination){const all=await schedulerState();if(!all||all.model_pending||all.work_pending)return held('GENERIC_CAPABILITY_PENDING_RECONCILIATION_REQUIRED');if(prior.operation_count>=c.generic_harvest_max_operations!||prior.used_kg>=c.generic_harvest_max_total_kg!)return await deferUnclaimed('HARVEST_MODEL_CUMULATIVE_LIMIT_REACHED');}
      if((!combination||capabilitySet)&&(checkpoint.state!=='REVIEW_REQUIRED'||checkpoint.reason!=='HARVEST_MODEL_CURRENT_REFERENCE_REVIEW'||checkpoint.candidate_ids.length!==1||checkpoint.candidate_ids[0]!=='TEST_ONLY_HARVEST_WORK'))return held('HARVEST_MODEL_CURRENT_WINDOW_OR_RESOURCE_NOT_ESTABLISHED');
      let selection=await harvestModel.readCurrentSelection(checkpoint);
      if(!selection||!await serviceCurrent())return await deferUnclaimed('HARVEST_MODEL_CURRENT_WINDOW_OR_RESOURCE_NOT_ESTABLISHED');
      if(combination){
       const partition=await combination.readCurrentPartition(checkpoint);if(!partition)return held('GENERIC_CAPABILITY_PARTITION_NOT_CURRENT');
       // If both distinct kinds are presented as ready for this exact event,
       // neither receives an arbitrary order. A current distinct source
       // or changed window can resolve it, without selecting a phase.
       if(checkpoint.state==='REVIEW_REQUIRED'&&checkpoint.reason==='IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED')return held('GENERIC_CAPABILITY_MULTIPLE_ELIGIBLE_REFERENCES_RECHECK');
       selection={...selection,combination_evidence:partition};
      }
      const hp:HarvestModelCurrentPortsV1={...harvestModel.current,grantCurrent:currentHarvest};
      const granted=await journal.claimHarvest(selection,hp);
      if(granted.status==='RECORDED')return {handled:true,followup:null};
      if(granted.status!=='CLAIMED')return held(granted.reason);
      if(!currentHarvest()||!harvestModel.observationCurrent()||!await liveUnderConsent(l))return held('HARVEST_MODEL_AFTER_CLAIM_RECONCILIATION_REQUIRED');
      const run=await harvestModel.runClaim(granted.claim);
      if(!run||!await serviceCurrent()||!await liveUnderConsent(l))return held('HARVEST_MODEL_DEVICE_RUN_UNRESOLVED');
      const effectResult=await journal.commitHarvestEffect(granted.claim.claim_ref,run,hp);
      if(effectResult.status!=='EFFECT_RECORDED')return held(effectResult.reason);
      const retained=await journal.readHarvestModelState({scope:c.scope,actor_id:c.actor_id}),effect=effectResult.effect;
      if(!retained?.pending||retained.pending.claim.claim_ref!==granted.claim.claim_ref||digest(retained.effect)!==digest(effect)||!currentHarvest()||!harvestModel.observationCurrent())return held('HARVEST_MODEL_EFFECT_RECONCILIATION_REQUIRED');
      const committed=()=>currentHarvest()&&harvestModel.observationCurrent();
      const effectPorts={grantCurrent:committed,readCommittedEffect:(ref:string)=>ref===effect.claim_ref?retained.effect:null,assertAfterStateCurrent:(state:typeof effect.after_state)=>committed()&&digest(state)===digest(retained.after_state)};
      const emitted=projectCommittedHarvestDeviceRawV1(effect,effectPorts);
      if(emitted.status!=='SIMULATED_HARVEST_RAW_READY')return held(emitted.reason);
      const followup=await harvestModel.emitCommittedRaw(emitted);
      if(!committed()||!await serviceCurrent()||!await liveUnderConsent(l))return held('HARVEST_MODEL_EFFECT_RECONCILIATION_REQUIRED');
      const bindings=harvestModel.observation.bindings.filter(b=>b.program_fact_id===c.scope.program_fact_id&&b.crop_code===c.harvest_crop_code&&b.device_id===effect.device_id&&keys.slice(0,6).every(k=>b.scope[k as keyof typeof b.scope]===c.scope[k]));
      if(bindings.length!==1)return held('HARVEST_MODEL_OBSERVATION_BINDING_REQUIRED');
      const observed=await consumeCommittedSimulatedHarvestEffectV1({scope:effect.scope,program_fact_id:c.scope.program_fact_id,crop_code:c.harvest_crop_code!,approval_ref:c.approval_ref,claim:granted.claim,effect},{...effectPorts,observationGrantCurrent:harvestModel.observationCurrent,claimCurrent:claim=>committed()&&digest(claim)===digest(retained.pending!.claim),observation:{...harvestModel.observation,clock},
       recordHarvest:(receipt,current)=>journal.recordHarvest(receipt,{claim_ref:granted.claim.claim_ref,binding:bindings[0],current,observationCurrent:harvestModel.observationCurrent})});
      if(observed.status!=='SIMULATED_HARVEST_OBSERVATION_RECORDED')return held(observed.reason);
      l.outcome={status:'SIMULATED_HARVEST_OBSERVED',reason:null};return {handled:true,followup};
     }
     if(c.harvest_observation_limit&&prepared.harvestObservation&&c.harvest_crop_code){
      const {program_fact_id,...scope}=c.scope;
      const observed=await readManagerSimulatedHarvestObservationV1({scope,program_fact_id,crop_code:c.harvest_crop_code},{...prepared.harvestObservation,clock,grantCurrent:async()=>{if(!isOpen()||!await liveUnderConsent(l))return false;const token=await reader.getCredential();return !!token&&await reader.authority.grantCurrent(token);}});
      if(observed.status==='SIMULATED_OBSERVED'&&isOpen()&&current(l)){
       const saved=await journal.recordHarvest(observed.receipt);
       l.outcome={status:saved.status==='RECORDED'?'SIMULATED_HARVEST_OBSERVED':'HOLD',reason:saved.status==='RECORDED'?null:'SIMULATED_HARVEST_BATCH_CONFLICT_OR_LIMIT'};
      }else if(observed.status==='HOLD')l.outcome={status:'HOLD',reason:observed.reason};
      // An observation does not dispatch a combine or synthesize a maturity judgment.
      if(!c.work_limits?.length)return {handled:(c.max_model_operations??1)===0,followup:null};
     }
     if(!c.work_limits?.length)return {handled:false,followup:null};
     const raw=capabilitySet?(mixedState??await journal.readCurrentSchedulerState({scope:c.scope,actor_id:c.actor_id})):combinedSeason?await journal.readWorkReceiptState({scope:c.scope,actor_id:c.actor_id}):await journal.readPort.read({scope:c.scope,actor_id:c.actor_id});
     if(raw?.work_pending){l.outcome={status:'HOLD',reason:'SIMULATED_WORK_RECEIPT_UNRESOLVED'};return {handled:true,followup:null};}
     const plan=checkpoint.plan_review;
     if(!raw||raw.checkpoint.revision!==checkpoint.revision){
      console.log('LOCAL_AUTONOMOUS_SCHEDULER_CURRENT_STATE_HOLD',JSON.stringify({reason:raw?'WORK_CHECKPOINT_REVISION_NOT_CURRENT':'CURRENT_WORK_SCHEDULER_STATE_UNAVAILABLE',checkpoint_revision:checkpoint.revision,current_revision:raw?.checkpoint.revision??null,test_only:true,action_authority:false,physical_execution:false}));
      return {handled:!!capabilitySet,followup:null};
     }
     const recordedWork=raw.work_receipts??[];
     // Reconcile only a previously verified durable receipt; never make a
     // second claim to repair an uncertain independent device effect.
     if(strictWork){
      for(const prior of recordedWork){
       if(!await liveUnderConsent(l))return {handled:true,followup:null};
       if(capabilitySet&&prior.prepared.kind==='SOWING'&&await prepared.fieldWork!.readModeledSowingEffectProof?.(prior)&&(!prior.prepared.joint_side_band_p||await prepared.fieldWork!.readModeledJointPEffectCurrent!(prior)&&!!await journal.readCurrentJointPModeledEffectState({scope:c.scope,actor_id:c.actor_id})))continue;
       if(bandN&&prior.prepared.kind==='BASE_FERTILIZATION'&&await prepared.fieldWork!.readModeledSpringBandNEffectCurrent!(prior))continue;
       if(!await prepared.fieldWork!.confirmModeledReceiptEffect!(prior)||prior.prepared.joint_side_band_p&&(!await prepared.fieldWork!.readModeledJointPEffectCurrent!(prior)||!await journal.readCurrentJointPModeledEffectState({scope:c.scope,actor_id:c.actor_id}))){
        const followup=await prepared.fieldWork!.applyModeledReceipt!(prior);
        if(!isOpen()||!await liveUnderConsent(l)||!await prepared.fieldWork!.confirmModeledReceiptEffect!(prior)||prior.prepared.joint_side_band_p&&(!await prepared.fieldWork!.readModeledJointPEffectCurrent!(prior)||!await journal.readCurrentJointPModeledEffectState({scope:c.scope,actor_id:c.actor_id}))){
         l.outcome={status:'HOLD',reason:'SIMULATED_WORK_EFFECT_UNRESOLVED'};return {handled:true,followup:null};
        }
        return {handled:true,followup};
       }
      }
     }
     const sowed=recordedWork.some(r=>r.prepared.kind==='SOWING');
     if(combinedSeason&&sowed&&!c.n_top_work_approval_ref)return {handled:false,followup:null};
     if(combinedSeason&&sowed&&!nutritionCurrent())return {handled:false,followup:null};
     if(!plan||!checkpoint.source_event_ref){
      // A source invalidated during the original read may have no current
      // plan. Only the already-settled mixed sowing scope, after the existing
      // exact journal and effect checks, may leave that science wait
      // unhandled for the driver's same-observation fresh recheck. Unknown
      // work/receipt or missing current journal never reaches this path.
      const scienceWait=!!mixedState&&sowed&&!mixedState.model_pending&&!mixedState.work_pending&&!mixedState.harvest_pending&&
       checkpoint.state==='WAIT'&&checkpoint.reason==='CURRENT_SCIENCE_UNAVAILABLE'&&checkpoint.program_fact_id===null&&
       !!checkpoint.source_event_ref&&checkpoint.candidate_ids.length===0&&!plan;
      return {handled:strictWork&&!scienceWait,followup:null};
     }
     const done=new Set((raw.work_receipts??[]).map(x=>x.prepared.candidate_id));
     // Execute a single exact same-plan reference at a time; base application
     // is before sowing only if that independently supported line is admitted.
     const beforeSowing=new Set(plan.work_dependency_references?.filter(d=>d.relation==='BEFORE'&&d.anchor_candidate_id==='SOWING_REFERENCE').map(d=>d.candidate_id)??[]);
     const limits=[...c.work_limits!].sort((x,y)=>bandN?Number(beforeSowing.has(y.candidate_id))-Number(beforeSowing.has(x.candidate_id)):x.candidate_id==='N_BASE_REFERENCE'?-1:y.candidate_id==='N_BASE_REFERENCE'?1:0);
     for(const bound of limits){
      if(done.has(bound.candidate_id)||jointP&&bound.candidate_id==='P_BASE_REFERENCE')continue;
      const modeledTop=c.n_top_work_approval_ref!==undefined&&bound.kind==='TOP_DRESSING_SIMULATION';
      // Only the original scheduler, after checking the current journal has
      // no pending work, can emit this explicitly pre-claim local status.
      const holdPrecondition=async(reason:string)=>{
       // A source/adapter may also report false because the independent
       // service grant expired. Do not misclassify a global loss as local.
       if(!isOpen()||!await liveUnderConsent(l))return {handled:true,followup:null};
       const token=await reader.getCredential();
       if(!token||!await reader.authority.grantCurrent(token))return {handled:true,followup:null};
       const hold=candidatePreconditionHoldV1(checkpoint,bound.candidate_id,reason);
       l.outcome={status:'HOLD',reason,...(hold?{candidate_hold:hold}:{})};
       return {handled:true,followup:null,...(hold?{local_hold:hold}:{})};
      };
      if(c.n_top_work_approval_ref&&(modeledTop!==sowed))continue;
      const line=plan.lines.find(x=>x.candidate_id===bound.candidate_id);
      if(strictPreseason&&!modeledTop){
       if(bound.kind==='BASE_FERTILIZATION'&&currentPreseasonBaseSatisfiedV1(plan,recordedWork))continue;
       if(!line||bound.kind==='SOWING'&&!currentPreseasonBaseSatisfiedV1(plan,recordedWork)){
        return holdPrecondition('PRESEASON_REQUIRED_BASE_OR_SOWING_REFERENCE_UNAVAILABLE');
       }
      }
      if(!line){if(bandN&&bound.kind==='BASE_FERTILIZATION')continue;if(genericSowing)return holdPrecondition('MEASURE_QUANTITY_OR_RESOURCE_NOT_ESTABLISHED');if(modeledTop)return holdPrecondition('MODELED_N_TOP_QUALIFICATION_NOT_CURRENT');continue;}
      if(modeledTop&&(!validModeledNTopQualificationV1(line.engineering_qualification)||!nutritionCurrent()))return holdPrecondition('MODELED_N_TOP_QUALIFICATION_NOT_CURRENT');
      if(line.status!=='CONDITIONAL_SCHEDULE_REFERENCE')return holdPrecondition(line.reason);
      const jointLimit=jointP&&bound.kind==='SOWING'?c.work_limits!.find(x=>x.candidate_id==='P_BASE_REFERENCE'):null;
      const scope=plan.scope,consent:SimulatedMeasureConsentV1={scope,program_fact_id:c.scope.program_fact_id,approval_ref:c.approval_ref,grant_ref:'bounded-'+bound.candidate_id,candidate_id:bound.candidate_id,kind:bound.kind,max_quantity:bound.max_quantity,quantity_unit:bound.quantity_unit,valid_until_ms:c.valid_until_ms,...(genericSowing&&bound.kind==='SOWING'?{model_sowing_approval_ref:c.generic_sowing_approval_ref}:{}),...(bandN&&bound.kind==='BASE_FERTILIZATION'?{model_spring_band_n_approval_ref:c.generic_spring_band_n_approval_ref}:{}),...(jointLimit?{model_joint_side_band_p_approval_ref:c.generic_joint_side_band_p_approval_ref,joint_p_max_quantity:jointLimit.max_quantity,joint_p_max_cost:jointLimit.max_cost,joint_p_currency:jointLimit.currency}:{}),...(bound.engineering_source_ref?{engineering_source_ref:bound.engineering_source_ref}:{}),test_only:true,production_hold:true,physical_execution:false,action_authority:false};
      const ports:SimulatedMeasurePortsV1={...prepared.fieldWork!.ports,...(qualificationLimits.length?{readEngineeringQualifications:scopedEngineering}:{}),clock,grantCurrent:async value=>{if(!isOpen()||!await liveUnderConsent(l)||digest(value)!==digest(consent))return false;const token=await reader.getCredential();return !!token&&await reader.authority.grantCurrent(token);}};
      const noteCoupledPreclaim=(phase:string,reason:string,elapsed_ms:number|null=null,work?:PreparedSimulatedMeasureV1)=>{
       if(!jointP||bound.kind!=='SOWING')return;
       const checked_at_ms=clock(),diagnostic=projectCoupledWorkPreclaimDiagnosticV1({phase,reason,checkpoint_revision:checkpoint.revision,checked_at_ms,elapsed_ms,remaining_ms:work?Math.max(0,work.valid_until_ms-checked_at_ms):null,minimum_execution_budget_ms:work?.joint_side_band_p?.qualification.minimum_joint_execution_budget_ms??null});
       if(diagnostic)console.log('LOCAL_COUPLED_WORK_PRECLAIM',JSON.stringify(diagnostic));
      };
      const sourceHold=await readScheduledModeledWorkSourceHoldV1(jointP&&bound.kind==='SOWING'&&typeof originalReader.planning?.readCurrentCoupledSowingRelease==='function'&&typeof prepared.fieldWork?.bindCurrentCoupledJournalReader==='function',line,checkpoint.source_event_ref,ref=>prepared.fieldWork!.assertSourceCurrent(ref));
      if(sourceHold){noteCoupledPreclaim(sourceHold==='SIMULATED_WORK_SOURCE_CHANGED'?'BEFORE_SELECTION_SOURCE':'SELECTION',sourceHold);return holdPrecondition(sourceHold);}
      const selectedStart=clock(),selectedMono=performance.now();
      const selected=await prepareManagerSimulatedMeasureV1({plan,candidate_id:bound.candidate_id,source_event_ref:checkpoint.source_event_ref,consent},ports);
      const selectedEnd=clock(),selectedElapsed=Math.ceil(Math.max(selectedEnd-selectedStart,performance.now()-selectedMono));
      if(selected.status==='HOLD'){noteCoupledPreclaim('SELECTION',selected.reason,selectedElapsed);return holdPrecondition(selected.reason);}
      const work=selected.prepared;
      noteCoupledPreclaim('SELECTION','EXACT_PREPARED_CURRENT',selectedElapsed,work);
      const sowingCurrent=()=>!genericSowing||work.kind!=='SOWING'||!!work.model_sowing_proof&&prepared.fieldWork!.assertModeledSowingProofCurrent!(work.model_sowing_proof)&&(!work.joint_side_band_p||!!prepared.fieldWork!.assertModeledJointSideBandPQualificationCurrent?.(work.joint_side_band_p.qualification));
      const bandCurrent=()=>!bandN||work.kind!=='BASE_FERTILIZATION'||!!work.model_spring_band_n&&prepared.fieldWork!.assertModeledSpringBandNQualificationCurrent!(work.model_spring_band_n);
      const topCurrent=()=>!modeledTop||!!work.engineering_qualification&&nutritionCurrent()&&prepared.fieldWork!.assertModeledNTopQualificationCurrent!(work.engineering_qualification);
      // A claim is not permission to consume stale capacity. Re-run the same
      // original measure preparation against current retained resources,
      // capability, price and independently admitted contract immediately
      // before modeled emission; never replace a pending journal claim.
      const workStillCurrent=async()=>{
       if(!strictWork&&!engineeringWorkKindV1(work.kind))return true;
       const started=clock(),monotonic=performance.now();
       let prepare_timing:import('./manager_simulated_measure_receipt_v1.js').JointPrepareTimingV1|undefined;
       const fresh=await prepareManagerSimulatedMeasureV1({plan,candidate_id:bound.candidate_id,source_event_ref:checkpoint.source_event_ref!,consent},ports,work.joint_side_band_p?v=>{prepare_timing=v}:undefined);
       const diagnostic=(reason:string,category:string)=>{if(work.joint_side_band_p)console.log('LOCAL_COUPLED_WORK_REPREPARE',JSON.stringify({reason,category,checkpoint_revision:checkpoint.revision,checked_at_ms:clock(),elapsed_ms:Math.ceil(Math.max(clock()-started,performance.now()-monotonic)),remaining_ms:Math.max(0,work.valid_until_ms-clock()),minimum_execution_budget_ms:work.joint_side_band_p.qualification.minimum_joint_execution_budget_ms,prepare_timing,test_only:true,action_authority:false}));};
       if(fresh.status!=='PREPARED'){diagnostic(fresh.reason,'PREPARATION_HOLD');return false;}
       const p=fresh.prepared;
       const checks:[string,boolean][]=[['RECEIPT_ID',p.receipt_id===work.receipt_id],['BINDING',p.binding_sha256===work.binding_sha256],['DEVICE_BOUND_TIME',p.device_bound_at_ms===work.device_bound_at_ms],['RESOURCE_SOURCE',p.resource_source_ref===work.resource_source_ref],['CAPABILITY_FACT',p.capability_fact_ref===work.capability_fact_ref],['PRICE_FACT',p.price_fact_ref===work.price_fact_ref],['VALID_UNTIL',p.valid_until_ms>=work.valid_until_ms],['ENGINEERING_QUALIFICATION',digest(p.engineering_qualification??null)===digest(work.engineering_qualification??null)],['SOWING_PROOF',digest(p.model_sowing_proof??null)===digest(work.model_sowing_proof??null)],['N_BAND_PROOF',digest(p.model_spring_band_n??null)===digest(work.model_spring_band_n??null)],['JOINT_P_PROOF',digest(p.joint_side_band_p??null)===digest(work.joint_side_band_p??null)],['QUANTITY',p.quantity===work.quantity],['UNIT_PRICE',p.unit_price===work.unit_price],['SCIENCE',p.science_sha256===work.science_sha256],['PLAN',p.plan_semantic_sha256===work.plan_semantic_sha256],['SCIENCE_WINDOW',p.science_window_ref===work.science_window_ref]];
       const changed=checks.find(([,same])=>!same);diagnostic(changed?'EXACT_PREPARED_FIELD_CHANGED':'EXACT_PREPARED_CURRENT',changed?.[0]??'CURRENT');
       return !changed;
      };
      if(work.currency!==bound.currency||work.modeled_cost>bound.max_cost){noteCoupledPreclaim('WORK_COST','SIMULATED_WORK_COST_LIMIT_REACHED',selectedElapsed,work);return holdPrecondition('SIMULATED_WORK_COST_LIMIT_REACHED');}
      let preclaimBudget:ModeledMeasurePreclaimBudgetV1|undefined;
      if(work.model_spring_band_n&&prepared.fieldWork!.preflightPreparedModeledMeasure){
       // Both independently authorized reads happen BEFORE the durable
       // claim. Only these readonly checks may overlap. Measure actual
       // elapsed time in each, conservatively allowing for their repetition
       // after claim, without replacing either current proof or deadline.
       const timed=async<T>(f:()=>Promise<T>)=>{const wall=clock(),mono=performance.now(),value=await f(),end=clock(),elapsed=Math.ceil(Math.max(end-wall,performance.now()-mono));return {value,elapsed,valid:Number.isSafeInteger(end)&&end>=wall&&Number.isSafeInteger(elapsed)&&elapsed>=0};};
       const [fresh,preflight]=await Promise.all([timed(workStillCurrent),timed(()=>prepared.fieldWork!.preflightPreparedModeledMeasure!(work))]);
       if(!fresh.valid||!preflight.valid||!fresh.value||!validPreparedModeledWorkPreflightV1(preflight.value,work,clock()))return holdPrecondition('MODELED_SPRING_BAND_N_PREFLIGHT_SOURCE_NOT_CURRENT');
       preclaimBudget={preflight:preflight.value,observed_recheck_ms:fresh.elapsed+preflight.elapsed};
       if(!modeledMeasurePreclaimBudgetCurrentV1(work,preclaimBudget,clock()))return holdPrecondition('MODELED_SPRING_BAND_N_PREFLIGHT_BUDGET_NOT_CURRENT');
      }else if(work.joint_side_band_p){
       // The full selected prepare immediately above pins the exact
       // plan/source/consent/resource and native stock/price/binding.
       // No async call or write intervenes before this branch. Retain the
       // live source/qualification and native journal checks below, plus
       // the full fresh exact reprepare AFTER claim. Reserve measured time.
       if(!Number.isSafeInteger(selectedEnd)||selectedEnd<selectedStart){noteCoupledPreclaim('BUDGET','MODELED_JOINT_SOWING_PRECLAIM_BUDGET_NOT_CURRENT',selectedElapsed,work);return holdPrecondition('MODELED_JOINT_SOWING_PRECLAIM_BUDGET_NOT_CURRENT');}
       preclaimBudget=jointPreparedSelectionBudgetV1(work,selectedElapsed,selectedEnd)??undefined;
       if(!preclaimBudget||!modeledMeasurePreclaimBudgetCurrentV1(work,preclaimBudget,clock())){noteCoupledPreclaim('BUDGET','MODELED_JOINT_SOWING_PRECLAIM_BUDGET_NOT_CURRENT',selectedElapsed,work);return holdPrecondition('MODELED_JOINT_SOWING_PRECLAIM_BUDGET_NOT_CURRENT');}
      }else if(strictWork&&!await workStillCurrent())return holdPrecondition('SIMULATED_WORK_SOURCE_OR_RESOURCE_CHANGED');
      if(!await prepared.fieldWork!.assertSourceCurrent(checkpoint.source_event_ref)){noteCoupledPreclaim('BEFORE_CLAIM_SOURCE','SIMULATED_WORK_SOURCE_CHANGED',selectedElapsed,work);return {handled:true,followup:null};}
      if(!await currentEngineeringMeasureQualificationV1(work.engineering_qualification,consent,ports)){noteCoupledPreclaim('BEFORE_CLAIM_SOURCE','INDEPENDENT_ENGINEERING_QUALIFICATION_NOT_CURRENT',selectedElapsed,work);return {handled:true,followup:null};}
      if(!topCurrent())return holdPrecondition('MODELED_N_TOP_QUALIFICATION_NOT_CURRENT');if(!sowingCurrent()||!bandCurrent()){noteCoupledPreclaim('BEFORE_CLAIM_PIN','SIMULATED_WORK_SOURCE_CHANGED',selectedElapsed,work);return holdPrecondition('SIMULATED_WORK_SOURCE_CHANGED');}
      if(preclaimBudget&&!modeledMeasurePreclaimBudgetCurrentV1(work,preclaimBudget,clock())){const reason=modeledMeasurePreclaimBudgetReasonV1(work);noteCoupledPreclaim('BUDGET',reason,selectedElapsed,work);return holdPrecondition(reason);}
      const claim=await journal.claimWork(work,modeledTop?topCurrent:bandN&&work.kind==='BASE_FERTILIZATION'?bandCurrent:genericSowing?sowingCurrent:undefined,preclaimBudget);
      if(claim.status==='RECORDED')continue;
      if(claim.status==='NO_NEW_CLAIM'){noteCoupledPreclaim('NATIVE_CLAIM',claim.reason,selectedElapsed,work);return holdPrecondition(claim.reason);}
      if(claim.status!=='CLAIMED')noteCoupledPreclaim('NATIVE_CLAIM','NATIVE_CLAIM_UNKNOWN',selectedElapsed,work);
      if(claim.status!=='CLAIMED'||!await ports.grantCurrent(consent)||!await prepared.fieldWork!.assertSourceCurrent(checkpoint.source_event_ref)){l.outcome={status:'HOLD',reason:'SIMULATED_WORK_RECEIPT_UNRESOLVED'};return {handled:true,followup:null};}
      // This only emits synthetic device receipts; it never sends a physical
      // command or verifies the simulator's own claim without reading raw data.
      if(!await liveUnderConsent(l)||!await workStillCurrent()||!await prepared.fieldWork!.assertSourceCurrent(checkpoint.source_event_ref)||!await currentEngineeringMeasureQualificationV1(work.engineering_qualification,consent,ports)){l.outcome={status:'HOLD',reason:'SIMULATED_WORK_RECEIPT_UNRESOLVED'};return {handled:true,followup:null};}
      if(strictWork){
       for(const prior of recordedWork)if(!(bandN&&prior.prepared.kind==='BASE_FERTILIZATION'?await prepared.fieldWork!.readModeledSpringBandNEffectCurrent!(prior):await prepared.fieldWork!.confirmModeledReceiptEffect!(prior))){l.outcome={status:'HOLD',reason:'SIMULATED_WORK_EFFECT_UNRESOLVED'};return {handled:true,followup:null};}
       if(!await ports.grantCurrent(consent)||!await prepared.fieldWork!.assertSourceCurrent(checkpoint.source_event_ref))return {handled:true,followup:null};
      }
      if(!topCurrent()||!sowingCurrent()||!bandCurrent())return {handled:true,followup:null};
      const emitStarted=clock();let followup=await prepared.fieldWork!.emitModeledDeviceReceipt(work);
      const verificationStarted=clock(),receipt=await verifyManagerSimulatedMeasureReceiptV1(work,consent,ports);
      if(receipt.status==='HOLD'||!isOpen()||!current(l)||!sowingCurrent()||!bandCurrent()){
       const reason=receipt.status==='HOLD'?receipt.reason:'SIMULATED_WORK_RECEIPT_SOURCE_OR_AUTHORITY_CHANGED';
       console.error('LOCAL_MODELED_WORK_RECEIPT_HOLD',work.candidate_id,reason,{emit_elapsed_ms:verificationStarted-emitStarted,verify_elapsed_ms:clock()-verificationStarted,remaining_ms:Math.max(0,work.valid_until_ms-clock()),claim_pending:true});
       l.outcome={status:'HOLD',reason};return {handled:true,followup:null};
      }
      if(!await currentEngineeringMeasureQualificationV1(work.engineering_qualification,consent,ports)||modeledTop&&(!isOpen()||!await liveUnderConsent(l)||!nutritionCurrent()))return {handled:true,followup:null};
      const finishStarted=clock();
      try{await journal.finishWork(receipt.receipt,modeledTop?topCurrent:bandN&&work.kind==='BASE_FERTILIZATION'?bandCurrent:genericSowing?sowingCurrent:undefined);}
      catch(e){const reason=e instanceof Error&&/^[A-Z0-9_]{1,128}$/.test(e.message)?e.message:'MODEL_WORK_RECEIPT_JOURNAL_FAULT';console.error('LOCAL_MODELED_WORK_RECEIPT_JOURNAL_HOLD',work.candidate_id,reason,{finish_elapsed_ms:clock()-finishStarted,remaining_ms:Math.max(0,work.valid_until_ms-clock()),claim_pending:true});throw e;}

      if(strictWork){
       if(!isOpen()||!await liveUnderConsent(l))return {handled:true,followup:null};
       followup=await prepared.fieldWork!.applyModeledReceipt!(receipt.receipt);
       if(!isOpen()||!await liveUnderConsent(l)||!await prepared.fieldWork!.confirmModeledReceiptEffect!(receipt.receipt)||receipt.receipt.prepared.joint_side_band_p&&(!await prepared.fieldWork!.readModeledJointPEffectCurrent!(receipt.receipt)||!await journal.readCurrentJointPModeledEffectState({scope:c.scope,actor_id:c.actor_id}))){
        l.outcome={status:'HOLD',reason:'SIMULATED_WORK_EFFECT_UNRESOLVED'};return {handled:true,followup:null};
       }
      }
      l.outcome={status:'SIMULATED_OBSERVED',reason:null};
      return {handled:true,followup};
     }
     return {handled:genericSowing&&(!capabilitySet||!c.generic_model_approval_ref),followup:null};
    }}:{}),
    virtual:{...prepared.ports.virtual,claim:journal.claim,finish:journal.finish,grantCurrent:async (g,check)=>combinedSeason?combinedWaterGrantCurrent(g,check):c.reference_only!==true&&await liveUnderConsent(l)&&g.approval_ref===c.approval_ref&&g.allowed_gross_depth_mm*g.area_m2/1000<=c.max_model_water_m3&&(!calendarScience||currentIrrigationRef!==null&&currentStage!=='R6_OR_LATER_MODEL_ESTIMATE'&&await soilCurrent(currentIrrigationAdmission))&&(!currentSeason||await midStillCurrent())&&await genericSowingEffectCurrent()&&await prepared.ports.virtual.grantCurrent(g,c.generic_model_approval_ref?check:undefined)},
    applyModeledReceipt:async receipt=>{
     if(c.reference_only===true||!await liveUnderConsent(l)||combinedSeason&&!await combinedSowing())return null;
     const followup=await prepared.ports.applyModeledReceipt(receipt);
     if(c.generic_model_approval_ref&&(!await liveUnderConsent(l)||!await prepared.ports.confirmModeledReceiptEffect!(receipt))){l.outcome={status:'HOLD',reason:'GENERIC_MODELED_EFFECT_UNRESOLVED'};return null;}
     return followup;
    },
    resolveVirtualInputs:async checkpoint=>{
     pinnedGenericSowingEffect=null;
     if(c.reference_only===true||!await liveUnderConsent(l)||calendarScience&&(!currentStage||currentStage==='R6_OR_LATER_MODEL_ESTIMATE'||currentIrrigationRef!==checkpoint.source_event_ref||!await soilCurrent(currentIrrigationAdmission))||currentSeason&&(!currentMidObservation||currentMidObservation.fact_id!==checkpoint.source_event_ref||!await midStillCurrent()))return null;
     const recorded=await journal.readPort.read({scope:c.scope,actor_id:c.actor_id});
     const receipts=recorded?.receipts??(recorded?.receipt?[recorded.receipt]:[]);
     const replay=receipts.some(r=>r.source_event_ref===checkpoint.source_event_ref);
     if(c.generic_model_approval_ref){
      if(!recorded||recorded.model_pending||recorded.work_pending){l.outcome={status:'HOLD',reason:'GENERIC_MODELED_OUTCOME_UNKNOWN_DO_NOT_REPEAT'};return null;}
      const prior=receipts.at(-1);
      if(prior&&!await prepared.ports.confirmModeledReceiptEffect!(prior)){l.outcome={status:'HOLD',reason:'GENERIC_MODELED_EFFECT_UNRESOLVED'};return null;}
      if(capabilitySet){const sow=recorded.work_receipts?.find(r=>r.prepared.kind==='SOWING');if(!sow||!await prepared.fieldWork!.readModeledSowingEffectProof!(sow)){l.outcome={status:'HOLD',reason:'GENERIC_MODELED_SOWING_EFFECT_UNRESOLVED'};return null;}}
      if(replay)return null; // known occurrence cannot claim again; later distinct evidence is required
     }
     if(!replay&&receipts.length>=(c.max_model_operations??1)){l.outcome={status:'HOLD',reason:'SIMULATED_OPERATION_LIMIT_REACHED'};return null;}
     const selected=await prepared.ports.resolveVirtualInputs(checkpoint);
     if(!selected)return null;
     if(combinedSeason){
      const sow=await combinedSowing(),proof=selected.bound.cycle_proof,transition=selected.bound.sowing_transition_proof;
      if(!sow||!selected.bound.single_facility_refill_bound||!validAutonomousClosedHourCycleProofV1(proof,checkpoint.source_event_ref,clock())||Date.parse(proof.logical_time)<c.created_at_ms||
        !validAutonomousSowingTransitionProofV1(transition,proof,sow.receipt_id,sow.simulated_observed_at_ms)||!nextAutonomousClosedHourCycleV1(proof,receipts)){
       l.outcome={status:'HOLD',reason:'COMBINED_SEASON_SOWING_OR_CURRENT_HOUR_NOT_ESTABLISHED'};return null;
      }
     }else if(selected.bound.sowing_transition_proof!==undefined)return null;
     if(c.multi_cycle_approval_ref!==undefined){
      const proof=selected.bound.cycle_proof;
      if(!selected.bound.single_facility_refill_bound||!validAutonomousClosedHourCycleProofV1(proof,checkpoint.source_event_ref,clock())||Date.parse(proof.logical_time)<c.created_at_ms||!nextAutonomousClosedHourCycleV1(proof,receipts)){
       l.outcome={status:'HOLD',reason:'CLOSED_HOUR_CYCLE_PROOF_NOT_CURRENT'};return null;
      }
     }else if(c.generic_model_approval_ref){
      const proof=selected.bound.cycle_proof;
      if(!selected.bound.single_facility_refill_bound||!validAutonomousClosedHourCycleProofV1(proof,checkpoint.source_event_ref,clock())||Date.parse(proof.logical_time)<c.created_at_ms||!nextGenericAutonomousClosedHourCycleV1(proof,receipts)||selected.grant.water_price_currency!==c.generic_model_currency||selected.grant.valid_until_ms>c.valid_until_ms){
       l.outcome={status:'HOLD',reason:'GENERIC_CURRENT_QUALIFICATION_OR_SOURCE_NOT_ESTABLISHED'};return null;
      }
            if(capabilitySet){const sow=recorded?.work_receipts?.find(r=>r.prepared.kind==='SOWING'),effect=sow?await prepared.fieldWork!.readModeledSowingEffectProof!(sow):null;if(!effect||!sow||effect.sowing_receipt_id!==sow.receipt_id||!validGenericSowingEffectRefV1(effect,proof))return null;pinnedGenericSowingEffect={receipt:sow,ref:effect};selected.bound={...selected.bound,generic_sowing_effect_proof:effect};}
      else if(selected.bound.generic_sowing_effect_proof!==undefined)return null;
      selected.bound={...selected.bound,generic_model_approval_ref:c.generic_model_approval_ref};
      if(combination){const partition=await combination.readCurrentPartition(checkpoint);if(!partition)return null;selected.bound={...selected.bound,combination_evidence:partition};}
      else if(selected.bound.combination_evidence!==undefined)return null;
     }else if(!combinedSeason&&(selected.bound.cycle_proof!==undefined||selected.bound.generic_model_approval_ref!==undefined))return null;
     // This isolated model selects a bounded quantity, not a real prescription.
     // The signed scenario defines a maximum, the current science preview a
     // separate upper bound, and prior modeled depths count against the same
     // daily limit (conservatively across the entire <=1h trial).
     if(selected.bound.single_facility_refill_bound!==undefined){
      const bounded=selectBoundedVirtualIrrigationV1(checkpoint,selected,receipts,c.max_model_water_m3,clock(),c.generic_model_approval_ref?{approval_ref:c.generic_model_approval_ref,max_cost:c.generic_model_max_cost!,currency:c.generic_model_currency!}:undefined);
      if(!bounded){l.outcome={status:'HOLD',reason:'SINGLE_FACILITY_MODEL_LIMIT_OR_SOURCE_UNAVAILABLE'};return null;}
      return bounded;
     }
     if((c.max_model_operations??1)>1&&!replay){
      const remainingDay=selected.bound.plan_daily_limit_mm-receipts.reduce((n,r)=>n+r.simulation.approved_depth_mm,0);
      const depth=Math.min(selected.grant.allowed_gross_depth_mm,selected.bound.gross_upper_bound_mm,remainingDay);
      if(!Number.isFinite(depth)||depth<=0){l.outcome={status:'HOLD',reason:'SIMULATED_DAILY_LIMIT_REACHED'};return null;}
      selected.grant={...selected.grant,allowed_gross_depth_mm:depth};
     }
     const requested=selected.grant.allowed_gross_depth_mm*selected.grant.area_m2/1000;
     if(!replay&&receipts.reduce((n,r)=>n+r.cost.modeled_water_m3,0)+requested>c.max_model_water_m3+1e-7){l.outcome={status:'HOLD',reason:'SIMULATED_CUMULATIVE_WATER_LIMIT_REACHED'};return null;}
     return selected;
    },
    onOutcome(o){l.outcome={status:o.status,reason:'reason' in o&&typeof o.reason==='string'&&/^[A-Z0-9_]{1,128}$/.test(o.reason)?o.reason:null};prepared.ports.onOutcome(o);},
    onError(e){prepared.ports.onError(e);}
   }});
   l.state='RUNNING';
   void l.host.closed.then(async r=>{await l.host?.settled();await finish(l,r.reason,r.reason==='VIRTUAL_RUNTIME_FAULT');}).catch(()=>void finish(l,'TRIAL_RUNTIME_UNAVAILABLE',true));
  }catch(e){if(process.env.NODE_ENV==='test'&&process.env.GEOX_TEST_A_STARTUP_DIAGNOSTIC==='1'){const code=e instanceof Error&&/^[A-Z][A-Z0-9_]{1,127}$/.test(e.message)?e.message:e instanceof Error?e.name:'UNKNOWN';console.log('TEST_ONLY_A_STARTUP_DIAGNOSTIC',code);}await finish(l,e instanceof Error&&e.message==='TRIAL_RECOVERY_RECONCILIATION_REQUIRED'?'TRIAL_RECOVERY_RECONCILIATION_REQUIRED':'TRIAL_SERVICE_NOT_READY',true);}
 };
 async function read(a:ManagerAuthorityV1,p:ProgramFactV1){
  const s=scoped(p);if(!exact(a,s))fail(404,'NOT_FOUND');const admitted=scenario(s,a.actor_id),l=live.get(key(s));
  const saved=await connected(c=>latest(c,s)),own=l&&same(l.consent.scope,s)&&l.consent.actor_id===a.actor_id?l:undefined;
  // Do not report old state as running, and do not expose another actor's consent.
  const persisted=saved?.consent.actor_id===a.actor_id?saved:null;
  const journal=own?.journal??(persisted?journalFor(persisted.consent,()=>false):null);
  const raw=journal?await journal.readPort.read({scope:s,actor_id:a.actor_id}):null;
  const runtime=raw?await readIsolatedAutonomousModelStatusV1({mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',read:async()=>raw},a,p,clock()):null;
  const checkpoint=runtime??null;
  // Same actor, same persisted consent and same admitted calendar; ordinary
  // MCFT real-source readers remain untouched. Never fetch a provider here.
  const calendar=own?.consent.scenario_calendar??persisted?.consent.scenario_calendar;
  const history=raw?.calendar_history;
  const simulated_environment=calendar&&history?await connected(async c=>{
   const ids=[...new Set(simulatedEnvironmentalAdmissionsV1(calendar,history).flatMap(x=>x.raw_refs.map(r=>r.split(':')[0])))];
   const rows=ids.length?(await c.query('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[ids])).rows:[];
   return projectSimulatedEnvironmentalObservationsV1(calendar,history,rows);
  }):null;

  const workResults=raw?.work_receipts?.map(r=>({candidate_id:r.prepared.candidate_id,kind:r.prepared.kind,quantity:r.simulated_observed_quantity,quantity_unit:r.quantity_unit,modeled_cost:r.modeled_cost,currency:r.currency,actual_cost:null,actual_quantity:null,native_receipt:false,test_only:true,...(r.prepared.model_sowing_proof?{model_qualification:'MODEL_SOWING_SOURCE',real_method_qualification:false,scientific_timing_established:false,independent_modeled_run_verified:!!r.model_sowing_run,...(r.joint_side_band_p?{model_qualification:'MODEL_SYNCHRONIZED_SOWING_SIDE_BAND_P',joint_side_band_p:{candidate_id:'P_BASE_REFERENCE',quantity:r.joint_side_band_p.quantity,quantity_unit:r.joint_side_band_p.quantity_unit,modeled_cost:r.joint_side_band_p.modeled_cost,currency:r.joint_side_band_p.currency,actual_cost:null,actual_quantity:null,actual_consumption:false,synchronized_operation:true}}:{})}:{}),...(r.prepared.engineering_qualification?{qualification:r.prepared.engineering_qualification.qualification,engineering_contract_sha256:r.prepared.engineering_qualification.contract_sha256,...(validModeledNTopQualificationV1(r.prepared.engineering_qualification)?{model_qualification:'MODEL_N_TOP_WINDOW',real_method_qualification:false}:{}),scientific_timing_established:false,scientific_qualification:'NOT_ESTABLISHED',quantity_semantics:r.prepared.kind==='HARVEST_SIMULATION'?'SIMULATED_CAPACITY_NOT_HARVEST_MASS':'SIMULATED_CONTRACT_QUANTITY_NOT_ACTUAL_CONSUMPTION',actual_harvest_mass_kg:null}: {})}))??[];
  // Exact current reference plan only, never a dose or an approved task.
  const plan=checkpoint&&raw?.checkpoint.state!=='STOPPED'&&raw?.checkpoint.plan_review;
  const number=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
  const genericSowingReadback=!!(own?.consent.generic_sowing_approval_ref??persisted?.consent.generic_sowing_approval_ref);
  const references=plan&&Array.isArray(plan.lines)?plan.lines.slice(0,32).map(x=>({candidate_id:x.candidate_id,phase:x.phase,...projectAutonomousWorkReferenceReadbackV1(x.candidate_id,x.status,number(x.shortfall_quantity),workResults,plan.settled_candidate_ids,genericSowingReadback),
   required_quantity:number(x.required_quantity),quantity_unit:x.quantity_unit??null,action_authority:false,...(x.engineering_qualification?{qualification:x.engineering_qualification.qualification,scientific_qualification:'NOT_ESTABLISHED',scientific_timing_established:false,...(validModeledHarvestQualificationV1(x.engineering_qualification)?{model_qualification:'MODEL_HARVEST_WINDOW',real_method_qualification:false}:{}),quantity_semantics:x.measure.kind==='HARVEST_SIMULATION'?'SIMULATED_CAPACITY_NOT_HARVEST_MASS':'SIMULATED_CONTRACT_QUANTITY_NOT_ACTUAL_CONSUMPTION'}:{})})):[];
  const harvestResults=raw?.harvest_observations?.map(r=>({receipt_id:r.receipt_id,batch_ref:r.batch_ref,mass_kg:r.simulated_grain_mass_kg,moisture_pct:r.simulated_moisture_pct,modeled_revenue:r.modeled_revenue?{currency:r.modeled_revenue.currency,modeled_total:r.modeled_revenue.modeled_total}:null,actual_harvest_kg:null,actual_revenue:null,maturity_established:false,harvest_schedule_established:false,action_authority:false,test_only:true}))??[];
  const state=own?(own.state==='RUNNING'&&!current(own)?'STOPPING':own.state):persisted?.event==='CONSENT'?'HOLD':persisted?.event==='TERMINAL'?(['TRIAL_HOST_CLOSED','TRIAL_RUNTIME_UNAVAILABLE','TRIAL_SERVICE_NOT_READY','VIRTUAL_RUNTIME_FAULT'].includes(persisted.reason??'')?'HOLD':'STOPPED'):admitted?'NOT_STARTED':'NOT_ADMITTED';
  // Preserve the historical mode and observed results, but disclose a
  // current harvest allowance only from the exact actor's current owner
  // admission. A changed mode or grant must not merge two distinct consent
  // lanes into one apparently executable readback.
  const recorded=own?.consent??persisted?.consent;
  const recordedHarvest=!!recorded?.generic_harvest_approval_ref&&validGenericModeledHarvestPolicyV1(recorded);
  const admittedHarvest=!!admitted?.generic_harvest_approval_ref&&validGenericModeledHarvestPolicyV1(admitted);
  // A terminal, fully reconciled PREVIOUS non-harvest consent must not
  // block a separately current harvest authorization on the same Program.
  // Its immutable observations remain in a separate history projection.
  // The original START path still rechecks pending claims under the field lock.
  const priorCombinationBlocked=!!admitted?.generic_model_combination_approval_ref&&await connected(c=>previousCombinationClaims(c,s,recorded?.generic_model_combination_approval_ref?recorded.approval_ref:null)).catch(()=>true);
  const previousComplete=!priorCombinationBlocked&&admittedHarvest&&!!recorded&&!recordedHarvest&&persisted?.event==='TERMINAL'&&recorded.approval_ref===persisted.consent.approval_ref&&
   (!own||own.state==='STOPPED'||own.state==='HOLD')&&!raw?.work_pending&&!raw?.model_pending&&!await connected(c=>priorUnresolved(c,persisted.consent)).catch(()=>true);
  const harvestMode=recordedHarvest||admittedHarvest&&(!recorded||previousComplete);
  const combinedMode=!!((previousComplete?admitted:recorded??admitted)?.generic_model_combination_approval_ref);
  const harvestContext=recordedHarvest||admittedHarvest;
  const harvestCurrent=admittedHarvest&&(!recorded||previousComplete||recordedHarvest&&recorded.owner_ref===admitted!.owner_ref&&
   digest(genericHarvestPolicyIdentityV1(recorded))===digest(genericHarvestPolicyIdentityV1(admitted!))&&digest(genericModelCombinationIdentityV1(recorded))===digest(genericModelCombinationIdentityV1(admitted!))&&(!combinedMode||recorded.generic_model_approval_ref===admitted!.generic_model_approval_ref&&recorded.generic_model_max_cost===admitted!.generic_model_max_cost&&recorded.generic_model_currency===admitted!.generic_model_currency&&recorded.max_model_water_m3<=admitted!.max_model_water_m3&&(recorded.max_model_operations??1)<=(admitted!.max_model_operations??1))&&recorded.harvest_crop_code===admitted!.harvest_crop_code&&recorded.harvest_observation_limit===admitted!.harvest_observation_limit);
  const effectiveAdmission=harvestContext&&!harvestCurrent?null:admitted;
  const harvestEligible=!priorCombinationBlocked&&harvestMode&&harvestCurrent&&(previousComplete||state!=='HOLD'&&state!=='STOPPING'&&
   !(state==='STOPPED'&&(raw?.harvest_pending||!!raw?.harvest_observations?.length)));
  const manual_request_review=own&&state==='RUNNING'&&raw?projectCurrentManualRequestReviewV1(own.consent,raw.checkpoint,clock(),current(own)):null;
  // A retained manual exception cannot use the existing settled-effect
  // takeover path. Distinguish reconciliation from a merely expiring host
  // lease in the read model; this grants no new recovery or work authority.
  const retainedManualException=!own&&persisted?.event==='CONSENT'&&raw&&admitted&&
   persisted.consent.owner_ref===admitted.owner_ref&&persisted.consent.manual_work_request_approval_ref===admitted.manual_work_request_approval_ref&&
   projectCurrentManualRequestReviewV1(persisted.consent,raw.checkpoint,clock(),true)?.holds.some(h=>h.reason==='MANUAL_REQUEST_EXCEPTION_RECHECK_REQUIRED');
  const manual_work_request_scope=effectiveAdmission&&effectiveAdmission.reference_only===true&&effectiveAdmission.continuous_reference===true&&effectiveAdmission.max_model_operations===0&&effectiveAdmission.max_model_water_m3===0&&(!recorded||recorded.owner_ref===effectiveAdmission.owner_ref&&recorded.manual_work_request_approval_ref===effectiveAdmission.manual_work_request_approval_ref)&&validManualWorkRequestScopeDisclosureV1(effectiveAdmission.manual_work_request_scope,effectiveAdmission.manual_work_request_approval_ref)?structuredClone(effectiveAdmission.manual_work_request_scope):null;
  const view={program_fact_id:p.fact_id,state,generic_capability_kinds:effectiveAdmission?.generic_capability_kinds??null,generic_modeled_sowing:!!(own?.consent.generic_sowing_approval_ref??persisted?.consent.generic_sowing_approval_ref??effectiveAdmission?.generic_sowing_approval_ref),season_completion_review:persisted?.model_completion_reference?{...persisted.model_completion_reference,next_check_at_ms:null}:raw?.season_completion_review?{...raw.season_completion_review,next_check_at_ms:state==='RUNNING'?raw.season_completion_review.next_check_at_ms:null}:null,manual_request_review,manual_work_request_scope,reason:own?.reason??(persisted?.event==='CONSENT'&&!own?(raw?.work_pending||raw?.model_pending||retainedManualException?'TRIAL_RECOVERY_RECONCILIATION_REQUIRED':persisted.consent.valid_until_ms<=clock()?'APPROVAL_EXPIRED':config.recovery&&raw&&admitted?'TRIAL_RESTART_WAITING_FOR_FENCE':'TRIAL_INTERRUPTED_REAUTHORIZE'):persisted?.reason??null),eligible:!!effectiveAdmission&&(!harvestContext||harvestEligible)&&['DRAFT','ACTIVE'].includes(p.payload.status),max_runtime_ms:effectiveAdmission?.max_runtime_ms??null,max_model_water_m3:effectiveAdmission?.max_model_water_m3??null,max_model_operations:effectiveAdmission?(effectiveAdmission.max_model_operations??1):null,reference_only:!harvestMode&&(own?.consent.reference_only===true||persisted?.consent.reference_only===true||effectiveAdmission?.reference_only===true),generic_modeled_irrigation:(!harvestMode||combinedMode)&&!!(own?.consent.generic_model_approval_ref??persisted?.consent.generic_model_approval_ref??effectiveAdmission?.generic_model_approval_ref),generic_model_max_cost:effectiveAdmission?.generic_model_max_cost??null,generic_model_currency:effectiveAdmission?.generic_model_currency??null,manual_work_request:!harvestMode&&!!(own?.consent.manual_work_request_approval_ref??persisted?.consent.manual_work_request_approval_ref??effectiveAdmission?.manual_work_request_approval_ref),continuous_reference:!harvestMode&&(own?.consent.continuous_reference===true||persisted?.consent.continuous_reference===true||effectiveAdmission?.continuous_reference===true),engineering_contract_only:!harvestMode&&!(own?.consent.n_top_work_approval_ref??persisted?.consent.n_top_work_approval_ref??effectiveAdmission?.n_top_work_approval_ref)&&(own?.consent.work_limits??persisted?.consent.work_limits??effectiveAdmission?.work_limits??[]).some(w=>engineeringWorkKindV1(w.kind)),
   simulated_environment,scenario_progress:raw?.calendar_history?{calendar_sha256:raw.calendar_history.calendar_sha256,completed_events:raw.calendar_history.admissions.length,modeled_day:raw.calendar_history.admissions.at(-1)?.modeled_day??null,modeled_sowing_day:raw.calendar_history.admissions.find(a=>a.kind==='SOWING_RECEIPT')?.modeled_day??null,actual_sowing_day:null,thermal_reference:raw.scenario_thermal?{stage:raw.scenario_thermal.stage.resolved_biological_stage,accumulated_lower_gdu:raw.scenario_thermal.bounds.lower_gdu,accumulated_upper_gdu:raw.scenario_thermal.bounds.upper_gdu,logical_as_of:raw.scenario_thermal.calendar.logical_as_of,result_sha256:raw.scenario_thermal.result_sha256}:null,review_holds:raw.scenario_review_holds?.map(h=>({review:h.review,modeled_day:h.modeled_day,reason:h.reason,...(h.harvest_decision?{harvest_decision:h.harvest_decision,checked_at_ms:h.checked_at_ms,next_check_at_ms:h.next_check_at_ms}:{}),resolved_by_later_reference:h.harvest_decision?false:h.review==='N_TOP'?!!raw.scenario_n_top_review&&raw.scenario_n_top_review.modeled_day>=h.modeled_day:!!raw.scenario_harvest_review&&raw.scenario_harvest_review.logical_day>=h.modeled_day,action_authority:false}))??[],topdressing_schedule_established:false,topdressing_review_reference:raw.scenario_n_top_review?{scientific_qualification:'NOT_ESTABLISHED',status:raw.scenario_n_top_review.status,modeled_day:raw.scenario_n_top_review.modeled_day,reference_quantity:raw.scenario_n_top_review.reference_quantity,quantity_unit:raw.scenario_n_top_review.quantity_unit,review_slot:raw.scenario_n_top_review.review_slot,resource_available_quantity:raw.scenario_n_top_review.resource_available_quantity,resource_source_ref:raw.scenario_n_top_review.resource_source_ref,actual_quantity:null,review_sha256:raw.scenario_n_top_review.review_sha256,application_schedule_established:false,action_authority:false}:null,harvest_schedule_established:false,harvest_technical_reference:raw.scenario_harvest_review?{scientific_qualification:'NOT_ESTABLISHED',status:raw.scenario_harvest_review.status,logical_day:raw.scenario_harvest_review.logical_day,moisture_upper_bound_pct:raw.scenario_harvest_review.moisture_upper_bound_pct,technical_review_interval:raw.scenario_harvest_review.technical_review_interval,result_sha256:raw.scenario_harvest_review.result_sha256,harvest_schedule_established:false,action_authority:false}:null,test_only:true,physical_execution:false}:null,generic_modeled_harvest:harvestMode,generic_model_combined:combinedMode,generic_harvest_max_operations:harvestCurrent?effectiveAdmission?.generic_harvest_max_operations??null:null,generic_harvest_max_total_kg:harvestCurrent?effectiveAdmission?.generic_harvest_max_total_kg??null:null,generic_harvest_cost_semantics:harvestCurrent?effectiveAdmission?.generic_harvest_cost_semantics??null:null,harvest_model_pending:raw?.harvest_pending??false,...(harvestMode?{harvest_model_cost_status:'UNKNOWN_NOT_ACTUAL_COST'}:{}),harvest_observation_limit:effectiveAdmission?.harvest_observation_limit??null,harvest_results:harvestResults,work_limits:effectiveAdmission?.work_limits?.map(w=>effectiveAdmission.generic_sowing_approval_ref&&w.kind==='SOWING'?{...w,model_qualification:'MODEL_SOWING_SOURCE',real_method_qualification:false,scientific_timing_established:false,quantity_semantics:'MODELED_SEED_QUANTITY_NOT_ACTUAL_CONSUMPTION'}:engineeringWorkKindV1(w.kind)?{...w,...(effectiveAdmission?.n_top_work_approval_ref&&w.kind==='TOP_DRESSING_SIMULATION'?{model_qualification:'MODEL_N_TOP_WINDOW',real_method_qualification:false}:{}),qualification:'ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC',scientific_qualification:'NOT_ESTABLISHED',quantity_semantics:w.kind==='HARVEST_SIMULATION'?'SIMULATED_CAPACITY_NOT_HARVEST_MASS':'SIMULATED_CONTRACT_QUANTITY_NOT_ACTUAL_CONSUMPTION'}:w)??null,work_results:workResults,work_pending:raw?.work_pending??false,valid_until_ms:own?.consent.valid_until_ms??persisted?.consent.valid_until_ms??null,checkpoint,references,outcome:own?.outcome?.candidate_hold&&own.outcome.candidate_hold.checkpoint_revision!==raw?.checkpoint.revision?null:own?.outcome??null,test_only:true,production_hold:true,physical_execution:false,action_authority:false};
  if(!previousComplete)return view;
  return {...view,state:'NOT_STARTED' as const,reason:null,season_completion_review:null,manual_request_review:null,manual_work_request_scope:null,checkpoint:null,references:[],outcome:null,work_results:[],harvest_results:[],work_pending:false,harvest_model_pending:false,valid_until_ms:null,simulated_environment:null,scenario_progress:null,
   previous_trial:{program_fact_id:p.fact_id,consent_ref:persisted!.consent.approval_ref,state,reason:view.reason,valid_until_ms:persisted!.consent.valid_until_ms,
    reference_only:recorded!.reference_only===true,continuous_reference:recorded!.continuous_reference===true,generic_modeled_irrigation:!!recorded!.generic_model_approval_ref,
    checkpoint,work_results:workResults,harvest_results:harvestResults,references,simulated_environment,scenario_progress:view.scenario_progress,
    test_only:true as const,production_hold:true as const,physical_execution:false as const,action_authority:false as const}};
 }
 // A fresh owner consent cannot erase an unresolved earlier model claim.
 // Read under the already-held field lock, never recreate missing receipts.
 const previousCombinationClaims=async(c:PoolClient,s:Scope,excluding:string|null)=>{
  const base="source=$1 AND record_json->>'type'=$2 AND "+keys.slice(0,6).map((k,i)=>"record_json#>>'{payload,"+k+"}'=$"+(i+3)).join(' AND ');
  return (await c.query("SELECT fact_id FROM public.facts WHERE "+base+" AND ($9::text IS NULL OR record_json#>>'{payload,approval_ref}'<>$9) AND record_json#>>'{payload,kind}' IN ('CLAIM','HARVEST_MODEL_CLAIM','HARVEST_OBSERVATION') LIMIT 1",['fop/autonomous/product-model/test-only/v1','fop_autonomous_product_model_test_only_v1',...keys.slice(0,6).map(k=>s[k]),excluding])).rows.length!==0;
 };
 const priorUnresolved=async(c:PoolClient,prior:ProductTrialConsentV1)=>{
  const s=prior.scope,qbase="source=$1 AND record_json->>'type'=$2 AND "+keys.map((k,i)=>"record_json#>>'{payload,"+k+"}'=$"+(i+3)).join(' AND ')+" AND record_json#>>'{payload,approval_ref}'=$10 AND record_json#>>'{payload,kind}' IN ('CLAIM','RECEIPT','WORK_CLAIM','WORK_RECEIPT','HARVEST_MODEL_CLAIM','HARVEST_MODEL_EFFECT'"+(prior.generic_harvest_approval_ref?",'HARVEST_OBSERVATION'":"")+")";
  const rows=(await c.query('SELECT record_json FROM public.facts WHERE '+qbase+' LIMIT 70',['fop/autonomous/product-model/test-only/v1','fop_autonomous_product_model_test_only_v1',...keys.map(k=>s[k]),prior.approval_ref])).rows;
  if(rows.length>=70)return true;
  const claims=new Set<string>(),receipts=new Set<string>(),harvestClaims=new Set<string>(),harvestEffects=new Set<string>(),harvestObserved=new Set<string>();
  for(const row of rows){const p=row.record_json?.payload,b=p?.body,e=b?.event;if(!b||!same(b.scope,s)||b.approval_ref!==prior.approval_ref||p.body_sha256!==digest(b)||b.test_only!==true||b.physical_execution!==false||b.action_authority!==false||p.kind!==e?.kind)return true;
   if(e.kind==='HARVEST_MODEL_CLAIM'||e.kind==='HARVEST_MODEL_EFFECT'||e.kind==='HARVEST_OBSERVATION'){
    if(e.kind==='HARVEST_OBSERVATION'&&!e.model_claim_ref){if(prior.generic_harvest_approval_ref)return true;continue;}
    const k=e.kind==='HARVEST_MODEL_CLAIM'?e.model?.claim?.claim_ref:e.kind==='HARVEST_MODEL_EFFECT'?e.effect?.claim_ref:e.model_claim_ref;
    if(!validId(k))return true;const target=e.kind==='HARVEST_MODEL_CLAIM'?harvestClaims:e.kind==='HARVEST_MODEL_EFFECT'?harvestEffects:harvestObserved;if(target.has(k))return true;target.add(k);continue;
   }
   const key=(e.kind==='CLAIM'?e.receipt_id:e.kind==='WORK_CLAIM'?e.prepared?.receipt_id:e.receipt?.receipt_id);if(!validId(key)&&!(typeof key==='string'&&key.length<=255&&/^[A-Za-z0-9_.:-]+$/.test(key)))return true;
   const isClaim=e.kind==='CLAIM'||e.kind==='WORK_CLAIM',target=isClaim?claims:receipts;if(target.has(key))return true;target.add(key);
  }
  return !!prior.generic_model_combination_approval_ref&&(claims.size>0||harvestClaims.size>0)||claims.size!==receipts.size||[...claims].some(k=>!receipts.has(k))||harvestClaims.size!==harvestEffects.size||harvestClaims.size!==harvestObserved.size||[...harvestClaims].some(k=>!harvestEffects.has(k)||!harvestObserved.has(k));
 };
 async function start(a:ManagerAuthorityV1,p:ProgramFactV1,verify:()=>void){
  const s=scoped(p),k=key(s);if(!exact(a,s)||!['DRAFT','ACTIVE'].includes(p.payload.status))return fail(409,'TRIAL_PROGRAM_NOT_OPEN');
  if(closing||locks.has(k))return fail(409,'TRIAL_START_IN_PROGRESS');
  locks.add(k);
  try{
   const existing=live.get(k);if(existing&&['STARTING','RUNNING','STOPPING'].includes(existing.state)){
    if(same(existing.consent.scope,s)&&existing.consent.actor_id===a.actor_id)return;
    return fail(409,'FIELD_TRIAL_ALREADY_ACTIVE');
   }
   const sc=scenario(s,a.actor_id);if(sc?.scenario_calendar&&sc.scenario_calendar.crop_code!==p.payload.crop_code)return fail(409,'TRIAL_SCENARIO_CROP_MISMATCH');if(sc?.harvest_observation_limit&&sc.harvest_crop_code!==p.payload.crop_code)return fail(409,'TRIAL_HARVEST_CROP_MISMATCH');if(!sc)return fail(409,'ISOLATED_TRIAL_NOT_ADMITTED');
   const now=clock(),until=Math.min(sc.valid_until_ms,now+sc.max_runtime_ms);
   if(until-now<(sc.multi_cycle_approval_ref||sc.season_work_approval_ref?7200000:3000))return fail(409,'TRIAL_AUTHORIZATION_WINDOW_TOO_SHORT');
   const consent:ProductTrialConsentV1={scope:s,actor_id:a.actor_id,approval_ref:'trial-'+randomUUID(),owner_ref:sc.owner_ref,created_at_ms:now,valid_until_ms:until,interval_ms:sc.interval_ms,max_model_water_m3:sc.max_model_water_m3,max_model_operations:sc.max_model_operations??1,...(sc.multi_cycle_approval_ref?{multi_cycle_approval_ref:sc.multi_cycle_approval_ref}:{}),...(sc.preseason_work_approval_ref?{preseason_work_approval_ref:sc.preseason_work_approval_ref}:{}),...(sc.generic_sowing_approval_ref?{generic_sowing_approval_ref:sc.generic_sowing_approval_ref}:{}),...(sc.generic_capability_set_approval_ref?{generic_capability_set_approval_ref:sc.generic_capability_set_approval_ref,generic_capability_kinds:sc.generic_capability_kinds,...(sc.generic_spring_band_n_approval_ref?{generic_spring_band_n_approval_ref:sc.generic_spring_band_n_approval_ref}:{}),...(sc.generic_joint_side_band_p_approval_ref?{generic_joint_side_band_p_approval_ref:sc.generic_joint_side_band_p_approval_ref}:{})}:{}),...(sc.season_work_approval_ref?{season_work_approval_ref:sc.season_work_approval_ref}:{}),...(sc.n_top_work_approval_ref?{n_top_work_approval_ref:sc.n_top_work_approval_ref}:{}),...(sc.generic_model_approval_ref?{generic_model_approval_ref:sc.generic_model_approval_ref,generic_model_allowed_kinds:sc.generic_model_allowed_kinds,generic_model_max_cost:sc.generic_model_max_cost,generic_model_currency:sc.generic_model_currency}:{}),...harvestPolicyCopy(sc),...(sc.reference_only?{reference_only:true as const}:{}),...(sc.continuous_reference?{continuous_reference:true as const}:{}),...(sc.manual_work_request_approval_ref?{manual_work_request_approval_ref:sc.manual_work_request_approval_ref}:{}),...(sc.work_limits?.length?{work_limits:sc.work_limits}:{}),...(sc.harvest_observation_limit?{harvest_observation_limit:sc.harvest_observation_limit,harvest_crop_code:sc.harvest_crop_code}:{}),...(sc.scenario_calendar?{scenario_calendar:sc.scenario_calendar}:{}),test_only:true,production_hold:true,physical_execution:false};
   const c=await pool.connect();
   try{
    await c.query('BEGIN');await c.query("SET LOCAL lock_timeout='5s'");
    const field=await c.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 FOR UPDATE',keys.slice(0,4).map(k=>s[k]));
    if(field.rows.length!==1)return fail(404,'NOT_FOUND');
    const fresh=await readCurrentManagerProgramV1(c,a,s.program_id);
    if(fresh.fact_id!==p.fact_id||fresh.payload.season_id!==s.season_id||!['DRAFT','ACTIVE'].includes(fresh.payload.status))return fail(409,'TRIAL_PROGRAM_VERSION_CHANGED');
    if(sc.preseason_work_approval_ref&&fresh.payload.manager_reported_sowing)return fail(409,'TRIAL_PRESEASON_ALREADY_REPORTED_SOWN');
    const season=(await c.query('SELECT status,start_date::text AS start_date,end_date::text AS end_date FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3',[s.tenant_id,s.field_id,s.season_id])).rows[0];
    if(!season||!['PLANNED','ACTIVE'].includes(season.status))return fail(409,'TRIAL_SEASON_NOT_OPEN');
    if(sc.scenario_calendar&&(!season.start_date||!season.end_date||sc.scenario_calendar.start_day<season.start_date||sc.scenario_calendar.end_day>season.end_date))return fail(409,'TRIAL_SCENARIO_OUTSIDE_SEASON');
    const prev=await latest(c,s);
    if(sc.generic_capability_set_approval_ref){
     const old=await c.query("SELECT fact_id FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json->>'type'='fop_autonomous_product_model_test_only_v1' AND "+keys.slice(0,5).map((k,i)=>"record_json#>>'{payload,"+k+"}'=$"+(i+1)).join(' AND ')+" AND record_json#>>'{payload,kind}' IN ('CLAIM','RECEIPT','WORK_CLAIM','WORK_RECEIPT','HARVEST_MODEL_CLAIM','HARVEST_MODEL_EFFECT','HARVEST_OBSERVATION') LIMIT 1",keys.slice(0,5).map(k=>s[k]));if(old.rows.length)return fail(409,'TRIAL_CAPABILITY_SET_PRIOR_ACTIVITY_RECONCILIATION_REQUIRED');
    }
    if(sc.generic_sowing_approval_ref){
     if(fresh.payload.manager_reported_sowing)return fail(409,'TRIAL_SOWING_ALREADY_REPORTED');
     const old=await c.query("SELECT fact_id FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json->>'type'='fop_autonomous_product_model_test_only_v1' AND "+keys.slice(0,5).map((k,i)=>"record_json#>>'{payload,"+k+"}'=$"+(i+1)).join(' AND ')+" AND record_json#>>'{payload,kind}'='WORK_CLAIM' AND record_json#>>'{payload,body,event,prepared,candidate_id}'='SOWING_REFERENCE' LIMIT 1",keys.slice(0,5).map(k=>s[k]));
     if(old.rows.length)return fail(409,'TRIAL_SOWING_SEASON_ACTIVITY_RECONCILIATION_REQUIRED');
    }
    if(sc.generic_harvest_approval_ref){
     const priorHarvest=await c.query("SELECT fact_id FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json->>'type'='fop_autonomous_product_model_test_only_v1' AND "+keys.slice(0,5).map((k,i)=>"record_json#>>'{payload,"+k+"}'=$"+(i+1)).join(' AND ')+" AND record_json#>>'{payload,kind}' IN ('HARVEST_MODEL_CLAIM','HARVEST_MODEL_EFFECT','HARVEST_OBSERVATION') LIMIT 1",keys.slice(0,5).map(k=>s[k]));
     if(priorHarvest.rows.length)return fail(409,'TRIAL_HARVEST_SEASON_ACTIVITY_RECONCILIATION_REQUIRED');
    }

    // A new explicit authorization may close an interrupted prior isolated
    // process, but never start while its admitted window is still live.
    if(prev?.event==='CONSENT'&&prev.consent.valid_until_ms>now&&(!existing||existing.current))return fail(409,'TRIAL_PREVIOUS_WINDOW_UNRESOLVED');
    if(sc.generic_model_combination_approval_ref&&await previousCombinationClaims(c,s,null))return fail(409,'TRIAL_COMBINATION_PRIOR_ACTIVITY_RECONCILIATION_REQUIRED');
    if(prev&&await priorUnresolved(c,prev.consent))return fail(409,'TRIAL_PREVIOUS_RECEIPT_UNRESOLVED');
    verify();if(!scenario(s,a.actor_id))return fail(409,'TRIAL_AUTHORITY_CHANGED');
    if(!await insert(c,{consent,event:'CONSENT',reason:null}))return fail(409,'TRIAL_CONSENT_CONFLICT');
    verify();await c.query('COMMIT');
   }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
   const fieldWriteTurn=(consent.generic_harvest_approval_ref||consent.generic_capability_set_approval_ref)?createProductFieldWriteTurnV1():undefined;const epoch=epochFor(consent,fieldWriteTurn);if(!await epoch.claim())return fail(409,'TRIAL_HOST_ALREADY_ACTIVE');
   const l:Live={consent,current:true,state:'STARTING',reason:null,epoch,fieldWriteTurn};live.set(k,l);maintainEpoch(l);await launch(l);
  }finally{locks.delete(k);}
 }
 async function revoke(a:ManagerAuthorityV1,p:ProgramFactV1,verify:()=>void){
  const s=scoped(p),l=live.get(key(s));if(!exact(a,s))fail(404,'NOT_FOUND');
  if(!l||!same(l.consent.scope,s)||l.consent.actor_id!==a.actor_id){const saved=await connected(c=>latest(c,s));if(saved?.event==='CONSENT'&&saved.consent.actor_id===a.actor_id){verify();await persistentTerminal(saved.consent,'AUTHORITY_REVOKED');}return;}
  verify();l.current=false;if(['STARTING','RUNNING','STOPPING'].includes(l.state))l.state='STOPPING';
  // Persist revocation before any further callbacks, current() is already false.
  await l.epochMaintenance?.stop();await persistentTerminal(l.consent,'AUTHORITY_REVOKED',undefined,l.fieldWriteTurn);
 }
 async function recoverConfigured(){
  if(closing||!config.recovery)return;
  const entries=await config.recovery.list();if(!Array.isArray(entries)||entries.length>16)throw Error('TRIAL_RECOVERY_SCOPE_LIMIT');
  let firstFailure:{error:unknown}|undefined;
  for(const entry of entries){const {scope:s,actor_id:actor}=entry;if(!same(s,s)||!validId(actor))continue;const k=key(s);if(locks.has(k)||live.has(k))continue;locks.add(k);
   try{const saved=await connected(c=>latest(c,s));if(saved?.event!=='CONSENT'||saved.consent.actor_id!==actor||!scenario(s,actor))continue;
    const consent=saved.consent,l:Live={consent,current:true,state:'STARTING',reason:null};if(!current(l))continue;
    const retained=await journalFor(consent,()=>false).readPort.read({scope:s,actor_id:actor});
    // Unknown in-flight records are deliberately NOT auto-replayed. A known
    // retained checkpoint and no pending claim are required before takeover.
    const recoveryAllowed=(r:RecoveryState|null):r is RecoveryState=>!!r&&r.checkpoint.state!=='STOPPED'&&!r.model_pending&&!r.work_pending&&
     (entry.manual_work_id!==undefined?!!retainedSettledManualRecoveryEffectV1(consent,r.checkpoint,entry.manual_work_id,clock()):
       !consent.manual_work_request_approval_ref||r.checkpoint.draft_result?.status!=='MANUAL_WORK_REQUESTS_RECHECKED'||(!r.checkpoint.draft_result.work_ids.length&&!r.checkpoint.draft_result.verified_modeled_effects?.length&&!r.checkpoint.draft_result.holds.some(h=>['MANUAL_REQUEST_PRIOR_OCCURRENCE_RECONCILIATION_REQUIRED','MANUAL_REQUEST_COMPLETION_REPORTED_EFFECT_UNVERIFIED','MANUAL_REQUEST_MODELED_EFFECT_VERIFIED_NOT_ACTUAL','MANUAL_REQUEST_INDEPENDENT_EFFECT_CONFLICT','MANUAL_REQUEST_DECLARED_EFFECT_CONFLICT','MANUAL_REQUEST_EXCEPTION_RECHECK_REQUIRED'].includes(h.reason))))&&
     // All other sowing and harvest activity still requires original state
     // reconciliation. The known completed N-only edge is checked again by
     // the original adapter after acquiring the new host epoch.
     (!(consent.generic_harvest_approval_ref||consent.generic_sowing_approval_ref)||!r.receipt&&!r.work_receipts?.length&&!r.harvest_observations?.length&&!r.season_completion_review?.completed_modeled_batches&&!r.season_completion_review?.prior_plan_or_consent_activity_unreconciled||!!recoverableCompletedSpringBandNReceiptV1(consent,r));
    if(!recoveryAllowed(retained))continue;
    const fieldWriteTurn=(consent.generic_harvest_approval_ref||consent.generic_capability_set_approval_ref)?createProductFieldWriteTurnV1():undefined;const epoch=epochFor(consent,fieldWriteTurn);if(!await epoch.claim())continue;
    // A previous host can commit a claim between the initial read and
    // lease expiry. Never launch with that stale pre-takeover snapshot.
    const currentRetained=await journalFor(consent,()=>false).readPort.read({scope:s,actor_id:actor});
    if(!current(l)||!recoveryAllowed(currentRetained))continue;
    const currentEntries=await config.recovery.list();
    if(!current(l)||!Array.isArray(currentEntries)||currentEntries.length>16||!currentEntries.some(e=>same(e.scope,s)&&e.actor_id===actor&&e.manual_work_id===entry.manual_work_id))continue;
    const manualEffect=entry.manual_work_id===undefined?null:retainedSettledManualRecoveryEffectV1(consent,currentRetained.checkpoint,entry.manual_work_id,clock());
    if(entry.manual_work_id!==undefined&&!manualEffect)continue;
    l.fieldWriteTurn=fieldWriteTurn;l.epoch=epoch;l.recovered=currentRetained;if(manualEffect)l.recoveredManualEffect=manualEffect;live.set(k,l);maintainEpoch(l);await launch(l);
   }catch(error){firstFailure??={error};}finally{locks.delete(k);}
  }
  // Preserve the existing route-level failure signal, without making one
  // unrelated field's invalid retained journal suppress every other field.
  if(firstFailure)throw firstFailure.error;
 }
 async function close(){closing=true;for(const l of live.values()){l.current=false;try{await l.epochMaintenance?.stop();await l.host?.stop();await finish(l,'TRIAL_HOST_CLOSED',true);}catch{}}}
 // Internal isolated bridge: the actual running manager's original read-only
 // reader supplies the reference lease. No extra approval, route, credential
 // or write authority is issued. A read while the separate dispatcher holds
 // the field lock must never renew the host epoch on a second connection.
 if(config.bindIsolatedManualAssignmentReader){
  if(process.env.NODE_ENV!=='test'||process.env.GEOX_RUNTIME_ENV!=='test')throw Error('ISOLATED_MANUAL_ASSIGNMENT_READER_DENIED');
  config.bindIsolatedManualAssignmentReader(async workId=>{
   if(!/^fop_measure_[0-9a-f]{64}$/.test(workId))return null;
   const matches:NonNullable<Awaited<ReturnType<NonNullable<ReturnType<typeof createManagerAutonomousNativeReaderV1>['readCurrentManualAssignment']>>>>[]=[];
   for(const l of live.values()){
    if(l.state!=='RUNNING'||!l.consent.reference_only||!l.consent.manual_work_request_approval_ref||!l.prepared?.reader.manualRequest||!await readConsentWithoutRenewal(l))continue;
    const original=l.prepared.reader;
    const r=createManagerAutonomousNativeReaderV1({...original,getCredential:async()=>await readConsentWithoutRenewal(l)?original.getCredential():null});
    const result=await r.readCurrentManualAssignment?.(workId);
    if(result&&await readConsentWithoutRenewal(l))matches.push(result);
   }
   return matches.length===1?matches[0]:null;
  });
 }
 return {read,start,revoke,close,recoverConfigured};
}
