// Derive a bounded ADR reference context from the existing exact I1 read and
// its independently retained source. Not a source/acquisition grant, new
// forecast, observed field maturity, or irrigation scheduling authority.
import {createHash} from 'node:crypto';
import {semanticHashV1} from '../../../apps/server/src/domain/twin_runtime/canonical_identity_v1.ts';
import {validateCustomerScalarRuntimeConfigV1} from '../../../apps/server/src/domain/twin_runtime/customer_scalar_runtime_config_v1.ts';
import {FAO56_2025_STANDARD_REFERENCE_PINS_V1,matchFAO56Rev1StandardReferenceV1} from '../../../apps/server/src/domain/agronomy/maize-irrigation-reference-v1.mjs';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {resolveManagerObservedModelMaizeStageKcV1} from '../../../apps/server/src/domain/decision/manager_observed_model_maize_stage_kc_v1.ts';
import {resolveManagerIrrigationStageKcV1} from '../../../apps/server/src/domain/decision/manager_raw_irrigation_composition_v1.ts';
import {readCustomerScalarStateV1} from '../../../apps/server/src/domain/soil_water/customer_scalar_assimilation_v1.ts';
import {parseFixedDecimalV1,formatFixedDecimalV1} from '../../../apps/server/src/domain/soil_water/fixed_point_water_decimal_v1.ts';

