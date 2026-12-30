import {createHash} from 'node:crypto';
import {MANITOBA_GRAIN_NUTRIENT_PROFILE_V1 as mb,MANITOBA_GRAIN_NUTRIENT_PROFILE_SHA256_V1 as mbHash,mbNutrientProgramV1,mbNutrientSiteV1,mbNutrientRecordV1,mbNutrientModelStageV1,mbNutrientSampleV1,mbNutrientTablePointV1,mbNutrientFlagsV1,mbNutrientIdentityV1 as mbId,mbNutrientRoundV1 as mbRound,mbNutrientNumV1 as mbNum,digestMbNutrientV1 as mbDigest,mbMicronutrientDiagnosticV1} from './manitoba-grain-maize-nutrient-profile-v1.mjs';

// Legacy source identity is retained only for exact historical Basis replay.
// New regional-catalog captures use CBGV 2024 section 3.3 table 3-6 and section 3.4 table 3-10.
// CBGV permits reuse of its advice when the source is explicitly cited; this remains a bounded reference.
// Legacy source identity retained only for exact historical Basis replay.
const legacySource={id:'NL-MAIZE-PK-REFERENCE',version:'WUR-2023-2024/CBGV-2024',url:'https://backend.wur.nl/sites/default/files/2025-10/Handboek_Melkveehouderij-H2-NL-2023.pdf',locator:'2.3.3 table 2.31; 2.3.4 table 2.35',k_url:'https://edepot.wur.nl/413891#page=161'};
const catalogSource={id:'CBGV-MAIZE-PK-2024',version:'2024',url:'https://edepot.wur.nl/413891',locator:'section 3.3 table 3-6 and notes; section 3.4 table 3-10 and notes',last_modified:'2024-04',rights_status:'ADVICE_REUSE_ALLOWED_WITH_ATTRIBUTION',attribution:'Commissie Bemesting Grasland en Voedergewassen, Adviesbasis bemesting grasland en voedergewassen, version 2024 (last modified April 2024).'};
const rows={0.2:{5:48,10:43,15:40,20:38,25:37,30:36,40:35,50:34},0.5:{10:38,15:35,20:34,25:32,30:31,40:30,50:29},1:{10:34,15:32,20:29,25:27,30:25,35:23,40:22,45:22,50:22,55:22,60:22,65:22,70:22},2:{15:26,20:25,25:24,30:23,35:22,40:22,45:21,50:20,55:19,60:18,65:18,70:17},3:{20:19,25:19,30:18,35:18,40:17,45:17,50:17,55:16,60:16,65:15,70:15},4:{30:14,35:14,40:13,45:13,50:13,55:13,60:12,65:12,70:12},5:{30:11,35:10,40:10,45:10,50:10,55:10,60:10,65:9,70:9}};
const stable=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(stable).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
const digest=v=>createHash('sha256').update(stable(v)).digest('hex');
const keys=['tenant_id','project_id','group_id','field_id'];
const txt=v=>typeof v==='string'&&v.length>0;
const num=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const time=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const round=v=>Math.round(v*1e6)/1e6;
const identity=x=>({fact_id:x.fact_id,content_sha256:x.content_sha256});
const ref=(x,p,t)=>x&&keys.every(k=>x.scope?.[k]===p[k])&&x.season_id===p.season_id&&txt(x.fact_id)&&/^[a-f0-9]{64}$/.test(x.content_sha256)&&time(x.issued_at)&&x.issued_at<=t;
// CBGV, Adviesbasis bemesting grasland en voedergewassen, 2024,
// table 3-6 (pp. 3.3-2/3), continued on 3.3-3. Colophon permits
// reuse of the advice with explicit attribution. Digest the transcribed
// points separately from the publisher PDF, which is not redistributed.
const table36={...rows,4:{...rows[4],25:14},
 6:{35:8,40:8,45:8,50:8,55:7,60:7,65:7,70:7},
 7:{40:6,45:6,50:6,55:6,60:6,65:6,70:5},
 8:{45:0,50:0,55:0,60:0,65:0,70:0},
 10:{50:0,55:0,60:0,65:0,70:0,75:0}};
const parameters=digest(table36);
const release=Object.freeze({...catalogSource,table:'3-6',revision:'2024-table36-r1',
 rights_locator:'Colophon',table_sha256:parameters});
