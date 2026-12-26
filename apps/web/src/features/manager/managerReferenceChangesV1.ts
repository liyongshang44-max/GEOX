export type ProductionReferenceSummary={
 sowing?:{seed_rate_seeds_per_ha:number;depth_cm:number;pdf_pages:{density:number;depth_cm:number}|null};
 effective_n_range_kg_ha:[number,number]|null;
 phosphorus_potassium:{remaining_row_p2o5_kg_ha:number|null;grain_removal_k2o_kg_ha:number|null;grain_balance_gap_k2o_kg_ha:number|null;remaining_silage_reference_k2o_kg_ha:number|null}|null;
 irrigation_days:{day_end:string;depletion_mm:number;raw_mm:number;threshold_status:"AT_OR_ABOVE_RAW"|"BELOW_RAW"}[];
};
// Compare only like-for-like references from the same authorized plan version.
export function productionReferenceChangesV1(old:ProductionReferenceSummary,next:ProductionReferenceSummary){
 const rows:{label:string;unit:string;before:number|null;after:number|null}[]=[];
 const add=(label:string,unit:string,b:unknown,a:unknown)=>{const n=(x:unknown)=>typeof x==="number"&&Number.isFinite(x)?x:null;const before=n(b),after=n(a);if(before!==null||after!==null)rows.push({label,unit,before,after});};
 add("播种密度","粒/ha",old.sowing?.seed_rate_seeds_per_ha,next.sowing?.seed_rate_seeds_per_ha);
 add("播深","cm",old.sowing?.depth_cm,next.sowing?.depth_cm);
 add("有效氮参考下界","kg N/ha",old.effective_n_range_kg_ha?.[0],next.effective_n_range_kg_ha?.[0]);
 add("有效氮参考上界","kg N/ha",old.effective_n_range_kg_ha?.[1],next.effective_n_range_kg_ha?.[1]);
 add("行施磷参考","kg P₂O₅/ha",old.phosphorus_potassium?.remaining_row_p2o5_kg_ha,next.phosphorus_potassium?.remaining_row_p2o5_kg_ha);
 add("籽粒钾平衡缺口","kg K₂O/ha",old.phosphorus_potassium?.grain_balance_gap_k2o_kg_ha,next.phosphorus_potassium?.grain_balance_gap_k2o_kg_ha);
 add("青贮玉米剩余钾参考","kg K₂O/ha",old.phosphorus_potassium?.remaining_silage_reference_k2o_kg_ha,next.phosphorus_potassium?.remaining_silage_reference_k2o_kg_ha);
 // Root-zone future days may differ. Do not compare different forecast dates.
 for(const d of old.irrigation_days??[]){const x=(next.irrigation_days??[]).filter(q=>q.day_end===d.day_end);if(x.length===1)add(d.day_end+" 根区亏缺参考","mm",d.depletion_mm,x[0].depletion_mm);}
 return rows;
}
