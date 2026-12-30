import {createHash} from 'node:crypto';
import {MANITOBA_GRAIN_NUTRIENT_PROFILE_V1 as mb,MANITOBA_GRAIN_NUTRIENT_PROFILE_SHA256_V1 as mbHash,mbNutrientProgramV1,mbNutrientSiteV1,mbNutrientRecordV1,mbNutrientModelStageV1,mbNutrientSampleV1,mbNutrientTablePointV1,mbNutrientFlagsV1,mbNutrientIdentityV1 as mbId,mbNutrientRoundV1 as mbRound,mbNutrientNumV1 as mbNum,digestMbNutrientV1 as mbDigest} from './manitoba-grain-maize-nutrient-profile-v1.mjs';

import {GEOX_CBGV_NMIN_TARGET_METHOD_V1 as target,resolveGeoxNminMethodProfileV1} from './nl-maize-n-method-profiles-v1.mjs';
// TEST_ONLY. CBGV Adviesbasis bemesting grasland en voedergewassen, edition 2024,
// section 3.2 table 3-5 (last revision September 2022). Broad maize reference.
// Server must independently authorize and resolve every record before calling.
const canonical=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(canonical).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
const digest=v=>createHash('sha256').update(canonical(v)).digest('hex');
const source=Object.freeze({id:'CBGV-MAIZE-N-2024-3.2',version:'2024/2022-09',url:'https://edepot.wur.nl/413891',locator:'section 3.2, table 3-5 and notes',basis:'BROADCAST_EQUIVALENT_EFFECTIVE_N_KG_HA'});
const keys=['tenant_id','project_id','group_id','field_id'];
const text=v=>typeof v==='string'&&v.trim().length>0;
const num=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const time=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const round=v=>Math.round(v*1e6)/1e6;
const ref=(v,p,t)=>v&&keys.every(k=>v.scope?.[k]===p[k])&&v.season_id===p.season_id&&text(v.fact_id)&&/^[a-f0-9]{64}$/.test(v.content_sha256)&&time(v.issued_at)&&v.issued_at<=t;
const identity=v=>({fact_id:v.fact_id,content_sha256:v.content_sha256});
export function evaluateNlMaizeNReferenceV1({test_only,program,evidence,site=null,history=null,soil=null,credits=null,stage=null,fertilizer=null}={}){
 if(site?.region==='CA-MB')return manitobaN({test_only,program,evidence,site,history,soil,credits,stage,fertilizer});
 const catalogSite=['GEOX_PRODUCTION_KNOWLEDGE_CATALOG_V1','GEOX_PRODUCTION_KNOWLEDGE_CATALOG_V2'].includes(site?.source_catalog_version);
 const base={test_only:true,source:{...source,...(catalogSite?{rights_status:'ADVICE_REUSE_ALLOWED_WITH_ATTRIBUTION',attribution:'Commissie Bemesting Grasland en Voedergewassen, Adviesbasis bemesting grasland en voedergewassen, version 2024 (last modified April 2024).'}:{})},scientific_qualification:'NOT_ESTABLISHED',action_authority:false,measures:[],nutrient:'N',phosphorus:null,potassium:null};
 const stop=(reason,missing_inputs=[])=>({...base,status:'NOT_EVALUATED',reason,missing_inputs});
 if(test_only!==true)return stop('TEST_ONLY_REQUIRED');
 const p=program?.payload,t=evidence?.decision_cutoff;
 if(!p||program.source!=='manager/field-program/v1'||p.status!=='DRAFT'||p.crop_code!=='CORN'||!keys.every(k=>text(p[k])&&p[k]===evidence?.scope?.[k])||!text(p.season_id)||!text(p.program_id)||!text(program.fact_id)||!time(t)||!time(program.occurred_at)||program.occurred_at>t||evidence.program_fact_id!==program.fact_id||evidence.program_id!==p.program_id||evidence.season_id!==p.season_id)return stop('PROGRAM_EVIDENCE_MISMATCH');
 const {input_sha256,...body}=evidence;
 if(digest(body)!==input_sha256||evidence.test_only!==true||evidence.action_authority!==false||evidence.semantics!=='MANAGER_DECLARED_INPUT_TRACE_ONLY')return stop('INPUT_DIGEST_OR_SEMANTICS_INVALID');
 // Only records without any catalog/method claim have the historical shape.
 // Missing, null or unknown versions must not silently select legacy arithmetic.
 const claimsCatalog=site&&Object.keys(site).some(k=>k.startsWith('source_')||k.startsWith('region_source_'));
 const claimsMethod=soil&&['method','method_profile_id','method_profile_sha256'].some(k=>Object.hasOwn(soil,k));
 if(!catalogSite&&(claimsCatalog||claimsMethod))return stop('NMIN_CATALOG_VERSION_REQUIRED',['SUPPORTED_KNOWLEDGE_CATALOG']);
 if(catalogSite&&(site.source_id!==target.source_id||site.source_version!==target.source_version||
    site.source_url!==target.source_url))return stop('NMIN_ADVICE_SOURCE_MISMATCH',['CBGV_2024_TABLE_3_5']);
 if(catalogSite&&site.source_rights_status!=='ADVICE_REUSE_ALLOWED_WITH_ATTRIBUTION')return stop('SOURCE_RIGHTS_NOT_ESTABLISHED');
 if(!ref(site,p,t)||site.region!=='NL'||site.reference_applicability!=='MAIZE_BROADCAST_REFERENCE_CONFIRMED'||evidence.product_type!=='GRAIN_MAIZE')return stop('REFERENCE_SCOPE_NOT_ESTABLISHED',['LOCAL_MAIZE_METHOD_APPLICABILITY']);
 if(!ref(stage,p,t)||!['PRE_SOWING','V3_V4'].includes(stage.phase))return stop('STAGE_NOT_ESTABLISHED',['CURRENT_STAGE']);
 if(catalogSite){
  const profile=resolveGeoxNminMethodProfileV1(soil?.method);
  if(!profile)return stop('NMIN_METHOD_PROFILE_UNRECOGNIZED',['NMIN_METHOD_PROFILE']);
  const matches=Array.isArray(site.source_method_profiles)?site.source_method_profiles.filter(x=>x?.code===soil.method):[];
  const advertised=matches.length===1?matches[0]:null;
  if(!advertised||digest(advertised)!==digest(profile))return stop('NMIN_METHOD_PROFILE_NOT_BOUND_TO_CATALOG',['SOURCE_METHOD_PROFILE']);
  if(soil?.method_profile_id!==profile.id||soil?.method_profile_sha256!==profile.profile_sha256)return stop('NMIN_METHOD_PROFILE_NOT_BOUND_TO_REPORT',['SOIL_REPORT_METHOD_PROFILE']);
  if(!ref(soil,p,t))return stop('NMIN_REPORT_SCOPE_OR_TIME_INVALID',['SAME_FIELD_SEASON_REPORT']);
  const expectedDepth=stage.phase==='PRE_SOWING'?30:60;
  if(soil.analyte!=='NMIN_N'||soil.unit!==target.output_unit||soil.depth_top_cm!==0||soil.depth_bottom_cm!==expectedDepth)
   return stop('NMIN_INPUT_NOT_APPLICABLE',['NMIN_0_'+expectedDepth+'_CM_KG_N_HA']);
  // A caller-supplied VERIFIED string cannot create a scientific crosswalk.
  // Only a pinned ADR method profile with independent crosswalk evidence can.
  if(profile.crosswalk_status!=='VERIFIED'||!(/^[a-f0-9]{64}$/.test(profile.crosswalk_evidence_sha256??'')))
   return stop('NMIN_METHOD_CROSSWALK_NOT_ESTABLISHED',['NMIN_METHOD_CROSSWALK_TO_CBGV_NMIN']);
 }
 if(!ref(soil,p,t)||soil.analyte!=='NMIN_N'||soil.unit!=='kg_N/ha'||soil.depth_top_cm!==0||soil.depth_bottom_cm!==(stage.phase==='PRE_SOWING'?30:60)||!num(soil.value)||!time(soil.sampled_at)||soil.sampled_at>soil.issued_at||soil.timing_support!==(stage.phase==='PRE_SOWING'?'SHORTLY_BEFORE_SOWING':'V3_V4_15_20_CM_FROM_ROW')||soil.representative!==true)return stop('NMIN_INPUT_NOT_APPLICABLE',[stage.phase==='PRE_SOWING'?'NMIN_0_30_CM_KG_N_HA':'NMIN_0_60_CM_KG_N_HA']);
 // Source-resolved effective credits after the Nmin sample, excluding N already measured.
 if(!ref(credits,p,t)||credits.basis!=='BROADCAST_EQUIVALENT_EFFECTIVE_N_KG_HA'||credits.excludes_sampled_n!==true||credits.complete!==true||!num(credits.residual_n_kg_ha)||!num(credits.other_committed_effective_n_kg_ha))return stop('N_CREDIT_ACCOUNT_INCOMPLETE',['PREVIOUS_CROP_RESIDUE_AND_MANURE_EFFECTIVE_N','SEASON_N_INPUT_LEDGER']);
 let gross,kind,timing,historyRef=null;
 if(stage.phase==='PRE_SOWING'){
  if(!ref(history,p,t)||!num(history.prior_slurry_m3_ha_year)||history.representative_history!==true)return stop('MANURE_HISTORY_REQUIRED',['PRIOR_YEARS_SLURRY_M3_HA_YEAR']);
  historyRef=identity(history);const m=history.prior_slurry_m3_ha_year;
  gross=m>=50?[180,180]:m<=10?[205,205]:[180,205];
  kind='BASE_FERTILIZATION';timing='AT_SOWING_BROADCAST_REFERENCE';
 }else{
  if(stage.exceptionally_cold_wet_spring!==true||stage.low_mineralization_concern!==true)return stop('SECOND_APPLICATION_CONDITIONS_NOT_ESTABLISHED');
  if(credits.residual_n_kg_ha!==0)return stop('LATE_RESIDUAL_CREDIT_METHOD_NOT_ESTABLISHED');
  gross=soil.value<175?[210,210]:[soil.value,soil.value];kind='TOPDRESSING';timing='BEFORE_V6_CONDITIONAL_REVIEW';
 }
 const remaining=gross.map(v=>round(Math.max(0,v-soil.value-credits.residual_n_kg_ha-credits.other_committed_effective_n_kg_ha)));
 const exact=remaining[0]===remaining[1]?remaining[0]:null;
 // Only pure N, verified mineral label; no automatic compound fertilizer allocation.
 const labelOK=ref(fertilizer,p,t)&&fertilizer.form==='MINERAL_SINGLE_N'&&num(fertilizer.n_mass_pct)&&fertilizer.n_mass_pct>0&&fertilizer.n_mass_pct<=100&&fertilizer.p2o5_mass_pct===0&&fertilizer.k2o_mass_pct===0&&fertilizer.effective_n_fraction===1;
 const product=labelOK?remaining.map(v=>round(v/(fertilizer.n_mass_pct/100))):null;
 const result={...base,status:'REFERENCE_N_BUDGET',scope:evidence.scope,program_fact_id:program.fact_id,season_id:p.season_id,input_sha256,decision_cutoff:t,refs:{site:identity(site),stage:identity(stage),soil:identity(soil),credits:identity(credits),history:historyRef,fertilizer:labelOK?identity(fertilizer):null},soil_nmin_kg_n_ha:soil.value,residual_n_credit_kg_ha:credits.residual_n_kg_ha,other_effective_n_credit_kg_ha:credits.other_committed_effective_n_kg_ha,reference_baseline_kg_n_ha:gross,remaining_effective_n_kg_ha:remaining,candidate:remaining[1]>0?{kind,timing,effective_n_kg_ha:exact,effective_n_range_kg_ha:remaining,product_rate_kg_ha:product&&exact!==null?product[0]:null,product_rate_range_kg_ha:product}:null,missing_inputs:[...(!labelOK?['SINGLE_N_FERTILIZER_LABEL']:[]),'LOCAL_P_AL_AND_P_CACL2','LOCAL_K_TEST_AND_CALIBRATION','CURRENT_REGULATORY_AND_OPERATIONAL_LIMITS'],limitations:['ECONOMIC_REFERENCE_NOT_CROP_UPTAKE_OR_YIELD_MODEL','NO_AUTOMATIC_SPLIT_OR_APPLICATION','NO_REGULATORY_COMPLIANCE_ASSERTION','NO_PHOSPHORUS_OR_POTASSIUM_DOSE','CREDITS_REQUIRE_INDEPENDENT_METHOD_AND_NO_DOUBLE_COUNT','INTERMEDIATE_MANURE_HISTORY_RETURNS_RANGE_NOT_INTERPOLATED_OPTIMUM']};
 return {...result,result_sha256:digest(result)};
}

