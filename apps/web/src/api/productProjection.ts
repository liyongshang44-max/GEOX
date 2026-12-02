import { apiRequestWithPolicy } from "./client";

export type ProductCollectionStatusV1 = "AVAILABLE" | "LIMITED" | "UNAVAILABLE";
export type ProductCollectionV1<T> = {
  status: ProductCollectionStatusV1;
  items: readonly T[];
  reason_codes: readonly string[];
};

export type ProductApiSingleResponseV1<T> = {
  schema_version: "geox.product-api.response.v1";
  request_id: string;
  generated_at: string;
  derivation_version: string;
  projection: T;
};

export type ProductFieldIdentityV1 = {
  display_name: string | null;
  display_name_status: "AVAILABLE" | "UNAVAILABLE";
  farm_display_name: string | null;
  crop_display_name: string | null;
  crop_stage_display: string | null;
  season_display: string | null;
  area: number | null;
  area_unit: "ha" | null;
};

export type ProductRootZoneWaterV1 = {
  available_water_fraction: number;
  depletion_from_field_capacity_mm: number;
  root_zone_water_storage_mm: {
    mean: number;
    stddev: number;
    interval_low: number;
    interval_high: number;
  };
  water_stress_state: { status: "NOT_ESTABLISHED"; reason_code: string };
  confidence: { status: "NOT_ESTABLISHED"; reason_code: string };
};

export type ProductFieldCurrentConditionV1 = {
  status: ProductCollectionStatusV1;
  condition_kind: "ROOT_ZONE_WATER_STATE";
  effective_at: string | null;
  support_state: "SUPPORTED" | "LIMITED" | "UNAVAILABLE";
  source_ref_key: string | null;
  root_zone_water: ProductRootZoneWaterV1 | null;
  reason_codes: readonly string[];
};

export type ProductFieldSummaryV1 = {
  envelope: { projection_type: "FIELD_SUMMARY"; generated_at: string };
  field_ref: string;
  identity: ProductFieldIdentityV1;
  current_condition: ProductFieldCurrentConditionV1;
  reporting_state: {
    state: "CURRENT" | "LIMITED" | "UNAVAILABLE";
    reason_codes: readonly string[];
    last_qualified_at: string | null;
  };
  attention: {
    status: ProductCollectionStatusV1;
    has_attention: boolean | null;
    attention_item_refs: readonly string[];
    reason_codes: readonly string[];
  };
  recent_operation: {
    operation_ref: string;
    display_title: string;
    lifecycle_state: string;
    event_at: string | null;
  } | null;
  geometry_availability: "AVAILABLE" | "PARTIAL" | "UNAVAILABLE";
  capability_refs: readonly string[];
  limitation_reason_codes: readonly string[];
};

export type CustomerOverviewProjectionV1 = {
  envelope: { projection_type: "CUSTOMER_OVERVIEW"; generated_at: string };
  reporting_summary: {
    total_fields: number;
    current_fields: number;
    limited_fields: number;
    unavailable_fields: number;
  };
  attention_items: ProductCollectionV1<{
    attention_id: string;
    display_title: string;
    display_summary: string | null;
    triage_bucket: "NEEDS_REVIEW" | "WAITING" | "INFORMATION_LIMITED";
    blocking_state: string | null;
    event_at: string | null;
    navigation_target: string;
    source_ref_keys: readonly string[];
  }>;
  field_previews: readonly ProductFieldSummaryV1[];
  recent_operations: ProductCollectionV1<{
    operation_ref: string;
    display_title: string;
    field_display_name: string | null;
    lifecycle_state: string;
    event_at: string | null;
  }>;
  latest_reports: ProductCollectionV1<{
    report_ref: string;
    display_title: string;
    availability: "AVAILABLE" | "LIMITED" | "NOT_YET_AVAILABLE";
  }>;
  limitation_reason_codes: readonly string[];
};

