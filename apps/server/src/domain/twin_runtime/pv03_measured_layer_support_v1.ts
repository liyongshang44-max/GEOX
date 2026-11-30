// Research-only source adapter. A laboratory pressure-plate value is a proxy,
// not a field-calibrated FC/PWP or proof of the biological rooting depth.
import {integratePv03LayerProfileV1,validatePv03NumericTransformationV1,validatePv03SourceV1,
  type Pv03ScientificParameterV1,type Pv03SourceV1} from "./customer_scalar_runtime_config_v1.js";
import {semanticHashV1} from "./canonical_identity_v1.js";
import {parseFixedDecimalV1} from "../soil_water/fixed_point_water_decimal_v1.js";
type Parameter="field_capacity_fraction"|"wilting_point_fraction"|"saturation_fraction";
type Basis="PRESSURE_PLATE_33_KPA"|"PRESSURE_PLATE_1475_KPA"|"MEASURED_SATURATION";
export type Pv03MeasuredHydraulicLayerV1={value:string;basis:Basis;source:Pv03SourceV1};
const basisFor:Record<Parameter,Basis>={field_capacity_fraction:"PRESSURE_PLATE_33_KPA",wilting_point_fraction:"PRESSURE_PLATE_1475_KPA",saturation_fraction:"MEASURED_SATURATION"};
const decimal=(v:unknown)=>{if(typeof v!=="string"||!/^(0|[1-9][0-9]*)\.[0-9]{6}$/.test(v))throw Error("PV03_PROFILE_DECIMAL_INVALID");return parseFixedDecimalV1(v,6);};
export function resolvePv03MeasuredLayerHydraulicCandidateV1(input:{
  parameter:Parameter;root_depth_mm:string;root_zone_support_ref:string;sample_support_ref:string;
  logical_time:string;effective_until:string;layers:readonly Pv03MeasuredHydraulicLayerV1[];
}){
  const root=decimal(input.root_depth_mm);
  if(root<=0n||!input.root_zone_support_ref||!input.sample_support_ref||!basisFor[input.parameter]||!Array.isArray(input.layers)||input.layers.length>100)
    throw Error("PV03_PROFILE_REQUEST_INVALID");
  const hold=(reason:string,covered_mm:string)=>({status:"HOLD_LAYER_PARAMETER_UNKNOWN" as const,covered_mm,
    parameter:{status:"UNKNOWN",value:null,unit:"fraction",reason} as Pv03ScientificParameterV1,
    root_depth_authority_verified:false as const,scientific_authority_verified:false as const,production_eligible:false as const,
    source_layers:structuredClone(input.layers)});
  if(!input.layers.length)return hold("NO_MEASURED_LAYERS","0.000000");
  const refs=new Set<string>();let covered=0n;let end="0.000000";
  const rows:{source_ref:string;top_mm:string;bottom_mm:string;value:string;unit:"fraction"}[]=[];
  const used:Pv03MeasuredHydraulicLayerV1[]=[];
  for(const l of input.layers){
    const s=l.source;
    validatePv03SourceV1(s,input.logical_time,input.effective_until,"RESEARCH_SOURCE_CANDIDATE");
    if(l.basis!==basisFor[input.parameter]||s.source_class!=="MEASUREMENT"||
      !["POINT","PLOT","ZONE"].includes(s.spatial_support.kind)||s.spatial_support.ref!==input.sample_support_ref||
      s.vertical_support.kind!=="INTERVAL"||s.transformation!=="IDENTITY"||s.original_unit!=="fraction"||
      refs.has(s.source_ref)||decimal(l.value)>1000000n)throw Error("PV03_PROFILE_LAYER_SOURCE_MISMATCH");
    refs.add(s.source_ref);
    validatePv03NumericTransformationV1(s,l.value,"fraction");
    const top=decimal(s.vertical_support.top_mm),bottom=decimal(s.vertical_support.bottom_mm);
    if(top>=root)break;
    if(top<covered)throw Error("PV03_PROFILE_LAYER_OVERLAP");
    if(top>covered)return hold("MEASURED_LAYER_GAP_NO_INTERPOLATION",end);
    rows.push({source_ref:s.source_ref,top_mm:s.vertical_support.top_mm,bottom_mm:s.vertical_support.bottom_mm,value:l.value,unit:"fraction"});
    used.push(l);covered=bottom;end=s.vertical_support.bottom_mm;
    if(covered>=root)break;
  }
  if(covered<root)return hold("MEASURED_ROOT_ZONE_COVERAGE_INCOMPLETE",end);
  const lineage={sample_support_ref:input.sample_support_ref,root_zone_support_ref:input.root_zone_support_ref,root_depth_mm:input.root_depth_mm,parameter:input.parameter,source_layers:used};
  const digest=semanticHashV1(lineage);
  const source:Pv03SourceV1={source_class:"MEASUREMENT",source_ref:"research:layer-aggregate:"+digest.slice(7),source_sha256:digest,
    available_at:used.map(l=>l.source.available_at).sort().at(-1)!,effective_from:used.map(l=>l.source.effective_from).sort().at(-1)!,
    effective_until:used.map(l=>l.source.effective_until).sort()[0],spatial_support:{kind:used[0].source.spatial_support.kind,ref:input.sample_support_ref},
    vertical_support:{kind:"INTERVAL",top_mm:"0.000000",bottom_mm:end},original_value:JSON.stringify(rows),original_unit:"layer_profile",
    transformation:"LAYER_DEPTH_WEIGHTED",applicability_limits:["EXPLICIT_RESEARCH_TRANSFER_ONLY","REQUESTED_DEPTH_NOT_MEASURED_ROOT_DEPTH",
      "PRESSURE_PLATE_IS_HYDRAULIC_PROXY_NOT_FIELD_CALIBRATION","NO_SPATIAL_EXTRAPOLATION_AUTHORITY","LAYER_LINEAGE_DIGEST_NOT_ORIGINAL_FILE_DIGEST"]};
  const value=integratePv03LayerProfileV1(source,input.root_depth_mm).fraction;
  const parameter:Pv03ScientificParameterV1={status:"CANDIDATE",value,unit:"fraction",source,
    mapping:{kind:"EXPLICIT_RESEARCH_TRANSFER",ref:input.root_zone_support_ref,method:"DEPTH_WEIGHTED_EXACT_CONTIGUOUS_MEASURED_LAYERS"}};
  return {status:"RESEARCH_LAYER_PARAMETER_CANDIDATE" as const,covered_mm:end,parameter,source_layers:used,
    root_depth_authority_verified:false as const,scientific_authority_verified:false as const,production_eligible:false as const};
}

