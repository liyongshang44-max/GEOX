// Trusted TEST_ONLY composition between current native planning and the existing
// modeled irrigation executor. Device/Skill/connection admission is independent;
// a resource or scientific reference never grants authority. This file neither
// registers a device nor selects a production stage, nor writes actual facts.
import {createHash} from 'node:crypto';
import type {Pool} from 'pg';
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import {grossDepthFromNetV1} from '../domain/agronomy/irrigation-depth-conversion-v1.mjs';
import type {ProductTrialConsentV1 as Consent,ManagerAutonomousProductTrialCompositionV1 as Composition} from './manager_autonomous_product_trial_v1.js';
import type {createManagerAutonomousNativeReaderV1} from './manager_autonomous_native_reader_v1.js';
import type {AutonomousReferenceCheckpointV1 as Checkpoint} from './manager_autonomous_reference_loop_v1.js';
import {validGenericSowingEffectRefV1,type runAutonomousVirtualIrrigationV1,type AutonomousVirtualIrrigationReceiptV1 as Receipt} from './manager_autonomous_virtual_irrigation_v1.js';
import {validGenericCapabilitySetPolicyV1,validProductGenericSowingWorkLimitsV1} from '../domain/program/manager_autonomous_native_checkpoint_store_v1.js';
import {createManagerConnectedSimulatedResourcePlanningPortV1,type SimulatedResourceDiscoveryAdmissionV1} from './manager_simulated_device_resource_reader_v1.js';
import type {SimulatedDeviceConnectionGrantV1} from '../routes/manager_simulated_device_connection_v1.js';
type Prepared=Awaited<ReturnType<Composition['prepare']>>;
type Snapshot=Awaited<ReturnType<ReturnType<typeof createManagerAutonomousNativeReaderV1>['readSnapshot']>>;
type Grant=Parameters<typeof runAutonomousVirtualIrrigationV1>[2];
type Bound=Parameters<typeof runAutonomousVirtualIrrigationV1>[1];
type CycleProof={logical_time:string;source_event_ref:string;source_ref:string;state_record_ref:string;state_record_hash:string;forecast_record_ref:string;forecast_record_hash:string;previous_effect_receipt_id:string|null};
type SowingTransitionProof={sowing_receipt_id:string;sowing_effect_ref:string;sowing_effect_sha256:string;sowing_effect_retained_at_ms:number};
type SeasonSciencePin={program_fact_id:string;source_event_ref:string;source_science_sha256:string;cycle_proof:CycleProof;sowing_transition_proof:SowingTransitionProof;support_ref:string;support_sha256:string};
type GrantCheck={phase:'BEFORE_CLAIM'|'AFTER_CLAIM'}|{phase:'BEFORE_FINISH';modeled_start_ms:number;modeled_end_ms:number};
type CurrentSeasonResourceReader=ReturnType<typeof createManagerConnectedSimulatedResourcePlanningPortV1>['readSimulatedResources'];
type MaybePromise<T>=T|Promise<T>;
type FieldScope=Pick<Consent['scope'],'tenant_id'|'project_id'|'group_id'|'field_id'>;
type FacilityScope=FieldScope&{season_id:string;zone_id:string};
export type SingleFacilitySupportV1={semantics:'INDEPENDENT_SINGLE_FACILITY_EFFICIENCY_TEST_ONLY';fact_id:string;scope:FacilityScope;program_fact_id:string;approval_ref:string;facility_ref:string;device_binding_ref:string;device_binding_sha256:string;efficiency:number;issued_at:string;valid_until:string;test_only:true;production_hold:true;physical_execution:false;action_authority:false;scientific_qualification:'NOT_ESTABLISHED';content_sha256:string};
const fieldKeys=['tenant_id','project_id','group_id','field_id'] as const;
const keys=[...fieldKeys,'season_id','program_id'] as const;
const sha=(v:string)=>createHash('sha256').update(v).digest('hex');
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
const positive=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>0;
const hash=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const iso=(v:unknown):v is string=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(Date.parse(v)).toISOString()===v;
const nonnegative=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const ms=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const same=(a:Checkpoint['scope'],b:Checkpoint['scope'])=>keys.every(k=>id(a[k])&&a[k]===b[k]);
export type FieldSimulatedIrrigationPolicyV1={
 purpose:'FIELD_SIMULATED_IRRIGATION_TEST_ONLY';status:'ACTIVE';scope:FieldScope;actor_id:string;owner_ref:string;
 grant_ref:string;valid_until_ms:number;device_id:string;resource_ref:string;binding_ref:string;valve_id:string;
 facility_ref:string;max_area_m2:number;max_depth_mm:number;efficiency:number;
 water_price_currency:'EUR'|'CNY';water_price_per_m3:number;price_ref:string;
 test_only:true;production_hold:true;physical_execution:false;action_authority:false;
};
export type LocalSimulatedAssetConfigV1={
 pool:Pick<Pool,'query'>;consent:Consent;current:()=>boolean;serviceCurrent:()=>MaybePromise<boolean>;
 // These ports are from separate local owner/device/source admission; never
 // synthesized from START, a manager request, display or telemetry.
 readConnectionGrant:()=>MaybePromise<SimulatedDeviceConnectionGrantV1|null>;
 readResourceAdmission:()=>MaybePromise<{actor_id:string;admission:SimulatedResourceDiscoveryAdmissionV1}|null>;
 readPolicy:()=>MaybePromise<FieldSimulatedIrrigationPolicyV1|null>;
 // The exact independently verified, current single facility proof. A legacy
 // scenario without this port stays held, not promoted from comparison data.
 readCurrentSingleFacilitySupport?:()=>MaybePromise<SingleFacilitySupportV1|null>;
 // New opt-in two-hour source proof comes only from the independently
 // retained MCFT native pair. No proof is synthesized from a receipt.
 readCycleProof?:(source_event_ref:string)=>MaybePromise<CycleProof|null>;
 readSowingTransitionProof?:(source_event_ref:string)=>MaybePromise<SowingTransitionProof|null>;
 // Common generic capability sets require the exact original durable sow
 // placement/stock (and any required N/P) effect from the current source.
 // A read-only device directory does not confer this operation authority.
 readCurrentSowingEffectProof?:()=>MaybePromise<SowingTransitionProof|null>;
 // Exact current full-plan resource reader of the independently admitted
 // same season. Reservoir-only resource/flow still rechecked independently.
 readCurrentSeasonResources?:CurrentSeasonResourceReader;
 assertSeasonWorkEffectsCurrent?:()=>MaybePromise<boolean>;
 // Trusted normal host rechecks the exact original native science/program
 // pin captured by readSnapshot without re-running unrelated ADR reviews.
 assertCurrentSeasonSciencePin?:(pin:SeasonSciencePin)=>MaybePromise<boolean>;
 // Exact existing native reader; preview and current normalized observation
 // must refer to the current saved Program and the same event.
 readSnapshot:()=>Promise<Snapshot>;latestObservationRef:()=>MaybePromise<string|null>;
 // The independently admitted virtual world owns raw resource publication,
 // and replays durable model effects by receipt id. Not a real resource
 // controller. Both consumers must be idempotent across restart.
 refreshResourceState?:()=>Promise<void>;
 applyResourceEffect:(receipt:Receipt)=>Promise<boolean>;
 // Generic operations are complete only after both independent actual
 // retained modeled effects, not because a modeled receipt was calculated.
 confirmResourceEffect?:(receipt:Receipt)=>Promise<boolean>;
 confirmWaterEffect?:(receipt:Receipt)=>Promise<boolean>;
 applyWaterEffect:(receipt:Receipt)=>Promise<string|null>;
 subscribeRaw?:(notify:(ref:string)=>void)=>()=>void;
 onOutcome?:Prepared['ports']['onOutcome'];onError?:Prepared['ports']['onError'];clock?:()=>number;
};
export function prepareManagerLocalSimulatedAssetV1(cfg:LocalSimulatedAssetConfigV1){
 const c=structuredClone(cfg.consent),clock=cfg.clock??Date.now,{program_fact_id,...scope}=c.scope;
 const multi=c.multi_cycle_approval_ref!==undefined,season=c.season_work_approval_ref!==undefined,generic=c.generic_model_approval_ref!==undefined,common=generic&&c.generic_capability_set_approval_ref!==undefined;
 if(generic&&(multi||season||c.preseason_work_approval_ref!==undefined||c.n_top_work_approval_ref!==undefined||c.continuous_reference!==undefined||c.scenario_calendar||!common&&(c.work_limits?.length||c.harvest_observation_limit)||
  !id(c.generic_model_approval_ref)||c.generic_model_approval_ref===c.owner_ref||c.generic_model_approval_ref===c.approval_ref||
  !Array.isArray(c.generic_model_allowed_kinds)||c.generic_model_allowed_kinds.length!==1||c.generic_model_allowed_kinds[0]!=='IRRIGATION'||
  !nonnegative(c.generic_model_max_cost)||c.generic_model_max_cost>1e12||!['EUR','CNY'].includes(c.generic_model_currency??'')||
  !Number.isSafeInteger(c.max_model_operations)||c.max_model_operations!<1||c.max_model_operations!>32||
  typeof cfg.readCycleProof!=='function'||typeof cfg.confirmResourceEffect!=='function'||typeof cfg.confirmWaterEffect!=='function'))throw Error('LOCAL_SIMULATED_ASSET_GENERIC_SCOPE_INVALID');
 if(common&&(!validGenericCapabilitySetPolicyV1(c)||!validProductGenericSowingWorkLimitsV1(c.work_limits,c.generic_spring_band_n_approval_ref!==undefined,c.generic_joint_side_band_p_approval_ref!==undefined)||typeof cfg.readCurrentSowingEffectProof!=='function'||typeof cfg.readCurrentSeasonResources!=='function'))throw Error('LOCAL_SIMULATED_ASSET_COMMON_SCOPE_INVALID');
 if(season&&(multi||c.max_model_operations!==1||!id(c.season_work_approval_ref)||!id(c.preseason_work_approval_ref)||c.season_work_approval_ref===c.owner_ref||c.season_work_approval_ref===c.approval_ref||c.season_work_approval_ref===c.preseason_work_approval_ref||!c.scenario_calendar||typeof cfg.readSowingTransitionProof!=='function'||typeof cfg.readCycleProof!=='function'||typeof cfg.readCurrentSeasonResources!=='function'||typeof cfg.assertSeasonWorkEffectsCurrent!=='function'))throw Error('LOCAL_SIMULATED_ASSET_SEASON_SCOPE_INVALID');
 if(multi&&(c.max_model_operations!==2||!id(c.multi_cycle_approval_ref)||c.multi_cycle_approval_ref===c.owner_ref||c.multi_cycle_approval_ref===c.approval_ref||typeof cfg.readCycleProof!=='function'))throw Error('LOCAL_SIMULATED_ASSET_MULTI_CYCLE_SCOPE_INVALID');
 let closed=false;
 let issued:{checkpoint:Checkpoint;grant:Grant;bound:Bound;resourceSource:string;waterSource:string;policyPin:string;issuedAtMs:number}|null=null;
 const applied=new Map<string,string|null>();
 const inFlight=new Set<string>();
 const live=async()=>!closed&&cfg.current()&&ms(clock())&&clock()<c.valid_until_ms&&await cfg.serviceCurrent();
 if(process.env.NODE_ENV==='production'||c.test_only!==true||c.production_hold!==true||c.physical_execution!==false||c.reference_only===true||
    !keys.every(k=>id(scope[k]))||!id(program_fact_id)||![c.actor_id,c.owner_ref,c.approval_ref].every(id)||!ms(c.valid_until_ms)||
    !positive(c.max_model_water_m3)||!Number.isSafeInteger(c.max_model_operations??1)||(c.max_model_operations??1)<1)throw Error('LOCAL_SIMULATED_ASSET_CONSENT_INVALID');
 const readPolicy=async()=>{
  if(!await live())return null;
  const p=structuredClone(await cfg.readPolicy());
  if(!p||p.purpose!=='FIELD_SIMULATED_IRRIGATION_TEST_ONLY'||p.status!=='ACTIVE'||!fieldKeys.every(k=>p.scope[k]===scope[k])||
     p.actor_id!==c.actor_id||p.owner_ref!==c.owner_ref||p.test_only!==true||p.production_hold!==true||p.physical_execution!==false||p.action_authority!==false||
     ![p.device_id,p.grant_ref,p.resource_ref,p.binding_ref,p.valve_id,p.facility_ref,p.price_ref].every(id)||!ms(p.valid_until_ms)||p.valid_until_ms<=clock()||
     p.binding_ref!=='bind_'+sha(['device_bound_to_field_v1',scope.tenant_id,p.device_id,scope.field_id].join('|'))||
     !positive(p.max_area_m2)||!positive(p.max_depth_mm)||!positive(p.efficiency)||p.efficiency>1||
     !['EUR','CNY'].includes(p.water_price_currency)||generic&&p.water_price_currency!==c.generic_model_currency||!nonnegative(p.water_price_per_m3)||!await live())return null;
  return p;
 };
 const planning=createManagerConnectedSimulatedResourcePlanningPortV1({
  db:{query:async(sql,values)=>cfg.pool.query(sql,values)},scope,program_fact_id:program_fact_id,actor_id:c.actor_id,
  consent_valid_until_ms:c.valid_until_ms,grantCurrent:live,readConnectionGrant:cfg.readConnectionGrant,now_ms:clock,
  async readResourceAdmission(){
   const p=await readPolicy(),r=await cfg.readResourceAdmission();
   if(!p||!r||r.actor_id!==c.actor_id||!r.admission.roles.WATER_RESERVOIR||
      r.admission.roles.WATER_RESERVOIR.resource_ref!==p.resource_ref)return null;
   // This adapter enables only an independent single reservoir. Other
   // admitted connections may exist, but a duplicate resource role is not
   // resolved by selecting an arbitrary device or inventing a supply.
   const readIds=r.admission.readCurrentDeviceIds,initial=await readIds();
   if(!Array.isArray(initial)||initial.length!==1||initial[0]!==p.device_id)return null;
   return {actor_id:r.actor_id,admission:{...r.admission,valid_until_ms:Math.min(p.valid_until_ms,r.admission.valid_until_ms),
    async readCurrentDeviceIds(){const a=await readPolicy(),ids=await readIds();return a&&JSON.stringify(a)===JSON.stringify(p)&&ids?.length===1&&ids[0]===p.device_id?ids:null;}}};
  }
 });
 const isReference=(q:Checkpoint)=>same(scope,q.scope)&&q.program_fact_id===program_fact_id&&q.approval_ref===c.approval_ref&&
  q.test_only===true&&q.production_hold===true&&q.physical_execution===false&&q.action_authority===false&&
  q.state==='REVIEW_REQUIRED'&&q.reason==='IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED'&&q.candidate_ids.length===1&&q.candidate_ids[0]==='IRRIGATION_REVIEW'&&id(q.source_event_ref);
 async function select(q:Checkpoint,diagnostic?:(reason:string)=>void,recheckCompletedModel=false){
  const deny=(reason:string)=>{diagnostic?.(reason);return null;};
  if(!isReference(q)||!await live()||q.source_event_ref!==await cfg.latestObservationRef())return deny('SCOPED_CURRENT_SOURCE_MISSING');
  const p=await readPolicy();if(!p)return deny('CURRENT_RESERVOIR_POLICY_MISSING');
  const snap=await cfg.readSnapshot(),plan=snap.production_plan,preview=plan?.sources?.current_science_preview as any;
  if(!same(scope,snap.scope)||snap.program_fact_id!==program_fact_id||!['DRAFT','ACTIVE'].includes(snap.program_status)||
     snap.test_only!==true||snap.action_authority!==false||plan.program_fact_id!==program_fact_id||plan.season_id!==scope.season_id||
     preview?.status!=='CURRENT_REFERENCE_PREVIEW'||preview.test_only!==true||preview.production_eligible!==false||preview.action_authority!==false||
     preview.persisted!==false||!Array.isArray(preview.candidates)||preview.candidates.filter((x:any)=>x?.candidate_id==='IRRIGATION_REVIEW'&&x.action_authority===false).length!==1)return deny('EXACT_NATIVE_PREVIEW_NOT_CURRENT');
  const area=Number(plan.context.planned_area_ha)*10000;
  const single=preview.irrigation_single_facility_refill_bound;
  if((multi||season||generic)&&!single)return deny('SINGLE_FACILITY_BOUND_MISSING');
  let upper:number,daily:number,scientificBound:any=null;
  if(single!=null){
  // ADR owns the independent net→gross reference. The Asset adapter only
  // consumes the exact current single approved facility, never selects a
  // comparison option or derives the missing scientific dose itself.
  if(!single||typeof single!=='object'||single.semantics!=='SINGLE_FACILITY_MODEL_GROSS_REFILL_UPPER_BOUND_NOT_PRESCRIPTION'||
     single.program_fact_id!==program_fact_id||!single.scope||!fieldKeys.every(k=>single.scope[k]===scope[k])||single.scope.season_id!==scope.season_id||!id(single.scope.zone_id)||
     single.test_only!==true||single.production_hold!==true||single.physical_execution!==false||single.action_authority!==false||
     single.facility_ref!==p.facility_ref||single.device_binding_ref!==p.binding_ref||single.efficiency!==p.efficiency||!id(single.support_ref)||!hash(single.support_sha256)||!hash(single.device_binding_sha256)||
     !id(single.approval_ref)||!iso(single.window_start)||!iso(single.review_before)||!iso(single.valid_until)||Date.parse(single.review_before)<=clock()||Date.parse(single.valid_until)<=clock()||
     !positive(single.net_upper_bound_mm)||!positive(single.gross_upper_bound_mm)||!positive(single.gross_upper_bound_m3)||single.area_ha!==plan.context.planned_area_ha||
     !hash(preview.input_sha256)||q.plan_review?.program_fact_id!==program_fact_id||q.plan_review.source_science_sha256!==preview.input_sha256||!same(scope,q.plan_review.scope))return deny('SINGLE_FACILITY_BOUND_NOT_CURRENT');
  const support=await cfg.readCurrentSingleFacilitySupport?.();
  if(!support)return deny('SINGLE_FACILITY_SUPPORT_NOT_CURRENT');
  const {content_sha256,...supportBody}=support;
  if(support.semantics!=='INDEPENDENT_SINGLE_FACILITY_EFFICIENCY_TEST_ONLY'||support.scientific_qualification!=='NOT_ESTABLISHED'||
    support.program_fact_id!==program_fact_id||!fieldKeys.every(k=>support.scope[k]===scope[k])||support.scope.season_id!==scope.season_id||support.scope.zone_id!==single.scope.zone_id||
    support.test_only!==true||support.production_hold!==true||support.physical_execution!==false||support.action_authority!==false||!hash(content_sha256)||digest(supportBody)!==content_sha256||
    content_sha256!==single.support_sha256||support.fact_id!==single.support_ref||support.device_binding_ref!==single.device_binding_ref||support.device_binding_sha256!==single.device_binding_sha256||
    support.facility_ref!==p.facility_ref||support.approval_ref!==single.approval_ref||support.efficiency!==p.efficiency||support.approval_ref===p.grant_ref||support.approval_ref===c.owner_ref||
    !iso(support.issued_at)||!iso(support.valid_until)||Date.parse(support.issued_at)>clock()||Date.parse(support.valid_until)<Date.parse(single.valid_until))return null;
  upper=single.gross_upper_bound_mm;daily=single.plan_daily_limit_mm;
  if(!positive(plan.context.planned_area_ha)||!positive(area)||area>p.max_area_m2||!positive(upper)||!positive(daily)||
    grossDepthFromNetV1(single.net_upper_bound_mm,p.efficiency)!==upper||single.gross_upper_bound_m3!==Number((upper*single.area_ha*10).toFixed(6)))return null;
  const {plan_daily_limit_mm:_,...pureBound}=single;scientificBound=pureBound;
  } else {
   const comparison=preview.irrigation_method_comparison,options=Array.isArray(comparison?.options)?comparison.options.filter((x:any)=>x.facility_ref===p.facility_ref&&x.efficiency===p.efficiency):[];
   upper=options[0]?.gross_upper_bound_mm;daily=comparison?.plan_daily_limit_mm;
   if(options.length!==1)return null;
  }
  if(!positive(plan.context.planned_area_ha)||!positive(area)||area>p.max_area_m2||!positive(upper)||!positive(daily))return null;
  const r=await planning.readSimulatedResources({scope,program_fact_id,candidate_ids:['IRRIGATION_REVIEW']});
  const water=r?.rows.filter(x=>x.candidate_id==='IRRIGATION_REVIEW'&&x.quantity_unit==='M3_GROSS'&&x.resource_ref===p.resource_ref);
  if(!r||water?.length!==1||!positive(water[0].available_quantity)||!positive(water[0].simulated_flow_m3_h))return deny('INDEPENDENT_RESERVOIR_RESOURCE_NOT_CURRENT');
  let resourceSource=r.source_ref,available=water[0].available_quantity,resourceUntil=r.valid_until_ms;
  if(season||common){
   const review=q.plan_review;
   if(!review||review.lines.length===0)return null;
   const full=await cfg.readCurrentSeasonResources!({scope,program_fact_id,candidate_ids:review.lines.map(x=>x.candidate_id)});
   const row=full?.rows.filter(x=>x.candidate_id==='IRRIGATION_REVIEW'&&x.quantity_unit==='M3_GROSS'&&x.resource_ref===p.resource_ref);
   const waterAgain=await planning.readSimulatedResources({scope,program_fact_id,candidate_ids:['IRRIGATION_REVIEW']});
   if(!full||!same(scope,full.scope)||full.program_fact_id!==program_fact_id||full.evidence_class!=='TEST_ONLY'||full.source_lane!=='SIMULATED_DEV_ONLY'||full.physical_execution!==false||full.action_authority!==false||full.actual_quantity!==null||
    !waterAgain||waterAgain.source_ref!==r.source_ref||row?.length!==1||!positive(row[0].available_quantity)||row[0].simulated_flow_m3_h!==water[0].simulated_flow_m3_h)return deny('COMBINED_RESOURCE_NOT_CURRENT');
   const fullWindow=row[0].windows.find(w=>w.start_ms<=clock()&&w.end_ms>clock());
   if(!fullWindow)return null;
   resourceSource=full.source_ref;available=Math.min(available,row[0].available_quantity);resourceUntil=Math.min(resourceUntil,full.valid_until_ms,waterAgain.valid_until_ms,fullWindow.end_ms);
  }
  if(scientificBound&&(q.plan_review?.resource_source_ref!==resourceSource||q.plan_review.resource_status!=='SIMULATED_RESOURCE_REFERENCE_CURRENT'||
     q.plan_review.lines.find(x=>x.candidate_id==='IRRIGATION_REVIEW')?.resource_ref!==p.resource_ref))return deny('PLAN_RESOURCE_PIN_CHANGED');
  const now=clock(),window=water[0].windows.find(x=>x.start_ms<=now&&x.end_ms>now);
  if(!window)return null;
  const expiry=Math.min(c.valid_until_ms,p.valid_until_ms,resourceUntil,window.end_ms,...(scientificBound?[Date.parse(single.valid_until),Date.parse(single.review_before)]:[]));
  // Contiguous currently deliverable capacity only; selection remains an
  // upper bound clamped by the existing FOP/journal authorization. The
  // independent facility evidence explicitly does not confer prescription.
  // For the independently bounded single-facility lane, retain half the
  // current evidence/operating horizon for repeated native authority,
  // source and journal checks before modeled completion. Do not fill a
  // short validity window to its nominal capacity: those async checks can
  // outlast a nominal 1-second margin. This is a conservative time ceiling,
  // not an extension of any grant, prescription or minimum work quantity.
  const remaining=expiry-now;
  const modelTime=Math.max(0,Math.min(remaining-1000,scientificBound?Math.floor(remaining/2):remaining));
  const deliverable=Math.min(available,water[0].simulated_flow_m3_h*modelTime/3600000);
  // For final combined-model verification only, use the unchanged
  // scientific/policy upper bounds rather than a *second* prospective
  // delivery quantity. The issued grant, raw-source hash and completion
  // proof are independently checked below; this path never issues work.
  let depth=Math.min(p.max_depth_mm,upper,daily,recheckCompletedModel?Infinity:deliverable*1000/area,c.max_model_water_m3*1000/area);
  if(!positive(depth)||!await live()||q.source_event_ref!==await cfg.latestObservationRef()||JSON.stringify(await readPolicy())!==JSON.stringify(p))return deny('MODELED_LIMIT_OR_POLICY_CHANGED');
  const cycle=(multi||season||generic)?await cfg.readCycleProof?.(q.source_event_ref!):null;
  if((multi||season||generic)&&(!cycle||cycle.source_event_ref!==q.source_event_ref||!iso(cycle.logical_time)||Date.parse(cycle.logical_time)>clock()||generic&&(Date.parse(cycle.logical_time)<c.created_at_ms||Date.parse(cycle.logical_time)%3600000!==0)||!id(cycle.source_ref)||!id(cycle.state_record_ref)||!id(cycle.forecast_record_ref)||
    !/^(sha256:)?[a-f0-9]{64}$/.test(cycle.state_record_hash)||!/^(sha256:)?[a-f0-9]{64}$/.test(cycle.forecast_record_hash)||
    !(cycle.previous_effect_receipt_id===null||id(cycle.previous_effect_receipt_id))||q.source_event_ref!==await cfg.latestObservationRef()||!await live()))return deny('CLOSED_HOUR_PROOF_NOT_CURRENT');
  const sow=season?await cfg.readSowingTransitionProof?.(q.source_event_ref!):null,settledSowing=common?await cfg.readCurrentSowingEffectProof!():null;
  if(common&&(!settledSowing||!validGenericSowingEffectRefV1(settledSowing,cycle??undefined)||settledSowing.sowing_effect_retained_at_ms<c.created_at_ms||!await live()||q.source_event_ref!==await cfg.latestObservationRef()))return deny('GENERIC_SOWING_EFFECT_REF_NOT_CURRENT');
  if(season&&(!cycle||cycle.previous_effect_receipt_id!==null||!sow||!id(sow.sowing_receipt_id)||!id(sow.sowing_effect_ref)||!/^(sha256:)?[a-f0-9]{64}$/.test(sow.sowing_effect_sha256)||
    !ms(sow.sowing_effect_retained_at_ms)||sow.sowing_effect_retained_at_ms<c.created_at_ms||sow.sowing_effect_retained_at_ms>=Date.parse(cycle.logical_time)||
    q.source_event_ref!==await cfg.latestObservationRef()||!await live()))return deny('SOWING_TRANSITION_PROOF_NOT_CURRENT');
  // D27 combined season has several mandatory asynchronous source, prior
  // effect and original journal checks before and after claiming. Use at
  // most a quarter of the remaining real validity AFTER the final source
  // reads. Never increase time or quantity, and recheck actual completion
  // on every grant currentness call below.
  if(season||generic){
   if(season&&cfg.assertCurrentSeasonSciencePin&&(!cycle||!sow||!await cfg.assertCurrentSeasonSciencePin({program_fact_id,source_event_ref:q.source_event_ref!,source_science_sha256:preview.input_sha256,cycle_proof:cycle,sowing_transition_proof:sow,support_ref:single.support_ref,support_sha256:single.support_sha256})))return deny('EXACT_NATIVE_PREVIEW_PIN_NOT_CURRENT');
   if(season&&!await cfg.assertSeasonWorkEffectsCurrent!()||!await live()||q.source_event_ref!==await cfg.latestObservationRef())return deny('DURABLE_PRESEASON_EFFECT_NOT_CURRENT');
   if(JSON.stringify(await readPolicy())!==JSON.stringify(p)||!await live())return deny('CURRENT_RESERVOIR_POLICY_CHANGED');
   const left=expiry-clock(),ceiling=Math.max(0,Math.min(left-1000,Math.floor(left/4)));
   if(!recheckCompletedModel)depth=Math.min(depth,water[0].simulated_flow_m3_h*ceiling*1000/(3600000*area));
   else if(left<=0)return deny('MODELED_COMPLETION_WINDOW_EXHAUSTED');
   if(!positive(depth))return deny('MODELED_COMPLETION_WINDOW_EXHAUSTED');
  }
  const bound:Bound={...(generic?{generic_model_approval_ref:c.generic_model_approval_ref}:{}),program_fact_id,candidate_id:'IRRIGATION_REVIEW',action_authority:false as const,test_only:true as const,
   gross_upper_bound_mm:upper,plan_daily_limit_mm:daily,facility_ref:p.facility_ref,...(scientificBound?{single_facility_refill_bound:structuredClone(scientificBound),
   source_event_ref:q.source_event_ref!,source_science_sha256:preview.input_sha256,resource_source_ref:resourceSource}:{}),...(cycle?{cycle_proof:structuredClone(cycle)}:{}),...(sow?{sowing_transition_proof:structuredClone(sow)}:{}),...(settledSowing?{generic_sowing_effect_proof:structuredClone(settledSowing)}:{})};
  const grant:Grant={scope,approval_ref:c.approval_ref,grant_ref:p.grant_ref,valid_until_ms:expiry,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',
   production_hold:true,physical_execution:false,allowed_gross_depth_mm:depth,area_m2:area,flow_lpm:water[0].simulated_flow_m3_h*1000/60,efficiency:p.efficiency,
   available_water_m3:available,water_price_currency:p.water_price_currency,water_price_per_m3:p.water_price_per_m3,price_ref:p.price_ref,
   resource_ref:p.resource_ref,binding_ref:p.binding_ref,device_id:p.device_id,valve_id:p.valve_id};
  return {checkpoint:structuredClone(q),grant,bound,resourceSource,waterSource:r.source_ref,policyPin:JSON.stringify(p),issuedAtMs:clock()};
 }
 const resolveVirtualInputs:Prepared['ports']['resolveVirtualInputs']=async q=>{
  issued=await select(q);
  return issued?{bound:structuredClone(issued.bound),grant:structuredClone(issued.grant)}:null;
 };
 // The existing host may lower the quantity for cumulative/day limits.
 // No other field of the issued grant may change. Re-read current native
 // preview, exact independent resource/connection and same source event.
 // The combined normal season has a trusted native science pin from the
 // exact snapshot already evaluated during selection. Revalidate *that*
 // immutable proof and actual independent resource/source state, without
 // recomputing unrelated N_TOP/harvest previews on every journal check.
 async function revalidateIssuedSeason(i:NonNullable<typeof issued>,g:Grant,check:GrantCheck|undefined,hold:(r:string)=>false){
  const q=i.checkpoint,b=i.bound,single=b.single_facility_refill_bound,cycle=b.cycle_proof,sow=b.sowing_transition_proof;
  if(!single||!cycle||!sow||!b.source_event_ref||!b.source_science_sha256||!q.plan_review||!await live()||q.source_event_ref!==await cfg.latestObservationRef())return hold('SCOPED_CURRENT_SOURCE_MISSING');
  const actualCycle=await cfg.readCycleProof!(q.source_event_ref!),actualSow=await cfg.readSowingTransitionProof!(q.source_event_ref!);
  if(!actualCycle||digest(actualCycle)!==digest(cycle)||!actualSow||digest(actualSow)!==digest(sow))return hold('SOURCE_OR_SCIENCE_PROOF_CHANGED');
  const support=await cfg.readCurrentSingleFacilitySupport?.();
  if(!support)return hold('SINGLE_FACILITY_SUPPORT_NOT_CURRENT');
  const {content_sha256,...body}=support;
  if(digest(body)!==content_sha256||content_sha256!==single.support_sha256||support.fact_id!==single.support_ref||support.device_binding_ref!==g.binding_ref||
     support.device_binding_sha256!==single.device_binding_sha256||support.facility_ref!==b.facility_ref||support.efficiency!==g.efficiency||support.program_fact_id!==program_fact_id||
     !fieldKeys.every(k=>support.scope[k]===scope[k])||support.scope.season_id!==scope.season_id||support.scope.zone_id!==single.scope.zone_id||
     support.test_only!==true||support.production_hold!==true||support.physical_execution!==false||support.action_authority!==false||
     !iso(support.valid_until)||Date.parse(support.valid_until)<Date.parse(single.valid_until)||support.semantics!=='INDEPENDENT_SINGLE_FACILITY_EFFICIENCY_TEST_ONLY'||support.scientific_qualification!=='NOT_ESTABLISHED'||support.approval_ref!==single.approval_ref)return hold('SINGLE_FACILITY_SUPPORT_NOT_CURRENT');
  const resource=await cfg.readCurrentSeasonResources!({scope,program_fact_id,candidate_ids:q.plan_review.lines.map(x=>x.candidate_id)});
  const row=resource?.rows.filter(x=>x.candidate_id==='IRRIGATION_REVIEW'&&x.resource_ref===g.resource_ref&&x.quantity_unit==='M3_GROSS');
  if(!resource||!same(scope,resource.scope)||resource.program_fact_id!==program_fact_id||resource.source_ref!==i.resourceSource||resource.evidence_class!=='TEST_ONLY'||resource.source_lane!=='SIMULATED_DEV_ONLY'||resource.actual_quantity!==null||
    resource.physical_execution!==false||resource.action_authority!==false||!ms(resource.observed_at_ms)||resource.observed_at_ms>clock()||!ms(resource.valid_until_ms)||resource.valid_until_ms<=clock()||row?.length!==1||!nonnegative(row[0].available_quantity)||!positive(row[0].simulated_flow_m3_h)||row[0].simulated_flow_m3_h*1000/60!==g.flow_lpm)return hold('RESOURCE_SOURCE_CHANGED');
  const window=row[0].windows.find(w=>w.start_ms<=clock()&&w.end_ms>clock());if(!window)return hold('MODELED_COMPLETION_WINDOW_EXHAUSTED');
  let available=row[0].available_quantity,resourceUntil=Math.min(resource.valid_until_ms,window.end_ms);
  // If the original exact full-plan digest was identical to the independently
  // read water-only digest, this one same-pinned current D19 snapshot is
  // evidence for both. Otherwise re-read the independent reservoir once.
  if(i.resourceSource!==i.waterSource){
   const water=await planning.readSimulatedResources({scope,program_fact_id,candidate_ids:['IRRIGATION_REVIEW']});
   const r=water?.rows.filter(x=>x.candidate_id==='IRRIGATION_REVIEW'&&x.resource_ref===g.resource_ref&&x.quantity_unit==='M3_GROSS');
   if(!water||water.source_ref!==i.waterSource||r?.length!==1||!nonnegative(r[0].available_quantity)||!positive(r[0].simulated_flow_m3_h)||r[0].simulated_flow_m3_h*1000/60!==g.flow_lpm)return hold('INDEPENDENT_RESERVOIR_RESOURCE_NOT_CURRENT');
   const w=r[0].windows.find(x=>x.start_ms<=clock()&&x.end_ms>clock());if(!w)return hold('MODELED_COMPLETION_WINDOW_EXHAUSTED');
   available=Math.min(available,r[0].available_quantity);resourceUntil=Math.min(resourceUntil,water.valid_until_ms,w.end_ms);
  }
  if(!await cfg.assertCurrentSeasonSciencePin!({program_fact_id,source_event_ref:b.source_event_ref,source_science_sha256:b.source_science_sha256,cycle_proof:cycle,sowing_transition_proof:sow,support_ref:single.support_ref,support_sha256:single.support_sha256}))return hold('EXACT_NATIVE_PREVIEW_PIN_NOT_CURRENT');
  if(!await cfg.assertSeasonWorkEffectsCurrent!())return hold('DURABLE_PRESEASON_EFFECT_NOT_CURRENT');
  const policy=await readPolicy();if(!policy||JSON.stringify(policy)!==i.policyPin)return hold('POLICY_PIN_CHANGED');
  if(!await live()||q.source_event_ref!==await cfg.latestObservationRef())return hold('OWNER_OR_SERVICE_NO_LONGER_CURRENT');
  const now=clock(),deadline=Math.min(g.valid_until_ms,resourceUntil,policy.valid_until_ms,Date.parse(single.valid_until),Date.parse(single.review_before),Date.parse(support.valid_until));
  const need=g.allowed_gross_depth_mm*g.area_m2/1000,duration=Math.ceil(g.allowed_gross_depth_mm*g.area_m2/g.flow_lpm*60*1000);
  if(!positive(need)||!ms(duration)||!positive(duration)||need>i.grant.available_water_m3||g.allowed_gross_depth_mm>b.gross_upper_bound_mm||g.allowed_gross_depth_mm>b.plan_daily_limit_mm)return hold('MODELED_CAPACITY_CHANGED');
  if(now>=deadline)return hold('MODELED_COMPLETION_WINDOW_EXHAUSTED');
  const final=check?.phase==='BEFORE_FINISH';
  if(final){
   // Pure model already evaluated under its actual start/end and pinned raw
   // source. Do not demand a second hypothetical full duration/quantity
   // starting now; still require unexpired actual grant, exact same source
   // and actual original modeled completion inside BOTH current deadlines.
   if(Object.keys(check).length!==3||!ms(check.modeled_start_ms)||!ms(check.modeled_end_ms)||check.modeled_start_ms<i.issuedAtMs||check.modeled_start_ms>now||
    check.modeled_end_ms!==check.modeled_start_ms+duration||check.modeled_end_ms>deadline)return hold('EXACT_MODELED_COMPLETION_PROOF_INVALID');
  }else{
   if(check&&(Object.keys(check).length!==1||!['BEFORE_CLAIM','AFTER_CLAIM'].includes(check.phase)))return hold('EXACT_MODELED_COMPLETION_PROOF_INVALID');
   if(need>available)return hold('MODELED_CAPACITY_CHANGED');
   if(now+duration>deadline)return hold('MODELED_COMPLETION_WINDOW_EXHAUSTED');
  }
  if(!await live())return hold('OWNER_OR_SERVICE_NO_LONGER_CURRENT');
  if(clock()>=deadline||(!final&&clock()+duration>deadline))return hold('MODELED_COMPLETION_WINDOW_EXHAUSTED');
  return true;
 }
 const grantCurrent=async(g:Grant,check?:GrantCheck)=>{
  const hold=(reason:string)=>{if(season||generic)console.log(generic?'LOCAL_GENERIC_ASSET_GRANT_HOLD':'LOCAL_SEASON_ASSET_GRANT_HOLD',reason);return false as const;};
  const i=issued;if(!i||!positive(g.allowed_gross_depth_mm)||g.allowed_gross_depth_mm>i.grant.allowed_gross_depth_mm||g.modeled_window_duration_ms!==undefined||
    JSON.stringify({...g,allowed_gross_depth_mm:i.grant.allowed_gross_depth_mm})!==JSON.stringify(i.grant)||clock()>=g.valid_until_ms)return hold('GRANT_PIN_OR_EXPIRY_CHANGED');
  if(season&&cfg.assertCurrentSeasonSciencePin)return revalidateIssuedSeason(i,g,check,hold);
  // Full original native current selection is the normal fallback. The
  // final combined-model context verifies the already calculated virtual
  // operation; it cannot select a new quantity or bypass current science.
  const final=check?.phase==='BEFORE_FINISH';
  if(final&&!season&&!generic)return hold('EXACT_MODELED_COMPLETION_PROOF_INVALID');
  if(check&&!final&&(Object.keys(check).length!==1||!['BEFORE_CLAIM','AFTER_CLAIM'].includes(check.phase)))return hold('EXACT_MODELED_COMPLETION_PROOF_INVALID');
  let detail='CURRENT_EVIDENCE_UNAVAILABLE';const next=await select(i.checkpoint,reason=>{detail=reason;},final);
  if(!next)return hold(detail);
  if(next.resourceSource!==i.resourceSource||next.waterSource!==i.waterSource)return hold('RESOURCE_SOURCE_CHANGED');
  if(next.policyPin!==i.policyPin)return hold('POLICY_PIN_CHANGED');
  if(digest(next.bound)!==digest(i.bound))return hold('SOURCE_OR_SCIENCE_PROOF_CHANGED');
  if(g.allowed_gross_depth_mm>next.bound.gross_upper_bound_mm||g.allowed_gross_depth_mm>next.bound.plan_daily_limit_mm||g.area_m2!==next.grant.area_m2||g.flow_lpm!==next.grant.flow_lpm||
    g.allowed_gross_depth_mm*g.area_m2/1000>i.grant.available_water_m3||
    !final&&g.allowed_gross_depth_mm*g.area_m2/1000>next.grant.available_water_m3)return hold('MODELED_CAPACITY_CHANGED');
  const duration=Math.ceil(g.allowed_gross_depth_mm*g.area_m2/g.flow_lpm*60*1000),deadline=Math.min(g.valid_until_ms,next.grant.valid_until_ms),now=clock();
  if(!ms(duration)||!positive(duration)||now>=deadline)return hold('MODELED_COMPLETION_WINDOW_EXHAUSTED');
  if(final){
   if(Object.keys(check).length!==3||!ms(check.modeled_start_ms)||!ms(check.modeled_end_ms)||check.modeled_start_ms<i.issuedAtMs||check.modeled_start_ms>now||
      check.modeled_end_ms!==check.modeled_start_ms+duration||check.modeled_end_ms>deadline)return hold('EXACT_MODELED_COMPLETION_PROOF_INVALID');
  }else if(now+duration>deadline)return hold('MODELED_COMPLETION_WINDOW_EXHAUSTED');
  if(!await live())return hold('OWNER_OR_SERVICE_NO_LONGER_CURRENT');
  if(clock()>=deadline||(!final&&clock()+duration>deadline))return hold('MODELED_COMPLETION_WINDOW_EXHAUSTED');
  return true;
 };
 const refreshResourceState=async()=>{if(await readPolicy()&&await live())await cfg.refreshResourceState?.();};
 const applyModeledReceipt=async(r:Receipt)=>{
  // Existing product journal has already persisted the modeled result.
  // The downstream effects are independent environment-only ports. If the
  // first effect became uncertain, do not consume again; retry requires
  // their durable keyed reconciliation (not a second modeled work).
  const i=issued,p=await readPolicy();
  if(season&&!await cfg.assertSeasonWorkEffectsCurrent!())return null;
  if(common&&(!i?.bound.generic_sowing_effect_proof||digest(await cfg.readCurrentSowingEffectProof!())!==digest(i.bound.generic_sowing_effect_proof)))return null;
  if(!i||!p||!await live()||i.policyPin!==JSON.stringify(p)||!id(r.receipt_id)||!same(scope,r.scope)||r.program_fact_id!==program_fact_id||
     r.receipt_id!=='sim-'+sha(JSON.stringify([keys.map(k=>scope[k]),c.approval_ref,p.grant_ref,program_fact_id,i.checkpoint.source_event_ref]))||
     r.approval_ref!==c.approval_ref||r.grant_ref!==p.grant_ref||r.resource_ref!==p.resource_ref||r.source_event_ref!==i.checkpoint.source_event_ref||
     r.test_only!==true||r.production_hold!==true||r.physical_execution!==false||r.formal_eligible!==false||r.native_receipt!==false||r.actual_consumption!==false||
     ((multi||season||generic)&&(!r.cycle_proof||!i.bound.cycle_proof||digest(r.cycle_proof)!==digest(i.bound.cycle_proof)))||
     (generic&&(r.generic_model_approval_ref!==c.generic_model_approval_ref||r.sowing_transition_proof!==undefined||r.cost.currency!==c.generic_model_currency||!nonnegative(r.cost.modeled_total)||r.cost.modeled_total>c.generic_model_max_cost!))||
     (common?(!r.generic_sowing_effect_proof||!i.bound.generic_sowing_effect_proof||digest(r.generic_sowing_effect_proof)!==digest(i.bound.generic_sowing_effect_proof)):r.generic_sowing_effect_proof!==undefined)||
     (season&&(!r.sowing_transition_proof||!i.bound.sowing_transition_proof||digest(r.sowing_transition_proof)!==digest(i.bound.sowing_transition_proof)))||
     r.cost.actual_cost!==null||!positive(r.cost.modeled_water_m3)||r.cost.modeled_water_m3>i.grant.available_water_m3||
     r.simulation.status!=='SIMULATED_MODEL_RESULT_TEST_ONLY'||r.simulation.actual_metered_volume_l!==null||r.simulation.physical_execution!==false||r.simulation.production!==false||
     r.simulation.virtual_coverage.ref!==p.resource_ref||r.simulation.virtual_coverage.area_m2!==i.grant.area_m2||r.simulation.declared_test_binding.ref!==p.binding_ref||
     r.simulation.declared_test_binding.device_id!==p.device_id||r.simulation.declared_test_binding.valve_id!==p.valve_id||r.simulation.declared_test_binding.flow_lpm!==i.grant.flow_lpm||
     r.simulation.application_efficiency!==p.efficiency||r.simulation.effective_target_l===null||Math.abs(r.simulation.effective_target_l-r.cost.modeled_water_m3*1000*p.efficiency)>1e-7||
     r.simulation.virtual_execution_time.end_ts>i.grant.valid_until_ms||!positive(r.simulation.approved_depth_mm)||r.simulation.approved_depth_mm>i.grant.allowed_gross_depth_mm||
     Math.abs(r.cost.modeled_water_m3-r.simulation.approved_depth_mm*i.grant.area_m2/1000)>1e-7||
     Math.abs(r.remaining_virtual_water_m3-(i.grant.available_water_m3-r.cost.modeled_water_m3))>1e-7||
     Math.abs(r.cost.modeled_water_m3-r.simulation.simulated_calculated_volume_l/1000)>1e-7||
     r.cost.currency!==p.water_price_currency||r.cost.unit_price_per_m3!==p.water_price_per_m3||r.cost.price_ref!==p.price_ref)return null;
  if(applied.has(r.receipt_id))return applied.get(r.receipt_id)??null;
  if(inFlight.has(r.receipt_id))return null;
  inFlight.add(r.receipt_id);
  try{
   if(!await cfg.applyResourceEffect(structuredClone(r))||!await live()||JSON.stringify(await readPolicy())!==JSON.stringify(p))return null;
   const ref=await cfg.applyWaterEffect(structuredClone(r));
   if(ref!==null&&!id(ref))throw Error('LOCAL_SIMULATED_ASSET_EFFECT_REF_INVALID');
   if(ref!==null&&await live())applied.set(r.receipt_id,ref);
   return await live()?ref:null;
  }finally{inFlight.delete(r.receipt_id);}
 };
 // This independent readback is valid even after a later no-action hour;
 // it does not depend on the in-memory issued grant or create another claim.
 const confirmModeledReceiptEffect=async(r:Receipt)=>{
  if(!generic||!await live()||!id(r?.receipt_id)||!r.scope||!r.cost||!r.simulation||!same(scope,r.scope)||r.program_fact_id!==program_fact_id||r.approval_ref!==c.approval_ref||
    r.generic_model_approval_ref!==c.generic_model_approval_ref||r.test_only!==true||r.production_hold!==true||r.physical_execution!==false||r.native_receipt!==false||
    r.formal_eligible!==false||r.actual_consumption!==false||r.cost?.actual_cost!==null||r.cost.currency!==c.generic_model_currency||!positive(r.cost.modeled_water_m3)||
    !nonnegative(r.cost.modeled_total)||r.cost.modeled_total>c.generic_model_max_cost!||!r.cycle_proof||r.cycle_proof.source_event_ref!==r.source_event_ref)return false;
  if(common?(!validGenericSowingEffectRefV1(r.generic_sowing_effect_proof,r.cycle_proof)||digest(await cfg.readCurrentSowingEffectProof!())!==digest(r.generic_sowing_effect_proof)):r.generic_sowing_effect_proof!==undefined)return false;
  const policy=await readPolicy();if(!policy||r.grant_ref!==policy.grant_ref||r.resource_ref!==policy.resource_ref||
   r.simulation?.declared_test_binding?.ref!==policy.binding_ref||r.simulation.declared_test_binding.device_id!==policy.device_id||
   r.simulation.declared_test_binding.valve_id!==policy.valve_id||r.cost.unit_price_per_m3!==policy.water_price_per_m3||r.cost.price_ref!==policy.price_ref)return false;
  try{return await cfg.confirmResourceEffect!(r)&&await cfg.confirmWaterEffect!(r)&&await live()&&JSON.stringify(await readPolicy())===JSON.stringify(policy);}catch{return false;}
 };
 const ports:Prepared['ports']={clock,virtual:{clock,grantCurrent},resolveVirtualInputs,applyModeledReceipt,...(generic?{confirmModeledReceiptEffect}:{}),
  subscribe(fn){return cfg.subscribeRaw?.(fn)??(()=>{});},onOutcome:cfg.onOutcome??(()=>{}),onError:cfg.onError??(()=>{})};
 return {planning,ports,refreshResourceState,close(){closed=true;issued=null;}};
}
