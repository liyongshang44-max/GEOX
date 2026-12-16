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