// Regional strategy in original N consumer. The table is already the fertilizer
// recommendation, not crop uptake: do not subtract the fall soil test twice.
function manitobaN({test_only,program,evidence,site,history,soil,credits,stage,fertilizer}){
 const t=evidence?.decision_cutoff,p=program?.payload,base={...mbNutrientFlagsV1,source:{...mb},source_parameters_sha256:mbHash,regional_method:'MANITOBA_N_TABLE5_SPRING_BANDED_REFERENCE_V1',nutrient:'N',measures:[],phosphorus:null,potassium:null};
 const finish=x=>({...x,result_sha256:mbDigest(x)}),stop=(reason,missing_inputs)=>finish({...base,status:'NOT_EVALUATED',reason,missing_inputs});
 if(!mbNutrientProgramV1(test_only,program,evidence)||!mbNutrientSiteV1(site,program,t))return stop('MANITOBA_N_SOURCE_OR_SCOPE_NOT_ESTABLISHED',['CURRENT_LOCAL_SOURCE_AND_SCOPE']);
 if(!mbNutrientModelStageV1(stage,site,program,t))return stop('MANITOBA_PRE_SOWING_STAGE_NOT_ESTABLISHED',['CURRENT_MODEL_STAGE']);
 const n=mbNutrientSampleV1(soil,'n',program,t,site,stage);
 if(n===null)return stop('MANITOBA_FALL_NO3_N_METHOD_NOT_ESTABLISHED',['FULL_0_24IN_WATER_SOLUBLE_FALL_NO3_N_LB_AC']);
 // The table uses independently expected local grain yield, not a guessed
 // conversion from the manager mass/yield-moisture goal. Bind the separately
 // reviewed feasible model target to the exact current planned goal.
 const knownTarget=mbNutrientRecordV1(history,program,t)&&history.source_approval_ref!==site.source_approval_ref&&history.semantics==='INDEPENDENT_APPLICABLE_MODEL_EXPECTED_GRAIN_BU_AC_REFERENCE_NOT_ACTUAL_YIELD'&&history.program_targets_sha256===mbDigest(p.targets)&&history.region==='CA-MB'&&history.crop_code==='CORN'&&history.product_type==='GRAIN_MAIZE'&&history.boundary_sha256===site.boundary_sha256&&history.model_calendar_sha256===site.model_calendar_sha256&&history.previous_crop_known===true&&history.local_yield_environment_reviewed===true&&history.target_within_supported_model_environment===true&&history.target_support_ref&&/^[a-f0-9]{64}$/.test(history.target_support_sha256??'');
 const col=knownTarget?mb.grain_yield_bu_ac.indexOf(history.expected_grain_yield_bu_ac):-1,row=mbNutrientTablePointV1(mb.n_table_5_lb_ac,n,100);
 if(col<0||!row)return stop('MANITOBA_N_TABLE5_EXACT_POINT_NOT_ESTABLISHED',['INDEPENDENT_LOCAL_EXPECTED_GRAIN_BU_AC_AND_EXACT_FALL_NO3_N_TABLE_ROW']);
 const ledger=mbNutrientRecordV1(credits,program,t)&&credits.semantics==='INDEPENDENT_COMPLETE_MODEL_NUTRIENT_LEDGER_NOT_REAL_INPUTS'&&credits.boundary_sha256===site.boundary_sha256&&credits.model_calendar_sha256===site.model_calendar_sha256&&credits.soil_sample_ref===soil.fact_id&&credits.soil_sample_sha256===soil.content_sha256&&credits.complete===true&&credits.excludes_sampled_n===true&&credits.no_other_n_sources_or_unmodeled_residuals===true&&mbNum(credits.committed_spring_banded_n_lb_ac)&&credits.placement==='SPRING_BANDED'&&credits.credit_provenance_verified===true;
 if(!ledger)return stop('MANITOBA_N_POST_SAMPLE_LEDGER_NOT_ESTABLISHED',['EXACT_COMPLETE_PLACEMENT_SPECIFIC_N_LEDGER']);
 const reference=row[col],remaining=Math.max(0,reference-credits.committed_spring_banded_n_lb_ac),remainingKg=mbRound(remaining*mb.lb_ac_to_kg_ha);
 const label=mbNutrientRecordV1(fertilizer,program,t)&&fertilizer.semantics==='INDEPENDENT_MODELED_FERTILIZER_LABEL_NOT_REAL_CERTIFICATION'&&typeof fertilizer.product_label==='string'&&fertilizer.product_label.trim()===fertilizer.product_label&&fertilizer.product_label.length>0&&fertilizer.form==='MINERAL_SINGLE_N'&&mbNum(fertilizer.n_mass_pct)&&fertilizer.n_mass_pct>0&&fertilizer.n_mass_pct<=100&&fertilizer.p2o5_mass_pct===0&&fertilizer.k2o_mass_pct===0&&fertilizer.s_mass_pct===0&&fertilizer.effective_n_fraction===1;
 const product=label?mbRound(remainingKg/(fertilizer.n_mass_pct/100)):null;
 return finish({...base,status:'REFERENCE_N_BUDGET',scope:evidence.scope,program_fact_id:program.fact_id,season_id:p.season_id,input_sha256:evidence.input_sha256,decision_cutoff:t,refs:{site:mbId(site),stage:mbId(stage),soil:mbId(soil),history:mbId(history),credits:mbId(credits),fertilizer:label?mbId(fertilizer):null},
  source_table_row:{fall_no3_n_lb_ac:n,target_grain_bu_ac:history.expected_grain_yield_bu_ac,table_reference_n_lb_ac:reference},committed_spring_banded_n_lb_ac:credits.committed_spring_banded_n_lb_ac,remaining_n_lb_ac:remaining,remaining_effective_n_kg_ha:[remainingKg,remainingKg],reference_baseline_kg_n_ha:[mbRound(reference*mb.lb_ac_to_kg_ha),mbRound(reference*mb.lb_ac_to_kg_ha)],
  prerequisite_reference_status:remaining===0?'NO_REMAINING_N_IN_EXACT_TABLE_REFERENCE':'N_INPUT_REFERENCE_REQUIRED',candidate:remaining>0?{kind:'BASE_FERTILIZATION',timing:'SPRING_PRE_SOWING_BANDED_REFERENCE',placement:'SPRING_BANDED_REFERENCE_ONLY',effective_n_kg_ha:remainingKg,effective_n_range_kg_ha:[remainingKg,remainingKg],product_rate_kg_ha:product,product_rate_range_kg_ha:product!==null?[product,product]:null}:null,
  missing_inputs:[...(!label&&remaining>0?['SINGLE_N_FERTILIZER_LABEL']:[]),'CURRENT_REGULATORY_AND_OPERATIONAL_LIMITS'],limitations:['MANITOBA_EXACT_MODEL_TABLE_POINT_ONLY_NO_REAL_LAB_EQUIVALENCE','FALL_N_TEST_NOT_SUBTRACTED_AGAIN','SPRING_BANDED_NOT_NL_BROADCAST','TABLE_EXPECTED_YIELD_NOT_ACTUAL_OR_OPTIMUM','NO_AUTOMATIC_APPLICATION_OR_ALL_PREREQUISITE_ASSERTION']});
}
