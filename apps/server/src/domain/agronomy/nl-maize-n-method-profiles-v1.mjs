import {createHash} from 'node:crypto';
const stable=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(stable).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
const digest=v=>createHash('sha256').update(stable(v)).digest('hex');

export const GEOX_CBGV_NMIN_TARGET_METHOD_V1=Object.freeze({
 id:'CBGV_2024_MAIZE_NMIN',source_id:'CBGV-MAIZE-ADVICE-BASIS',source_version:'2024',
 source_url:'https://edepot.wur.nl/413891',source_locator:'section 3.2, table 3-5 and notes',
 analytes:Object.freeze(['NO3-N','NH4-N']),output_unit:'kg_N/ha',required_depths_cm:Object.freeze([30,60]),
 extraction_method:'NOT_SPECIFIED_IN_2024_EDITION',crosswalk_status:'NOT_ESTABLISHED'
});
// Deprecated archival metadata. The original bytes/identity remain available
// for historical evidence, but the attribution was incorrect; use the
// separately versioned bibliographic correction below, never for a crosswalk.
export const GEOX_CBGV_NMIN_HISTORICAL_METHOD_REFERENCE_V1=Object.freeze({
 id:'CBGV_2013_NMIN_CACL2_1V_SOIL_2V_EXTRACT',source_id:'CBGV-ADVIESBASIS-2013',
 source_url:'https://edepot.wur.nl/174248',source_locator:'Appendix II, Nmin analysis prescription',
 extractant:'0.01 M CaCl2',soil_to_extractant_ratio:'1:2 v/v',measurement:'SPECTROPHOTOMETRIC',
 status:'HISTORICAL_REFERENCE_NOT_CURRENT_2024_EQUIVALENCE'
});
// Bibliographic correction, not a new admitted method or a replacement of
// any prior result digest. WUR 174248 is PPO publication 307, March 2008,
// issued for CBAV arable/vegetable recommendations, not a CBGV 2013 edition.
export const GEOX_CBAV_NMIN_HISTORICAL_METHOD_CORRECTION_V1=Object.freeze({
 id:'CBAV_PPO_2008_NMIN_CACL2_1V_SOIL_2V_EXTRACT',
 superseded_metadata_id:GEOX_CBGV_NMIN_HISTORICAL_METHOD_REFERENCE_V1.id,
 source_id:'PPO-CBAV-ADVICE-BASIS-307',source_version:'2008-03',
 publisher:'Praktijkonderzoek Plant & Omgeving B.V.',
 source_url:'https://edepot.wur.nl/174248',source_locator:'cover, colophon; Appendix II, Nmin',
 source_rights:'ALL_RIGHTS_RESERVED_PRIOR_PERMISSION_FOR_REPRODUCTION',
 source_bytes_retained_in_product:false,
 extractant:'0.01 M CaCl2',soil_to_extractant_ratio:'1:2 v/v',measurement:'SPECTROPHOTOMETRIC',
 current_cbav_method_reference:'https://www.handboekbodemenbemesting.nl/bemestingsadviezen/analyse-methoden-bemestingsadviezen-handboek/',
 independent_rivm_method_reference:'https://www.rivm.nl/bibliotheek/rapporten/2015-0052.pdf#page=33',
 status:'HISTORICAL_CBAV_METHOD_NOT_CURRENT_CBGV_EQUIVALENCE',
 crosswalk_status:'NOT_ESTABLISHED',crosswalk_evidence_sha256:null,action_authority:false
});
// Independently acquired original current document. This is a new source
// evidence version, NOT an activated production source/catalog migration.
// The public permanent URL has changed contents since the 2024 edition.
// Preserve old catalogue and evaluator identities; no source substitution.
export const GEOX_CBGV_MAIZE_N_2026_SOURCE_REVIEW_V1=Object.freeze({
 id:'CBGV-MAIZE-ADVICE-BASIS-2026-SOURCE-REVIEW',source_version:'2026',
 publisher:'Commissie Bemesting Grasland en Voedergewassen',
 source_url:'https://edepot.wur.nl/413891',
 official_download_page:'https://www.bemestingsadvies.nl/',
 wur_download_page:'https://www.wur.nl/nl/onderzoek/producten-diensten/adviesbasis-bemesting-grasland-en-voedergewassen',
 source_original_pdf_sha256:'39fed62a2d9edeb8287e61aa8b4c8279f24eb3b245f363654e22742ea4dd68ec',
 source_original_pdf_size_bytes:3156045,source_original_pdf_page_count:203,
 source_retrieved_at:'2026-12-28T02:47:46.653Z',
 source_bytes_retained_in_product:false,
 attribution:'Commissie Bemesting Grasland en Voedergewassen, Adviesbasis bemesting grasland en voedergewassen, version 2026, section 3.2 revised September 2022.',
 source_rights:'ADVICE_REUSE_ALLOWED_WITH_ATTRIBUTION',source_rights_locator:'PDF page 2, colophon',
 source_locator:'PDF pp. 144, 149-150; section 3.2 Table 3-5 and notes; revised 2022-09',
 sample_unit_locator:'PDF pp. 12-13, section 1.2.2 Table 1-1 and notes',
 region:'NL',consumer_crop:'GRAIN_MAIZE',application_method:'BROADCAST',
 sampling_conditions:Object.freeze({sample_leaf_stage:'3_OR_4_LEAVES',depth_top_cm:0,depth_bottom_cm:60,
  row_distance_cm_min:15,row_distance_cm_max:20,exceptionally_cold_wet_spring_required:true,
  sufficient_nmin_doubt_due_to_low_mineralization_required:true}),
 conditional_advice:Object.freeze({economic_threshold_nmin_kg_n_ha_exclusive:175,
  source_reference_formula:'210 - Nmin(0-60 cm), kg N/ha',
  after_emergence:true,strictly_before_six_leaf_stage:true,default_split_application_recommended:false}),
 analytes:Object.freeze(['NO3-N','NH4-N']),output_unit:'kg_N/ha',
 extraction_method:'NOT_SPECIFIED_IN_REVIEWED_2026_EDITION',
 crosswalk_status:'NOT_ESTABLISHED',crosswalk_evidence_sha256:null,
 source_activation:'NOT_ADMITTED_TO_CURRENT_PRODUCTION_CATALOG',
 scientific_qualification:'NOT_ESTABLISHED',application_schedule_established:false,
 production_eligible:false,action_authority:false
});
export const GEOX_NMIN_METHOD_PROFILES_V1=Object.freeze([
 Object.freeze({id:'WUR_CBLB_NMIN_0_01M_CACL2',code:'NMIN_CACL2_0_01M',lab:'WUR-CBLB, Wageningen',
  extractant:'0.01 M CaCl2',sample_condition:'FRESH_SOIL',soil_to_extractant_ratio:'1:10 m/v',
  analytes:Object.freeze(['NO3-N','NH4-N']),measurement:'SFA',output_unit:'NOT_SPECIFIED_IN_SOURCE',
  demonstrated_depths_cm:Object.freeze([]),source_id:'WUR-RIETRA-2024-APPLSCI-4998',source_version:'2024',
  source_url:'https://edepot.wur.nl/670654#page=12',source_locator:'Appendix A, Table A1 footnote',
  source_license:'CC BY 4.0',crosswalk_status:'NOT_ESTABLISHED',crosswalk_evidence_sha256:null}),
 Object.freeze({id:'EUROFINS_NMIN_1M_KCL',code:'NMIN_KCL_1M',lab:'Eurofins Agro, Wageningen',
  extractant:'1 M KCl',sample_condition:'NOT_SPECIFIED_IN_SOURCE',soil_to_extractant_ratio:'NOT_SPECIFIED_IN_SOURCE',
  analytes:Object.freeze(['NO3-N','NH4-N']),measurement:'NOT_SPECIFIED_IN_SOURCE',output_unit:'kg_N/ha',
  demonstrated_depths_cm:Object.freeze([90]),source_id:'WUR-RIETRA-2024-APPLSCI-4998',source_version:'2024',
  source_url:'https://edepot.wur.nl/670654#page=12',source_locator:'Appendix A, Table A1',
  source_license:'CC BY 4.0',crosswalk_status:'NOT_ESTABLISHED',crosswalk_evidence_sha256:null})
]);
export function resolveGeoxNminMethodProfileV1(method_code){
 const profile=GEOX_NMIN_METHOD_PROFILES_V1.find(x=>x.code===method_code);
 return profile?{...profile,profile_sha256:digest(profile)}:null;
}
