import {createHash} from 'node:crypto';
import {evaluateNlGrainMaizeSowingV1} from './nl-grain-maize-sowing-v1.mjs';
import {evaluateMaizeIrrigationReferenceV1} from './maize-irrigation-reference-v1.mjs';
import {evaluateNlMaizeNReferenceV1} from './nl-maize-n-reference-v1.mjs';
import {evaluateNlMaizeNReferenceV1 as evaluateHistoricalNmin} from './nl-maize-n-reference-v1-historical-evaluator-v1.mjs';
import {cbgvTable36Pin,evaluateNlMaizePKReferenceV1} from './nl-maize-pk-reference-v1.mjs';
import {GEOX_PRODUCTION_KNOWLEDGE_CATALOG_VERSION,GEOX_PRODUCTION_KNOWLEDGE_CATALOG_VERSION_V2,resolveGeoxProductionKnowledgeV1,resolveGeoxProductionKnowledgeV2} from './manager-production-science-source-catalog-v1.mjs';
const canonical=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(canonical).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
const digest=v=>createHash('sha256').update(canonical(v)).digest('hex');
const versions=Object.freeze({sowing:'ADR#241/c3bb3f79969a6b3949c2b7b9fbeb4065bd577989',irrigation:'ADR#242/e143403b49929b3e2f97dfc862bc35a74b183edd',nitrogen:'ADR#243/01e5a8892dd021e2b3e5138c6e3fb7552679a625',phosphorus_potassium:'ADR#244/32fc5b6d552efdf90d0f082fe470c6e7681f44d1'});
// Only called with independent server-resolved source records from the existing
// Manager Basis composition. No authorization is inferred from these values.
// Bind publisher evidence only after independent site approval. Neither an
// NL country hint nor the retained geography-only archive grants eligibility.
export function resolveManagerTable36Pin(site,crop_code,product_type){
 if(site?.region!=='NL'||site.reference_applicability!=='NL_MAIZE_PK_METHOD_CONFIRMED'||
    site.source_catalog_version!==GEOX_PRODUCTION_KNOWLEDGE_CATALOG_VERSION_V2)return null;
 const route=resolveGeoxProductionKnowledgeV2({country_code:site.region,
  agricultural_region_code:site.agricultural_region_code,agricultural_region_name:site.agricultural_region_name,
  crop_code,product_type}).routes.phosphorus_potassium;
 if(!route.source_id||route.source_rights!=='ADVICE_REUSE_ALLOWED_WITH_ATTRIBUTION'||
    site.source_rights_status!==route.source_rights||site.source_id!==route.source_id||
    site.source_version!==route.source_version||site.source_manifest_sha256!==route.source_manifest_sha256||
    site.source_attribution!==route.source_attribution)return null;
 return cbgvTable36Pin;
}

