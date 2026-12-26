import {projectCornThermalReferenceV1} from "../../src/domain/program/manager_corn_thermal_adapter_v1.js";
import type {ManagerThermalAdapterV1} from "../../src/domain/program/manager_season_thermal_progress_v1.js";
// Synthetic transforms solely test method discovery and dispatch. They are
// not suitable for agronomy and never in the shipped specialist catalogue.
const fixture=(id:string,multiplier:number):ManagerThermalAdapterV1=>input=>{
 const value=projectCornThermalReferenceV1({...input,applicable_policy:undefined});
 if(!value.bounds)return value;
 return {...value,stage:null,bounds:{...value.bounds,method_id:id,lower_gdu:value.bounds.lower_gdu*multiplier,upper_gdu:value.bounds.upper_gdu*multiplier}};
};
export const TEST_ONLY_CROP_THERMAL_ADAPTERS_V1={
 "TEST_ONLY_THERMAL_REFERENCE_A_V1":fixture("TEST_ONLY_THERMAL_REFERENCE_A_V1",2),
 "TEST_ONLY_THERMAL_REFERENCE_B_V1":fixture("TEST_ONLY_THERMAL_REFERENCE_B_V1",3),
};
