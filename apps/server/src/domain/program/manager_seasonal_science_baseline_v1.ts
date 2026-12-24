import { productionMeasureIntentV1, summarizeProductionMeasureV1 } from "./preseason_soil_work_draft_v1.js";

// Read-only projection of the SAME authorized science preview and Program.
// No supply, inventory, cost assumptions, new models, ranking or authority.
// Separate distinct candidate rows: neither alternatives nor different
// nutrients are automatically summed into a prescription or a season total.
const sections = [
  { phase: "PREPARATION", kinds: [] },
  { phase: "SOWING", kinds: ["SOWING", "BASE_FERTILIZATION"] },
  { phase: "CROP_MANAGEMENT", kinds: ["TOP_DRESSING", "IRRIGATION", "PLANT_PROTECTION"] },
  { phase: "HARVEST", kinds: ["HARVEST"] },
] as const;
const evaluable = new Set(["SOWING","BASE_FERTILIZATION","TOP_DRESSING","IRRIGATION"]);
const validId = (x:unknown):x is string => typeof x==="string" && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);

type Input = {
  program_fact_id:string; season_id:string; crop_code:string;
  planned_area_ha:number|null; season_start:string|null; season_end:string|null;
  preview:Record<string,unknown>;
};
type Candidate = {
  candidate_id:string;
  measure:ReturnType<typeof productionMeasureIntentV1.parse>;
  total_reference_quantity:number|null;
  quantity_unit:"SEEDS"|"M3_GROSS"|"KG_PRODUCT";
  quantity_scope:"REFERENCE_MEASURE_ONLY_NOT_SEASON_TOTAL";
  action_authority:false;
};
export function managerSeasonalScienceBaselineV1(input:Input) {
  const p=input.preview, authorized=p.status==="CURRENT_REFERENCE_PREVIEW"&&p.persisted===false&&
    p.test_only===true&&p.production_eligible===false&&p.action_authority===false&&
    typeof p.input_sha256==="string"&&/^[a-f0-9]{64}$/.test(p.input_sha256)&&
    typeof p.decision_time==="string"&&Number.isFinite(Date.parse(p.decision_time))&&Array.isArray(p.candidates);
  const candidates:Candidate[]=[];
  let invalid=false;
  if(authorized) {
    const seen=new Set<string>();
    for(const raw of p.candidates as unknown[]) {
      if(!raw||typeof raw!=="object"){invalid=true;break;}
      const row=raw as Record<string,unknown>, measure=productionMeasureIntentV1.safeParse(row.measure);
      if(!validId(row.candidate_id)||seen.has(row.candidate_id)||row.action_authority!==false||
        !measure.success||!evaluable.has(measure.data.kind)||measure.data.area_ha!==input.planned_area_ha){
        invalid=true;break;
      }
      seen.add(row.candidate_id);
      let summary;
      try {
        const seeds=row.seed_requirement_seeds;
        if(seeds!==undefined&&(measure.data.kind!=="SOWING"||typeof seeds!=="number"||!Number.isSafeInteger(seeds)||
          seeds<=0||measure.data.area_ha===null||measure.data.seed_rate_seeds_per_ha===null||
          seeds!==Math.ceil(measure.data.area_ha*measure.data.seed_rate_seeds_per_ha)))throw Error("INVALID_SEED_DEMAND");
        summary=summarizeProductionMeasureV1(measure.data,seeds as number|undefined);
      } catch {invalid=true;break;}
      candidates.push({candidate_id:row.candidate_id,measure:measure.data,total_reference_quantity:summary.declared_quantity,
        quantity_unit:summary.quantity_unit,quantity_scope:"REFERENCE_MEASURE_ONLY_NOT_SEASON_TOTAL",action_authority:false});
    }
  }
  const current=authorized&&!invalid;
  const admitted=current?candidates:[];
  const phases=sections.map(({phase,kinds})=>({
    phase,
    steps:kinds.map(kind=>{
      const rows=admitted.filter(c=>c.measure.kind===kind);
      const status=rows.length?"REFERENCE_CANDIDATES":!evaluable.has(kind)?"SCIENCE_NOT_IMPLEMENTED":
        current?"AWAITING_APPLICABLE_SCIENCE":"SOURCE_NOT_CURRENT";
      return {kind,status,candidates:rows};
    })
  }));
  return {semantics:"SEASONAL_SCIENCE_BASELINE_REFERENCE_ONLY" as const,
    program_fact_id:input.program_fact_id,season_id:input.season_id,crop_code:input.crop_code,
    planned_area_ha:input.planned_area_ha,season_start:input.season_start,season_end:input.season_end,
    decision_time:current?p.decision_time as string:null,input_sha256:current?p.input_sha256 as string:null,
    status:!current?"SOURCE_NOT_CURRENT":admitted.length?"PARTIAL_REFERENCE":"AWAITING_APPLICABLE_SCIENCE",
    phases,reference_candidate_count:admitted.length,
    optimization_status:"NO_COMPARABLE_SCIENTIFIC_YIELD_COST_OUTCOMES" as const,
    resource_comparison:"SEPARATE_NOT_A_PRECONDITION" as const,
    season_total:null,selected_optimum:null,test_only:true as const,production_eligible:false as const,action_authority:false as const};
}
