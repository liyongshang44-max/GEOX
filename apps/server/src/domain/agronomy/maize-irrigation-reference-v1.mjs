import {createHash} from 'node:crypto';
import {grossDepthFromNetV1} from './irrigation-depth-conversion-v1.mjs';
const stable=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(stable).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
const digest=v=>createHash('sha256').update(stable(v)).digest('hex');
const time=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const text=v=>typeof v==='string'&&v.length>0&&v.trim()===v;
const sha=v=>typeof v==='string'&&/^(sha256:)?[a-f0-9]{64}$/.test(v);
const num=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const keys=['tenant_id','project_id','group_id','field_id','season_id','zone_id'];
const sameScope=(a,b)=>keys.every(k=>text(a?.[k])&&a[k]===b?.[k]);
const refOK=v=>v&&text(v.ref)&&sha(v.hash);
const round=v=>Number(v.toFixed(6));
const SOURCE={id:'FAO56-GRAIN-MAIZE-ROOT-ZONE-REFERENCE',version:'1998.table22.eq83-84.v1',publisher:'FAO',url:'https://www.fao.org/4/x0490e/x0490e0e.htm',locator:'Chapter 8, Table 22, equations 83 and 84; p adjustment and irrigation scheduling',kc_source:'https://www.fao.org/4/x0490e/x0490e0b.htm',table_p_at_5_mm_day:0.55,et_adjustment_per_mm_day:0.04,p_min:0.1,p_max:0.8};
// FAO 56 second edition, revised December 2025. Retain the original 1998
// SOURCE and its historical results; select the revised table only from the
// exact independently retained current direct-model scientific context.
export const FAO56_2025_STANDARD_REFERENCE_PINS_V1=Object.freeze({source_method_id:'FAO56-GRAIN-MAIZE-ROOT-ZONE-REFERENCE',source_version:'2025.rev1.table6.2.table8.2.eq8.5.v1',source_original_sha256:'85c5657fa6b8519e2111ea8cdb1b39cbe440bd710a9cd154aed7dd57edc5e64d',source_doi:'10.4060/cd6621en',rights_status:'CC_BY_4_0_FAO_2025_ORIGINAL_THIRD_PARTY_EXCLUDED_NOT_PRODUCTION_QUALIFICATION',source_attribution:'Pereira, L.S., Allen, R.G., Paredes, P., López-Urrea, R., Raes, D., Smith, M., Kilic, A. & Salman, M. 2025. Crop evapotranspiration – Guidelines for computing crop water requirements. Second edition, revised 2025. FAO Irrigation and Drainage Paper, No.56 Rev.1. Rome, FAO. https://doi.org/10.4060/cd6621en',table_p_at_5_mm_day:0.50,kc_mid:1.2});
export function matchFAO56Rev1StandardReferenceV1(r){return !!r&&Object.entries(FAO56_2025_STANDARD_REFERENCE_PINS_V1).every(([k,v])=>r[k]===v);}
const SOURCE_2025=Object.freeze({id:SOURCE.id,version:FAO56_2025_STANDARD_REFERENCE_PINS_V1.source_version,publisher:'FAO',url:'https://doi.org/10.4060/cd6621en',locator:'Chapter 6, Table 6.2; Chapter 8, Table 8.2, Eq. 8.5',kc_source:'https://doi.org/10.4060/cd6621en',source_original_sha256:FAO56_2025_STANDARD_REFERENCE_PINS_V1.source_original_sha256,source_attribution:FAO56_2025_STANDARD_REFERENCE_PINS_V1.source_attribution,license_url:'https://creativecommons.org/licenses/by/4.0/legalcode.en',rights_status:FAO56_2025_STANDARD_REFERENCE_PINS_V1.rights_status,adaptation_notice:'This adaptation was not created by the Food and Agriculture Organization of the United Nations (FAO). FAO is not responsible for the content or accuracy of this adaptation. The original English edition shall be the authoritative edition.',table_p_at_5_mm_day:0.5,et_adjustment_per_mm_day:0.04,p_min:0.1,p_max:0.8,kc_mid:1.2,model_root_depth_min_cm:60,model_root_depth_max_cm:150});
// Independent, current facility-efficiency support, NOT an efficiency default,
 // irrigation prescription or action authority. The trusted source reader
 // must independently authenticate and assert current the binding and grant;
 // this validator checks the exact selected content and reference scope.
