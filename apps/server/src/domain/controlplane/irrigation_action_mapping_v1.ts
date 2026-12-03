export const IRRIGATION_RECOMMENDATION_ACTION = "irrigation.start";
export const IRRIGATION_CONTROL_PLANE_ACTION = "IRRIGATE";

function normalizeActionType(actionType: string): string {
  return String(actionType ?? "").trim().toLowerCase();
}

export function mapRecommendationActionToControlPlane(actionType: string): string | null {
  const normalized = normalizeActionType(actionType);
  if (normalized === IRRIGATION_RECOMMENDATION_ACTION) {
    return IRRIGATION_CONTROL_PLANE_ACTION;
  }
  return null;
}

export function toCustomerFacingActionLabel(actionType: string): string {
  const normalized = normalizeActionType(actionType);
  if (normalized === IRRIGATION_RECOMMENDATION_ACTION) return "灌溉";
  if (String(actionType ?? "").trim().toUpperCase() === IRRIGATION_CONTROL_PLANE_ACTION) return "灌溉";
  return "执行";
}

// Execution preparation only. This calculation does not register a device,
// confer dispatch authority, modify an approved task, or establish measurement.
// A caller must resolve and authorize binding/source evidence independently.
// This initial FOP implementation accepts only explicit isolated test inputs.
export type IrrigationExecutionPreparationV1 = {
  task: {
    act_task_id: string;
    operation_plan_id: string;
    approval_request_id: string;
    tenant_id: string;
    project_id: string;
    group_id: string;
    field_id: string;
    action_type: string;
    target: { kind: string; ref: string };
    parameters: { irrigation_mm: number };
    time_window: { start_ts: number; end_ts: number };
  };
  task_fact_id: string;
  configuration: {
    evidence_class: "TEST_ONLY";
    source_ref: string;
    depth_basis: "GROSS_APPLIED" | "EFFECTIVE_INFILTRATION";
    coverage: {
      kind: "ISOLATED_VIRTUAL_COVERAGE";
      tenant_id: string; project_id: string; group_id: string; field_id: string;
      coverage_ref: string; area_m2: number;
    };
    binding: {
      kind: "DECLARED_TEST_CONFIGURATION";
      tenant_id: string; project_id: string; group_id: string; field_id: string;
      binding_ref: string; device_id: string; valve_id: string;
      adapter_type: "irrigation_simulator"; flow_lpm: number;
    };
    application_efficiency: number | null;
    efficiency_source_ref: string | null;
  };
};

type PreparationRejectionV1 =
  | "INVALID_TASK"
  | "INVALID_TEST_CONFIGURATION"
  | "SCOPE_MISMATCH"
  | "INVALID_DEPTH_BASIS"
  | "EFFICIENCY_REQUIRED"
  | "INVALID_QUANTITY"
  | "APPROVED_WINDOW_EXPIRED"
  | "INSUFFICIENT_APPROVED_WINDOW";

const nonblankV1 = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0 && v === v.trim();
const positiveV1 = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;

export function prepareIrrigationExecutionTestOnlyV1(input: IrrigationExecutionPreparationV1, nowTs: number) {
  const reject = (reason: PreparationRejectionV1) => ({
    status: "REJECTED" as const, reason, production: false as const, action_authority: false as const,
    dispatch_authority: false as const, physical_execution: false as const,
  });
  const task = input?.task, cfg = input?.configuration;
  if (!task || !nonblankV1(input.task_fact_id) ||
      ![task.act_task_id, task.operation_plan_id, task.approval_request_id,
        task.tenant_id, task.project_id, task.group_id, task.field_id].every(nonblankV1) ||
      task.action_type !== "IRRIGATE" || task.target?.kind !== "field" ||
      task.target.ref !== task.field_id ||
      !Number.isSafeInteger(task.time_window?.start_ts) || !Number.isSafeInteger(task.time_window?.end_ts) ||
      task.time_window.end_ts <= task.time_window.start_ts || !Number.isSafeInteger(nowTs) || nowTs < 0) {
    return reject("INVALID_TASK");
  }
  if (!cfg || cfg.evidence_class !== "TEST_ONLY" || !nonblankV1(cfg.source_ref) ||
      cfg.coverage?.kind !== "ISOLATED_VIRTUAL_COVERAGE" ||
      cfg.binding?.kind !== "DECLARED_TEST_CONFIGURATION" ||
      cfg.binding.adapter_type !== "irrigation_simulator" ||
      ![cfg.coverage.coverage_ref, cfg.binding.binding_ref, cfg.binding.device_id, cfg.binding.valve_id].every(nonblankV1)) {
    return reject("INVALID_TEST_CONFIGURATION");
  }
  for (const k of ["tenant_id", "project_id", "group_id", "field_id"] as const) {
    if (cfg.coverage[k] !== task[k] || cfg.binding[k] !== task[k]) return reject("SCOPE_MISMATCH");
  }
  if (cfg.depth_basis !== "GROSS_APPLIED" && cfg.depth_basis !== "EFFECTIVE_INFILTRATION") {
    return reject("INVALID_DEPTH_BASIS");
  }
  const depthMm = task.parameters?.irrigation_mm, areaM2 = cfg.coverage.area_m2, flowLpm = cfg.binding.flow_lpm;
  if (!positiveV1(depthMm) || !positiveV1(areaM2) || !positiveV1(flowLpm)) return reject("INVALID_QUANTITY");
  const efficiency = cfg.application_efficiency;
  if (efficiency !== null && (!positiveV1(efficiency) || efficiency > 1 || !nonblankV1(cfg.efficiency_source_ref))) {
    return reject("INVALID_QUANTITY");
  }
  if (efficiency === null && cfg.efficiency_source_ref !== null) return reject("INVALID_TEST_CONFIGURATION");
  if (cfg.depth_basis === "EFFECTIVE_INFILTRATION" && efficiency === null) return reject("EFFICIENCY_REQUIRED");

  // 1 mm over 1 m² is 1 litre. The gross/effective basis is explicitly
  // supplied by the test scenario, never inferred from an approved depth.
  const depthVolumeL = depthMm * areaM2;
  const grossTargetL = cfg.depth_basis === "EFFECTIVE_INFILTRATION" ? depthVolumeL / efficiency! : depthVolumeL;
  const effectiveTargetL = efficiency === null ? null : grossTargetL * efficiency;
  const durationSec = grossTargetL / flowLpm * 60;
  if (!positiveV1(grossTargetL) || !positiveV1(durationSec) ||
      (effectiveTargetL !== null && !positiveV1(effectiveTargetL))) return reject("INVALID_QUANTITY");
  const availableStartTs = Math.max(nowTs, task.time_window.start_ts);
  const availableMs = task.time_window.end_ts - availableStartTs;
  if (availableMs <= 0) return reject("APPROVED_WINDOW_EXPIRED");
  if (Math.ceil(durationSec * 1000) > availableMs) return reject("INSUFFICIENT_APPROVED_WINDOW");

  return {
    status: "PREPARED_TEST_CONFIGURATION" as const,
    evidence_class: "TEST_ONLY" as const,
    source_task_fact_id: input.task_fact_id,
    act_task_id: task.act_task_id, operation_plan_id: task.operation_plan_id,
    approval_request_id: task.approval_request_id,
    scope: { tenant_id: task.tenant_id, project_id: task.project_id, group_id: task.group_id, field_id: task.field_id },
    approved_depth_mm: depthMm, depth_basis: cfg.depth_basis,
    depth_basis_source_ref: cfg.source_ref,
    virtual_coverage: { kind: cfg.coverage.kind, ref: cfg.coverage.coverage_ref, area_m2: areaM2 },
    gross_target_l: grossTargetL, effective_target_l: effectiveTargetL,
    application_efficiency: efficiency, efficiency_source_ref: cfg.efficiency_source_ref,
    declared_test_binding: { ref: cfg.binding.binding_ref, device_id: cfg.binding.device_id, valve_id: cfg.binding.valve_id,
      adapter_type: cfg.binding.adapter_type, flow_lpm: flowLpm, authority_verified: false as const },
    planned_duration_sec: durationSec,
    approved_window: { ...task.time_window }, earliest_possible_start_ts: availableStartTs,
    actual_metered_volume_l: null, actual_execution_duration_sec: null,
    production: false as const, physical_execution: false as const,
    action_authority: false as const, dispatch_authority: false as const,
  };
}

