// Project existing declarations into an arrangement review. These advisories
// neither block a plan nor turn declarations into assignments or actual water.
type Comparison = {
 personnel_equipment_candidates: readonly {window_status:string;measure_fit:string}[];
 water_candidates: readonly {window_status:string;quota_status:string}[];
};
export function planResourceReviewReasonV1(comparison:Comparison|null, resourceStatus:string){
 if(resourceStatus==="NOT_AUTHORIZED"||resourceStatus==="RESOURCE_SOURCE_MISSING")return "RESOURCE_RECHECK_REQUIRED";
 if(comparison?.water_candidates.some(r=>r.quota_status==="EXCEEDS_DECLARED_TOTAL_QUOTA"))return "WATER_QUOTA_REVIEW";
 if(comparison?.water_candidates.some(r=>r.window_status==="DECLARED_COMMITMENT_OVERLAP")||
  comparison?.personnel_equipment_candidates.some(r=>r.measure_fit!=="DECLARED_MEASURE_MISMATCH"&&
    ["DECLARED_COMMITMENT_OVERLAP","DECLARED_UNAVAILABLE_OVERLAP","DECLARED_EQUIPMENT_NOT_READY"].includes(r.window_status)))
  return "RESOURCE_WINDOW_REVIEW";
 return resourceStatus==="RESOURCE_SOURCE_CHANGED"||resourceStatus==="RESOURCE_ANCHOR_CHANGED"?"RESOURCE_CHANGED":null;
}