export function validateSingleFacilityRefillSupportV1(s,{scope,program_fact_id,decision_cutoff}={}){
  if(!s||typeof s!=='object'||Array.isArray(s)||!time(decision_cutoff))return false;
  const {content_sha256,...payload}=s;
  return /^[a-f0-9]{64}$/.test(content_sha256??'')&&digest(payload)===content_sha256
    &&s.semantics==='INDEPENDENT_SINGLE_FACILITY_EFFICIENCY_TEST_ONLY'
    &&sameScope(scope,s.scope)&&s.program_fact_id===program_fact_id
    &&[s.fact_id,s.approval_ref,s.facility_ref,s.device_binding_ref].every(v=>text(v)&&v.length<=256)
    &&s.fact_id===s.device_binding_ref&&sha(s.device_binding_sha256)&&num(s.efficiency,0.01,1)
    &&time(s.issued_at)&&time(s.valid_until)&&s.issued_at<=decision_cutoff&&s.valid_until>decision_cutoff
    &&s.test_only===true&&s.production_hold===true&&s.physical_execution===false
    &&s.action_authority===false&&s.scientific_qualification==='NOT_ESTABLISHED';
}
// MCFT owns stage/Kc, ET0, the water balance and forecast. Caller supplies exact authorized and semantically verified data, not arbitrary user values. No local hydraulic defaults, no new forecast, no irrigation dispatch.
export function evaluateMaizeIrrigationReferenceV1({test_only,program,scope,decision_cutoff,context}={}){
  const versioned=context?.irrigation_reference_profile!==undefined||context?.native_source?.reviewed_reference_version!==undefined;
  const profile=context?.irrigation_reference_profile,ns=context?.native_source;
  const revised=versioned&&matchFAO56Rev1StandardReferenceV1(profile)&&/^[a-f0-9]{64}$/.test(profile?.standard_reference_sha256??'')&&ns?.reviewed_reference_version===FAO56_2025_STANDARD_REFERENCE_PINS_V1.source_version&&ns?.direct_standard_reference_sha256===profile.standard_reference_sha256&&ns?.reviewed_reference_original_sha256===FAO56_2025_STANDARD_REFERENCE_PINS_V1.source_original_sha256&&ns?.reviewed_reference_profile_sha256===digest(profile)&&context.evidence_kind==='MCFT_AUTHORIZED_TEST_ONLY';
  const source=revised?SOURCE_2025:SOURCE;
  const base={kind:'IRRIGATION',source:structuredClone(source),source_parameters_sha256:digest(source),test_only:true,production_eligible:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED'};
  const finish=r=>({...r,result_sha256:digest(r)});
  const hold=reason=>finish({...base,status:'NOT_EVALUATED',reasons:[reason],points:[],candidate_work:[],gross_depth_mm:null});
  const p=program?.payload;
  if(test_only!==true)return hold('TEST_ONLY_REQUIRED');
  if(versioned&&!revised)return hold('EXACT_REVIEWED_FAO56_2025_REFERENCE_NOT_ESTABLISHED');
  if(!p||program.source!=='manager/field-program/v1'||p.status!=='DRAFT'||!text(program.fact_id)||!time(program.occurred_at)||!time(decision_cutoff)||program.occurred_at>decision_cutoff||!keys.slice(0,5).every(k=>text(scope?.[k])&&scope[k]===p[k])||!text(scope?.zone_id))return hold('PROGRAM_SCOPE_INVALID');
  if(p.crop_code!=='CORN'||p.targets?.yield_target_basis?.product_type!=='GRAIN_MAIZE')return hold('CROP_OR_PRODUCT_OUTSIDE_REFERENCE');
  const c=context;
  if(!c||!sameScope(scope,c.scope)||c.program_fact_id!==program.fact_id||c.science_reference_applicability!=='FAO56_STANDARD_REFERENCE_MATCHED'||!['ISOLATED_FIXTURE','MCFT_AUTHORIZED_TEST_ONLY'].includes(c.evidence_kind)||!refOK(c.state_ref)||!refOK(c.forecast_ref)||!refOK(c.hydraulic_support_ref)||!time(c.issued_at)||c.issued_at>decision_cutoff||!time(c.valid_until)||c.valid_until<decision_cutoff)return hold('EXACT_MCFT_REFERENCE_UNAVAILABLE');
  if(c.depletion_semantics!=='DEPLETION_FROM_FIELD_CAPACITY_MM'||c.capacity_semantics!=='FC_MINUS_PWP_TOTAL_AVAILABLE_WATER_MM'||!num(c.taw_mm,0.001,3000)||!num(c.root_depth_cm,0.1,300))return hold('ROOT_ZONE_SUPPORT_NOT_COMPARABLE');
  if(revised&&!num(c.root_depth_cm,SOURCE_2025.model_root_depth_min_cm,SOURCE_2025.model_root_depth_max_cm))return hold('REVIEWED_FAO56_2025_MODEL_ROOT_DEPTH_OUTSIDE_REFERENCE');
  if(!Array.isArray(c.daily_points)||c.daily_points.length<1||c.daily_points.length>3)return hold('VALID_DAILY_MCFT_POINTS_REQUIRED');
  const points=[];
  let last=null;
  for(const d of c.daily_points){
    if(!d||!time(d.day_start)||!time(d.day_end)||d.day_start<decision_cutoff||d.day_end>c.valid_until||Date.parse(d.day_end)-Date.parse(d.day_start)!==86400000||Date.parse(d.day_end)-Date.parse(decision_cutoff)>72*3600000||(last!==null&&d.day_start<last))return hold('DAILY_TIME_SUPPORT_INVALID');
    last=d.day_end;
    if(!sameScope(scope,d.scope)||d.hydraulic_support_hash!==c.hydraulic_support_ref.hash||!refOK(d.stage_ref)||!refOK(d.kc_ref)||!refOK(d.et0_ref)||!refOK(d.depletion_ref)||d.stage_status!=='RESOLVED'||!text(d.stage_code)||!time(d.stage_valid_from)||!time(d.stage_valid_until)||d.stage_valid_from>d.day_start||d.stage_valid_until<d.day_end||d.et0_semantics!=='FAO56_GRASS_PM_DAILY_MM'||d.kc_semantics!=='RESOLVED_STAGE_SINGLE_CROP_COEFFICIENT'||d.depletion_time_role!=='END_OF_DAY_NO_ACTION_FORECAST'||!num(d.et0_mm_day,0,30)||!num(d.kc,0.01,2)||!num(d.depletion_mm,0,c.taw_mm))return hold('STAGE_ET0_OR_DEPLETION_NOT_COMPARABLE');
    if(revised&&(d.stage_code!=='MID_SEASON'||d.kc!==SOURCE_2025.kc_mid))return hold('REVIEWED_FAO56_2025_MID_STAGE_NOT_APPLICABLE');
    const etc=d.et0_mm_day*d.kc;
    const fraction=Math.min(source.p_max,Math.max(source.p_min,source.table_p_at_5_mm_day+source.et_adjustment_per_mm_day*(5-etc)));
    const raw=fraction*c.taw_mm;
    const ks=d.depletion_mm<=raw?1:(c.taw_mm-d.depletion_mm)/(c.taw_mm-raw);
    const threshold=d.depletion_mm>=raw;
    points.push({day_start:d.day_start,day_end:d.day_end,stage_code:d.stage_code,stage_ref:d.stage_ref,kc_ref:d.kc_ref,et0_ref:d.et0_ref,depletion_ref:d.depletion_ref,kc:d.kc,et0_mm_day:d.et0_mm_day,potential_etc_mm_day:round(etc),depletion_mm:d.depletion_mm,adjusted_p:round(fraction),raw_mm:round(raw),ks:round(ks),threshold_status:threshold?'AT_OR_ABOVE_RAW':'BELOW_RAW',net_refill_to_fc_upper_bound_mm:threshold?d.depletion_mm:null});
  }
  const first=points.find(x=>x.threshold_status==='AT_OR_ABOVE_RAW')??null;
  // Compare conditional gross amounts for the existing net refill upper bound.
  // An admitted method record is not a recommendation, a booking, or proof of water availability.
  const support=c.method_comparison;
  const area=p.targets?.planned_area_ha;
  const options=support?.options;
  const usable=first&&num(area,0.001,1e6)&&support?.semantics==='VERIFIED_METHOD_EFFICIENCY_COMPARISON_TEST_ONLY'
    &&sameScope(scope,support.scope)&&support.program_fact_id===program.fact_id
    &&time(support.issued_at)&&support.issued_at<=decision_cutoff
    &&time(support.valid_until)&&support.valid_until>=first.day_end
    &&Array.isArray(options)&&options.length>=2&&options.length<=8
    &&options.every(o=>o&&text(o.method)&&o.method.length<=64&&text(o.facility_ref)&&o.facility_ref.length<=128&&num(o.efficiency,0.01,1))
    &&new Set(options.map(o=>o.method)).size===options.length;
  const comparison=usable?{
    semantics:'HYPOTHETICAL_GROSS_REFILL_UPPER_BOUND_NOT_PRESCRIPTION',
    support_ref:support.fact_id,window_start:first.day_start,review_before:first.day_end,area_ha:area,
    options:options.map(o=>{
      const depth=grossDepthFromNetV1(first.net_refill_to_fc_upper_bound_mm,o.efficiency);
      return {method:o.method,facility_ref:o.facility_ref,efficiency:o.efficiency,gross_upper_bound_mm:depth,gross_upper_bound_m3:round(depth*area*10)};
    })
  }:null;
  // Single independently admitted, currently connected model facility. Do
  // not require or invent a second alternative; keep the original comparison
  // lane distinct. This is only the gross conversion of the existing net
  // refill-to-FC upper bound, never a rate to apply or dispatch.
  const single=c.single_facility_refill_support;
  const admitted=first&&num(area,0.001,1e6)
    &&validateSingleFacilityRefillSupportV1(single,{scope,program_fact_id:program.fact_id,decision_cutoff});
  const depth=admitted?grossDepthFromNetV1(first.net_refill_to_fc_upper_bound_mm,single.efficiency):null;
  const singleBound=admitted&&num(depth,0,300000)?{
    semantics:'SINGLE_FACILITY_MODEL_GROSS_REFILL_UPPER_BOUND_NOT_PRESCRIPTION',
    scope,program_fact_id:program.fact_id,support_ref:single.fact_id,support_sha256:single.content_sha256,
    approval_ref:single.approval_ref,facility_ref:single.facility_ref,device_binding_ref:single.device_binding_ref,
    device_binding_sha256:single.device_binding_sha256,efficiency:single.efficiency,
    window_start:first.day_start,review_before:first.day_end,
    valid_until:[single.valid_until,c.valid_until,first.day_end].sort()[0],
    net_upper_bound_mm:first.net_refill_to_fc_upper_bound_mm,gross_upper_bound_mm:depth,
    gross_upper_bound_m3:round(depth*area*10),area_ha:area,
    test_only:true,production_hold:true,physical_execution:false,action_authority:false,
  }:null;
  const result={...base,status:'REFERENCE_EVALUATED',scope,program_fact_id:program.fact_id,decision_cutoff,evidence_kind:c.evidence_kind,state_ref:c.state_ref,forecast_ref:c.forecast_ref,hydraulic_support_ref:c.hydraulic_support_ref,taw_mm:c.taw_mm,root_depth_cm:c.root_depth_cm,points,first_threshold_forecast_time:first?.day_end??null,...(comparison?{method_comparison:comparison}:{}),...(singleBound?{single_facility_refill_bound:singleBound}:{}),candidate_work:first?[{kind:'IRRIGATION_REVIEW',status:'CANDIDATE_ONLY',review_before:first.day_end,net_refill_to_fc_upper_bound_mm:first.net_refill_to_fc_upper_bound_mm,gross_depth_mm:null,dispatch_authority:false}]:[],gross_depth_mm:null,limitations:[revised?'TABLE8_2_EQ8_5_2025_P_REFERENCE_WITHOUT_LOCAL_TEXTURE_OR_STAGE_SENSITIVITY_CALIBRATION':'TABLE22_P_REFERENCE_WITHOUT_LOCAL_TEXTURE_OR_STAGE_SENSITIVITY_CALIBRATION','STAGE_KC_FROM_MCFT_NOT_DEFAULTED','END_OF_DAY_THRESHOLD_NOT_EXACT_HOURLY_CROSSING','NET_REFILL_UPPER_BOUND_NOT_IRRIGATION_PRESCRIPTION','NO_ACTUAL_ET_OR_NEW_WATER_BALANCE','NO_GROSS_RATE_WITHOUT_SCENARIO_EFFICIENCY_AND_RESOURCE_CHECK']};
  return finish(result);
}
