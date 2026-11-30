import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {resolvePv03MeasuredLayerHydraulicCandidateV1,type Pv03MeasuredHydraulicLayerV1} from "../../apps/server/src/domain/twin_runtime/pv03_measured_layer_support_v1.js";
import {type Pv03SourceV1} from "../../apps/server/src/domain/twin_runtime/customer_scalar_runtime_config_v1.js";
const raw=readFileSync("acceptance-output/PV03_LIRF_MEASURED_SUPPORT_INPUT.json"),m=JSON.parse(raw.toString("utf8"));
const issue=new Date(Math.ceil(Date.parse(m.acquired_at_utc)/3600000)*3600000+3600000).toISOString(),until=new Date(Date.parse(issue)+72*3600000).toISOString();
const sourceDigest="sha256:"+m.file_sha256;
const manifestDigest="sha256:"+createHash("sha256").update(raw).digest("hex");
const results=m.sites.flatMap((site:any)=>[200,300,400,600,1050].map(depth=>{
 const sample="research:usda:lirf:site:"+site.site_id,root=sample+":requested-depth:"+depth;
 const args={root_depth_mm:depth.toFixed(6),root_zone_support_ref:root,sample_support_ref:sample,logical_time:issue,effective_until:until};
 const layers=(key:"fc33"|"pwp1475"):Pv03MeasuredHydraulicLayerV1[]=>site.layers.map((l:any)=>{
  const x=l.samples[key];
  const source:Pv03SourceV1={source_class:"MEASUREMENT",source_ref:"research:usda:1254006:LIRF_Soils:Moisture_Release:"+x.cached_mean_cell+":"+x.subsamples.map((s:any)=>s.cell).join("+"),
    source_sha256:sourceDigest,available_at:issue,effective_from:issue,effective_until:until,spatial_support:{kind:"PLOT",ref:sample},
    vertical_support:{kind:"INTERVAL",top_mm:l.top_mm,bottom_mm:l.bottom_mm},original_value:x.normalized_fraction,original_unit:"fraction",transformation:"IDENTITY",
    applicability_limits:["SUBSAMPLE_MEAN_NORMALIZED_RAW_CELLS_IN_MANIFEST","PRESSURE_PLATE_PROXY_NOT_FIELD_CALIBRATION","REBASED_RESEARCH_NOT_AS_OF","SITE_SUPPORT_ONLY"]};
  return {value:x.normalized_fraction,basis:key==="fc33"?"PRESSURE_PLATE_33_KPA":"PRESSURE_PLATE_1475_KPA",source};
 });
 const fc=resolvePv03MeasuredLayerHydraulicCandidateV1({...args,parameter:"field_capacity_fraction",layers:layers("fc33")});
 const pwp=resolvePv03MeasuredLayerHydraulicCandidateV1({...args,parameter:"wilting_point_fraction",layers:layers("pwp1475")});
 const sat=resolvePv03MeasuredLayerHydraulicCandidateV1({...args,parameter:"saturation_fraction",layers:[]});
 assert.equal(fc.status,pwp.status);assert.equal(sat.parameter.status,"UNKNOWN");
 if(fc.parameter.status==="CANDIDATE"&&pwp.parameter.status==="CANDIDATE")assert.ok(Number(fc.parameter.value)>Number(pwp.parameter.value));
 return {site_id:site.site_id,plot_id:site.plot_id,requested_depth_mm:depth,fc33:fc,pwp1475:pwp,saturation:sat,
  biological_root_depth_status:"UNKNOWN",crop_stage_to_depth_binding:"UNKNOWN",complete_scientific_config:false,operational_prediction_authorized:false};
}));
assert.ok(results.some((r:any)=>r.requested_depth_mm===200&&r.fc33.parameter.status==="CANDIDATE"));
assert.ok(results.every((r:any)=>r.requested_depth_mm!==1050||r.fc33.parameter.status==="UNKNOWN"));
assert.ok(results.every((r:any)=>r.saturation.parameter.status==="UNKNOWN"&&!r.complete_scientific_config));
const coverage=[200,300,400,600,1050].map(depth=>{const rows=results.filter((r:any)=>r.requested_depth_mm===depth);return {depth_mm:depth,sites:rows.length,full_measured_proxy_coverage:rows.filter((r:any)=>r.fc33.parameter.status==="CANDIDATE").length,held:rows.filter((r:any)=>r.fc33.parameter.status==="UNKNOWN").length};});
const receipt={status:"PASS_PV03_LIRF_MEASURED_HYDRAULIC_LAYER_COVERAGE_RESEARCH_ONLY",source_file_sha256:sourceDigest,source_manifest_sha256:manifestDigest,
  sites:m.sites.length,layers:m.sites.reduce((n:number,s:any)=>n+s.layers.length,0),coverage,results,limitations:m.source_definition,
  actual_root_zone_parameters_qualified:0,production_eligible:false,formal_eligible:false};
writeFileSync("acceptance-output/PV03_LIRF_MEASURED_SUPPORT_RESULT.json",JSON.stringify(receipt,null,2)+"\n");
console.log(JSON.stringify({status:receipt.status,sites:receipt.sites,layers:receipt.layers,coverage,actual_root_zone_parameters_qualified:0,
  examples:results.filter((r:any)=>r.fc33.parameter.status==="CANDIDATE").map((r:any)=>({plot:r.plot_id,depth_mm:r.requested_depth_mm,fc33:r.fc33.parameter.value,pwp1475:r.pwp1475.parameter.value}))}));