// Pure simulator model, not a dispatch or receipt writer. The native route
// must supply the exact persisted Task and independently resolved dispatch
// configuration; never accept configuration or calculated water from HTTP.
export function modelPreparedIrrigationSimulationTestOnlyV1(input: IrrigationExecutionPreparationV1, nowTs: number) {
  const prepared = prepareIrrigationExecutionTestOnlyV1(input, nowTs);
  if (prepared.status !== "PREPARED_TEST_CONFIGURATION") return prepared;
  if (nowTs < prepared.approved_window.start_ts) {
    return { status: "REJECTED" as const, reason: "APPROVED_WINDOW_NOT_STARTED" as const,
      production: false as const, action_authority: false as const, physical_execution: false as const };
  }
  // Model virtual elapsed time independently from wall-clock receipt time.
  const virtualEndTs = nowTs + Math.ceil(prepared.planned_duration_sec * 1000);
  const simulatedVolumeL = prepared.declared_test_binding.flow_lpm * (prepared.planned_duration_sec / 60);
  if (!Number.isSafeInteger(virtualEndTs) || virtualEndTs > prepared.approved_window.end_ts ||
      !positiveV1(simulatedVolumeL) ||
      Math.abs(simulatedVolumeL - prepared.gross_target_l) > Math.max(1e-9, prepared.gross_target_l * 1e-12)) {
    return { status: "REJECTED" as const, reason: "SIMULATION_QUANTITY_OR_WINDOW_MISMATCH" as const,
      production: false as const, action_authority: false as const, physical_execution: false as const };
  }
  return {
    status: "SIMULATED_MODEL_RESULT_TEST_ONLY" as const,
    evidence_class: "TEST_ONLY" as const,
    source_lane: "SIMULATED_DEV_ONLY" as const,
    is_simulated: true as const, formal_eligible: false as const,
    measurement_kind: "SIMULATED_CALCULATED_NOT_METERED" as const,
    source_task_fact_id: prepared.source_task_fact_id,
    act_task_id: prepared.act_task_id, operation_plan_id: prepared.operation_plan_id,
    approval_request_id: prepared.approval_request_id,
    scope: prepared.scope,
    approved_depth_mm: prepared.approved_depth_mm, depth_basis: prepared.depth_basis,
    depth_basis_source_ref: prepared.depth_basis_source_ref,
    virtual_coverage: prepared.virtual_coverage,
    declared_test_binding: prepared.declared_test_binding,
    application_efficiency: prepared.application_efficiency,
    efficiency_source_ref: prepared.efficiency_source_ref,
    gross_target_l: prepared.gross_target_l, effective_target_l: prepared.effective_target_l,
    simulated_calculated_volume_l: simulatedVolumeL,
    simulated_duration_sec: prepared.planned_duration_sec,
    virtual_execution_time: { start_ts: nowTs, end_ts: virtualEndTs },
    approved_window: prepared.approved_window,
    actual_metered_volume_l: null, actual_execution_duration_sec: null,
    physical_execution: false as const, production: false as const, action_authority: false as const,
  };
}
