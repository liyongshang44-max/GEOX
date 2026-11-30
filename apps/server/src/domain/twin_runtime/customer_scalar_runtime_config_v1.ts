// Customer scalar parameter successor. Pure test-only contract; no production authority.
import { semanticHashV1 } from "./canonical_identity_v1.js";
import { formatFixedDecimalV1, parseFixedDecimalV1, multiplyFixedUnitsV1, divideFixedUnitsV1 } from "../soil_water/fixed_point_water_decimal_v1.js";
import type { HourlyWaterBalanceConfigV1 } from "../soil_water/hourly_water_balance_v1.js";
const scopeKeys = ["tenant_id","project_id","group_id","field_id","season_id","zone_id"] as const;
type TestParameter = { value: string; source_ref: string; definition: string };
export type CustomerScalarRuntimeConfigV1 = {
  schema_version: "mcft_customer_scalar_runtime_config_v1";
  test_only: true;
  scope: Record<typeof scopeKeys[number],string>;
  effective_from: string; effective_until: string;
  crop_stage_code: string; crop_context_ref: string; kc_decimal: string;
  support: { kind: "SINGLE_EFFECTIVE_ROOT_ZONE"; soil_type: string; support_ref: string };
  hydraulic: { root_depth_mm: TestParameter; field_capacity_fraction: TestParameter;
    wilting_point_fraction: TestParameter; saturation_fraction: TestParameter };
  dynamics: Omit<HourlyWaterBalanceConfigV1,"root_zone_depth_mm"|"wilting_point_storage_mm"|
    "field_capacity_storage_mm"|"saturation_storage_mm"|"saturation_fraction">;
  dynamics_source_ref: string;
  parameter_uncertainty: "UNKNOWN_NOT_PROPAGATED";
};
function testRef(v: unknown): asserts v is string {
  if (typeof v !== "string" || !v.startsWith("test:") || v.length <= 5) throw new Error("CUSTOMER_TEST_SOURCE_REF_REQUIRED");
}
function nonempty(v: unknown): asserts v is string {
  if (typeof v !== "string" || !v.trim()) throw new Error("CUSTOMER_CONFIG_METADATA_REQUIRED");
}
function canonicalTime(v: string) {
  if (typeof v !== "string" || !Number.isFinite(Date.parse(v)) || new Date(v).toISOString() !== v)
    throw new Error("CUSTOMER_CONFIG_TIME_INVALID");
}
function decimal(v: unknown): bigint {
  if (typeof v !== "string" || !/^(0|[1-9][0-9]*)\.[0-9]{6}$/.test(v)) throw new Error("CUSTOMER_CONFIG_FIXED_DECIMAL_REQUIRED");
  return parseFixedDecimalV1(v,6);
}
function param(p: TestParameter): bigint {
  testRef(p?.source_ref); nonempty(p?.definition); return decimal(p.value);
}
export function validateCustomerScalarRuntimeConfigV1(input: CustomerScalarRuntimeConfigV1) {
  const c = structuredClone(input);
  if (c.schema_version !== "mcft_customer_scalar_runtime_config_v1" || c.test_only !== true ||
      c.parameter_uncertainty !== "UNKNOWN_NOT_PROPAGATED") throw new Error("CUSTOMER_CONFIG_TEST_ONLY_REQUIRED");
  if (Object.keys(c.scope).length !== scopeKeys.length) throw new Error("CUSTOMER_CONFIG_SCOPE_INVALID");
  for (const k of scopeKeys) nonempty(c.scope[k]);
  canonicalTime(c.effective_from); canonicalTime(c.effective_until);
  if (c.effective_from >= c.effective_until) throw new Error("CUSTOMER_CONFIG_TIME_INVALID");
  nonempty(c.crop_stage_code); testRef(c.crop_context_ref); decimal(c.kc_decimal);
  if (c.support.kind !== "SINGLE_EFFECTIVE_ROOT_ZONE") throw new Error("CUSTOMER_CONFIG_SUPPORT_UNPROVEN");
  nonempty(c.support.soil_type); testRef(c.support.support_ref); testRef(c.dynamics_source_ref);
  const depth=param(c.hydraulic.root_depth_mm), fc=param(c.hydraulic.field_capacity_fraction),
    pwp=param(c.hydraulic.wilting_point_fraction), sat=param(c.hydraulic.saturation_fraction);
  if (!(depth>0n && pwp<fc && fc<sat && sat<=1000000n)) throw new Error("CUSTOMER_CONFIG_HYDRAULIC_ORDER_INVALID");
  const storage=(theta:bigint)=>multiplyFixedUnitsV1(theta,6,depth,6,6);
  const w=storage(pwp), f=storage(fc), s=storage(sat);
  if (!(w<f && f<s)) throw new Error("CUSTOMER_CONFIG_STORAGE_PRECISION_INVALID");
  const dyn=c.dynamics;
  for(const k of ["runoff_fraction","drainage_coefficient_per_hour"] as const)
    if(decimal(dyn[k])>1000000n)throw new Error("CUSTOMER_CONFIG_DYNAMICS_RANGE_INVALID");
  for(const k of ["rainfall_relative_stddev","crop_et_relative_stddev","executed_irrigation_relative_stddev","structural_process_stddev_mm_per_hour"] as const)
    if(decimal(dyn[k])<=0n)throw new Error("CUSTOMER_CONFIG_UNCERTAINTY_MUST_BE_POSITIVE");
  const math_config:HourlyWaterBalanceConfigV1={
    runoff_fraction:dyn.runoff_fraction, drainage_coefficient_per_hour:dyn.drainage_coefficient_per_hour,
    rainfall_relative_stddev:dyn.rainfall_relative_stddev, crop_et_relative_stddev:dyn.crop_et_relative_stddev,
    executed_irrigation_relative_stddev:dyn.executed_irrigation_relative_stddev,
    structural_process_stddev_mm_per_hour:dyn.structural_process_stddev_mm_per_hour,
    root_zone_depth_mm:c.hydraulic.root_depth_mm.value, wilting_point_storage_mm:formatFixedDecimalV1(w,6),
    field_capacity_storage_mm:formatFixedDecimalV1(f,6), saturation_storage_mm:formatFixedDecimalV1(s,6),
    saturation_fraction:c.hydraulic.saturation_fraction.value,
  };
  return {config:c, math_config, config_hash:semanticHashV1(c)};
}