// Published site soil profiles are a separate source lane. Their historical
// compilation does not establish that each value was directly measured in the
// target plot or season. Preserve this distinction even with full depth cover.
export type Pv03SiteHydraulicLayerV1={source_ref:string;source_sha256:string;top_mm:string;bottom_mm:string;fc33:string;pwp1500:string;theta_s_model:string};
export function resolvePv03SiteHydraulicPriorV1(input:{
  root_depth_mm:string;sample_support_ref:string;root_zone_support_ref:string;
  logical_time:string;effective_until:string;available_at:string;source_ref:string;source_sha256:string;
  layers:readonly Pv03SiteHydraulicLayerV1[];
}){
  const root=decimal(input.root_depth_mm);
  if(root<=0n||!input.sample_support_ref||!input.root_zone_support_ref||!input.source_ref||!/^sha256:[a-f0-9]{64}$/.test(input.source_sha256)||
    !Array.isArray(input.layers)||input.layers.length>100)throw Error("PV03_SITE_PRIOR_REQUEST_INVALID");
  const keys=["field_capacity_fraction","wilting_point_fraction","saturation_fraction"] as const;
  const hold=(reason:string)=>({status:"HOLD_SITE_PRIOR_UNKNOWN" as const,parameters:Object.fromEntries(keys.map(k=>[k,{status:"UNKNOWN",value:null,unit:"fraction",reason}])) as Record<typeof keys[number],Pv03ScientificParameterV1>,
    source_layers:structuredClone(input.layers),root_depth_authority_verified:false as const,scientific_authority_verified:false as const,production_eligible:false as const});
  let covered=0n,end="0.000000";const refs=new Set<string>(),used:Pv03SiteHydraulicLayerV1[]=[];
  for(const layer of input.layers){
    const top=decimal(layer.top_mm),bottom=decimal(layer.bottom_mm),fc=decimal(layer.fc33),pwp=decimal(layer.pwp1500),sat=decimal(layer.theta_s_model);
    if(bottom<=top||!(pwp<fc&&fc<sat&&sat<=1000000n)||!layer.source_ref||refs.has(layer.source_ref)||layer.source_sha256!==input.source_sha256)throw Error("PV03_SITE_PRIOR_LAYER_INVALID");
    if(top>=root)break;
    if(top<covered)throw Error("PV03_SITE_PRIOR_LAYER_OVERLAP");
    if(top>covered)return hold("SITE_PRIOR_LAYER_GAP_NO_INTERPOLATION");
    used.push(layer);refs.add(layer.source_ref);covered=bottom;end=layer.bottom_mm;if(covered>=root)break;
  }
  if(covered<root)return hold("SITE_PRIOR_DEPTH_COVERAGE_INCOMPLETE");
  const parameters={} as Record<typeof keys[number],Pv03ScientificParameterV1>;
  for(const [key,field,basis] of [
    ["field_capacity_fraction","fc33","PUBLISHED_33_KPA_FC_PROXY"],
    ["wilting_point_fraction","pwp1500","PUBLISHED_1500_KPA_PWP_PROXY"],
    ["saturation_fraction","theta_s_model","PUBLISHED_VAN_GENUCHTEN_THETA_S_PARAMETER_NOT_DIRECT_SATURATION"]
  ] as const){
    const rows=used.map(l=>({source_ref:l.source_ref+":"+field,top_mm:l.top_mm,bottom_mm:l.bottom_mm,value:l[field],unit:"fraction"}));
    const source:Pv03SourceV1={source_class:"SURVEY_PRIOR",source_ref:input.source_ref+":"+key,source_sha256:input.source_sha256,
      available_at:input.available_at,effective_from:input.logical_time,effective_until:input.effective_until,
      spatial_support:{kind:"MAP_UNIT",ref:input.sample_support_ref},vertical_support:{kind:"INTERVAL",top_mm:"0.000000",bottom_mm:end},
      original_value:JSON.stringify(rows),original_unit:"layer_profile",transformation:"LAYER_DEPTH_WEIGHTED",
      applicability_limits:[basis,"HISTORICAL_SITE_PROFILE_COMPILED_FROM_MULTIPLE_STUDIES","NOT_TARGET_PLOT_OR_SEASON_MEASURED",
        "REQUESTED_DEPTH_NOT_BIOLOGICAL_ROOT_DEPTH","EXPLICIT_RESEARCH_TRANSFER_ONLY"]};
    validatePv03SourceV1(source,input.logical_time,input.effective_until,"RESEARCH_SOURCE_CANDIDATE");
    const value=integratePv03LayerProfileV1(source,input.root_depth_mm).fraction;
    parameters[key]={status:"CANDIDATE",value,unit:"fraction",source,mapping:{kind:"EXPLICIT_RESEARCH_TRANSFER",ref:input.root_zone_support_ref,method:"DEPTH_WEIGHTED_PUBLISHED_SITE_PROFILE"}};
  }
  return {status:"RESEARCH_SITE_HYDRAULIC_PRIOR_CANDIDATE" as const,parameters,source_layers:used,root_depth_authority_verified:false as const,
    scientific_authority_verified:false as const,production_eligible:false as const};
}
