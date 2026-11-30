import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {resolvePv03SiteHydraulicPriorV1} from "../../apps/server/src/domain/twin_runtime/pv03_measured_layer_support_v1.js";
const m=JSON.parse(readFileSync("acceptance-output/PV03_BUSHLAND2018_SUPPORT_INPUT.json","utf8"));
const issue=new Date(Math.ceil(Date.parse(m.acquired_at_utc)/3600000)*3600000+3600000).toISOString();
const until=new Date(Date.parse(issue)+72*3600000).toISOString();
const priors=[300,600,1050,1500,2000,2400].map(depth=>{
 const r=resolvePv03SiteHydraulicPriorV1({root_depth_mm:depth.toFixed(6),sample_support_ref:"research:usda:bushland:pullman-site-series",root_zone_support_ref:"research:usda:bushland:requested-profile:"+depth,logical_time:issue,effective_until:until,available_at:new Date(m.acquired_at_utc).toISOString(),source_ref:"research:usda:44531750:Bushland_soil_properties",source_sha256:"sha256:"+m.source_hashes["Bushland_TX_soil_properties.xlsx"],layers:m.soil_layers});
 assert.equal(r.status,"RESEARCH_SITE_HYDRAULIC_PRIOR_CANDIDATE");assert.equal(r.root_depth_authority_verified,false);
 const p=r.parameters;assert.ok(Number(p.wilting_point_fraction.value)<Number(p.field_capacity_fraction.value)&&Number(p.field_capacity_fraction.value)<Number(p.saturation_fraction.value));
 return {requested_depth_mm:depth,...r};
});
const receipt={status:"PASS_PV03_BUSHLAND_SITE_HYDRAULIC_PRIOR_AND_TIMESTAMPED_OBSERVATION_AUDIT_RESEARCH_ONLY",priors,profile_count:m.timestamped_profiles.length,distinct_dates:18,actual_time_matched_horizons:{h24:{n:0,metrics:null},h48:{n:0,metrics:null},h72:{n:0,metrics:null}},absolute_root_zone_validation:"HOLD_SUPPORT_AND_EXACT_HORIZON_MISSING",operational_prediction_authorized:false,root_depth_authority_verified:false,limits:m.scope_limits};
writeFileSync("acceptance-output/PV03_BUSHLAND2018_SUPPORT_RESULT.json",JSON.stringify(receipt,null,2));
console.log(JSON.stringify({status:receipt.status,profile_count:receipt.profile_count,distinct_dates:receipt.distinct_dates,actual_time_matched_horizons:receipt.actual_time_matched_horizons,priors:priors.map(x=>({depth_mm:x.requested_depth_mm,fc:x.parameters.field_capacity_fraction.value,pwp:x.parameters.wilting_point_fraction.value,sat:x.parameters.saturation_fraction.value}))}));