// PV03 research-source candidate contract. Kept separate from the PV02 synthetic config.
// Source metadata is retained, not a grant of authority or proof that a cited artifact was verified.
export const PV03_PARAMETER_UNITS_V1 = {
  root_depth_mm:"mm", field_capacity_fraction:"fraction", wilting_point_fraction:"fraction",
  saturation_fraction:"fraction", kc:"fraction", runoff_fraction:"fraction",
  drainage_coefficient_per_hour:"fraction_per_hour", rainfall_relative_stddev:"fraction",
  crop_et_relative_stddev:"fraction", executed_irrigation_relative_stddev:"fraction",
  structural_process_stddev_mm_per_hour:"mm_per_hour",
} as const;
export type Pv03ParameterKeyV1 = keyof typeof PV03_PARAMETER_UNITS_V1;
export type Pv03SourceClassV1 = "MEASUREMENT"|"SURVEY_PRIOR"|"SCIENTIFIC_LITERATURE"|"MODEL_ESTIMATE"|"SENSITIVITY_ASSUMPTION";
export type Pv03ResearchScopeV1 = CustomerScalarRuntimeConfigV1["scope"];
export type Pv03SourceV1 = {
  source_class:Pv03SourceClassV1; source_ref:string; source_sha256:string;
  available_at:string; effective_from:string; effective_until:string;
  spatial_support:{kind:"POINT"|"PLOT"|"ZONE"|"MAP_UNIT"|"REGION"|"LITERATURE_DOMAIN";ref:string};
  vertical_support:{kind:"INTERVAL";top_mm:string;bottom_mm:string}|{kind:"NOT_APPLICABLE";reason:string};
  original_value:string; original_unit:string; transformation:string;
  applicability_limits:readonly string[];
};
export type Pv03ScientificParameterV1 =
  {status:"UNKNOWN";value:null;unit:string;reason:string} |
  {status:"CANDIDATE";value:string;unit:string;source:Pv03SourceV1;
    mapping:{kind:"DIRECT_SUPPORT"|"EXPLICIT_RESEARCH_TRANSFER";ref:string;method:string}};
