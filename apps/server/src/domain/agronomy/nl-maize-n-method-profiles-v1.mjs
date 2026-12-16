import {createHash} from 'node:crypto';
const stable=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(stable).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
const digest=v=>createHash('sha256').update(stable(v)).digest('hex');

export const GEOX_CBGV_NMIN_TARGET_METHOD_V1=Object.freeze({
 id:'CBGV_2024_MAIZE_NMIN',source_id:'CBGV-MAIZE-ADVICE-BASIS',source_version:'2024',
 source_url:'https://edepot.wur.nl/413891',source_locator:'section 3.2, table 3-5 and notes',
 analytes:Object.freeze(['NO3-N','NH4-N']),output_unit:'kg_N/ha',required_depths_cm:Object.freeze([30,60]),
 extraction_method:'NOT_SPECIFIED_IN_2024_EDITION',crosswalk_status:'NOT_ESTABLISHED'
});
export const GEOX_CBGV_NMIN_HISTORICAL_METHOD_REFERENCE_V1=Object.freeze({
 id:'CBGV_2013_NMIN_CACL2_1V_SOIL_2V_EXTRACT',source_id:'CBGV-ADVIESBASIS-2013',
 source_url:'https://edepot.wur.nl/174248',source_locator:'Appendix II, Nmin analysis prescription',
 extractant:'0.01 M CaCl2',soil_to_extractant_ratio:'1:2 v/v',measurement:'SPECTROPHOTOMETRIC',
 status:'HISTORICAL_REFERENCE_NOT_CURRENT_2024_EQUIVALENCE'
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