export function computeManagerProductionScienceReferenceV1(program,evidence,inputs,tablePin=null){
 return compute(program,evidence,inputs,tablePin,evaluateNlMaizeNReferenceV1);
}
// Exact old-result reconstruction only; accepted exclusively after matching
// the original persisted envelope digest, not as a current recommendation.
export function reconstructManagerHistoricalNminReferenceV1(program,evidence,inputs,tablePin=null){
 return compute(program,evidence,inputs,tablePin,evaluateHistoricalNmin);
}
function compute(program,evidence,inputs,tablePin,evaluateN){
 const common={test_only:true,program,evidence};
 const s=inputs?.sowing??{},n=inputs?.nitrogen??{},pk=inputs?.phosphorus_potassium??{},i=inputs?.irrigation??{};
 const results={
  sowing:evaluateNlGrainMaizeSowingV1({...s,...common}),
  nitrogen:evaluateN({...n,...common}),
  phosphorus_potassium:evaluateNlMaizePKReferenceV1({...pk,...common},tablePin),
  irrigation:evaluateMaizeIrrigationReferenceV1({test_only:true,program,scope:i.scope,decision_cutoff:evidence.decision_cutoff,context:i.context})
 };
 const candidates=[],area=program.payload.targets?.planned_area_ha??null;
 const usable=r=>r?.test_only===true&&r.action_authority===false&&r.scientific_qualification==='NOT_ESTABLISHED'&&r.program_fact_id===program.fact_id;
 const add=(id,source,measure,details)=>candidates.push({candidate_id:id,source,source_result_sha256:digest(results[source]),measure,details,action_authority:false});
 const sw=results.sowing,reviewedSowing=s.reviewed_reference!==undefined;
 if(usable(sw)&&sw.measure)add('SOWING_REFERENCE','sowing',{...sw.measure,condition:sw.candidate_windows.length?'REFERENCE_WINDOW_REVIEW_REQUIRED':'REFERENCE_RATE_ONLY_WAIT_OR_CHECK_CONDITIONS'},{candidate_windows:sw.candidate_windows,seed_requirements:sw.seed_requirements,missing_inputs:sw.missing_inputs});
 const nr=results.nitrogen,nc=nr.candidate;
 if(usable(nr)&&nc){
  const label=nr.refs?.fertilizer&&typeof n.fertilizer?.product_label==='string'&&n.fertilizer.product_label.trim()===n.fertilizer.product_label&&n.fertilizer.product_label.length<=256?n.fertilizer.product_label:null;
  const kind=nc.kind==='TOPDRESSING'?'TOP_DRESSING':'BASE_FERTILIZATION';
  add(kind==='TOP_DRESSING'?'N_TOP_REFERENCE':'N_BASE_REFERENCE','nitrogen',{kind,area_ha:area,condition:'N_REFERENCE_ONLY_VERIFY_LOCAL_METHOD_AND_CURRENT_LIMITS',product_label:label,product_rate_kg_per_ha:label?nc.product_rate_kg_ha:null},{effective_n_range_kg_ha:nc.effective_n_range_kg_ha,product_rate_range_kg_ha:nc.product_rate_range_kg_ha,timing:nc.timing,...(nr.regional_method==='MANITOBA_N_TABLE5_SPRING_BANDED_REFERENCE_V1'?{placement:nc.placement}:{}),missing_inputs:nr.missing_inputs});
 }
 const pr=results.phosphorus_potassium,pc=pr.phosphorus?.candidate;
 if(usable(pr)&&pc)add('P_BASE_REFERENCE','phosphorus_potassium',{kind:'BASE_FERTILIZATION',area_ha:area,condition:pr.regional_method==='MANITOBA_PKS_TABLE6_SIDE_BAND_REFERENCE_V1'?'P_SIDE_BAND_REFERENCE_ONLY_VERIFY_LOCAL_METHOD_AND_CURRENT_LIMITS':'P_ROW_REFERENCE_ONLY_VERIFY_PLACEMENT_AND_CURRENT_LIMITS',product_label:pc.product_label,product_rate_kg_per_ha:pc.product_rate_kg_ha},{placement:pc.placement,...(pr.regional_method==='MANITOBA_PKS_TABLE6_SIDE_BAND_REFERENCE_V1'?{timing:pc.timing}:{}),p2o5_kg_ha:pc.p2o5_kg_ha,missing_inputs:pr.missing_inputs});
 const ir=results.irrigation;
 if(usable(ir)&&ir.candidate_work?.length)add('IRRIGATION_REVIEW','irrigation',{kind:'IRRIGATION',area_ha:area,condition:'IRRIGATION_REVIEW_ONLY_NO_GROSS_RATE_ESTABLISHED',gross_depth_mm:null},{review:ir.candidate_work,points:ir.points});
 const catalogSite=[s.site,n.site,pk.site].find(x=>[GEOX_PRODUCTION_KNOWLEDGE_CATALOG_VERSION,GEOX_PRODUCTION_KNOWLEDGE_CATALOG_VERSION_V2].includes(x?.source_catalog_version));
 const knowledgeCatalog=catalogSite?(catalogSite.source_catalog_version===GEOX_PRODUCTION_KNOWLEDGE_CATALOG_VERSION_V2?resolveGeoxProductionKnowledgeV2({country_code:catalogSite.region==='UNKNOWN'?null:catalogSite.region,agricultural_region_code:catalogSite.agricultural_region_code??null,agricultural_region_name:catalogSite.agricultural_region_name??null,crop_code:evidence.crop_code,product_type:evidence.product_type}):resolveGeoxProductionKnowledgeV1({country_code:catalogSite.region,crop_code:evidence.crop_code,product_type:evidence.product_type})):null;
 const {sowing:_catalogSowing,...nonSowingCatalogRoutes}=knowledgeCatalog?.routes??{};
 const result={semantics:'SCIENCE_REFERENCE_CANDIDATES_NOT_EXECUTION',program_fact_id:program.fact_id,season_id:program.payload.season_id,production_evidence_sha256:evidence.input_sha256,source_versions:{...versions,...(n.site?.region==='CA-MB'?{nitrogen:'MANITOBA_N_TABLE5_SPRING_BANDED_REFERENCE_V1'}:{}),...(pk.site?.region==='CA-MB'?{phosphorus_potassium:'MANITOBA_PKS_TABLE6_SIDE_BAND_REFERENCE_V1'}:{}),...(reviewedSowing?{sowing:'GEOX_REVIEWED_CUSTOMER_SOWING_V1'}:s.site?.region==='CA-MB'?{sowing:'MANITOBA_GRAIN_ORDINARY_TARGET_STAND_REFERENCE_V1'}:{})},...(knowledgeCatalog?{source_catalog_version:catalogSite.source_catalog_version,source_catalog_sha256:knowledgeCatalog.catalog_sha256,source_artifact_status:knowledgeCatalog.source_artifact_status,source_routes:reviewedSowing?nonSowingCatalogRoutes:knowledgeCatalog.routes,knowledge_source_versions:{region:catalogSite.region_source_version??null,knowledge_catalog:catalogSite.source_catalog_version,...(reviewedSowing?{}:{sowing:'ADR#241/d005531d924278d8358644acf776760cfacdb235'}),knowledge_catalog:'ADR#240/afee2800d57ec158948c797a30eef789efb7dbf2',nitrogen:'ADR#243/525a5228d53ce33f34300e4fc5c7855326162298',phosphorus_potassium:'ADR#244/5c3dd09526a0c7ac74784a819241c64892e0fa8f'} }:{ }),results,candidates,test_only:true,production_eligible:false,scientific_qualification:'NOT_ESTABLISHED',action_authority:false};
 return {...result,result_sha256:digest(result)};
}