export type Pv03ScientificConfigV1 = {
  schema_version:"mcft_pv03_scientific_config_v1";test_only:true;production_eligible:false;formal_eligible:false;
  data_mode:"CONTROLLED_FIXTURE"|"RESEARCH_SOURCE_CANDIDATE";
  scope:Pv03ResearchScopeV1; logical_time:string; effective_until:string;
  crop_stage_code:string; root_zone_support_ref:string;
  context_refs:{field_ref:string;crop_context_ref:string;soil_profile_refs:readonly string[];device_binding_refs:readonly string[]};
  parameters:Record<Pv03ParameterKeyV1,Pv03ScientificParameterV1>;
};
export function validatePv03SourceV1(s:Pv03SourceV1,logicalTime:string,until:string,mode:Pv03ScientificConfigV1["data_mode"]){
  if(!["MEASUREMENT","SURVEY_PRIOR","SCIENTIFIC_LITERATURE","MODEL_ESTIMATE","SENSITIVITY_ASSUMPTION"].includes(s?.source_class))
    throw Error("PV03_SOURCE_CLASS_INVALID");
  nonempty(s.source_ref);
  if(mode==="RESEARCH_SOURCE_CANDIDATE"&&/^(test:|fixture:)/i.test(s.source_ref))throw Error("PV03_RESEARCH_SOURCE_FIXTURE_FORBIDDEN");
  if(!/^sha256:[a-f0-9]{64}$/.test(s.source_sha256))throw Error("PV03_SOURCE_DIGEST_REQUIRED");
  for(const t of [s.available_at,s.effective_from,s.effective_until])canonicalTime(t);
  if(s.available_at>logicalTime||s.effective_from>logicalTime||s.effective_until<until||s.effective_until<=s.effective_from)
    throw Error("PV03_SOURCE_TIME_NOT_APPLICABLE");
  if(!["POINT","PLOT","ZONE","MAP_UNIT","REGION","LITERATURE_DOMAIN"].includes(s.spatial_support?.kind))throw Error("PV03_SOURCE_SPATIAL_SUPPORT_REQUIRED");
  nonempty(s.spatial_support.ref);nonempty(s.original_value);nonempty(s.original_unit);nonempty(s.transformation);
  if(s.vertical_support?.kind==="INTERVAL"){
    if(decimal(s.vertical_support.top_mm)>=decimal(s.vertical_support.bottom_mm))throw Error("PV03_SOURCE_VERTICAL_INTERVAL_INVALID");
  }else if(s.vertical_support?.kind==="NOT_APPLICABLE")nonempty(s.vertical_support.reason);
  else throw Error("PV03_SOURCE_VERTICAL_SUPPORT_REQUIRED");
  if(!Array.isArray(s.applicability_limits)||!s.applicability_limits.length)throw Error("PV03_SOURCE_LIMITS_REQUIRED");
  for(const limit of s.applicability_limits)nonempty(limit);
}
// One deterministic depth integration kernel for hydraulic fractions and measured profile storage.
export function integratePv03LayerProfileV1(source:Pv03SourceV1,depth:string){
  if(source.original_unit!=="layer_profile")throw Error("PV03_LAYER_WEIGHTING_INPUT_REQUIRED");
  const originalDecimal=(v:unknown)=>{
    if(typeof v!=="string"||!/^(0|[1-9][0-9]*)(\.[0-9]{1,6})?$/.test(v))throw Error("PV03_ORIGINAL_DECIMAL_INVALID");
    return parseFixedDecimalV1(v,6);
  };
    let rows:unknown;try{rows=JSON.parse(source.original_value);}catch{throw Error("PV03_LAYER_JSON_INVALID");}
    if(!Array.isArray(rows)||!rows.length||rows.length>100)throw Error("PV03_LAYER_PROFILE_INVALID");
    const root=decimal(depth);let covered=0n,storage=0n;
    const refs=new Set<string>();
    for(const row of rows){
      nonempty(row?.source_ref);if(refs.has(row.source_ref))throw Error("PV03_LAYER_SOURCE_DUPLICATE");refs.add(row.source_ref);
      const top=originalDecimal(row.top_mm),bottom=originalDecimal(row.bottom_mm);
      if(top!==covered||bottom<=top||top>=root)throw Error("PV03_LAYER_GAP_OVERLAP_OR_EXCESS");
      let theta=originalDecimal(row.value);
      if(row.unit==="percent")theta=divideFixedUnitsV1(theta,6,100000000n,6,6);
      else if(row.unit!=="fraction")throw Error("PV03_LAYER_UNIT_INVALID");
      if(theta>1000000n)throw Error("PV03_LAYER_FRACTION_INVALID");
      const used=(bottom<root?bottom:root)-top;
      storage+=multiplyFixedUnitsV1(theta,6,used,6,6);covered=bottom;
    }
    if(covered<root)throw Error("PV03_LAYER_ROOT_ZONE_COVERAGE_INCOMPLETE");
    if(source.vertical_support.kind!=="INTERVAL"||decimal(source.vertical_support.top_mm)!==0n||decimal(source.vertical_support.bottom_mm)!==covered)
      throw Error("PV03_LAYER_DECLARED_SUPPORT_MISMATCH");
    return {storage_mm:formatFixedDecimalV1(storage,6),fraction:formatFixedDecimalV1(divideFixedUnitsV1(storage,6,root,6,6),6)};

}

