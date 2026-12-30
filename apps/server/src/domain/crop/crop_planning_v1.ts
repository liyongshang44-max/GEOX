import type { CropContextV1 } from "./crop_context_v1.js";
import type { FieldObservabilityProfileV1 } from "../field/field_observability_profile_v1.js";

export type CropPlanCandidateV1 = {
  field_id: string;
  season_id: string | null;
  crop_code: string;
  suitability_score: number;
  expected_yield_range: { min: number; max: number; unit: string };
  expected_revenue_range: { min: number; max: number; currency: string };
  expected_margin_range: { min: number; max: number; currency: string };
  risk_profile: Record<string, unknown>;
  required_inputs: string[];
  required_devices: string[];
  assumptions: Record<string, unknown>;
  confidence: number;
};

export function buildCropPlanCandidatesV1(params: {
  field_id: string;
  season_id?: string | null;
  crop_context: CropContextV1;
  observability: FieldObservabilityProfileV1;
}): CropPlanCandidateV1[] {
  if (!params.crop_context.allowed_actions.allow_crop_planning) return [];
  const baseConfidence = params.observability.status === "OBSERVED" ? 0.55 : params.observability.status === "PARTIALLY_OBSERVED" ? 0.35 : 0.2;
  const missing = params.observability.missing_inputs;
  return [
    {
      field_id: params.field_id,
      season_id: params.season_id ?? params.crop_context.season_id ?? null,
      crop_code: "corn",
      suitability_score: params.observability.device_coverage.soil_probe ? 0.62 : 0.48,
      expected_yield_range: { min: 7.5, max: 10.5, unit: "t/ha" },
      expected_revenue_range: { min: 15000, max: 22000, currency: "CNY" },
      expected_margin_range: { min: 3500, max: 7600, currency: "CNY" },
      risk_profile: { water_risk: missing.includes("weather") ? "UNKNOWN" : "MEDIUM", data_gap: missing },
      required_inputs: ["soil_texture", "historical_yield", "market_price", "planting_window"],
      required_devices: ["soil_probe", "weather"],
      assumptions: { basis: "default_planning_candidate_v1", note: "placeholder candidate until crop suitability skill is connected" },
      confidence: baseConfidence,
    },
    {
      field_id: params.field_id,
      season_id: params.season_id ?? params.crop_context.season_id ?? null,
      crop_code: "soybean",
      suitability_score: params.observability.device_coverage.soil_probe ? 0.55 : 0.42,
      expected_yield_range: { min: 2.4, max: 3.6, unit: "t/ha" },
      expected_revenue_range: { min: 11000, max: 17000, currency: "CNY" },
      expected_margin_range: { min: 3000, max: 6800, currency: "CNY" },
      risk_profile: { water_risk: "MEDIUM", data_gap: missing },
      required_inputs: ["soil_texture", "rotation_history", "market_price", "planting_window"],
      required_devices: ["soil_probe", "weather"],
      assumptions: { basis: "default_planning_candidate_v1", note: "placeholder candidate until crop economics skill is connected" },
      confidence: Math.max(0.15, baseConfidence - 0.05),
    },
  ];
}

// R2 pre-season economics: explicitly declared source inputs, not the legacy
// default candidate values, scientific predictions or realized revenue.
import {z} from "zod";
const declaration=z.object({
  value:z.number().finite().nonnegative().max(1e12),
  source_ref:z.string().trim().min(1).max(256),
  source_date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v),
}).strict();
export const cropEconomicsInputV1=z.object({
  currency:z.string().regex(/^[A-Z]{3}$/),
  candidates:z.array(z.object({
    crop_code:z.string().regex(/^[A-Z][A-Z0-9_]{0,63}$/),
    product_basis:z.enum(["FRESH_MASS","DRY_MASS","MARKETABLE_PRODUCT_MASS"]),
    marketable_yield_t_per_ha:declaration.nullable(),
    sale_price_per_t:declaration.nullable(),
    variable_cost_per_ha:declaration.nullable(),
  }).strict()).min(2).max(5),
}).strict();
export type CropEconomicsInputV1=z.infer<typeof cropEconomicsInputV1>;
export function compareDeclaredCropEconomicsV1(input:CropEconomicsInputV1,crops:string[],cutoff:string){
  const x=cropEconomicsInputV1.parse(input);
  const sorted=x.candidates.slice().sort((a,b)=>a.crop_code.localeCompare(b.crop_code));
  if(JSON.stringify(sorted.map(c=>c.crop_code))!==JSON.stringify(crops.slice().sort()))throw Error("CROP_ECONOMICS_CANDIDATES_MISMATCH");
  const round=(v:number)=>Math.round(v*100)/100;
  const candidates=sorted.map(c=>{
    const inputs=[c.marketable_yield_t_per_ha,c.sale_price_per_t,c.variable_cost_per_ha];
    if(inputs.some(v=>v&&v.source_date>cutoff.slice(0,10)))throw Error("CROP_ECONOMICS_SOURCE_FROM_FUTURE");
    const y=c.marketable_yield_t_per_ha?.value,p=c.sale_price_per_t?.value,k=c.variable_cost_per_ha?.value;
    const revenue=y!==undefined&&p!==undefined?round(y*p):null;
    const margin=revenue!==null&&k!==undefined?round(revenue-k):null;
    if((revenue!==null&&(!Number.isFinite(revenue)||Math.abs(revenue)>1e12))||(margin!==null&&(!Number.isFinite(margin)||Math.abs(margin)>1e12)))throw Error("CROP_ECONOMICS_AMOUNT_OUT_OF_RANGE");
    return {...c,estimated_revenue_per_ha:revenue,estimated_contribution_margin_per_ha:margin};
  });
  return {currency:x.currency,candidates,status:candidates.every(c=>c.estimated_contribution_margin_per_ha!==null)?"DECLARED_ESTIMATES_ONLY":"INCOMPLETE",
    objective:"IMPROVE_PROFIT",source_authority:"MANAGER_DECLARATION_ONLY",scientific_qualification:"NOT_ESTABLISHED",profit_ranking:null,action_authority:false} as const;
}

