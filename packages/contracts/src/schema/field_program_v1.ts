export type ProgramPriorityV1 = "low" | "medium" | "high";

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
    goal_profile: {
      yield_priority: ProgramPriorityV1;
      quality_priority: ProgramPriorityV1;
      residue_priority: ProgramPriorityV1;
      water_saving_priority: ProgramPriorityV1;
      cost_priority: ProgramPriorityV1;
    };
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