// Deterministic unit conversion and explicit layer integration. Inputs remain source candidates.
export function validatePv03NumericTransformationV1(source:Pv03SourceV1,target:string,unit:string,depth?:string){
  const originalDecimal=(v:unknown)=>{
    if(typeof v!=="string"||!/^(0|[1-9][0-9]*)(\.[0-9]{1,6})?$/.test(v))throw Error("PV03_ORIGINAL_DECIMAL_INVALID");
    return parseFixedDecimalV1(v,6);
  };
  let expected:bigint;
  if(source.transformation==="IDENTITY"){
    if(source.original_unit!==unit)throw Error("PV03_IDENTITY_UNIT_MISMATCH");
    expected=originalDecimal(source.original_value);
  }else if(source.transformation==="PERCENT_TO_FRACTION"){
    if(source.original_unit!=="percent"||unit!=="fraction")throw Error("PV03_PERCENT_UNIT_MISMATCH");
    expected=divideFixedUnitsV1(originalDecimal(source.original_value),6,100000000n,6,6);
  }else if(source.transformation==="CM_TO_MM"){
    if(source.original_unit!=="cm"||unit!=="mm")throw Error("PV03_CM_UNIT_MISMATCH");
    expected=originalDecimal(source.original_value)*10n;
  }else if(source.transformation==="LAYER_DEPTH_WEIGHTED"){
    if(source.original_unit!=="layer_profile"||unit!=="fraction"||!depth)throw Error("PV03_LAYER_WEIGHTING_INPUT_REQUIRED");
    expected=decimal(integratePv03LayerProfileV1(source,depth).fraction);
  }else if(source.transformation==="LAYER_DEPTH_INTEGRATED_STORAGE"){
    if(unit!=="mm"||!depth)throw Error("PV03_LAYER_STORAGE_INPUT_REQUIRED");
    expected=decimal(integratePv03LayerProfileV1(source,depth).storage_mm);
  }else throw Error("PV03_TRANSFORMATION_NOT_IMPLEMENTED");
  if(expected!==decimal(target))throw Error("PV03_TRANSFORMED_VALUE_MISMATCH");
}
export function compilePv03ScientificConfigV1(input:Pv03ScientificConfigV1){
  const c=structuredClone(input);
  if(c.schema_version!=="mcft_pv03_scientific_config_v1"||c.test_only!==true||c.production_eligible!==false||c.formal_eligible!==false||
    !["CONTROLLED_FIXTURE","RESEARCH_SOURCE_CANDIDATE"].includes(c.data_mode))throw Error("PV03_RESEARCH_ONLY_REQUIRED");
  if(Object.keys(c.scope).length!==scopeKeys.length)throw Error("PV03_SCOPE_INVALID");
  for(const k of scopeKeys)nonempty(c.scope[k]);
  canonicalTime(c.logical_time);canonicalTime(c.effective_until);
  if(!c.logical_time.endsWith(":00:00.000Z")||new Date(Date.parse(c.logical_time)+72*3600000).toISOString()>c.effective_until)
    throw Error("PV03_CONFIG_HORIZON_INVALID");
  nonempty(c.crop_stage_code);nonempty(c.root_zone_support_ref);
  for(const r of [c.context_refs.field_ref,c.context_refs.crop_context_ref,...c.context_refs.soil_profile_refs,...c.context_refs.device_binding_refs]){
    nonempty(r);if(c.data_mode==="RESEARCH_SOURCE_CANDIDATE"&&/^(test:|fixture:)/i.test(r))throw Error("PV03_CONTEXT_FIXTURE_FORBIDDEN");
  }
  const keys=Object.keys(PV03_PARAMETER_UNITS_V1) as Pv03ParameterKeyV1[];
  if(Object.keys(c.parameters).length!==keys.length)throw Error("PV03_PARAMETER_SET_INVALID");
  const unknown: Pv03ParameterKeyV1[]=[];
  const normalized={} as Record<Pv03ParameterKeyV1,string>;
  for(const k of keys){
    const p=c.parameters[k];
    if(!p||p.unit!==PV03_PARAMETER_UNITS_V1[k])throw Error("PV03_PARAMETER_UNIT_INVALID:"+k);
    if(p.status==="UNKNOWN"){
      if(p.value!==null)throw Error("PV03_UNKNOWN_MUST_BE_NULL:"+k);
      nonempty(p.reason);unknown.push(k);continue;
    }
    if(p.status!=="CANDIDATE")throw Error("PV03_PARAMETER_STATUS_INVALID:"+k);
    decimal(p.value);validatePv03SourceV1(p.source,c.logical_time,c.effective_until,c.data_mode);
    if(!["DIRECT_SUPPORT","EXPLICIT_RESEARCH_TRANSFER"].includes(p.mapping?.kind))throw Error("PV03_PARAMETER_MAPPING_REQUIRED:"+k);
    nonempty(p.mapping.ref);nonempty(p.mapping.method);
    if(p.mapping.kind==="DIRECT_SUPPORT"&&(p.source.spatial_support.kind!=="ZONE"||p.source.spatial_support.ref!==c.root_zone_support_ref))
      throw Error("PV03_DIRECT_SUPPORT_MISMATCH:"+k);
    normalized[k]=p.value;
    if(p.source.transformation==="LAYER_DEPTH_INTEGRATED_STORAGE")throw Error("PV03_LAYER_STORAGE_PARAMETER_FORBIDDEN");
    if(p.source.transformation!=="LAYER_DEPTH_WEIGHTED")validatePv03NumericTransformationV1(p.source,p.value,p.unit);
    else if(!["field_capacity_fraction","wilting_point_fraction","saturation_fraction"].includes(k))throw Error("PV03_LAYER_PARAMETER_KIND_INVALID");
  }
  const base={config:c,config_hash:semanticHashV1(c),source_verification:"DECLARED_CANDIDATE_NOT_AUTHORITY_VERIFIED" as const,
    parameter_uncertainty:"UNKNOWN_NOT_PROPAGATED" as const,production_eligible:false as const,formal_eligible:false as const};
  if(unknown.length)return {...base,status:"HOLD_UNKNOWN_PARAMETER" as const,missing:unknown,math_config:null};
  const v=normalized,depth=decimal(v.root_depth_mm),fc=decimal(v.field_capacity_fraction),pwp=decimal(v.wilting_point_fraction),sat=decimal(v.saturation_fraction);
  if(!(depth>0n&&pwp<fc&&fc<sat&&sat<=1000000n))throw Error("PV03_HYDRAULIC_ORDER_INVALID");
  for(const k of ["root_depth_mm","field_capacity_fraction","wilting_point_fraction","saturation_fraction"] as const){
    const p=c.parameters[k];if(p.status!=="CANDIDATE")throw Error("PV03_HYDRAULIC_MISSING");
    if(p.source.transformation==="LAYER_DEPTH_WEIGHTED")validatePv03NumericTransformationV1(p.source,p.value,p.unit,v.root_depth_mm);
    if(p.mapping.kind==="DIRECT_SUPPORT"&&(p.source.vertical_support.kind!=="INTERVAL"||decimal(p.source.vertical_support.top_mm)!==0n||decimal(p.source.vertical_support.bottom_mm)!==depth))
      throw Error("PV03_DIRECT_ROOT_ZONE_DEPTH_MISMATCH:"+k);
  }
  for(const k of ["runoff_fraction","drainage_coefficient_per_hour"] as const)if(decimal(v[k])>1000000n)throw Error("PV03_DYNAMICS_RANGE_INVALID");
  for(const k of ["rainfall_relative_stddev","crop_et_relative_stddev","executed_irrigation_relative_stddev","structural_process_stddev_mm_per_hour"] as const)
    if(decimal(v[k])<=0n)throw Error("PV03_UNCERTAINTY_REQUIRED");
  const storage=(theta:bigint)=>multiplyFixedUnitsV1(theta,6,depth,6,6);
  const w=storage(pwp),f=storage(fc),s=storage(sat);
  if(!(w<f&&f<s))throw Error("PV03_STORAGE_PRECISION_INVALID");
  const math_config:HourlyWaterBalanceConfigV1={
    root_zone_depth_mm:v.root_depth_mm,field_capacity_storage_mm:formatFixedDecimalV1(f,6),
    wilting_point_storage_mm:formatFixedDecimalV1(w,6),saturation_storage_mm:formatFixedDecimalV1(s,6),
    saturation_fraction:v.saturation_fraction,runoff_fraction:v.runoff_fraction,
    drainage_coefficient_per_hour:v.drainage_coefficient_per_hour,rainfall_relative_stddev:v.rainfall_relative_stddev,
    crop_et_relative_stddev:v.crop_et_relative_stddev,executed_irrigation_relative_stddev:v.executed_irrigation_relative_stddev,
    structural_process_stddev_mm_per_hour:v.structural_process_stddev_mm_per_hour,
  };
  return {...base,status:"RESEARCH_CALCULATION_CANDIDATE" as const,missing:[],math_config};
}
