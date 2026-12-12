import { createHash } from 'node:crypto';

// Isolated research consumer, not A08, a production prescription or an authority grant.
// University of Delaware Extension (Shober et al., 2024), Table 1 and interpretation.
const RULE = Object.freeze({ id: 'UD-DE-MINERAL-GRAIN-CORN-WATER-PH', version: '1', critical_ph: 5.5, target_ph: 6.0,
  region: 'US-DE', soil_class: 'MINERAL', crop_code: 'CORN', product_type: 'GRAIN_MAIZE',
  method: 'water_1_1', unit: 'pH', source_url: 'https://www.udel.edu/academics/colleges/canr/cooperative-extension/fact-sheets/measurement-management-pH/',
  source_locator: 'Table 1; Measuring Soil pH; Interpreting Soil pH Results; Determining the Lime Requirement' });
const sha = v => createHash('sha256').update(v).digest('hex');
const stable = v => v === null || typeof v !== 'object' ? JSON.stringify(v) : Array.isArray(v) ? '['+v.map(stable).join(',')+']' : '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
const digest = v => sha(stable(v));
const hex = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const id = v => typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
const scopeKeys = ['tenant_id','project_id','group_id','field_id'];
const refs = ['document_id','revision','original_sha256','candidate_sha256','boundary_sha256','upload_fact_id','confirmation_fact_id'];
const finite = (v,min,max) => typeof v === 'number' && Number.isFinite(v) && v>=min && v<=max;
const date = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v;

// Call ONLY after loadManagerConfirmedSoilReportV1 with independently authorized scope.
// target, report_scope and expected_report must be server-derived, never browser assertions.
// This pure function validates binding/integrity but does not authenticate a caller.
export function evaluatePreseasonSoilAcidityV1({target, report_scope, expected_report, report} = {}) {
  const blocked = reason_code => ({status:'NOT_EVALUATED',reason_code,rule:RULE,test_only:true,action_authority:false,assessments:[],candidate_work:[]});
  if (target?.test_only !== true || target?.evidence_mode !== 'ISOLATED_FIXTURE') return blocked('TEST_ONLY_FIXTURE_REQUIRED');
  if (target.region !== RULE.region || target.soil_class !== RULE.soil_class || target.crop_code !== RULE.crop_code || target.product_type !== RULE.product_type) return blocked('REFERENCE_SCOPE_NOT_APPLICABLE');
  if (!scopeKeys.every(k=>id(target.scope?.[k]) && target.scope[k]===report_scope?.[k])) return blocked('REPORT_SCOPE_MISMATCH');
  const m=report?.metadata, rows=report?.candidates;
  if (!m || m.authority_ceiling!=='MANAGER_CONFIRMED_REPORT_ASSERTION_ONLY' || !id(m.document_id) || !Number.isSafeInteger(m.revision) || m.revision<1 || !id(m.upload_fact_id) || !id(m.confirmation_fact_id) || !['original_sha256','candidate_sha256','boundary_sha256'].every(k=>hex(m[k]))) return blocked('CONFIRMED_REPORT_REQUIRED');
  if (!refs.every(k=>m[k]===expected_report?.[k])) return blocked('REPORT_IDENTITY_MISMATCH');
  if (!Buffer.isBuffer(report.original_bytes) || sha(report.original_bytes)!==m.original_sha256 || !Array.isArray(rows) || rows.length<1 || rows.length>100 || digest(rows)!==m.candidate_sha256) return blocked('REPORT_INTEGRITY_MISMATCH');
  const ph=rows.filter(r=>r?.analyte==='ph_water');
  if (!ph.length) return blocked('WATER_PH_MISSING');
  if (ph.some(r=>!r.method)) return blocked('PH_METHOD_MISSING');
  if (ph.some(r=>r.method!==RULE.method || r.unit!==RULE.unit)) return blocked('PH_METHOD_OR_UNIT_MISMATCH');
  if (ph.some(r=>!finite(r.value,0,14) || !id(r.sample_id) || !date(r.sampled_on) || !Number.isSafeInteger(r.row_number) || r.row_number<2 || !finite(r.latitude_deg,-90,90) || !finite(r.longitude_deg,-180,180) || r.epistemic_class!=='ASSERTION' || r.provenance_class!=='USER' || r.scientific_qualification!=='NOT_ESTABLISHED' || r.laboratory_identity_verified!==false)) return blocked('PH_REPORT_ROW_INVALID');
  // Nominal 6/8-inch topsoil supports only; no field-wide or composite inference.
  if (ph.some(r=>r.depth_top_cm!==0 || ![15,15.24,20,20.32].includes(r.depth_bottom_cm))) return blocked('PH_SAMPLE_SUPPORT_NOT_APPLICABLE');
  if (new Set(ph.map(r=>r.sample_id)).size!==ph.length || new Set(ph.map(r=>r.row_number)).size!==ph.length) return blocked('PH_SAMPLE_AMBIGUOUS');
  const assessments=ph.map(r=>({row_number:r.row_number,sample_id:r.sample_id,sampled_on:r.sampled_on,latitude_deg:r.latitude_deg,longitude_deg:r.longitude_deg,depth_top_cm:r.depth_top_cm,depth_bottom_cm:r.depth_bottom_cm,value:r.value,unit:r.unit,method:r.method,
    diagnosis:r.value<RULE.critical_ph?'LOW_PH_RISK':r.value===RULE.critical_ph?'AT_CRITICAL_PH':r.value<RULE.target_ph?'BELOW_TARGET_PH':'AT_OR_ABOVE_TARGET_PH',low_ph_risk:r.value<=RULE.critical_ph,below_target:r.value<RULE.target_ph}));
  const candidate_work=assessments.filter(r=>r.below_target).map(r=>({kind:'SOIL_LAB_FOLLOWUP',status:'CANDIDATE_ONLY',sample_id:r.sample_id,row_number:r.row_number,requested_tests:['BUFFER_PH_OR_LIME_REQUIREMENT'],reason_code:r.diagnosis,requires_representative_sample_confirmation:true,source_confirmation_fact_id:m.confirmation_fact_id,dispatch_authority:false}));
  const result={status:'REFERENCE_EVALUATED',rule:RULE,test_only:true,evidence_mode:'ISOLATED_FIXTURE',scope:Object.fromEntries(scopeKeys.map(k=>[k,target.scope[k]])),report_ref:Object.fromEntries(refs.map(k=>[k,m[k]])),input_authority:m.authority_ceiling,assessment_scope:'REPORTED_SAMPLE_ONLY',scientific_qualification:'NOT_ESTABLISHED',assessments,candidate_work,lime_rate:null,yield_prediction:null,action_authority:false,limitations:['REFERENCE_DOMAIN_ONLY','LAB_IDENTITY_AND_FIELD_REPRESENTATIVENESS_NOT_ESTABLISHED','NO_LIME_DOSE_OR_FIELD_WIDE_INFERENCE']};
  return {...result,result_sha256:digest(result)};
}