export const cbgvTable36Pin=Object.freeze({role:'adr.cbgv.table36',ref:release.id+'@'+release.revision,sha256:digest(release)});

export function evaluateNlMaizePKReferenceV1({test_only,program,evidence,site=null,soil=null,inputs=null,grain_analysis=null,p_fertilizer=null}={},tablePin=null){
 if(site?.region==='CA-MB')return manitobaPK({test_only,program,evidence,site,soil,inputs,p_fertilizer});
 const pinned=tablePin===cbgvTable36Pin;
 const points=pinned?table36:rows;
 const catalogSite=pinned||site?.source_catalog_version==='GEOX_PRODUCTION_KNOWLEDGE_CATALOG_V1';
 const source=pinned?release:catalogSite?catalogSource:legacySource;
 const base={test_only:true,production_eligible:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED',source:{...source},source_parameters_sha256:pinned?parameters:digest(rows)};
 const finish=x=>({...x,result_sha256:digest(x)});
 const stop=reason=>finish({...base,status:'NOT_EVALUATED',reason,phosphorus:null,potassium:null});
 const p=program?.payload,t=evidence?.decision_cutoff;
 if(test_only!==true)return stop('TEST_ONLY_REQUIRED');
 if(!p||program.source!=='manager/field-program/v1'||p.status!=='DRAFT'||p.crop_code!=='CORN'||!keys.every(k=>txt(p[k])&&evidence?.scope?.[k]===p[k])||!txt(p.season_id)||!txt(p.program_id)||!txt(program.fact_id)||!time(t)||!time(program.occurred_at)||program.occurred_at>t||evidence.program_fact_id!==program.fact_id||evidence.program_id!==p.program_id||evidence.season_id!==p.season_id)return stop('PROGRAM_EVIDENCE_MISMATCH');
 const {input_sha256,...exact}=evidence;
 if(digest(exact)!==input_sha256||evidence.semantics!=='MANAGER_DECLARED_INPUT_TRACE_ONLY'||evidence.test_only!==true||evidence.action_authority!==false)return stop('INPUT_DIGEST_INVALID');
 const target=p.targets?.yield_target_basis,product=target?.product_type;
 if(catalogSite&&site.source_rights_status!=='ADVICE_REUSE_ALLOWED_WITH_ATTRIBUTION')return stop('SOURCE_RIGHTS_NOT_ESTABLISHED');
 if(!['GRAIN_MAIZE','SILAGE_MAIZE'].includes(product)||product!==evidence.product_type||!ref(site,p,t)||site.region!=='NL'||site.reference_applicability!=='NL_MAIZE_PK_METHOD_CONFIRMED')return stop('REFERENCE_SCOPE_NOT_ESTABLISHED');
 const missing=[],refs={site:identity(site)};
 const lab=ref(soil,p,t)&&soil.representative===true&&soil.depth_top_cm===0&&soil.depth_bottom_cm===10&&time(soil.sampled_at)&&soil.sampled_at<=soil.issued_at&&t&&Date.parse(t)-Date.parse(soil.sampled_at)<=365*86400000;
 const method=(x,analyte,unit)=>x?.method===analyte&&x.unit===unit&&num(x.value);
 const pa=lab&&method(soil.p_al,'P_AL','mg_P2O5/100g_dry_soil')?soil.p_al.value:null;
 const pc=lab&&method(soil.p_cacl2,'P_CACL2','mg_P/kg_dry_soil')?soil.p_cacl2.value:null;
 const kc=lab&&method(soil.k_cacl2,'K_CACL2','mg_K/kg_dry_soil')?soil.k_cacl2.value:null;
 if(lab)refs.soil=identity(soil);if(pa===null||pc===null)missing.push('PAIRED_P_AL_AND_P_CACL2_0_10CM');if(kc===null)missing.push('K_CACL2_0_10CM');
 const ledger=ref(inputs,p,t)&&inputs.complete===true&&num(inputs.broadcast_p2o5_kg_ha)&&num(inputs.row_p2o5_kg_ha)&&num(inputs.total_row_n_kg_ha)&&num(inputs.committed_k2o_kg_ha);
 if(ledger)refs.inputs=identity(inputs);else missing.push('COMPLETE_PLACEMENT_SPECIFIC_NUTRIENT_LEDGER');
 // Only tabulated zero-broadcast scenario. No rounding or interpolation, no subtraction of broadcast P from row reference.
 const pRef=pc!==null&&pa!==null&&Object.hasOwn(points,pc)&&Object.hasOwn(points[pc],pa)?points[pc][pa]:null;
 const pRemain=ledger&&inputs.broadcast_p2o5_kg_ha===0&&pRef!==null?round(Math.max(0,pRef-inputs.row_p2o5_kg_ha)):null;
 if(pRef===null&&pa!==null&&pc!==null)missing.push('P_TABLE_EXACT_POINT_OR_VALIDATED_INTERPOLATION');
 if(ledger&&inputs.broadcast_p2o5_kg_ha!==0)missing.push('P_BROADCAST_SCENARIO_NOT_IMPLEMENTED');
 const label=ref(p_fertilizer,p,t)&&txt(p_fertilizer.product_label)&&num(p_fertilizer.p2o5_mass_pct)&&p_fertilizer.p2o5_mass_pct>0&&p_fertilizer.p2o5_mass_pct<=100&&p_fertilizer.n_mass_pct===0&&p_fertilizer.k2o_mass_pct===0;
 if(label)refs.p_fertilizer=identity(p_fertilizer);
 const rowSafe=pRemain!==null&&inputs.total_row_n_kg_ha+inputs.row_p2o5_kg_ha+pRemain<=120;
 const pCandidate=pRemain!==null&&pRemain>0&&rowSafe?{kind:'BASE_FERTILIZATION',placement:'ROW_AT_SOWING_REFERENCE_ONLY',p2o5_kg_ha:pRemain,product_label:label?p_fertilizer.product_label:null,product_rate_kg_ha:label?round(pRemain/(p_fertilizer.p2o5_mass_pct/100)):null}:null;
 if(pRemain>0&&!label)missing.push('SINGLE_P_FERTILIZER_LABEL');if(pRemain!==null&&!rowSafe)missing.push('ROW_N_PLUS_P_LIMIT_REVIEW');
 const dm=num(p.targets?.yield_kg_per_ha)&&p.targets.yield_kg_per_ha>0&&num(target.moisture_pct)&&target.moisture_pct<100?round(p.targets.yield_kg_per_ha*(1-target.moisture_pct/100)/1000):null;
 const grain=product==='GRAIN_MAIZE'&&ref(grain_analysis,p,t)&&grain_analysis.product_type==='GRAIN_MAIZE'&&grain_analysis.basis==='KG_OXIDE_PER_TONNE_DRY_GRAIN'&&grain_analysis.applicable_to_target===true&&grain_analysis.stover_retained===true&&num(grain_analysis.p2o5_kg_t_dm)&&num(grain_analysis.k2o_kg_t_dm);
 if(grain)refs.grain_analysis=identity(grain_analysis);if(product==='GRAIN_MAIZE'&&!grain)missing.push('APPLICABLE_DRY_GRAIN_P_K_ANALYSIS_AND_STOVER_FATE');
 const removal=grain&&dm!==null?{p2o5_kg_ha:round(dm*grain_analysis.p2o5_kg_t_dm),k2o_kg_ha:round(dm*grain_analysis.k2o_kg_t_dm)}:null;
 const kBudget=product==='SILAGE_MAIZE'&&dm!==null&&dm>=12&&dm<=20&&kc!==null&&kc>=20&&kc<=160?round(Math.max(0,10*dm-3*Math.max(0,kc-60))):null;
 const kRemain=kBudget!==null&&ledger?round(Math.max(0,kBudget-inputs.committed_k2o_kg_ha)):null;
 if(product==='GRAIN_MAIZE')missing.push('GRAIN_SPECIFIC_K_DOSE_CALIBRATION');
 return finish({...base,status:'REFERENCE_EVALUATED',scope:evidence.scope,program_fact_id:program.fact_id,season_id:p.season_id,input_sha256,decision_cutoff:t,refs,product_type:product,target_dry_matter_t_ha:dm,phosphorus:{p_al:pa,p_cacl2:pc,row_reference_no_broadcast_kg_p2o5_ha:pRef,remaining_row_kg_p2o5_ha:pRemain,candidate:pCandidate,planned_grain_removal_kg_p2o5_ha:removal?.p2o5_kg_ha??null},potassium:{k_cacl2:kc,silage_reference_kg_k2o_ha:kBudget,remaining_silage_kg_k2o_ha:kRemain,planned_grain_removal_kg_k2o_ha:removal?.k2o_kg_ha??null,grain_removal_balance_gap_kg_k2o_ha:removal&&ledger?round(Math.max(0,removal.k2o_kg_ha-inputs.committed_k2o_kg_ha)):null,grain_recommended_dose_kg_k2o_ha:null},missing_inputs:missing,limitations:['P_ROW_REFERENCE_NOT_TOTAL_SEASON_P','NO_PBI_FORMULA_OR_CLASS_WITHOUT_SOURCE_RECONCILIATION','GRAIN_REMOVAL_IS_NOT_K_FERTILIZER_REQUIREMENT','SILAGE_K_FORMULA_NOT_TRANSFERRED_TO_GRAIN','ONE_YEAR_SAMPLE_AGE_AND_GRID_BOUNDS_ARE_CONSERVATIVE_ENGINEERING_LIMITS','NO_AUTOMATIC_APPLICATION_OR_LEGAL_LIMIT_ASSESSMENT']});
}

// Original PK consumer's regional strategy. Current modeled P/K/S table
// outputs do not imply a verified method or all pre-sowing tasks completed.
function manitobaPK({test_only,program,evidence,site,soil,inputs,p_fertilizer}){
 const t=evidence?.decision_cutoff,p=program?.payload,base={...mbNutrientFlagsV1,source:{...mb},source_parameters_sha256:mbHash,regional_method:'MANITOBA_PKS_TABLE6_SIDE_BAND_REFERENCE_V1'};
 const finish=x=>({...x,result_sha256:mbDigest(x)}),stop=(reason,missing_inputs)=>finish({...base,status:'NOT_EVALUATED',reason,missing_inputs,phosphorus:null,potassium:null,sulphur:null});
 if(!mbNutrientProgramV1(test_only,program,evidence)||!mbNutrientSiteV1(site,program,t))return stop('MANITOBA_PKS_SOURCE_OR_SCOPE_NOT_ESTABLISHED',['CURRENT_LOCAL_SOURCE_AND_SCOPE']);
 // PK previously has no stage input. It consumes a separately hash-sealed
 // model current stage from its existing complete placement ledger.
 const stage=inputs?.stage;
 if(!mbNutrientModelStageV1(stage,site,program,t))return stop('MANITOBA_PRE_SOWING_STAGE_NOT_ESTABLISHED',['CURRENT_MODEL_STAGE']);
 const pv=mbNutrientSampleV1(soil,'p',program,t,site,stage),kv=mbNutrientSampleV1(soil,'k',program,t,site,stage),sv=mbNutrientSampleV1(soil,'s',program,t,site,stage);
 const pr=mbNutrientTablePointV1(mb.p_table_6_sideband_lb_ac,pv,20),kr=mbNutrientTablePointV1(mb.k_table_6_sideband_lb_ac,kv,200),sr=mbNutrientTablePointV1(mb.s_table_6_lb_ac,sv,40);
 const ledger=mbNutrientRecordV1(soil,program,t)&&mbNutrientRecordV1(inputs,program,t)&&inputs.semantics==='INDEPENDENT_COMPLETE_MODEL_NUTRIENT_LEDGER_NOT_REAL_INPUTS'&&inputs.boundary_sha256===site.boundary_sha256&&inputs.model_calendar_sha256===site.model_calendar_sha256&&inputs.soil_sample_ref===soil?.fact_id&&inputs.soil_sample_sha256===soil?.content_sha256&&inputs.complete===true&&inputs.credit_provenance_verified===true&&inputs.no_other_unmodeled_nutrient_sources===true&&inputs.p_k_placement==='SIDE_BANDED'&&mbNum(inputs.committed_sideband_p2o5_lb_ac)&&mbNum(inputs.committed_sideband_k2o_lb_ac)&&inputs.committed_s_lb_ac===0;
 if(!ledger)return stop('MANITOBA_PKS_COMPLETE_PLACEMENT_LEDGER_NOT_ESTABLISHED',['EXACT_PLACEMENT_LEDGER']);
 const get=(x,c)=>x===null?null:Math.max(0,x-c),pRemain=get(pr,inputs.committed_sideband_p2o5_lb_ac),kRemain=get(kr,inputs.committed_sideband_k2o_lb_ac),sRemain=sr===null?null:sr;
 const kg=x=>x===null?null:mbRound(x*mb.lb_ac_to_kg_ha),pKg=kg(pRemain),label=mbNutrientRecordV1(p_fertilizer,program,t)&&p_fertilizer.semantics==='INDEPENDENT_MODELED_FERTILIZER_LABEL_NOT_REAL_CERTIFICATION'&&typeof p_fertilizer.product_label==='string'&&p_fertilizer.product_label.trim()===p_fertilizer.product_label&&p_fertilizer.product_label.length>0&&mbNum(p_fertilizer.p2o5_mass_pct)&&p_fertilizer.p2o5_mass_pct>0&&p_fertilizer.p2o5_mass_pct<=100&&p_fertilizer.n_mass_pct===0&&p_fertilizer.k2o_mass_pct===0&&p_fertilizer.s_mass_pct===0;
 const status=x=>x===null?'NOT_EVALUATED':x===0?'NO_REMAINING_INPUT_IN_EXACT_TABLE_REFERENCE':'INPUT_REFERENCE_REQUIRED';
 const micro=mbMicronutrientDiagnosticV1(site,soil,program,t,stage);
 return finish({...base,status:'REFERENCE_EVALUATED',scope:evidence.scope,program_fact_id:program.fact_id,season_id:p.season_id,input_sha256:evidence.input_sha256,decision_cutoff:t,product_type:'GRAIN_MAIZE',refs:{site:mbId(site),stage:mbId(stage),soil:mbId(soil),inputs:mbId(inputs),p_fertilizer:label?mbId(p_fertilizer):null},
  phosphorus:{olsen_p_ppm:pv,sideband_reference_lb_p2o5_ac:pr,remaining_sideband_lb_p2o5_ac:pRemain,remaining_sideband_kg_p2o5_ha:pKg,prerequisite_reference_status:status(pRemain),candidate:pRemain>0?{kind:'BASE_FERTILIZATION',timing:'AT_SOWING_SIDE_BANDED_REFERENCE',placement:'SIDE_BAND_REFERENCE_ONLY',p2o5_kg_ha:pKg,product_label:label?p_fertilizer.product_label:null,product_rate_kg_ha:label?mbRound(pKg/(p_fertilizer.p2o5_mass_pct/100)):null}:null},
  potassium:{ammonium_acetate_k_ppm:kv,sideband_reference_lb_k2o_ac:kr,remaining_sideband_lb_k2o_ac:kRemain,remaining_sideband_kg_k2o_ha:kg(kRemain),prerequisite_reference_status:status(kRemain),candidate:null},
  sulphur:{water_soluble_so4_s_lb_ac:sv,reference_lb_s_ac:sr,remaining_lb_s_ac:sRemain,remaining_kg_s_ha:kg(sRemain),prerequisite_reference_status:status(sRemain),candidate:null},
  ...(micro!==undefined?{micronutrient_reference:micro}:{}),
  missing_inputs:[...(pr===null?['EXACT_OLSEN_P_0_6IN_TABLE_POINT']:[]),...(kr===null?['EXACT_AMMONIUM_ACETATE_K_0_6IN_TABLE_POINT']:[]),...(sr===null?['EXACT_WATER_SOLUBLE_SO4_S_0_24IN_TABLE_POINT']:[]),...(pRemain>0&&!label?['SINGLE_P_FERTILIZER_LABEL']:[]),...(kRemain>0?['K_OPERATION_METHOD_AND_RESOURCE_NOT_ESTABLISHED']:[]),...(sRemain>0?['S_OPERATION_METHOD_AND_RESOURCE_NOT_ESTABLISHED']:[]),...(micro===undefined?['CURRENT_MICRONUTRIENT_AND_OTHER_REQUIRED_PRECONDITIONS_REVIEW']:micro.status==='NO_CURRENT_CRITICAL_OR_MARGINAL_SIGNAL_IN_TABLE7_TESTED_MODEL_DOMAIN'?[]:['CURRENT_LOCAL_MICRONUTRIENT_REVIEW_REQUIRED']),'CURRENT_REGULATORY_AND_OPERATIONAL_LIMITS'],
  limitations:['EXACT_MODEL_TABLE6_POINT_ONLY_NO_REAL_LAB_EQUIVALENCE','P_SIDE_BAND_NOT_NL_ROW_OR_SEED_PLACED','NO_K_OR_S_EXECUTION_CANDIDATE','NO_AUTOMATIC_APPLICATION_OR_ALL_PREREQUISITE_ASSERTION']});
}
