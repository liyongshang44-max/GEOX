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

// Read projection for the current plan's existing work, not an optimizer,
// task writer or evidence qualifier. Version drift alone is not a reason to
// interrupt a manager; concrete comparable effects or lost support are.
type ImpactMeasure = {kind:string;area_ha?:number|null;product_label?:string|null;product_rate_kg_per_ha?:number|null;seed_rate_seeds_per_ha?:number|null;depth_cm?:number|null};
type ImpactWork = {
 fact_id:string;program_fact_id:string;basis_fact_id:string;status:string;manager_review_status?:string|null;feedback?:unknown;
 measure?:ImpactMeasure|null;window?:WorkWindow|null;action_authority:boolean;
 source_binding?:{science_candidate_id?:string|null;program_fact_id:string;basis_fact_id:string;action_authority:boolean}|null;
 resource_review:{status:string};
 resource_comparison:(Comparison & {seed_comparison?:{actual_gap_seeds?:number|null}|null;stock_comparison?:{status:string}|null})|null;
 capacity_comparison?:{status:string}|null;
};
type ImpactPreview = {status:string;action_authority:boolean;persisted:boolean;test_only:boolean;production_eligible:boolean;
 candidates?:readonly {candidate_id:string;measure:ImpactMeasure;action_authority:boolean}[];
 reference_summary?:{irrigation_days?:readonly {threshold_status:string;depletion_mm:number;raw_mm:number}[]}|null};
// A saved work date is an inclusive UTC calendar-day interval, not a
// promise to work all day. An admitted hourly window must overlap it by
// positive duration; touching midnight is not support.
type SowingTimingWindow={start:string;end:string};
type SowingTimingReview={original_support_by_work:ReadonlyMap<string,boolean>;current_windows:readonly SowingTimingWindow[]};
export function overlapsSowingWorkDateV1(work:WorkWindow|null|undefined,windows:readonly SowingTimingWindow[]){
 if(!work||!/^\d{4}-\d{2}-\d{2}$/.test(work.start_date)||!/^\d{4}-\d{2}-\d{2}$/.test(work.end_date))return false;
 const start=Date.parse(work.start_date),last=Date.parse(work.end_date);
 if(!Number.isFinite(start)||!Number.isFinite(last)||last<start||new Date(start).toISOString().slice(0,10)!==work.start_date||new Date(last).toISOString().slice(0,10)!==work.end_date)return false;
 return windows.some(w=>{const a=Date.parse(w.start),b=Date.parse(w.end);return Number.isFinite(a)&&Number.isFinite(b)&&b>a&&a<last+86400000&&b>start;});
}
const finiteNonnegative=(n:unknown):n is number=>typeof n==="number"&&Number.isFinite(n)&&n>=0;
export function projectManagerAffectedWorkV1(programFactId:string,works:readonly ImpactWork[],preview:ImpactPreview|null,sowingTiming?:SowingTimingReview){
 const previewValid=preview?.status==="CURRENT_REFERENCE_PREVIEW"&&preview.action_authority===false&&preview.persisted===false&&preview.test_only===true&&preview.production_eligible===false&&Array.isArray(preview.candidates)&&preview.candidates.every(c=>c.action_authority===false);
 return works.flatMap(w=>{
  if(w.program_fact_id!==programFactId||w.status!=="CURRENT_VERSION_DRAFT"||w.feedback||w.action_authority!==false||!w.measure||
    w.manager_review_status&&!["OPEN","REVIEW_REQUIRED","DEFERRED"].includes(w.manager_review_status))return [];
  const codes:string[]=[];
  const adv=planResourceAdvisoryV1(w.resource_comparison,w.resource_review.status);
  if(adv)codes.push(adv);
  const gap=w.resource_comparison?.seed_comparison?.actual_gap_seeds;
  if(finiteNonnegative(gap)&&gap>0)codes.push("SEED_SHORTFALL");
  if(w.capacity_comparison?.status==="EXCEEDS_DECLARED_CAPACITY")codes.push("WATER_CAPACITY");
  if(w.resource_comparison?.stock_comparison?.status==="EXCEEDS_DECLARED_COUNT")codes.push("DECLARED_STOCK_SHORTFALL");
  const b=w.source_binding,id=b?.science_candidate_id;
  if(id&&b.action_authority===false&&b.program_fact_id===w.program_fact_id&&b.basis_fact_id===w.basis_fact_id){
   if(!previewValid)codes.push("SCIENCE_SUPPORT_RECHECK");
   else {
    const matches=preview!.candidates!.filter(c=>c.candidate_id===id&&c.measure.kind===w.measure!.kind);
    const m=matches.length===1?matches[0].measure:null,old=w.measure;
    if(!m){
     const days=preview!.reference_summary?.irrigation_days??[];
     if(matches.length===0&&id==="IRRIGATION_REVIEW"&&old.kind==="IRRIGATION"&&days.length>0&&days.every(d=>d.threshold_status==="BELOW_RAW"&&finiteNonnegative(d.depletion_mm)&&finiteNonnegative(d.raw_mm)&&d.depletion_mm<d.raw_mm))
      codes.push("IRRIGATION_THRESHOLD_RECHECK");
     else codes.push("SCIENCE_SUPPORT_RECHECK");
    }else if(["N_BASE_REFERENCE","N_TOP_REFERENCE","P_BASE_REFERENCE"].includes(id)&&["BASE_FERTILIZATION","TOP_DRESSING"].includes(old.kind)){
     if(old.product_label&&m.product_label&&finiteNonnegative(old.product_rate_kg_per_ha)&&finiteNonnegative(m.product_rate_kg_per_ha)){
      if(old.product_label!==m.product_label||old.product_rate_kg_per_ha!==m.product_rate_kg_per_ha||old.area_ha!==m.area_ha)codes.push("FERTILIZER_REFERENCE_CHANGED");
     }else codes.push("SCIENCE_SUPPORT_RECHECK");
    }else if(id==="SOWING_REFERENCE"&&old.kind==="SOWING"){
     if(finiteNonnegative(old.seed_rate_seeds_per_ha)&&finiteNonnegative(m.seed_rate_seeds_per_ha)&&finiteNonnegative(old.depth_cm)&&finiteNonnegative(m.depth_cm)){
      if(old.seed_rate_seeds_per_ha!==m.seed_rate_seeds_per_ha||old.depth_cm!==m.depth_cm||old.area_ha!==m.area_ha)codes.push("SOWING_REFERENCE_CHANGED");
     }else codes.push("SCIENCE_SUPPORT_RECHECK");
     // Only recheck lost support for the original scientifically supported
     // dates. A manager-only schedule with no prior time reference is not
     // retroactively called unsuitable. An empty current window is unknown
     // or no longer supported, never a prohibition or an automatic move.
     if(sowingTiming?.original_support_by_work.get(w.fact_id)===true&&!overlapsSowingWorkDateV1(w.window,sowingTiming.current_windows))codes.push("SOWING_WINDOW_RECHECK");
    }
   }
  }
  return codes.length?[{work_fact_id:w.fact_id,program_fact_id:programFactId,basis_fact_id:w.basis_fact_id,kind:w.measure.kind,window:w.window??null,
   reasons:codes,action_authority:false as const}]:[];
 });
}