// Existing independent ADR retrospective soybean population reference.
// Source identity was actually reproduced from the retained ADR benchmark
// run-decision-result-v1.mjs (e5ad09df), not newly derived from a maize
// threshold or a seed label. The admitted bundle can carry the original
// DecisionResult; the hash binds its full projection, rather than accepting
// an arbitrary rate under the same label. No field-level source equivalence,
// commercial reuse right, sowing depth or timeline is established here.
const SOY_DECISION_HASH='e7ba96730909b3d92aeb8d52913081471d556ca6f79f7218d3ef174fbc95f5a4';
const SOY_SOURCE_ARTIFACT='sha256:fd9d35b3d3dadc5ca1829e792689bb19690ed420efee101ddecf0f0082e3cc4d';
const SOY_METHOD='MSU_SOYBEAN_15IN_PLANTING_POPULATION_REFERENCE_V1';
const exactTime=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const exactDay=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const exactText=x=>typeof x==='string'&&x.trim()===x&&x.length>0;
const shaOk=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const scopeKeys=['tenant_id','project_id','group_id','field_id'];
export function computeManagerSoybeanEstablishmentReferenceV1(program,evidence,inputs){
 const p=program?.payload,cutoff=evidence?.decision_cutoff,s=inputs?.sowing??{};
 const safety={test_only:true,production_eligible:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED'};
 const scoped={scope:evidence?.scope??null,program_fact_id:program?.fact_id??null,season_id:p?.season_id??null,decision_cutoff:cutoff??null,...safety};
 const held=(kind,reason)=>({...scoped,kind,status:'NOT_EVALUATED',reasons:[reason],missing_inputs:[reason],measure:null,candidate_windows:[],candidate_work:[]});
 let sowing=held('SOWING','APPLICABLE_SOYBEAN_REFERENCE_NOT_ESTABLISHED');
 const sameScope=source=>scopeKeys.every(k=>exactText(p?.[k])&&source?.scope?.[k]===p[k]);
 const refOK=x=>{if(!x||!sameScope(x)||x.season_id!==p.season_id||x.program_fact_id!==program.fact_id||!exactText(x.fact_id)||!exactTime(x.issued_at)||x.issued_at>cutoff||!shaOk(x.content_sha256))return false;const {content_sha256,...body}=x;return digest(body)===content_sha256;};
 const {input_sha256,...body}=evidence??{};
 const seed=evidence?.seed,site=s.site,r=s.population_reference;
 if(!p||program.source!=='manager/field-program/v1'||p.status!=='DRAFT'||p.crop_code!=='SOYBEAN'||p.targets?.yield_target_basis?.product_type!=='SOYBEAN_GRAIN'||evidence?.crop_code!=='SOYBEAN'||evidence?.product_type!=='SOYBEAN_GRAIN'||
  !sameScope(evidence)||evidence.program_id!==p.program_id||evidence.program_fact_id!==program.fact_id||evidence.season_id!==p.season_id||
  !exactTime(cutoff)||!exactTime(program.occurred_at)||program.occurred_at>cutoff||input_sha256!==digest(body)||
  evidence.test_only!==true||evidence.action_authority!==false||evidence.semantics!=='MANAGER_DECLARED_INPUT_TRACE_ONLY')
  sowing=held('SOWING','SOYBEAN_PROGRAM_EVIDENCE_MISMATCH');
 else if(!seed||seed.crop_code!=='SOYBEAN'||!exactText(seed.variety_name)||seed.source_kind!=='RETAINED_ORIGINAL'||!shaOk(seed.original_sha256)||
   seed.original_sha256!==evidence.seasonal_ref?.original_sha256||!exactText(evidence.seasonal_ref?.fact_id))
  sowing=held('SOWING','EXACT_SOYBEAN_SEED_LABEL_NOT_ESTABLISHED');
 else if(!r)
  sowing=held('SOWING','APPLICABLE_SOYBEAN_REFERENCE_NOT_ESTABLISHED');
 else if(!refOK(site)||!refOK(r)||site.region!=='US'||site.agricultural_region_code!=='US-MI'||site.row_spacing_in!==15||
   site.reference_applicability!=='INDEPENDENT_SYNTHETIC_SOURCE_CONTEXT_ONLY'||
   site.method_id!==SOY_METHOD||!exactDay(site.season_start_date)||!exactDay(site.season_end_date)||site.season_start_date>site.season_end_date||
   !exactText(site.region_source_ref)||!exactText(site.row_spacing_source_ref)||site.region_source_ref===site.row_spacing_source_ref||
   site.test_only!==true||site.action_authority!==false||site.production_eligible!==false)
  sowing=held('SOWING','SOYBEAN_REGION_ROW_SPACING_METHOD_OR_SEASON_NOT_MATCHED');
 else if(r.schema!=='GEOX_RETAINED_SOYBEAN_ESTABLISHMENT_REFERENCE_V1'||r.source_use!=='INTERNAL_TEST_ONLY_RETAINED_RESEARCH_REFERENCE_NOT_COMMERCIAL'||
   r.method_id!==SOY_METHOD||r.source_artifact_hash!==SOY_SOURCE_ARTIFACT||r.season_start_date!==site.season_start_date||r.season_end_date!==site.season_end_date||
   r.test_only!==true||r.production_eligible!==false||r.action_authority!==false||r.crop_code!=='SOYBEAN'||r.product_type!=='SOYBEAN_GRAIN'||
   !exactTime(r.valid_until)||r.valid_until<=cutoff||digest(r.decision_result)!==SOY_DECISION_HASH)
  sowing=held('SOWING','SOYBEAN_REFERENCE_IDENTITY_RIGHTS_OR_VERSION_NOT_ESTABLISHED');
 else {
  const d=r.decision_result,params=d.structuredAction?.materialParameters;
  const rate=params?.length===1&&params[0].semanticId==='planting.population_seeds_per_acre'&&params[0].unit==='seed/acre'&&params[0].value?.type==='DECIMAL'&&/^[1-9]\d*$/.test(params[0].value.decimal)?Number(params[0].value.decimal):null;
  if(d.disposition==='ACT'&&d.humanApprovalAuthority==='NONE_DECISION_RESULT_IS_NOT_HUMAN_APPROVAL_AUTHORITY'&&d.machineExecutionAuthority==='NONE_DECISION_RESULT_IS_NOT_MACHINE_EXECUTION_AUTHORITY'&&rate!==null&&Number.isSafeInteger(rate)){
   sowing={...scoped,kind:'SOWING',status:'REFERENCE_EVALUATED',reasons:['RETROSPECTIVE_SCIENCE_REFERENCE_ONLY_NOT_CURRENT_FIELD_DECISION'],
    missing_inputs:['CURRENT_FIELD_AND_VARIETY_APPLICABILITY','SOYBEAN_SOWING_DEPTH_METHOD','SOYBEAN_SOWING_TIME_WINDOW_METHOD'],measure:null,candidate_windows:[],candidate_work:[],
    population_reference:{semantics:'HISTORICAL_ADR_RECOMMENDATION_NOT_ACTUAL_PLANTING_OR_CURRENT_PRESCRIPTION',quantity:rate,unit:'seed/acre',crop_code:'SOYBEAN',
     region:'US-MI',row_spacing_in:site.row_spacing_in,method_id:SOY_METHOD,source_id:'MSU_EXTENSION_SOYBEAN_PLANTING_POPULATION_RECOMMENDATION',
     source_artifact_hash:SOY_SOURCE_ARTIFACT,source_url:'https://www.canr.msu.edu/news/soybean_planting_populations_affect_soybean_yields_and_profitability_in_mic',
     decision_result_ref:d.decisionResultRef,reference_fact_id:r.fact_id,reference_sha256:r.content_sha256,site_fact_id:site.fact_id,site_sha256:site.content_sha256,
     source_use:r.source_use,seed_fact_id:evidence.seasonal_ref.fact_id,action_authority:false}};
  }
 }
 const result={semantics:'SCIENCE_REFERENCE_CANDIDATES_NOT_EXECUTION',program_fact_id:program?.fact_id??null,season_id:p?.season_id??null,
  production_evidence_sha256:input_sha256??null,source_versions:{sowing:'SOYBEAN_ESTABLISHMENT_RETAINED_REFERENCE_V1'},
  results:{sowing,nitrogen:held('NITROGEN','SOYBEAN_NUTRIENT_METHOD_NOT_ESTABLISHED'),phosphorus_potassium:held('PHOSPHORUS_POTASSIUM','SOYBEAN_NUTRIENT_METHOD_NOT_ESTABLISHED'),irrigation:held('IRRIGATION','SOYBEAN_ROOT_ZONE_AND_STAGE_METHOD_NOT_ESTABLISHED')},
  candidates:[],...safety};
 return {...result,result_sha256:digest(result)};
}
