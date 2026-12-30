import {legacyProductionAdapterV1,type ManagerProductionScienceAdapterV1} from "../../src/domain/decision/manager_reviewed_production_adapters_v1.js";
import {digest} from "../../src/domain/field/soil_csv_p2_v1.js";
// This fixture rate is intentionally arbitrary. It proves the specialist
// result contract and historical replay only; no crop science is asserted.
const fixture=(id:string,rate:number):ManagerProductionScienceAdapterV1=>({compute(program,evidence,inputs,tablePin=null){
 const result=legacyProductionAdapterV1.compute(program,evidence,{},tablePin);
 const site=inputs?.nitrogen?.site;
 if(!site)return result;
 if(program.payload.crop_code!=="TEST_CROP_001"||site.method_id!==id||site.fixture_rate!==rate||site.field_id!==program.payload.field_id||site.season_id!==program.payload.season_id)throw Error("TEST_ONLY_METHOD_SOURCE_MISMATCH");
 const nitrogen={...result.results.nitrogen,status:"REFERENCE_EVALUATED",candidate:{kind:"BASE_FERTILIZATION",effective_n_kg_ha:rate,effective_n_range_kg_ha:[rate,rate],product_rate_kg_ha:rate,product_rate_range_kg_ha:[rate,rate],timing:"TEST_ONLY"},missing_inputs:[]};
 const measure={kind:"BASE_FERTILIZATION",area_ha:program.payload.targets.planned_area_ha,condition:"TEST_ONLY_SYNTHETIC_REFERENCE_NO_AGRONOMIC_USE",product_label:"TEST_ONLY crop method input",product_rate_kg_per_ha:rate};
 const candidates=[{candidate_id:"N_BASE_REFERENCE",source:"nitrogen",source_result_sha256:digest(nitrogen),measure,details:{effective_n_range_kg_ha:[rate,rate],product_rate_range_kg_ha:[rate,rate],timing:"TEST_ONLY",missing_inputs:[]},action_authority:false}];
 const {result_sha256:_,...base}=result;
 const next={...base,source_versions:{...base.source_versions,nitrogen:id},results:{...base.results,nitrogen},candidates};
 return {...next,result_sha256:digest(next)};
}});
export const TEST_ONLY_CROP_PRODUCTION_ADAPTERS_V1={
 "TEST_ONLY_PRODUCTION_REFERENCE_A_V1":fixture("TEST_ONLY_PRODUCTION_REFERENCE_A_V1",10),
 "TEST_ONLY_PRODUCTION_REFERENCE_B_V1":fixture("TEST_ONLY_PRODUCTION_REFERENCE_B_V1",15),
};