const keys=['tenant_id','project_id','group_id','field_id','season_id','zone_id'];
const full=[...keys,'program_id','program_fact_id'];
const hour=3600000,day=24*hour;
const text=x=>typeof x==='string'&&x.length>0&&x.trim()===x;
const hash=x=>typeof x==='string'&&/^sha256:[a-f0-9]{64}$/.test(x);
const instant=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const same=(a,b,ks=keys)=>ks.every(k=>text(a?.[k])&&a[k]===b?.[k]);
const ref=(r,h)=>({ref:r,hash:h});
const number=x=>Number(formatFixedDecimalV1(x,6));
const decimal=x=>{if(typeof x!=='string'||!/^(0|[1-9][0-9]*)\.[0-9]{6}$/.test(x))throw Error('INVALID_DECIMAL');return parseFixedDecimalV1(x,6);};
const held=reason=>({status:'HOLD',reason,context:null,context_bytes:null,context_sha256:null,test_only:true,production_hold:true,physical_execution:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED'});

// source: exact existing independent closed-hour fact {fact_id,body}, read
// by an authorized source reader (not taken from arbitrary manager JSON).
// pair: return of readCustomerNativeRuntimeSnapshotV1(..., exact).
// scientific_admission: separately admitted exact source + pair + config +
// stage, Kc, hydraulic and ET0 semantics. The independent trusted caller
// verifies custody, active scope, revocation and authority in the callback;
// passing a hash or I1 native publication privilege does not grant this right.
// No generated admission or inferred stage when the source says TEST_STAGE.
export function composeManagerI1AdmittedIrrigationContextV1({program,pair,source,scientific_admission:a,cropWaterUse,decision_cutoff:cutoff,assertScientificAdmission,assertDirectObservedEvidenceCurrent,assertDirectStandardReferenceCurrent}={}){
 try{
  const p=program?.payload,s=source?.body;
  if(program?.source!=='manager/field-program/v1'||p?.status!=='DRAFT'||p?.crop_code!=='CORN'||p.targets?.yield_target_basis?.product_type!=='GRAIN_MAIZE'||
   !instant(program.occurred_at)||!instant(cutoff)||program.occurred_at>cutoff||!text(program.fact_id))return held('I1_IRRIGATION_PROGRAM_NOT_APPLICABLE');
  if(!s||!text(source.fact_id)||!hash(s.content_sha256))return held('I1_IRRIGATION_RETAINED_SOURCE_REQUIRED');
  const {content_sha256,...body}=s,H=body.logical_time;
  const scope=Object.fromEntries(keys.map(k=>[k,body.scope?.[k]]));
  const identity={...p,program_fact_id:program.fact_id,zone_id:scope.zone_id};
  if(semanticHashV1(body)!==content_sha256||!same(body.scope,identity,full)||!text(body.source_approval_ref)||
   body.test_only!==true||body.production_hold!==true||body.physical_execution!==false||body.source_lane!=='SIMULATED_DEV_ONLY'||
   !/^\d+$/.test(body.boundary_version??'')||!/^[a-f0-9]{64}$/.test(body.boundary_sha256??'')||
   !instant(H)||!H.endsWith(':00:00.000Z')||H>cutoff||!instant(body.actual_retained_at)||body.actual_retained_at>H||
   !Number.isSafeInteger(body.valid_until_ms)||body.valid_until_ms<=Date.parse(cutoff)||
   !text(body.observation_receipt?.raw_fact_id)||!text(body.observation_receipt?.observation_fact_id)||
   !instant(body.observation_receipt?.actual_commit_ack_at)||body.observation_receipt.actual_commit_ack_at>H)
   return held('I1_IRRIGATION_EXACT_SOURCE_OR_TIME_MISMATCH');
  if(!a||typeof assertScientificAdmission!=='function')return held('I1_IRRIGATION_INDEPENDENT_SCIENTIFIC_ADMISSION_REQUIRED');
  const {content_sha256:admissionHash,...approval}=a;
  if(!hash(admissionHash)||semanticHashV1(approval)!==admissionHash||!same(approval.scope,identity,full)||
   approval.purpose!=='I1_FAO56_REFERENCE_ONLY_TEST_ONLY'||approval.test_only!==true||approval.production_hold!==true||approval.physical_execution!==false||
   approval.action_authority!==false||approval.scientific_qualification!=='NOT_ESTABLISHED'||approval.source_lane!=='SIMULATED_DEV_ONLY'||
   !text(approval.approval_ref)||approval.approval_ref===body.source_approval_ref||approval.source_approval_ref!==body.source_approval_ref||
   approval.source_fact_id!==source.fact_id||approval.source_content_sha256!==content_sha256||!instant(approval.admitted_at)||approval.admitted_at>cutoff||
   approval.admitted_at<H||!instant(approval.valid_until)||approval.valid_until<=cutoff||Date.parse(approval.valid_until)>body.valid_until_ms)
   return held('I1_IRRIGATION_SCIENTIFIC_ADMISSION_SCOPE_OR_TIME_MISMATCH');
  if(assertScientificAdmission(a,source,program,pair,cropWaterUse)!==true)return held('I1_IRRIGATION_SCIENTIFIC_ADMISSION_NOT_CURRENT');
  const c=validateCustomerScalarRuntimeConfigV1(body.customer_config),config=c.config,f=pair?.forecast;
  const horizonEnd=new Date(Date.parse(H)+72*hour).toISOString();
  if(!same(config.scope,scope)||config.effective_from>H||config.effective_until<horizonEnd||
   semanticHashV1(pair?.scenario_config)!==c.config_hash||approval.config_hash!==c.config_hash||
   pair.schema_version!=='mcft_customer_native_runtime_read_v1'||pair.status!=='TEST_ONLY_NOT_FOR_OPERATIONAL_USE'||pair.test_only!==true||pair.formal_eligible!==false||pair.production_eligible!==false||
   !same(pair.request_scope,scope)||pair.runtime_chain_id!==approval.runtime_chain_id||
   !Array.isArray(pair.selected_evidence_refs)||![source.fact_id,body.observation_receipt.raw_fact_id,body.observation_receipt.observation_fact_id].every(x=>pair.selected_evidence_refs.includes(x)))
   return held('I1_IRRIGATION_PAIR_SOURCE_OR_CONFIG_MISMATCH');
  const sr=pair.state_record,fr=pair.forecast_record,x=approval.exact_pair;
  if(!/^mcft_customer_state_[a-f0-9]{24}$/.test(sr?.object_ref??'')||!/^mcft_customer_forecast_[a-f0-9]{24}$/.test(fr?.object_ref??'')||
   sr.source_fact_ref!=='fact_'+sr.object_ref||fr.source_fact_ref!=='fact_'+fr.object_ref||sr.logical_time!==H||fr.logical_time!==H||
   !hash(sr.object_hash)||!hash(fr.object_hash)||sr.object_ref!==x?.state_record_ref||sr.object_hash!==x?.state_record_hash||fr.object_ref!==x?.forecast_record_ref||fr.object_hash!==x?.forecast_record_hash)
   return held('I1_IRRIGATION_EXACT_PAIR_MISMATCH');
  const state=readCustomerScalarStateV1(pair.state,c.config_hash);
  if(state.logical_time!==H||state.state_kind!=='SYNTHETIC_ROOT_ZONE_MEAN_ASSIMILATED'||!same(pair.state.scope,scope)||
   pair.state.observation_ref!=='test:'+body.observation_receipt.observation_fact_id||
   !f||f.schema_version!=='mcft_customer_pure_72h_forecast_v1'||f.test_only!==true||f.formal_eligible!==false||f.is_simulated!==true||f.scenario_eligible!==false||
   !same(f.scope,scope)||f.config_hash!==c.config_hash||f.issued_at!==H||f.source_state_ref!==state.state_ref||
   f.source_state_kind!==state.state_kind||!Array.isArray(f.forcing)||!Array.isArray(f.points)||f.forcing.length!==72||f.points.length!==72)
   return held('I1_IRRIGATION_NATIVE_STATE_OR_FORECAST_INVALID');
  const {forecast_hash,...forecastBody}=f;
  if(semanticHashV1(forecastBody)!==forecast_hash||f.forcing_hash!==semanticHashV1(f.forcing)||
   f.forcing_hash!==semanticHashV1(body.future)||approval.forcing_hash!==f.forcing_hash||approval.forecast_hash!==forecast_hash)
   return held('I1_IRRIGATION_FORECAST_OR_FORCING_DIGEST_MISMATCH');
  const claim=approval.scientific_support;
  if(!claim||claim.hydraulic_semantics!=='EFFECTIVE_ROOT_ZONE_FC_PWP_STORAGE_MM'||
   claim.hydraulic_support_ref!==config.support.support_ref||claim.stage_status!=='RESOLVED'||
   claim.stage_basis!=='INDEPENDENT_RETAINED_CROP_WATER_USE_PROJECTION_TEST_ONLY'||
   !['INITIAL','DEVELOPMENT','MID_SEASON','LATE_SEASON'].includes(config.crop_stage_code)||
   claim.stage_code!==config.crop_stage_code||claim.stage_ref!==config.crop_context_ref||
   claim.kc_semantics!=='RESOLVED_STAGE_SINGLE_CROP_COEFFICIENT'||claim.kc_decimal!==config.kc_decimal||
   claim.et0_semantics!=='FAO56_GRASS_PM_HOURLY_ET0_RAIN_MM'||claim.depletion_semantics!=='END_OF_DAY_NO_ACTION_FORECAST'||
   !instant(claim.valid_from)||!instant(claim.valid_until)||claim.valid_from>H||claim.valid_until<horizonEnd)
   return held('I1_IRRIGATION_STAGE_KC_ET0_HYDRAULIC_APPLICABILITY_NOT_ESTABLISHED');
  if(!cropWaterUse||approval.crop_water_use_sha256!==semanticHashV1(cropWaterUse)||
   cropWaterUse.boundary_version!==body.boundary_version||cropWaterUse.boundary_sha256!==body.boundary_sha256)
   return held('I1_IRRIGATION_RETAINED_CROP_WATER_USE_REQUIRED');
  // Same existing native readCurrentThermalIdentity result, independently
  // revalidated on the source read. It resolves the active Skill and current
  // retained seed identity; it is not itself a cultivar method or stage.
  const currentIdentity=cropWaterUse.identity,thermal=cropWaterUse.thermal??null,modeled=cropWaterUse.modeled??null;
  const direct=cropWaterUse.direct??null,thermalInput=modeled?.input??thermal;
  if(!currentIdentity||!same(currentIdentity.scope,identity,[...keys.slice(0,5),'program_id'])||
   currentIdentity.program_fact_id!==program.fact_id||currentIdentity.crop_code!==p.crop_code||
   !text(currentIdentity.cultivar_id)||(!direct&&(currentIdentity.cultivar_id!==thermalInput?.cultivar_id||
   !text(currentIdentity.thermal_method_id)||currentIdentity.thermal_method_id!==p.crop_skill_snapshot?.thermal_method_id||
   currentIdentity.thermal_method_id!==thermalInput?.thermal_method_id||
   currentIdentity.season_start!==thermalInput?.season_start||currentIdentity.season_end!==thermalInput?.season_end||
   (thermal&&(thermal.scope?.boundary_version!==body.boundary_version||thermal.scope?.boundary_sha256!==body.boundary_sha256)))))
   return held('I1_IRRIGATION_RETAINED_CROP_WATER_USE_REQUIRED');
  let stageResult;
  if(direct){
   const {standardReference,...evidence}=direct;
   if(thermal||modeled||semanticHashV1(currentIdentity)!==semanticHashV1(evidence.cropIdentity)||typeof assertDirectObservedEvidenceCurrent!=='function'||typeof assertDirectStandardReferenceCurrent!=='function'||assertDirectObservedEvidenceCurrent(evidence)!==true||assertDirectStandardReferenceCurrent(standardReference,cropWaterUse.waterUse)!==true)return held('I1_IRRIGATION_DIRECT_MODEL_SOURCE_NOT_CURRENT');
   const current=()=>assertDirectObservedEvidenceCurrent(structuredClone(evidence))===true;
   stageResult=resolveManagerObservedModelMaizeStageKcV1({program,scope,asOf:H,until:horizonEnd,...evidence,waterUse:cropWaterUse.waterUse,standardReference,assertSettledCurrent:x=>semanticHashV1(x)===semanticHashV1(evidence.settledSnapshot)&&current(),assertPhenotypeCurrent:x=>semanticHashV1(x)===semanticHashV1(evidence.phenotype)&&current(),assertCropIdentityCurrent:x=>semanticHashV1(x)===semanticHashV1(evidence.cropIdentity)&&current(),assertWaterUseCurrent:(u,k)=>assertDirectStandardReferenceCurrent(k,u)===true});
   if(!stageResult||body.stageKc?.settled_source_snapshot_sha256!==stageResult.settled_source_snapshot_sha256||body.stageKc?.settled_stage_evidence_sha256!==stageResult.settled_stage_evidence_sha256||body.stageKc?.settled_stage_method_id!==stageResult.settled_stage_method_id||semanticHashV1(body.stageKc.modeledReference)!==semanticHashV1(stageResult.modeledReference))return held('I1_IRRIGATION_DIRECT_MODEL_SOURCE_PROJECTION_MISMATCH');
  }else stageResult=resolveManagerIrrigationStageKcV1({program,scope,asOf:H,until:horizonEnd,observedAt:H,thermal,modeled,waterUse:cropWaterUse.waterUse});
  if(!stageResult||stageResult.kc.stage_code!==config.crop_stage_code||stageResult.kc.kc.toFixed(6)!==config.kc_decimal||
   stageResult.stageRef.ref!==config.crop_context_ref||stageResult.stageRef.hash!==claim.stage_projection_hash||
   stageResult.kcRef.hash!==claim.kc_projection_hash)
   return held('I1_IRRIGATION_CROP_WATER_USE_PROJECTION_MISMATCH');
  const tawUnits=decimal(c.math_config.field_capacity_storage_mm)-decimal(c.math_config.wilting_point_storage_mm);
  const taw=number(tawUnits),depth=number(decimal(c.math_config.root_zone_depth_mm))/10,kc=number(decimal(config.kc_decimal));
  if(!(taw>0&&taw<=3000&&depth>=.1&&depth<=300&&kc>=.01&&kc<=2))return held('I1_IRRIGATION_ROOT_ZONE_NOT_COMPARABLE');
  const revised=direct&&matchFAO56Rev1StandardReferenceV1(direct.standardReference);
  if(revised&&(depth<60||depth>150))return held('I1_IRRIGATION_FAO56_2025_MODEL_ROOT_DEPTH_OUTSIDE_REFERENCE');
  const irrigation_reference_profile=revised?{...FAO56_2025_STANDARD_REFERENCE_PINS_V1,standard_reference_sha256:direct.standardReference.content_sha256}:null;
  const sourceRef=ref(source.fact_id,content_sha256),stateRef=ref(sr.object_ref,sr.object_hash),forecastRef=ref(fr.object_ref,fr.object_hash);
  const days=[];
  let total=0n;
  for(let i=0;i<72;i++){
   const forcing=f.forcing[i],point=f.points[i],start=new Date(Date.parse(H)+i*hour).toISOString(),end=new Date(Date.parse(H)+(i+1)*hour).toISOString();
   if(forcing.horizon_hour!==i+1||forcing.interval_start!==start||forcing.interval_end!==end||forcing.target_time!==end||
    !instant(forcing.issued_at)||!instant(forcing.available_at)||forcing.issued_at>forcing.available_at||forcing.available_at>H||
    forcing.kc!==config.kc_decimal||forcing.crop_stage_code!==config.crop_stage_code||!text(forcing.et0_source_ref)||!text(forcing.weather_source_ref)||
    point.horizon_hour!==i+1||point.interval_start!==start||point.interval_end!==end||point.target_time!==end||
    point.mass_balance_error_mm!=='0.000000'||point.reference_et0_mm!==forcing.et0_assumption_mm||point.gross_precipitation_assumption_mm!==forcing.precipitation_assumption_mm||
    point.assumed_irrigation_mm!=='0.000000'||point.crop_stage_code!==config.crop_stage_code||point.kc!==config.kc_decimal)
    return held('I1_IRRIGATION_HOURLY_PAIR_NOT_CONTIGUOUS');
   total+=decimal(forcing.et0_assumption_mm);
   const depletion=decimal(point.depletion_from_field_capacity_mm);
   if(depletion>tawUnits)return held('I1_IRRIGATION_DEPLETION_OUTSIDE_AVAILABLE_WATER');
   if((i+1)%24===0){
    const ds=new Date(Date.parse(end)-day).toISOString(),amount=number(total);total=0n;
    if(amount>30)return held('I1_IRRIGATION_DAILY_ET0_OUTSIDE_SUPPORT');
    // No partial or past daily interval and no fabricated fourth day.
    if(ds>=cutoff&&end<=claim.valid_until)days.push({scope,day_start:ds,day_end:end,hydraulic_support_hash:sourceRef.hash,
     stage_ref:stageResult.stageRef,kc_ref:stageResult.kcRef,et0_ref:sourceRef,depletion_ref:forecastRef,stage_status:'RESOLVED',stage_code:config.crop_stage_code,
     stage_valid_from:claim.valid_from,stage_valid_until:claim.valid_until,et0_semantics:'FAO56_GRASS_PM_DAILY_MM',
     kc_semantics:claim.kc_semantics,depletion_time_role:claim.depletion_semantics,et0_mm_day:amount,kc,depletion_mm:number(depletion)});
   }
  }
  if(days.length<1)return held('I1_IRRIGATION_NO_COMPLETE_FUTURE_DAY');
  const context={scope,program_fact_id:program.fact_id,science_reference_applicability:'FAO56_STANDARD_REFERENCE_MATCHED',
   evidence_kind:'MCFT_AUTHORIZED_TEST_ONLY',...(irrigation_reference_profile?{irrigation_reference_profile}:{}),state_ref:stateRef,forecast_ref:forecastRef,hydraulic_support_ref:sourceRef,
   issued_at:approval.admitted_at,valid_until:horizonEnd,depletion_semantics:'DEPLETION_FROM_FIELD_CAPACITY_MM',
   capacity_semantics:'FC_MINUS_PWP_TOTAL_AVAILABLE_WATER_MM',taw_mm:taw,root_depth_cm:depth,daily_points:days,
   native_source:{semantics:'RETAINED_I1_SOURCE_AND_INDEPENDENT_SIMULATED_SCIENCE_ADMISSION_NOT_AGRONOMIC_QUALIFICATION',
    source:sourceRef,science_admission_ref:approval.approval_ref,science_admission_sha256:admissionHash,source_approval_ref:body.source_approval_ref,
    ...(irrigation_reference_profile?{reviewed_reference_version:irrigation_reference_profile.source_version,reviewed_reference_original_sha256:irrigation_reference_profile.source_original_sha256,direct_standard_reference_sha256:irrigation_reference_profile.standard_reference_sha256,reviewed_reference_profile_sha256:digest(irrigation_reference_profile)}:{}),config_hash:c.config_hash,crop_stage_source_ref:config.crop_context_ref,crop_water_use_sha256:approval.crop_water_use_sha256,stage_projection_hash:stageResult.stageRef.hash,kc_projection_hash:stageResult.kcRef.hash,forcing_hash:f.forcing_hash,forecast_hash}};
  if(assertScientificAdmission(a,source,program,pair,cropWaterUse)!==true)return held('I1_IRRIGATION_SCIENTIFIC_ADMISSION_NOT_CURRENT');
  const bytes=Buffer.from(JSON.stringify(context)),context_sha256=createHash('sha256').update(bytes).digest('hex');
  return {status:'COMPOSED_REFERENCE_CONTEXT_TEST_ONLY',reason:null,context,context_bytes:bytes,context_sha256,
   test_only:true,production_hold:true,physical_execution:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED'};
 }catch{return held('I1_IRRIGATION_REFERENCE_CONTEXT_INVALID');}
}
