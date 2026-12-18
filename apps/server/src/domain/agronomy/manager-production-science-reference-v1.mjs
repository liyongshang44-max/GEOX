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
  add(kind==='TOP_DRESSING'?'N_TOP_REFERENCE':'N_BASE_REFERENCE','nitrogen',{kind,area_ha:area,condition:'N_REFERENCE_ONLY_VERIFY_LOCAL_METHOD_AND_CURRENT_LIMITS',product_label:label,product_rate_kg_per_ha:label?nc.product_rate_kg_ha:null},{effective_n_range_kg_ha:nc.effective_n_range_kg_ha,product_rate_range_kg_ha:nc.product_rate_range_kg_ha,timing:nc.timing,missing_inputs:nr.missing_inputs});
 }
 const pr=results.phosphorus_potassium,pc=pr.phosphorus?.candidate;
 if(usable(pr)&&pc)add('P_BASE_REFERENCE','phosphorus_potassium',{kind:'BASE_FERTILIZATION',area_ha:area,condition:'P_ROW_REFERENCE_ONLY_VERIFY_PLACEMENT_AND_CURRENT_LIMITS',product_label:pc.product_label,product_rate_kg_per_ha:pc.product_rate_kg_ha},{placement:pc.placement,p2o5_kg_ha:pc.p2o5_kg_ha,missing_inputs:pr.missing_inputs});
 const ir=results.irrigation;
 if(usable(ir)&&ir.candidate_work?.length)add('IRRIGATION_REVIEW','irrigation',{kind:'IRRIGATION',area_ha:area,condition:'IRRIGATION_REVIEW_ONLY_NO_GROSS_RATE_ESTABLISHED',gross_depth_mm:null},{review:ir.candidate_work,points:ir.points});
 const catalogSite=[s.site,n.site,pk.site].find(x=>[GEOX_PRODUCTION_KNOWLEDGE_CATALOG_VERSION,GEOX_PRODUCTION_KNOWLEDGE_CATALOG_VERSION_V2].includes(x?.source_catalog_version));
 const knowledgeCatalog=catalogSite?(catalogSite.source_catalog_version===GEOX_PRODUCTION_KNOWLEDGE_CATALOG_VERSION_V2?resolveGeoxProductionKnowledgeV2({country_code:catalogSite.region==='UNKNOWN'?null:catalogSite.region,agricultural_region_code:catalogSite.agricultural_region_code??null,agricultural_region_name:catalogSite.agricultural_region_name??null,crop_code:evidence.crop_code,product_type:evidence.product_type}):resolveGeoxProductionKnowledgeV1({country_code:catalogSite.region,crop_code:evidence.crop_code,product_type:evidence.product_type})):null;
 const {sowing:_catalogSowing,...nonSowingCatalogRoutes}=knowledgeCatalog?.routes??{};
 const result={semantics:'SCIENCE_REFERENCE_CANDIDATES_NOT_EXECUTION',program_fact_id:program.fact_id,season_id:program.payload.season_id,production_evidence_sha256:evidence.input_sha256,source_versions:{...versions,...(reviewedSowing?{sowing:'GEOX_REVIEWED_CUSTOMER_SOWING_V1'}:{})},...(knowledgeCatalog?{source_catalog_version:catalogSite.source_catalog_version,source_catalog_sha256:knowledgeCatalog.catalog_sha256,source_artifact_status:knowledgeCatalog.source_artifact_status,source_routes:reviewedSowing?nonSowingCatalogRoutes:knowledgeCatalog.routes,knowledge_source_versions:{region:catalogSite.region_source_version??null,knowledge_catalog:catalogSite.source_catalog_version,...(reviewedSowing?{}:{sowing:'ADR#241/d005531d924278d8358644acf776760cfacdb235'}),knowledge_catalog:'ADR#240/afee2800d57ec158948c797a30eef789efb7dbf2',nitrogen:'ADR#243/525a5228d53ce33f34300e4fc5c7855326162298',phosphorus_potassium:'ADR#244/5c3dd09526a0c7ac74784a819241c64892e0fa8f'} }:{ }),results,candidates,test_only:true,production_eligible:false,scientific_qualification:'NOT_ESTABLISHED',action_authority:false};
 return {...result,result_sha256:digest(result)};
}
