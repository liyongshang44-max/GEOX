// Regional table/profile for the EXISTING maize nutrient evaluators. No
// interpolation, lab crosswalk, assumption of missing credit, or actuation.
import {createHash} from 'node:crypto';
const stable=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(stable).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
export const digestMbNutrientV1=v=>createHash('sha256').update(stable(v)).digest('hex');
const hash=v=>createHash('sha256').update(v).digest('hex');
const frozenRows=rows=>Object.freeze(Object.fromEntries(Object.entries(rows).map(([k,v])=>[k,Array.isArray(v)?Object.freeze(v):v])));
export const MANITOBA_GRAIN_NUTRIENT_PROFILE_V1=Object.freeze({
 id:'MANITOBA-GRAIN-CORN-NUTRIENT-TABLES-5-6',version:'2026-06-17.RETRIEVED-2026-12-28.V1',
 region:'CA-MB',crop_code:'CORN',product_type:'GRAIN_MAIZE',
 source_url:'https://www.gov.mb.ca/agriculture/crops/crop-management/grain-corn/corn-soil-nutrition-and-fertilizers.html',
 source_sha256:'252f92d8c53b52ac930dd38de639dd965f7dc93e4454de76b99aaeb5a85d1f90',
 method_url:'https://www.gov.mb.ca/agriculture/crops/soil-fertility/soil-fertility-guide/fertilizer-recommendation-guidelines.html',
 method_sha256:'5970a8bc650a24ad2ad3947687be45a24e76e4e6059549576f5aa6b800f0c9ed',
 copyright_url:'https://gov.mb.ca/legal/copyright.html',copyright_sha256:'bce75d2d4fb17083a77615b102c23881adfc0dd080071a6b3bee93277dc00902',
 rights_url:'https://www.gov.mb.ca/asset_library/en/legal/OpenMB-Information-Data-Use-Licence.pdf',rights_sha256:'50ca4d7aa0ff9d2a8eebfe6acd1fb4faaca4c4225c78ff3c0a7dbfcd159f5bae',
 rights:'OPENMB_1_0_PROVINCIAL_GUIDANCE_ONLY_THIRD_PARTY_EXCLUDED',attribution:'Contains information from the Government of Manitoba, licensed under the OpenMB Information and Data Use License (Manitoba.ca/OpenMB)',
 // Explicit table cells only. P rows specifying lb/ac without ppm are not
 // silently converted or interpolated. Above-last-row cases only where '+'
 // is actually printed. N recommendations are SPRING BANDED, not NL broadcast.
 grain_yield_bu_ac:Object.freeze([130,115,100,85]),
 n_table_5_lb_ac:frozenRows({20:[260,205,150,95],30:[225,170,115,60],40:[200,145,90,35],50:[170,115,60,5],60:[140,85,30,0],70:[110,55,0,0],80:[80,25,0,0],90:[55,0,0,0],100:[25,0,0,0]}),
 p_table_6_sideband_lb_ac:frozenRows({0:40,5:40,10:30,15:15,20:10,'20+':10}),
 k_table_6_sideband_lb_ac:frozenRows({0:100,25:90,50:80,75:75,100:65,125:55,150:50,175:40,200:30,'200+':0}),
 s_table_6_lb_ac:frozenRows({0:20,5:20,10:20,15:20,20:20,25:20,30:0,35:0,40:0,'40+':0}),
 methods:Object.freeze({
  n:Object.freeze({id:'MB_WATER_SOLUBLE_NO3_N_0_24IN_LB_AC',analyte:'NO3_N',method:'WATER_SOLUBLE_NITRATE_N',unit:'lb_N/ac',top_in:0,bottom_in:24}),
  p:Object.freeze({id:'MB_OLSEN_P_0_6IN_PPM',analyte:'EXTRACTABLE_P',method:'OLSEN_SODIUM_BICARBONATE',unit:'ppm',top_in:0,bottom_in:6}),
  k:Object.freeze({id:'MB_AMMONIUM_ACETATE_K_0_6IN_PPM',analyte:'EXCHANGEABLE_K',method:'AMMONIUM_ACETATE_EXCHANGE',unit:'ppm',top_in:0,bottom_in:6}),
  s:Object.freeze({id:'MB_WATER_SOLUBLE_SO4_S_0_24IN_LB_AC',analyte:'SO4_S',method:'WATER_SOLUBLE_SULPHATE_S',unit:'lb_S/ac',top_in:0,bottom_in:24})
 }),
 lb_ac_to_kg_ha:0.45359237/0.40468564224
});
export const MANITOBA_GRAIN_NUTRIENT_PROFILE_SHA256_V1=digestMbNutrientV1(MANITOBA_GRAIN_NUTRIENT_PROFILE_V1);
// A fresh, separately pinned diagnostic profile; do not change the old
// Table5/6 manifest or the result hash of already-retained scope records.
// Source Table7 is a response-risk screen, not a no-fertilizer prescription.
export const MANITOBA_GRAIN_MICRONUTRIENT_DIAGNOSTIC_PROFILE_V1=Object.freeze({
 id:'MANITOBA-GRAIN-CORN-TABLE7-DTPA-RISK-SCREEN',version:'2026-06-17.RETRIEVED-2026-12-28.V1',
 nutrient_profile_sha256:MANITOBA_GRAIN_NUTRIENT_PROFILE_SHA256_V1,
 source_sha256:MANITOBA_GRAIN_NUTRIENT_PROFILE_V1.source_sha256,method_sha256:MANITOBA_GRAIN_NUTRIENT_PROFILE_V1.method_sha256,
 domain:'ORDINARY_MINERAL_SOIL_NOT_PEAT',semantics:'LOCAL_DTPA_CRITICAL_AND_MARGINAL_RESPONSE_SIGNAL_SCREEN_NOT_DOSE_OR_REAL_SUFFICIENCY',
 methods:Object.freeze(Object.fromEntries(Object.entries({cu:['CU',0.2,0.4],fe:['FE',4.5,null],mn:['MN',1.0,null],zn:['ZN',0.5,1.0]}).map(([k,[a,c,m]])=>[k,Object.freeze({id:'MB_DTPA_'+a+'_0_6IN_PPM',analyte:'EXTRACTABLE_'+a,method:'DTPA',unit:'ppm',top_in:0,bottom_in:6,critical_ppm:c,marginal_upper_ppm:m})])))
});
export const MANITOBA_GRAIN_MICRONUTRIENT_DIAGNOSTIC_PROFILE_SHA256_V1=digestMbNutrientV1(MANITOBA_GRAIN_MICRONUTRIENT_DIAGNOSTIC_PROFILE_V1);
export function verifyManitobaGrainNutrientOriginalsV1(b){try{return [['source','source_sha256'],['method','method_sha256'],['copyright','copyright_sha256'],['rights','rights_sha256']].every(([a,c])=>b[a]?.byteLength>0&&hash(b[a])===MANITOBA_GRAIN_NUTRIENT_PROFILE_V1[c]);}catch{return false;}}
const keys=['tenant_id','project_id','group_id','field_id'],txt=x=>typeof x==='string'&&x.trim()===x&&x.length>0,sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export const mbNutrientTimeV1=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
export const mbNutrientNumV1=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const same=(a,p)=>keys.every(k=>txt(a?.[k])&&a[k]===p[k]);
export const mbNutrientFlagsV1={test_only:true,production_eligible:false,physical_execution:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED'};
export const mbNutrientIdentityV1=x=>({fact_id:x.fact_id,content_sha256:x.content_sha256});
export const mbNutrientRoundV1=x=>Math.round(x*1e6)/1e6;
export function mbNutrientRecordV1(x,program,t){
 if(!x)return false;const {content_sha256,...body}=x,p=program.payload;
 return same(x.scope,p)&&x.season_id===p.season_id&&x.program_id===p.program_id&&x.program_fact_id===program.fact_id&&txt(x.fact_id)&&sha(content_sha256)&&digestMbNutrientV1(body)===content_sha256&&mbNutrientTimeV1(x.issued_at)&&x.issued_at<=t&&mbNutrientTimeV1(x.valid_until)&&t<x.valid_until&&x.test_only===true&&x.physical_execution===false&&x.action_authority===false&&txt(x.source_ref)&&txt(x.source_approval_ref)&&x.source_lane==='INDEPENDENT_SIMULATED_DEV_ONLY';
}
export function mbNutrientProgramV1(test_only,program,evidence){
 const p=program?.payload,t=evidence?.decision_cutoff;if(test_only!==true||!p||program.source!=='manager/field-program/v1'||p?.status!=='DRAFT'||p.crop_code!=='CORN'||p.targets?.yield_target_basis?.product_type!=='GRAIN_MAIZE'||evidence?.product_type!=='GRAIN_MAIZE'||evidence.crop_code!=='CORN'||!same(evidence.scope,p)||!txt(program.fact_id)||!txt(p.program_id)||!txt(p.season_id)||evidence.program_fact_id!==program.fact_id||evidence.program_id!==p.program_id||evidence.season_id!==p.season_id||!mbNutrientTimeV1(t)||!mbNutrientTimeV1(program.occurred_at)||program.occurred_at>t)return false;
 const {input_sha256,...body}=evidence;return digestMbNutrientV1(body)===input_sha256&&evidence.semantics==='MANAGER_DECLARED_INPUT_TRACE_ONLY'&&evidence.test_only===true&&evidence.action_authority===false;
}
export function mbNutrientSiteV1(site,program,t){
 const m=MANITOBA_GRAIN_NUTRIENT_PROFILE_V1;
 return mbNutrientRecordV1(site,program,t)&&site.region==='CA-MB'&&site.reference_applicability==='MANITOBA_GRAIN_NUTRIENT_TABLE_REFERENCE_CONFIRMED'&&site.source_manifest_sha256===MANITOBA_GRAIN_NUTRIENT_PROFILE_SHA256_V1&&site.source_content_sha256===m.source_sha256&&site.source_method_sha256===m.method_sha256&&site.source_version===m.version&&site.source_rights_status===m.rights&&site.source_attribution===m.attribution&&site.source_bytes_retained===true&&txt(site.boundary_ref)&&sha(site.boundary_sha256)&&txt(site.region_support_ref)&&sha(site.region_support_sha256)&&txt(site.model_calendar_ref)&&sha(site.model_calendar_sha256)&&site.scientific_qualification==='NOT_ESTABLISHED';
}
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&mbNutrientTimeV1(x+'T00:00:00.000Z');
export function mbNutrientModelStageV1(stage,site,program,t){
 return mbNutrientRecordV1(stage,program,t)&&stage.phase==='PRE_SOWING'&&stage.semantics==='INDEPENDENT_MODEL_CALENDAR_CURRENT_PRE_SOWING'&&stage.model_calendar_sha256===site.model_calendar_sha256&&day(stage.modeled_day)&&stage.sowing_observed==='NOT_SOWN';
}
// No actual lab identity or method equivalence is asserted. A model can
// independently provide direct virtual output of exactly the named test, not
// use another analyte, an uncalibrated sensor, or a manager-typed claim.
export function mbNutrientSampleV1(report,which,program,t,site,stage){
 const m=MANITOBA_GRAIN_NUTRIENT_PROFILE_V1.methods[which]??MANITOBA_GRAIN_MICRONUTRIENT_DIAGNOSTIC_PROFILE_V1.methods[which],r=report?.[which]??report;
 if(!m)return null;
 if(!mbNutrientRecordV1(report,program,t)||report.source_approval_ref===site.source_approval_ref||report.semantics!=='INDEPENDENT_DIRECT_MODELED_LOCAL_SOIL_TEST_OUTPUT_NOT_LAB_CERTIFICATION'||report.representative!==true||report.laboratory_identity_verified!==false||report.method_equivalence_claimed!==false||report.boundary_sha256!==site.boundary_sha256||report.model_calendar_sha256!==site.model_calendar_sha256||!day(report.modeled_sample_day)||report.modeled_sample_day>=stage.modeled_day||!mbNutrientTimeV1(report.actual_retained_at)||report.actual_retained_at!==report.issued_at||report.sample_period!=='FALL_BEFORE_CURRENT_MODEL_SOWING_SEASON'||Number(stage.modeled_day.slice(0,4))!==Number(report.modeled_sample_day.slice(0,4))+1||!['09','10','11'].includes(report.modeled_sample_day.slice(5,7))||report.sample_support!=='REPRESENTATIVE_MODEL_FIELD_COMPOSITE_15_20_CORES_FULL_DEPTH'||!txt(report.sample_support_ref)||!sha(report.sample_support_sha256))return null;
 return r?.method_profile_id===m.id&&r.analyte===m.analyte&&r.method===m.method&&r.unit===m.unit&&r.depth_top_in===m.top_in&&r.depth_bottom_in===m.bottom_in&&mbNutrientNumV1(r.value)?r.value:null;
}
export function mbNutrientTablePointV1(table,value,last){return mbNutrientNumV1(value)?Object.hasOwn(table,value)?table[value]:value>last&&Object.hasOwn(table,last+'+')?table[last+'+']:null:null;}

// Only opt-in fresh source records can produce this finite diagnostic. Exact
// table boundaries are conservatively review-required. No result means zero.
export function mbMicronutrientDiagnosticV1(site,soil,program,t,stage){
 const p=MANITOBA_GRAIN_MICRONUTRIENT_DIAGNOSTIC_PROFILE_V1,profile_sha256=MANITOBA_GRAIN_MICRONUTRIENT_DIAGNOSTIC_PROFILE_SHA256_V1;
 if(site?.micronutrient_review_version===undefined)return undefined;
 const known=site.micronutrient_review_version==='MANITOBA_LIMITED_PRE_SOWING_PRECONDITIONS_V1'&&site.micronutrient_profile_sha256===profile_sha256&&site.micronutrient_domain===p.domain&&soil?.micronutrient_domain===p.domain;
 const metrics=Object.entries(p.methods).map(([key,m])=>{
  const value=known?mbNutrientSampleV1(soil,key,program,t,site,stage):null,limit=m.marginal_upper_ppm??m.critical_ppm;
  return {key,method_profile_id:m.id,value_ppm:value,critical_ppm:m.critical_ppm,marginal_upper_ppm:m.marginal_upper_ppm,status:value===null?'NOT_EVALUATED':value<=limit?'CRITICAL_OR_MARGINAL_SIGNAL_REVIEW_REQUIRED':'NO_TABLE7_CURRENT_RESPONSE_SIGNAL'};
 });
 const status=metrics.some(m=>m.status==='CRITICAL_OR_MARGINAL_SIGNAL_REVIEW_REQUIRED')?'CURRENT_MICRONUTRIENT_REVIEW_REQUIRED':metrics.some(m=>m.status==='NOT_EVALUATED')?'NOT_EVALUATED':'NO_CURRENT_CRITICAL_OR_MARGINAL_SIGNAL_IN_TABLE7_TESTED_MODEL_DOMAIN';
 return {profile_sha256,status,domain:known?p.domain:null,soil_ref:known?mbNutrientIdentityV1(soil):null,metrics,semantics:p.semantics,...mbNutrientFlagsV1};
}
