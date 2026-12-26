import { z } from "zod";

export type ProgramPriorityV1 = "low" | "medium" | "high";
export const programPriorityKeysV1 = ["yield_priority", "quality_priority", "residue_priority", "water_saving_priority", "cost_priority"] as const;
export type ProgramPriorityKeyV1 = typeof programPriorityKeysV1[number];
export type ProgramPriorityIntentV1 = "DECLARED" | "UNSET" | "LEGACY_UNKNOWN";
const priority = z.enum(["low", "medium", "high"]).nullable();
const intent = z.enum(["DECLARED", "UNSET", "LEGACY_UNKNOWN"]);
export const fieldProgramGoalProfileV1Schema = z.object({
  yield_priority: priority, quality_priority: priority, residue_priority: priority,
  water_saving_priority: priority, cost_priority: priority,
  // Absent on historical facts: the recorded value is not evidence of a selection.
  manager_intent: z.object({yield_priority:intent,quality_priority:intent,residue_priority:intent,water_saving_priority:intent,cost_priority:intent}).strict().optional(),
}).strict().superRefine((p,ctx)=>{
  for(const k of programPriorityKeysV1){
    if(p[k]===null ? p.manager_intent?.[k]!=="UNSET" : p.manager_intent?.[k]==="UNSET")
      ctx.addIssue({code:z.ZodIssueCode.custom,path:[k],message:"PRIORITY_INTENT_VALUE_MISMATCH"});
  }
});
export type FieldProgramGoalProfileV1 = z.infer<typeof fieldProgramGoalProfileV1Schema>;

export type FieldProgramStatusV1 =
  | "DRAFT"
  | "ACTIVE"
  | "PAUSED"
  | "COMPLETED"
  | "CANCELLED"
  | "ARCHIVED";

// Manager-declared targets are not observed outcomes or optimization weights.
// Null is explicitly unknown; omitted fields preserve legacy fact compatibility.
export type FieldProgramTargetsV1 = {
  yield_kg_per_ha: number | null;
  // Explicit manager harvest-product basis. Never inferred from historical yield or crop identity.
  yield_target_basis?: {
    product_type: string;
    moisture_pct: number | null;
    semantics: "MANAGER_DECLARED_PRODUCTION_TARGET";
  };
  // Manager-declared intended planting area, not a boundary-derived or planted area.
  planned_area_ha?: number | null;
  seasonal_irrigation_mm: number | null;
};

export type FieldProgramRevisionV1 = {
  previous_fact_id: string | null;
  edited_by: string;
  edited_at: string;
  reason?: string;
  grant_source_ref: { issuer: string; id: string; version: string };
};

export type FieldProgramV1 = {
  type: "field_program_v1";
  payload: {
    tenant_id: string;
    project_id: string;
    group_id: string;
    program_id: string;
    field_id: string;
    season_id: string;
    crop_code: string;
    // A descriptor bound when the manager declares a plan; not scientific authority.
    crop_skill_snapshot?: {crop_code:string;label:string;products:{product_type:string;label:string}[];thermal_method_id:string|null;reviewed_sowing_adapter:string|null;production_science_adapter:string|null;skill_id:string;version:string;definition_fact_id:string|null;binding_fact_id:string|null;semantics:"MANAGER_CROP_CAPABILITY_DESCRIPTOR_NOT_SCIENTIFIC_AUTHORITY"};
    variety_code?: string | null;
    // Versioned manager declaration; null explicitly retracts a prior declaration.
    manager_reported_sowing?: {earliest_date:string;latest_date:string} | null;
    goal_profile: FieldProgramGoalProfileV1;
    targets?: FieldProgramTargetsV1 | null;
    revision?: FieldProgramRevisionV1 | null;
    // Historical manager question identity only, not an ADR result or current qualification.
    crop_selection?: {
      review_id: string;
      review_basis_sha256: string;
      selected_crop_code: string;
      target_start_date: string;
      target_end_date: string;
      semantics: "MANAGER_SELECTED_CROP_FROM_REVIEW_INTENT_ONLY";
      business_objective?: "IMPROVE_PROFIT" | "ACHIEVE_PRODUCTION_TARGET";
      selection_reason?: string;
    };
    constraints: {
      forbid_pesticide_classes: string[];
      forbid_fertilizer_types: string[];
      max_irrigation_mm_per_day?: number | null;
      manual_approval_required_for: string[];
      allow_night_irrigation: boolean;
    };
    budget?: {
      max_cost_total?: number | null;
      currency: string;
    } | null;
    execution_policy: {
      mode: "approval_required" | "auto_allowed";
      auto_execute_allowed_task_types: string[];
    };
    acceptance_policy_ref?: string | null;
    evidence_policy_ref?: string | null;
    status: FieldProgramStatusV1;
    created_ts: number;
    updated_ts: number;
  };
};
