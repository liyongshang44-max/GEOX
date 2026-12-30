// Trusted specialist code registration. New reviewed adapters are imported
// here with their exact method ID, not in generic manager/FOP logic.
import {CROP_THERMAL_METHOD_V1} from "../../../../../packages/crop-skills/src/index.js";
import {projectCornThermalReferenceV1} from "./manager_corn_thermal_adapter_v1.js";
import type {ManagerThermalAdapterV1} from "./manager_season_thermal_progress_v1.js";
export const managerReviewedThermalAdaptersV1:Readonly<Record<string,ManagerThermalAdapterV1>>=Object.freeze({
 [CROP_THERMAL_METHOD_V1]:projectCornThermalReferenceV1,
});
