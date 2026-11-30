import {test} from "node:test";
import assert from "node:assert/strict";
import {resolvePv03MeasuredLayerHydraulicCandidateV1,type Pv03MeasuredHydraulicLayerV1} from "../src/domain/twin_runtime/pv03_measured_layer_support_v1.js";
import {integratePv03LayerProfileV1,validatePv03NumericTransformationV1,type Pv03SourceV1} from "../src/domain/twin_runtime/customer_scalar_runtime_config_v1.js";
const time="2026-11-30T00:00:00.000Z",until="2026-12-03T00:00:00.000Z";
const layer=(top:string,bottom:string,value:string,ref:string):Pv03MeasuredHydraulicLayerV1=>({basis:"PRESSURE_PLATE_33_KPA",value,source:{
 source_class:"MEASUREMENT",source_ref:"research:soil:"+ref,source_sha256:"sha256:"+"a".repeat(64),available_at:time,effective_from:time,effective_until:until,
 spatial_support:{kind:"PLOT",ref:"plot-a"},vertical_support:{kind:"INTERVAL",top_mm:top,bottom_mm:bottom},original_value:value,original_unit:"fraction",
 transformation:"IDENTITY",applicability_limits:["PRESSURE_PLATE_PROXY"]}});
const request={parameter:"field_capacity_fraction" as const,root_depth_mm:"400.000000",root_zone_support_ref:"candidate-a",sample_support_ref:"plot-a",logical_time:time,effective_until:until};
const layers=[layer("0.000000","200.000000","0.200000","a"),layer("200.000000","600.000000","0.300000","b")];
test("measured layer weighting supports distinct depths without biological authority",()=>{
 const a=resolvePv03MeasuredLayerHydraulicCandidateV1({...request,layers});
 assert.equal(a.status,"RESEARCH_LAYER_PARAMETER_CANDIDATE");assert.equal(a.parameter.value,"0.250000");assert.equal(a.root_depth_authority_verified,false);
 const b=resolvePv03MeasuredLayerHydraulicCandidateV1({...request,root_depth_mm:"600.000000",layers});assert.equal(b.parameter.value,"0.266667");
 if(a.parameter.status!=="CANDIDATE")throw Error("missing");
 const source:Pv03SourceV1={...a.parameter.source,transformation:"LAYER_DEPTH_INTEGRATED_STORAGE"};
 assert.equal(integratePv03LayerProfileV1(source,"400.000000").storage_mm,"100.000000");
 validatePv03NumericTransformationV1(source,"100.000000","mm","400.000000");
 assert.throws(()=>validatePv03NumericTransformationV1(source,"101.000000","mm","400.000000"),/TRANSFORMED_VALUE_MISMATCH/);
});
test("coverage gap, absent layer and wrong spatial support do not produce parameter",()=>{
 assert.equal(resolvePv03MeasuredLayerHydraulicCandidateV1({...request,layers:[]}).parameter.status,"UNKNOWN");
 assert.equal(resolvePv03MeasuredLayerHydraulicCandidateV1({...request,layers:[layers[0],layer("250.000000","600.000000","0.300000","b")]}).parameter.status,"UNKNOWN");
 assert.throws(()=>resolvePv03MeasuredLayerHydraulicCandidateV1({...request,layers:[layers[0],layer("150.000000","600.000000","0.300000","b")]}),/OVERLAP/);
 assert.throws(()=>resolvePv03MeasuredLayerHydraulicCandidateV1({...request,sample_support_ref:"other-plot",layers}),/SOURCE_MISMATCH/);
 assert.throws(()=>resolvePv03MeasuredLayerHydraulicCandidateV1({...request,parameter:"saturation_fraction",layers}),/SOURCE_MISMATCH/);
});