export type FieldWorkspaceProjectionV1 = {
  envelope: { projection_type: "FIELD_WORKSPACE"; generated_at: string };
  field_ref: string;
  identity: ProductFieldIdentityV1;
  current_condition: ProductFieldCurrentConditionV1;
  reporting_state: {
    state: "CURRENT" | "LIMITED" | "UNAVAILABLE";
    reason_codes: readonly string[];
    last_qualified_at: string | null;
  };
  recent_changes: ProductCollectionV1<{
    change_ref: string;
    display_title: string;
    display_summary: string | null;
    event_at: string | null;
    source_ref_keys: readonly string[];
  }>;
  open_action_cases: ProductCollectionV1<{
    action_case_projection_id: string;
    display_title: string;
    display_phase: string;
    composition_status: "EXACT_REF_LINKED" | "PARTIAL_REF_LINKED" | "UNRESOLVED";
    source_ref_keys: readonly string[];
  }>;
  recent_operations: ProductCollectionV1<{
    operation_ref: string;
    display_title: string;
    lifecycle_state: string;
    event_at: string | null;
    evidence_state: string | null;
  }>;
  evidence_summary: {
    field_condition: {
      status: ProductCollectionStatusV1;
      artifact_count: number | null;
      reason_codes: readonly string[];
    };
    execution_evidence: {
      status: ProductCollectionStatusV1;
      artifact_count: number | null;
      reason_codes: readonly string[];
    };
  };
  observed_outcomes: ProductCollectionV1<{
    outcome_ref: string;
    display_summary: string;
    observed_at: string | null;
    attribution_state: "ESTABLISHED" | "NOT_ESTABLISHED" | "UNAVAILABLE";
  }>;
  capability_availability: ProductCollectionV1<{
    capability_id: string;
    customer_state: "AVAILABLE" | "LIMITED" | "PREVIEW" | "NOT_YET_AVAILABLE";
  }>;
  history_summary: {
    status: ProductCollectionStatusV1;
    latest_event_at: string | null;
    reason_codes: readonly string[];
  };
  limitation_reason_codes: readonly string[];
  provenance_summary: {
    source_authority_count: number;
    source_non_authority_count: number;
  };
};

export class ProductProjectionReadErrorV1 extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string) {
    super("Product Projection read unavailable");
    this.name = "ProductProjectionReadErrorV1";
    this.status = status;
    this.code = code;
  }
}

function errorCode(bodyText: string): string {
  try {
    const parsed = JSON.parse(bodyText) as { error?: unknown; code?: unknown };
    return String(parsed.error ?? parsed.code ?? "PRODUCT_READ_UNAVAILABLE");
  } catch {
    return "PRODUCT_READ_UNAVAILABLE";
  }
}

async function readSingleProjectionV1<T>(
  path: string,
  expectedProjectionType: "CUSTOMER_OVERVIEW" | "FIELD_WORKSPACE",
): Promise<ProductApiSingleResponseV1<T>> {
  const result = await apiRequestWithPolicy<ProductApiSingleResponseV1<T>>(
    path,
    { method: "GET", cache: "no-store" },
    { allowedStatuses: [404, 409, 503], dedupe: true, timeoutMs: 15000 },
  );

  if (!result.ok) {
    throw new ProductProjectionReadErrorV1(result.status, errorCode(result.bodyText));
  }

  const projection = result.data?.projection as { envelope?: { projection_type?: string } } | undefined;
  if (
    result.data?.schema_version !== "geox.product-api.response.v1" ||
    projection?.envelope?.projection_type !== expectedProjectionType
  ) {
    throw new ProductProjectionReadErrorV1(502, "PRODUCT_RESPONSE_CONTRACT_MISMATCH");
  }

  return result.data;
}

export function readCustomerOverviewV1(): Promise<ProductApiSingleResponseV1<CustomerOverviewProjectionV1>> {
  return readSingleProjectionV1<CustomerOverviewProjectionV1>(
    "/api/product/v1/overview",
    "CUSTOMER_OVERVIEW",
  );
}

export function readCustomerFieldWorkspaceV1(
  fieldRef: string,
): Promise<ProductApiSingleResponseV1<FieldWorkspaceProjectionV1>> {
  if (!/^[A-Za-z0-9_.:-]{1,128}$/.test(fieldRef)) {
    return Promise.reject(new ProductProjectionReadErrorV1(404, "PRODUCT_FIELD_NOT_FOUND"));
  }
  return readSingleProjectionV1<FieldWorkspaceProjectionV1>(
    "/api/product/v1/fields/" + encodeURIComponent(fieldRef),
    "FIELD_WORKSPACE",
  );
}