// Existing public historical demonstration, explicitly bound by the isolated
// test composition. This is not field evidence, an estimate, a default input
// or a scientific qualifier. Do not activate it based on a crop/field name.
export const HISTORICAL_CROP_EXAMPLE_V1="FR_OISE_2010_2014_NL_HISTORICAL_CROP_COMPARISON_V1" as const;
export function historicalCropComparisonExampleV1(exampleId:string){
 if(exampleId!==HISTORICAL_CROP_EXAMPLE_V1)return null;
 const rows=[
  {crop_code:"CORN",product:"籽粒玉米",low:140,high:190,cost:452,
   yield_reference:{text:"荷兰2024–2025年历史收获量参考：青贮玉米40.3–47.3 t/ha（含水率65%）；籽粒玉米11.2–11.4 t/ha（含水率35%）。",source_url:"https://www.cbs.nl/en-gb/figures/detail/85636ENG",source_label:"CBS 85636ENG，CC BY 4.0",source_version:"2026-10-30",limitation:"全国历史统计，非本田可达产量。"}},
  {crop_code:"SOYBEAN",product:"大豆籽粒",low:350,high:450,cost:522,
   yield_reference:{text:"荷兰南北两地2018–2020年露地大豆品种试验历史籽粒产量：Obelix 2.51–5.22 t/ha、Viola 2.01–5.01 t/ha（按含水率15%换算）。",source_url:"https://doi.org/10.1002/jsfa.13458",source_label:"Righini 等（2024），表5",source_version:"2024",limitation:"GEOX 中文摘录，g/m² × 0.01 换算为 t/ha。仅为特定品种历史试验年度范围，不是荷兰农场平均值或本田可达产量；目标含水率不同时不可直接比较，不自动填入目标。"}}
 ];
 return {example_id:exampleId,source_url:"https://doi.org/10.3390/agronomy10030330",source_label:"Agronomy 10(3), 330，表4",source_version:"2020",
  license_url:"https://creativecommons.org/licenses/by/4.0/",currency:"EUR",region:"法国瓦兹省",period:"2010–2014",
  candidates:rows.map(row=>({...row,partial_cost_coverage_t_ha:[row.cost/row.high,row.cost/row.low]})),
  field_estimate:false as const,scientific_qualification:"NOT_ESTABLISHED" as const,test_only:true as const,action_authority:false as const};
}

// Derive the read-only business comparison from the already validated saved
// declaration. Keep immutable economics/result hashes and historical facts
// unchanged; avoid reimplementing the comparison in manager pages.
export function projectDeclaredEconomicsReviewV1(value:ReturnType<typeof compareDeclaredCropEconomicsV1>){
 const nonnegative=(x:unknown):x is number=>typeof x==="number"&&Number.isFinite(x)&&x>=0;
 const divide=(num:unknown,den:unknown)=>nonnegative(num)&&nonnegative(den)&&den>0&&Number.isFinite(num/den)?num/den:null;
 const candidates=value.candidates.map(c=>({crop_code:c.crop_code,
   variable_cost_coverage_yield_t_ha:divide(c.variable_cost_per_ha?.value,c.sale_price_per_t?.value),
   variable_cost_coverage_price_per_t:divide(c.variable_cost_per_ha?.value,c.marketable_yield_t_per_ha?.value)}));
 const [a,b]=value.candidates;
 const contribution_margin_difference_per_ha=value.status==="DECLARED_ESTIMATES_ONLY"&&value.candidates.length===2&&
  typeof a.estimated_contribution_margin_per_ha==="number"&&Number.isFinite(a.estimated_contribution_margin_per_ha)&&
  typeof b.estimated_contribution_margin_per_ha==="number"&&Number.isFinite(b.estimated_contribution_margin_per_ha)
  ?{first_crop_code:a.crop_code,second_crop_code:b.crop_code,value:a.estimated_contribution_margin_per_ha-b.estimated_contribution_margin_per_ha}:null;
 return {currency:value.currency,candidates,contribution_margin_difference_per_ha,
  semantics:"MANAGER_DECLARED_VARIABLE_COST_AND_CONTRIBUTION_ONLY" as const,action_authority:false as const};
}
