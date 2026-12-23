// Project existing declarations into an arrangement review. These advisories
// neither block a plan nor turn declarations into assignments or actual water.
type Comparison = {
 personnel_equipment_candidates: readonly {window_status:string;measure_fit:string}[];
 water_candidates: readonly {window_status:string;quota_status:string}[];
};
type WorkWindow = {start_date:string;end_date:string};
type Availability = {start:string;end:string;status:string};
// Saved work dates are inclusive UTC calendar days, not assigned shifts.
export function compareDeclaredResourceWindowV1(window:WorkWindow|null|undefined,availability:readonly Availability[]|null|undefined){
 if(!window||!availability?.length)return "NOT_ESTABLISHED";
 const start=Date.parse(window.start_date),end=Date.parse(window.end_date)+86400000;
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return "NOT_ESTABLISHED";
 const overlaps=availability.map(w=>({start:Math.max(start,Date.parse(w.start)),end:Math.min(end,Date.parse(w.end)),status:w.status})).filter(w=>w.start<w.end);
 if(overlaps.some(w=>w.status==="UNAVAILABLE"))return "DECLARED_UNAVAILABLE_OVERLAP";
 const available=overlaps.filter(w=>w.status==="AVAILABLE").sort((a,b)=>a.start-b.start);
 if(!available.length)return "NO_DECLARED_AVAILABLE_OVERLAP";
 let through=start;
 for(const w of available){if(w.start>through)break;through=Math.max(through,w.end);}
 return through===end?"DECLARED_AVAILABLE_OVERLAP_ONLY":"DECLARED_PARTIAL_AVAILABILITY";
}
const timeNeedsReview=(status:string)=>["DECLARED_COMMITMENT_OVERLAP","DECLARED_UNAVAILABLE_OVERLAP","DECLARED_EQUIPMENT_NOT_READY",
 "NO_DECLARED_AVAILABLE_OVERLAP","DECLARED_PARTIAL_AVAILABILITY","DECLARED_WATER_VALIDITY_NOT_COVERED"].includes(status);
export function planResourceAdvisoryV1(comparison:Comparison|null, resourceStatus:string){
 if(resourceStatus==="NOT_AUTHORIZED"||resourceStatus==="RESOURCE_SOURCE_MISSING")return "RESOURCE_RECHECK_REQUIRED";
 if(comparison?.water_candidates.some(r=>r.quota_status==="EXCEEDS_DECLARED_TOTAL_QUOTA"))return "WATER_QUOTA_REVIEW";
 if(comparison?.water_candidates.some(r=>timeNeedsReview(r.window_status)||r.quota_status==="QUOTA_WINDOW_NOT_COVERED")||
  comparison?.personnel_equipment_candidates.some(r=>r.measure_fit!=="DECLARED_MEASURE_MISMATCH"&&
    timeNeedsReview(r.window_status)))
  return "RESOURCE_WINDOW_REVIEW";
 return null;
}
