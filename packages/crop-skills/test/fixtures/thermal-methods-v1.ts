import type {ReviewedCropMethodV1} from "../../src/reviewed-methods-v1.js";
// Isolated conformance definitions. NOT a scientific method or deployed skill.
export const TEST_ONLY_CROP_METHODS_V1:readonly ReviewedCropMethodV1[]=[
 {kind:"thermal_method_id",id:"TEST_ONLY_THERMAL_REFERENCE_A_V1",crops:["TEST_CROP_001"],label:"TEST_ONLY A",unit:"TEST_UNIT"},
 {kind:"thermal_method_id",id:"TEST_ONLY_THERMAL_REFERENCE_B_V1",crops:["TEST_CROP_001"],label:"TEST_ONLY B",unit:"TEST_UNIT"},
];
export const TEST_ONLY_PRODUCTION_METHODS_V1:readonly ReviewedCropMethodV1[]=[
 {kind:"production_science_adapter",id:"TEST_ONLY_PRODUCTION_REFERENCE_A_V1",crops:["TEST_CROP_001"],label:"TEST_ONLY production A"},
 {kind:"production_science_adapter",id:"TEST_ONLY_PRODUCTION_REFERENCE_B_V1",crops:["TEST_CROP_001"],label:"TEST_ONLY production B"},
];
