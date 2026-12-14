// apps/server/src/domain/twin_runtime/pure_72h_forecast_math_v1.ts
// Purpose: execute the bounded MCFT-CAP-04 S3 deterministic 72-hour Forecast baseline from one posterior State, one pinned Runtime Config, and one already-selected Future Forcing window, then materialize the complete result into canonical Forecast authority.
// Boundary: pure fixed-point Domain math only; no Evidence selection, observation update, Scenario math, persistence, canonical append, migration, projection, route, scheduler, filesystem, network, environment, or wall clock.

import { semanticHashV1 } from "./canonical_identity_v1.js";
import { validateCustomerScalarRuntimeConfigV1,type CustomerScalarRuntimeConfigV1,compilePv03ScientificConfigV1,validatePv03SourceV1,validatePv03NumericTransformationV1,type Pv03ScientificConfigV1,type Pv03SourceV1 } from "./customer_scalar_runtime_config_v1.js";
import { readCustomerScalarStateV1,type CustomerScalarStateV1 } from "../soil_water/customer_scalar_assimilation_v1.js";
import {
  attachCap04CanonicalCompletedForecastAuthorityV1,
  type Cap04ForecastCanonicalAggregatesV1,
  type Cap04ForecastCanonicalUncertaintyBasisV1,
} from "./forecast_canonical_authority_v1.js";
import {
  CAP04_FORECAST_BASELINE_ASSUMPTION_V1,
  type Cap04ForecastPointV1,
  type Cap04ForecastRunPayloadV1,
} from "./forecast_scenario_contracts_v1.js";
import {
  CAP04_FORECAST_INTERVAL_METHOD_ID_V1,
  CAP04_FORECAST_METHOD_ID_V1,
  CAP04_FORECAST_METHOD_VERSION_V1,
  CAP04_UNCERTAINTY_PROPAGATION_METHOD_ID_V1,
  validateCap04RuntimeConfigPayloadV1,
  type Cap04RuntimeConfigPayloadV1,
} from "./forecast_scenario_runtime_config_v1.js";
import {
  validateCap04ForecastForcingWindowV1,
  type Cap04ForecastForcingWindowV1,
} from "./future_forcing_contracts_v1.js";
import {
  CAP04_FORECAST_INTERVAL_SEMANTICS_V1,
  CAP04_PURE_FORECAST_MATH_CONTRACT_ID_V1,
  computeCap04ForecastMathHashV1,
  computeCap04ForecastTrajectoryHashV1,
  validateCap04Pure72hForecastMathResultV1,
  type Cap04ForecastMathPointTraceV1,
  type Cap04Pure72hForecastMathResultV1,
} from "./forecast_math_contracts_v1.js";
import {
  WATER_AMOUNT_SCALE_V1,
  WATER_VARIANCE_SCALE_V1,
  clampFixedUnitsV1,
  divideFixedUnitsV1,
  formatFixedDecimalV1,
  multiplyFixedUnitsV1,
  normalizeFixedDecimalV1,
  parseFixedDecimalV1,
  requireNonNegativeFixedUnitsV1,
  rescaleFixedUnitsV1,
  squareScale6ToScale12V1,
  sqrtScale12ToScale6V1,
} from "../soil_water/fixed_point_water_decimal_v1.js";

export type Cap04Pure72hForecastMathInputV1 = {
  source_posterior: {
    ref: string;
    hash: string;
    logical_time: string;
    computation_basis: {
      storage_mean_mm_decimal: string;
      storage_variance_mm2_decimal: string;
    };
  };
  runtime_config: {
    ref: string;
    hash: string;
    payload: Cap04RuntimeConfigPayloadV1;
  };
  forcing_window: Cap04ForecastForcingWindowV1;
};

function requiredStringV1(value: unknown, code: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(code);
  return value;
}

function canonicalHourV1(value: unknown, code: string): string {
  const text = requiredStringV1(value, code);
  const parsed = Date.parse(text);
  if (!Number.isFinite(parsed) || new Date(parsed).toISOString() !== text || !text.endsWith(":00:00.000Z")) throw new Error(code);
  return text;
}

function decimal6V1(value: unknown, code: string): string {
  return normalizeFixedDecimalV1(typeof value === "number" ? String(value) : value, WATER_AMOUNT_SCALE_V1, code);
}

function nonNegativeAmountV1(value: unknown, code: string): bigint {
  return requireNonNegativeFixedUnitsV1(parseFixedDecimalV1(decimal6V1(value, code), WATER_AMOUNT_SCALE_V1, code), `${code}_NEGATIVE`);
}

function nonNegativeVarianceV1(value: unknown, code: string): bigint {
  return requireNonNegativeFixedUnitsV1(parseFixedDecimalV1(value, WATER_VARIANCE_SCALE_V1, code), `${code}_NEGATIVE`);
}

function relativeVarianceV1(amountUnits: bigint, relativeStddevUnits: bigint): bigint {
  const stddevUnits = multiplyFixedUnitsV1(
    amountUnits,
    WATER_AMOUNT_SCALE_V1,
    relativeStddevUnits,
    WATER_AMOUNT_SCALE_V1,
    WATER_AMOUNT_SCALE_V1,
  );
  return squareScale6ToScale12V1(stddevUnits);
}

function sortedUniqueV1(values: readonly string[]): string[] {
  return [...new Set(values)].sort();
}

// Shared numerical trajectory; the legacy wrapper retains all canonical validators and wire.
type CoreForcingPointV1 = { horizon_hour:number; interval_start:string; interval_end:string; target_time:string; precipitation_assumption_mm: number|string; et0_assumption_mm:number|string; crop_stage_code:string; kc:number|string };
function calculateCap04TrajectoryCoreV1(
  source: {storage_mean_mm_decimal:string;storage_variance_mm2_decimal:string},
  hydraulic: {wilting_point_storage_mm:unknown;field_capacity_storage_mm:unknown;saturation_storage_mm:unknown},
  dynamics: {runoff_fraction:unknown;drainage_coefficient_per_hour:unknown},
  uncertainty: {rainfall_relative_stddev:unknown;crop_et_relative_stddev:unknown;structural_process_stddev_mm_per_hour:unknown},
  forcingPoints: readonly CoreForcingPointV1[],
  assumedEffectiveIrrigation?: ReadonlyMap<number,bigint>,
) {
  let previousStorageUnits = nonNegativeAmountV1(source.storage_mean_mm_decimal, "CAP04_FORECAST_SOURCE_STORAGE_REQUIRED");
  let previousVarianceUnits = nonNegativeVarianceV1(source.storage_variance_mm2_decimal, "CAP04_FORECAST_SOURCE_VARIANCE_REQUIRED");

  const wiltingStorageUnits = nonNegativeAmountV1(hydraulic.wilting_point_storage_mm, "CAP04_FORECAST_WILTING_STORAGE_REQUIRED");
  const fieldCapacityUnits = nonNegativeAmountV1(hydraulic.field_capacity_storage_mm, "CAP04_FORECAST_FIELD_CAPACITY_REQUIRED");
  const saturationStorageUnits = nonNegativeAmountV1(hydraulic.saturation_storage_mm, "CAP04_FORECAST_SATURATION_STORAGE_REQUIRED");
  if (!(wiltingStorageUnits < fieldCapacityUnits && fieldCapacityUnits < saturationStorageUnits)) throw new Error("CAP04_FORECAST_HYDRAULIC_STORAGE_ORDER_INVALID");
  if (previousStorageUnits > saturationStorageUnits) throw new Error("CAP04_FORECAST_SOURCE_STORAGE_ABOVE_SATURATION");
  const runoffFractionUnits = nonNegativeAmountV1(dynamics.runoff_fraction, "CAP04_FORECAST_RUNOFF_FRACTION_REQUIRED");
  const drainageCoefficientUnits = nonNegativeAmountV1(dynamics.drainage_coefficient_per_hour, "CAP04_FORECAST_DRAINAGE_COEFFICIENT_REQUIRED");
  if (runoffFractionUnits > 1_000_000n || drainageCoefficientUnits > 1_000_000n) throw new Error("CAP04_FORECAST_FRACTION_OUT_OF_RANGE");
  const rainfallRelativeStddevUnits = nonNegativeAmountV1(uncertainty.rainfall_relative_stddev, "CAP04_FORECAST_RAINFALL_STDDEV_REQUIRED");
  const cropEtRelativeStddevUnits = nonNegativeAmountV1(uncertainty.crop_et_relative_stddev, "CAP04_FORECAST_CROP_ET_STDDEV_REQUIRED");
  const structuralStddevUnits = nonNegativeAmountV1(uncertainty.structural_process_stddev_mm_per_hour, "CAP04_FORECAST_STRUCTURAL_STDDEV_REQUIRED");
  if (structuralStddevUnits === 0n) throw new Error("CAP04_FORECAST_STRUCTURAL_STDDEV_ZERO_FORBIDDEN");
  const structuralVarianceUnits = squareScale6ToScale12V1(structuralStddevUnits);
  const z196Units = parseFixedDecimalV1("1.960000", WATER_AMOUNT_SCALE_V1);
  const availableDenominatorUnits = fieldCapacityUnits - wiltingStorageUnits;
  const formatAmount = (value: bigint): string => formatFixedDecimalV1(value, WATER_AMOUNT_SCALE_V1);
  const formatVariance = (value: bigint): string => formatFixedDecimalV1(value, WATER_VARIANCE_SCALE_V1);

  const points: Cap04ForecastPointV1[] = [];
  const pointTraces: Cap04ForecastMathPointTraceV1[] = [];
  let totalPrecipitationUnits = 0n;
  let totalIrrigationUnits = 0n;
  let totalCropEtUnits = 0n;
  let totalRunoffUnits = 0n;
  let totalDrainageUnits = 0n;
  let totalOverflowUnits = 0n;
  let minimumAwfUnits = 1_000_000n;

  for (const forcing of forcingPoints) {
    const grossPrecipitationUnits = nonNegativeAmountV1(forcing.precipitation_assumption_mm, "CAP04_FORECAST_PRECIPITATION_REQUIRED");
    const referenceEt0Units = nonNegativeAmountV1(forcing.et0_assumption_mm, "CAP04_FORECAST_ET0_REQUIRED");
    const kcUnits = nonNegativeAmountV1(forcing.kc, "CAP04_FORECAST_KC_REQUIRED");
    const surfaceRunoffUnits = multiplyFixedUnitsV1(grossPrecipitationUnits, 6, runoffFractionUnits, 6, 6);
    const effectivePrecipitationUnits = grossPrecipitationUnits - surfaceRunoffUnits;
    const requestedCropEtUnits = multiplyFixedUnitsV1(referenceEt0Units, 6, kcUnits, 6, 6);
    const irrigationUnits = assumedEffectiveIrrigation?.get(forcing.horizon_hour) ?? 0n;
    if(irrigationUnits<0n)throw Error("PV03_SCENARIO_NEGATIVE_IRRIGATION");
    const waterBeforeEtUnits = previousStorageUnits + effectivePrecipitationUnits + irrigationUnits;
    const actualCropEtUnits = requestedCropEtUnits < waterBeforeEtUnits ? requestedCropEtUnits : waterBeforeEtUnits;
    const unmetCropEtUnits = requestedCropEtUnits - actualCropEtUnits;
    const storageBeforeDrainageUnits = waterBeforeEtUnits - actualCropEtUnits;
    const excessAboveFieldCapacityUnits = storageBeforeDrainageUnits > fieldCapacityUnits ? storageBeforeDrainageUnits - fieldCapacityUnits : 0n;
    const drainageUnits = multiplyFixedUnitsV1(excessAboveFieldCapacityUnits, 6, drainageCoefficientUnits, 6, 6);
    const preBoundStorageUnits = storageBeforeDrainageUnits - drainageUnits;
    const lowerBoundApplied = preBoundStorageUnits < 0n;
    const upperBoundApplied = preBoundStorageUnits > saturationStorageUnits;
    const postBoundStorageUnits = clampFixedUnitsV1(preBoundStorageUnits, 0n, saturationStorageUnits);
    const overflowUnits = preBoundStorageUnits > saturationStorageUnits ? preBoundStorageUnits - saturationStorageUnits : 0n;
    const massBalanceLeft = previousStorageUnits + grossPrecipitationUnits + irrigationUnits;
    const massBalanceRight = postBoundStorageUnits + surfaceRunoffUnits + actualCropEtUnits + drainageUnits + overflowUnits;
    if (massBalanceLeft !== massBalanceRight) throw new Error(`CAP04_FORECAST_MASS_BALANCE_NOT_CLOSED:${formatAmount(massBalanceLeft - massBalanceRight)}`);

    const rainfallVarianceUnits = relativeVarianceV1(grossPrecipitationUnits, rainfallRelativeStddevUnits);
    const cropEtVarianceUnits = relativeVarianceV1(requestedCropEtUnits, cropEtRelativeStddevUnits);
    const nextVarianceUnits = previousVarianceUnits + rainfallVarianceUnits + cropEtVarianceUnits + structuralVarianceUnits;
    if (nextVarianceUnits <= previousVarianceUnits) throw new Error("CAP04_FORECAST_VARIANCE_MUST_INCREASE");
    const storageStddevUnits = sqrtScale12ToScale6V1(nextVarianceUnits);
    const intervalMarginUnits = multiplyFixedUnitsV1(storageStddevUnits, 6, z196Units, 6, 6);
    const rawIntervalLowerUnits = postBoundStorageUnits - intervalMarginUnits;
    const rawIntervalUpperUnits = postBoundStorageUnits + intervalMarginUnits;
    const emittedIntervalLowerUnits = clampFixedUnitsV1(rawIntervalLowerUnits, 0n, saturationStorageUnits);
    const emittedIntervalUpperUnits = clampFixedUnitsV1(rawIntervalUpperUnits, 0n, saturationStorageUnits);

    const rawAwfUnitsScale12 = divideFixedUnitsV1(postBoundStorageUnits - wiltingStorageUnits, 6, availableDenominatorUnits, 6, 12);
    const clampedAwfUnitsScale12 = clampFixedUnitsV1(rawAwfUnitsScale12, 0n, 1_000_000_000_000n);
    const publishedAwfUnits = rescaleFixedUnitsV1(clampedAwfUnitsScale12, 12, 6);
    const depletionUnits = fieldCapacityUnits > postBoundStorageUnits ? fieldCapacityUnits - postBoundStorageUnits : 0n;
    const publishedVarianceUnits = rescaleFixedUnitsV1(nextVarianceUnits, 12, 6);

    const point: Cap04ForecastPointV1 = {
      horizon_hour: forcing.horizon_hour,
      interval_start: forcing.interval_start,
      interval_end: forcing.interval_end,
      target_time: forcing.target_time,
      previous_storage_mm: formatAmount(previousStorageUnits),
      gross_precipitation_assumption_mm: formatAmount(grossPrecipitationUnits),
      surface_runoff_mm: formatAmount(surfaceRunoffUnits),
      effective_precipitation_mm: formatAmount(effectivePrecipitationUnits),
      assumed_irrigation_mm: formatAmount(irrigationUnits),
      reference_et0_mm: formatAmount(referenceEt0Units),
      crop_stage_code: forcing.crop_stage_code,
      kc: formatAmount(kcUnits),
      requested_crop_et_mm: formatAmount(requestedCropEtUnits),
      actual_crop_et_mm: formatAmount(actualCropEtUnits),
      unmet_crop_et_mm: formatAmount(unmetCropEtUnits),
      drainage_mm: formatAmount(drainageUnits),
      saturation_overflow_mm: formatAmount(overflowUnits),
      storage_mean_mm: formatAmount(postBoundStorageUnits),
      storage_variance_mm2: formatAmount(publishedVarianceUnits),
      storage_interval_unclipped_lower_mm: formatAmount(rawIntervalLowerUnits),
      storage_interval_unclipped_upper_mm: formatAmount(rawIntervalUpperUnits),
      storage_interval_emitted_lower_mm: formatAmount(emittedIntervalLowerUnits),
      storage_interval_emitted_upper_mm: formatAmount(emittedIntervalUpperUnits),
      available_water_fraction: formatAmount(publishedAwfUnits),
      depletion_from_field_capacity_mm: formatAmount(depletionUnits),
      mass_balance_error_mm: "0.000000",
      determinism_hash: "",
    };
    const traceWithoutHash: Omit<Cap04ForecastMathPointTraceV1, "point_semantic_hash"> = {
      horizon_hour: forcing.horizon_hour,
      previous_storage_variance_mm2_decimal: formatVariance(previousVarianceUnits),
      rainfall_variance_mm2_decimal: formatVariance(rainfallVarianceUnits),
      crop_et_variance_mm2_decimal: formatVariance(cropEtVarianceUnits),
      baseline_irrigation_variance_mm2_decimal: "0.000000000000",
      structural_variance_mm2_decimal: formatVariance(structuralVarianceUnits),
      storage_variance_mm2_decimal: formatVariance(nextVarianceUnits),
      storage_stddev_mm: formatAmount(storageStddevUnits),
      pre_bound_storage_mm: formatAmount(preBoundStorageUnits),
      post_bound_storage_mm: formatAmount(postBoundStorageUnits),
      lower_bound_applied: lowerBoundApplied,
      upper_bound_applied: upperBoundApplied,
      overflow_mm: formatAmount(overflowUnits),
      physical_bound_applied: lowerBoundApplied || upperBoundApplied,
      lower_interval_bound_applied: rawIntervalLowerUnits !== emittedIntervalLowerUnits,
      upper_interval_bound_applied: rawIntervalUpperUnits !== emittedIntervalUpperUnits,
      latent_variance_reduced_by_clipping: false,
      interval_semantics: CAP04_FORECAST_INTERVAL_SEMANTICS_V1,
    };
    const pointHashBasis = { ...point } as Partial<Cap04ForecastPointV1>;
    delete pointHashBasis.determinism_hash;
    point.determinism_hash = semanticHashV1({ point: pointHashBasis, computation_trace: traceWithoutHash });
    points.push(point);
    pointTraces.push({ ...traceWithoutHash, point_semantic_hash: point.determinism_hash });

    totalPrecipitationUnits += grossPrecipitationUnits;
    totalIrrigationUnits += irrigationUnits;
    totalCropEtUnits += actualCropEtUnits;
    totalRunoffUnits += surfaceRunoffUnits;
    totalDrainageUnits += drainageUnits;
    totalOverflowUnits += overflowUnits;
    if (publishedAwfUnits < minimumAwfUnits) minimumAwfUnits = publishedAwfUnits;
    previousStorageUnits = postBoundStorageUnits;
    previousVarianceUnits = nextVarianceUnits;
  }

  const trajectoryHash = computeCap04ForecastTrajectoryHashV1(points);
  const aggregates: Omit<Cap04ForecastCanonicalAggregatesV1,"total_irrigation_mm"> & {total_irrigation_mm:string} = {
    final_storage_mm: points[71].storage_mean_mm,
    minimum_available_water_fraction: formatAmount(minimumAwfUnits),
    total_precipitation_mm: formatAmount(totalPrecipitationUnits),
    total_crop_et_mm: formatAmount(totalCropEtUnits),
    total_irrigation_mm: formatAmount(totalIrrigationUnits),
    total_runoff_mm: formatAmount(totalRunoffUnits),
    total_drainage_mm: formatAmount(totalDrainageUnits),
    total_overflow_mm: formatAmount(totalOverflowUnits),
  };
  return {points,pointTraces,trajectoryHash,aggregates};
}

// Keep the historical zero-irrigation wire literal; research scenarios use the wider internal aggregate.
function baselineAggregatesV1(value: ReturnType<typeof calculateCap04TrajectoryCoreV1>["aggregates"]): Cap04ForecastCanonicalAggregatesV1 {
  if(value.total_irrigation_mm!=="0.000000")throw Error("CAP04_BASELINE_IRRIGATION_FORBIDDEN");
  return {...value,total_irrigation_mm:value.total_irrigation_mm};
}

export function executeCap04Pure72hForecastMathV1(
  input: Cap04Pure72hForecastMathInputV1,
): Cap04Pure72hForecastMathResultV1 {
  validateCap04RuntimeConfigPayloadV1(input.runtime_config.payload);
  validateCap04ForecastForcingWindowV1(input.forcing_window);
  const config = input.runtime_config.payload;
  const issuedAt = canonicalHourV1(input.source_posterior.logical_time, "CAP04_FORECAST_SOURCE_POSTERIOR_LOGICAL_TIME_INVALID");
  if (issuedAt !== input.forcing_window.logical_time) throw new Error("CAP04_FORECAST_POSTERIOR_FORCING_TIME_MISMATCH");
  if (config.effective_logical_time !== issuedAt) throw new Error("CAP04_FORECAST_CONFIG_EFFECTIVE_TIME_MISMATCH");
  const runtimeConfigRef = requiredStringV1(input.runtime_config.ref, "CAP04_FORECAST_RUNTIME_CONFIG_REF_REQUIRED");
  const runtimeConfigHash = requiredStringV1(input.runtime_config.hash, "CAP04_FORECAST_RUNTIME_CONFIG_HASH_REQUIRED");
  if (input.forcing_window.runtime_config_ref !== runtimeConfigRef || input.forcing_window.runtime_config_hash !== runtimeConfigHash) throw new Error("CAP04_FORECAST_FORCING_CONFIG_IDENTITY_MISMATCH");
  if (input.forcing_window.crop_stage_context_ref !== config.crop_stage_context.context_ref || input.forcing_window.crop_stage_context_hash !== config.crop_stage_context.context_hash) throw new Error("CAP04_FORECAST_CROP_STAGE_CONTEXT_MISMATCH");

  const sourcePosteriorRef = requiredStringV1(input.source_posterior.ref, "CAP04_FORECAST_SOURCE_POSTERIOR_REF_REQUIRED");
  const sourcePosteriorHash = requiredStringV1(input.source_posterior.hash, "CAP04_FORECAST_SOURCE_POSTERIOR_HASH_REQUIRED");
  const {points,pointTraces,trajectoryHash,aggregates:coreAggregates}=calculateCap04TrajectoryCoreV1(
    input.source_posterior.computation_basis,config.soil_hydraulic_snapshot,
    config.dynamics_parameters,config.process_uncertainty,input.forcing_window.points);
  const aggregates=baselineAggregatesV1(coreAggregates);
  const limitations = sortedUniqueV1([
    "CONTROLLED_SYNTHETIC",
    "NO_CALIBRATED_FORECAST_PROBABILITY",
    "NO_NEW_IRRIGATION_ASSUMPTION",
    "NO_OBSERVATION_UPDATE_APPLIED",
    "NORMALITY_NOT_FIELD_VALIDATED",
    "NOT_DECISION",
    "NOT_FIELD_CALIBRATED",
    "NOT_RECOMMENDATION",
    "WEATHER_ENSEMBLE_UNCERTAINTY_NOT_MODELED",
  ]);
  const uncertaintyBasis: Cap04ForecastCanonicalUncertaintyBasisV1 = {
    method_id: "ADDITIVE_STORAGE_VARIANCE_ZERO_COVARIANCE_V1",
    interval_method_id: "NORMAL_95_PERCENT_Z_1_96_V1",
    interval_semantics: CAP04_FORECAST_INTERVAL_SEMANTICS_V1,
    source_posterior_storage_variance_authority: "COMPUTATION_BASIS_STORAGE_VARIANCE_MM2_DECIMAL",
    physical_clipping_reduces_latent_variance: false,
  };
  const baseForecastPayload: Cap04ForecastRunPayloadV1 = {
    status: "COMPLETED",
    issued_at: issuedAt,
    source_posterior_ref: sourcePosteriorRef,
    source_posterior_hash: sourcePosteriorHash,
    runtime_config_ref: runtimeConfigRef,
    runtime_config_hash: runtimeConfigHash,
    baseline_assumption: CAP04_FORECAST_BASELINE_ASSUMPTION_V1,
    points,
    reason_codes: [],
    scenario_eligible: true,
    forcing_window_hash: input.forcing_window.forcing_window_hash,
    forcing_cycle_key: input.forcing_window.forcing_cycle_key,
    weather_snapshot_ref: input.forcing_window.weather_snapshot_ref,
    weather_snapshot_hash: input.forcing_window.weather_snapshot_hash,
    et0_snapshot_ref: input.forcing_window.et0_snapshot_ref,
    et0_snapshot_hash: input.forcing_window.et0_snapshot_hash,
    crop_stage_context_ref: input.forcing_window.crop_stage_context_ref,
    crop_stage_context_hash: input.forcing_window.crop_stage_context_hash,
    future_forcing_pair_policy_id: input.forcing_window.future_forcing_pair_policy_id,
    future_forcing_policy_id: input.forcing_window.future_forcing_policy_id,
    future_forcing_fallback_policy_id: input.forcing_window.future_forcing_fallback_policy_id,
    forecast_method_id: CAP04_FORECAST_METHOD_ID_V1,
    forecast_method_version: CAP04_FORECAST_METHOD_VERSION_V1,
    uncertainty_propagation_method_id: CAP04_UNCERTAINTY_PROPAGATION_METHOD_ID_V1,
    forecast_interval_method_id: CAP04_FORECAST_INTERVAL_METHOD_ID_V1,
    limitations,
  };
  const canonicalForecastPayload = attachCap04CanonicalCompletedForecastAuthorityV1({
    forecast_payload: baseForecastPayload,
    forcing_window: input.forcing_window,
    point_traces: pointTraces,
    trajectory_hash: trajectoryHash,
    aggregates,
    uncertainty_basis: uncertaintyBasis,
  });
  const resultWithoutHash: Omit<Cap04Pure72hForecastMathResultV1, "forecast_math_hash"> = {
    schema_version: "geox_mcft_cap_04_pure_72h_forecast_math_result_v1",
    contract_id: CAP04_PURE_FORECAST_MATH_CONTRACT_ID_V1,
    forecast_payload: canonicalForecastPayload,
    point_traces: pointTraces,
    trajectory_hash: trajectoryHash,
    aggregates,
    uncertainty_basis: uncertaintyBasis,
    limitations,
  };
  const result: Cap04Pure72hForecastMathResultV1 = {
    ...resultWithoutHash,
    forecast_math_hash: computeCap04ForecastMathHashV1(resultWithoutHash),
  };
  validateCap04Pure72hForecastMathResultV1(result);
  return result;
}


// Test-only successor. It uses the same 72-hour numerical trajectory, not the
// historical canonical Forecast authority or a new predictor.
export type CustomerForecastForcingPointV1 = {
  horizon_hour:number; interval_start:string; interval_end:string; target_time:string;
  precipitation_assumption_mm:string; et0_assumption_mm:string; crop_stage_code:string; kc:string;
  weather_source_ref:string; et0_source_ref:string; available_at:string; issued_at:string;
};
export function executeCustomerPure72hForecastV1(input:{
  customer_config:CustomerScalarRuntimeConfigV1; source:CustomerScalarStateV1;
  forcing:readonly CustomerForecastForcingPointV1[];
}) {
  const {config,math_config,config_hash}=validateCustomerScalarRuntimeConfigV1(input.customer_config);
  const source=readCustomerScalarStateV1(input.source,config_hash);
  const issuedAt=canonicalHourV1(source.logical_time,"CUSTOMER_FORECAST_SOURCE_HOUR_INVALID");
  if(issuedAt<config.effective_from||new Date(Date.parse(issuedAt)+72*3600000).toISOString()>config.effective_until)
    throw new Error("CUSTOMER_FORECAST_CONFIG_WINDOW_INVALID");
  if(input.forcing.length!==72)throw new Error("CUSTOMER_FORECAST_EXACT_72_POINTS_REQUIRED");
  const forcing=structuredClone(input.forcing);
  for(let i=0;i<forcing.length;i++){
    const f=forcing[i],start=new Date(Date.parse(issuedAt)+i*3600000).toISOString(),end=new Date(Date.parse(start)+3600000).toISOString();
    if(f.horizon_hour!==i+1||f.interval_start!==start||f.interval_end!==end||f.target_time!==end)
      throw new Error("CUSTOMER_FORECAST_FORCING_TIME_MISMATCH");
    for(const t of [f.issued_at,f.available_at]){
      if(!Number.isFinite(Date.parse(t))||new Date(t).toISOString()!==t||t>issuedAt)throw new Error("CUSTOMER_FORECAST_FUTURE_KNOWLEDGE");
    }
    if(f.issued_at>f.available_at)throw new Error("CUSTOMER_FORECAST_FORCING_TIME_MISMATCH");
    for(const r of [f.weather_source_ref,f.et0_source_ref])if(typeof r!=="string"||!r.startsWith("test:")||r.length<=5)throw new Error("CUSTOMER_FORECAST_TEST_SOURCE_REQUIRED");
    for(const value of [f.precipitation_assumption_mm,f.et0_assumption_mm])
      if(typeof value!=="string"||!/^(0|[1-9][0-9]*)\.[0-9]{6}$/.test(value))throw new Error("CUSTOMER_FORECAST_NONNEGATIVE_DECIMAL_REQUIRED");
    if(f.kc!==config.kc_decimal||f.crop_stage_code!==config.crop_stage_code)throw new Error("CUSTOMER_FORECAST_CROP_CONTEXT_MISMATCH");
  }
  const {points,pointTraces,trajectoryHash,aggregates:coreAggregates}=calculateCap04TrajectoryCoreV1(
    {storage_mean_mm_decimal:source.storage_mm,storage_variance_mm2_decimal:source.storage_variance_mm2},
    math_config,math_config,math_config,forcing);
  const aggregates=baselineAggregatesV1(coreAggregates);
  const result={schema_version:"mcft_customer_pure_72h_forecast_v1" as const,test_only:true as const,
    formal_eligible:false as const,is_simulated:true as const,scenario_eligible:false as const,
    scope:config.scope,config_hash,root_zone_depth_mm:math_config.root_zone_depth_mm,
    issued_at:issuedAt,source_state_ref:source.state_ref,source_state_kind:source.state_kind,
    forcing,forcing_hash:semanticHashV1(forcing),points,point_traces:pointTraces,trajectory_hash:trajectoryHash,aggregates,
    parameter_uncertainty:config.parameter_uncertainty,
    limitations:["CONTROLLED_SYNTHETIC","NO_FIELD_CALIBRATION","LEGACY_ET_STORAGE_LIMIT_ONLY","PARAMETER_UNCERTAINTY_NOT_PROPAGATED","NO_WEATHER_ENSEMBLE","NO_ACTION_AUTHORITY"]};
  return {...result,forecast_hash:semanticHashV1(result)};
}

// PV03 scenario research: same native trajectory, different assumed EFFECTIVE irrigation inputs.
// No executed-event fabrication, no canonical Forecast promotion, no recommendation threshold.
export type Pv03ResearchForcingPointV1 = CoreForcingPointV1 & {
  precipitation_assumption_mm:string;et0_assumption_mm:string;kc:string;
  weather_source:Pv03SourceV1;et0_source:Pv03SourceV1;issued_at:string;
};
export type Pv03IrrigationScenarioV1 = {
  scenario_id:string; events:readonly {application_time:string;effective_irrigation_mm:string;assumption_ref:string}[];
};
export function executePv03ResearchScenariosV1(input:{
  scientific_config:Pv03ScientificConfigV1;
  initial:{scope:Pv03ScientificConfigV1["scope"];logical_time:string;storage_mm:string;storage_variance_mm2:string;source:Pv03SourceV1};
  forcing:readonly Pv03ResearchForcingPointV1[];
  alternatives:readonly Pv03IrrigationScenarioV1[];
}){
  const {config,math_config,config_hash,status}=compilePv03ScientificConfigV1(input.scientific_config);
  if(status!=="RESEARCH_CALCULATION_CANDIDATE"||!math_config)throw Error("PV03_CONFIG_INCOMPLETE");
  const initial=structuredClone(input.initial),issued=config.logical_time;
  if(initial.logical_time!==issued||semanticHashV1(initial.scope)!==semanticHashV1(config.scope))throw Error("PV03_INITIAL_SCOPE_OR_TIME_MISMATCH");
  validatePv03SourceV1(initial.source,issued,issued,config.data_mode);
  validatePv03NumericTransformationV1(initial.source,initial.storage_mm,"mm",math_config.root_zone_depth_mm);
  if(initial.source.spatial_support.kind!=="ZONE"||initial.source.spatial_support.ref!==config.root_zone_support_ref||
    initial.source.vertical_support.kind!=="INTERVAL"||initial.source.vertical_support.top_mm!=="0.000000"||
    initial.source.vertical_support.bottom_mm!==math_config.root_zone_depth_mm)throw Error("PV03_INITIAL_ROOT_ZONE_SUPPORT_REQUIRED");
  if(!/^(0|[1-9][0-9]*)\.[0-9]{6}$/.test(initial.storage_mm)||!/^(0|[1-9][0-9]*)\.[0-9]{12}$/.test(initial.storage_variance_mm2)||
    parseFixedDecimalV1(initial.storage_variance_mm2,12)<=0n)throw Error("PV03_INITIAL_DECIMAL_INVALID");
  if(input.forcing.length!==72)throw Error("PV03_EXACT_72_FORCING_REQUIRED");
  const forcing=structuredClone(input.forcing);
  for(let i=0;i<forcing.length;i++){
    const p=forcing[i],start=new Date(Date.parse(issued)+i*3600000).toISOString(),end=new Date(Date.parse(start)+3600000).toISOString();
    if(p.horizon_hour!==i+1||p.interval_start!==start||p.interval_end!==end||p.target_time!==end)
      throw Error("PV03_FORCING_TIME_MISMATCH");
    if(canonicalHourV1(p.issued_at,"PV03_FORCING_ISSUE_INVALID")>issued||p.issued_at>p.weather_source.available_at||p.issued_at>p.et0_source.available_at)
      throw Error("PV03_FORCING_FUTURE_KNOWLEDGE");
    // Forcing is known at issue but has a future valid interval, unlike a static parameter.
    for(const s of [p.weather_source,p.et0_source]){
      validatePv03SourceV1({...s,effective_from:issued},issued,issued,config.data_mode);
      if(!Number.isFinite(Date.parse(s.effective_from))||new Date(s.effective_from).toISOString()!==s.effective_from||
         s.effective_from>start||s.effective_until<end||s.effective_until<=s.effective_from)throw Error("PV03_FORCING_VALID_INTERVAL_MISMATCH");
    }
    for(const value of [p.precipitation_assumption_mm,p.et0_assumption_mm])if(!/^(0|[1-9][0-9]*)\.[0-9]{6}$/.test(value))throw Error("PV03_FORCING_DECIMAL_INVALID");
    validatePv03NumericTransformationV1(p.weather_source,p.precipitation_assumption_mm,"mm");
    validatePv03NumericTransformationV1(p.et0_source,p.et0_assumption_mm,"mm");
    const kc=config.parameters.kc;
    if(kc.status!=="CANDIDATE"||p.kc!==kc.value||p.crop_stage_code!==config.crop_stage_code)throw Error("PV03_FORCING_CROP_MISMATCH");
  }
  const options=calculatePv03ScenarioOptionsV1(initial,math_config,forcing,issued,input.alternatives);
  const result={schema_version:"mcft_pv03_research_scenario_set_v1" as const,test_only:true as const,production_eligible:false as const,formal_eligible:false as const,
    action_authorized:false as const,config_hash,scientific_config:config,source_verification:"DECLARED_CANDIDATE_NOT_AUTHORITY_VERIFIED",
    initial,forcing,forcing_hash:semanticHashV1(forcing),options,limitations:["NOT_FIELD_CALIBRATED","PARAMETER_UNCERTAINTY_NOT_PROPAGATED",
      "MODEL_INTERVAL_CONDITIONAL_NOT_CALIBRATED","ASSUMED_EFFECTIVE_IRRIGATION_AT_INTERVAL_START","IRRIGATION_DELIVERY_UNCERTAINTY_NOT_MODELED",
      "LEGACY_ET_STORAGE_LIMIT_ONLY","NO_WEATHER_ENSEMBLE","NO_POINT_TO_ROOT_ZONE_EQUIVALENCE","NO_RECOMMENDATION_OR_ACTION_AUTHORITY"]};
  return {...result,scenario_set_hash:semanticHashV1(result)};
}

/** Same scenario trajectory core for research and exact persisted TEST_ONLY predictions. */
function calculatePv03ScenarioOptionsV1(
  initial:{storage_mm:string;storage_variance_mm2:string},
  math_config:ReturnType<typeof validateCustomerScalarRuntimeConfigV1>["math_config"],
  forcing:readonly CoreForcingPointV1[],issued:string,alternatives:readonly Pv03IrrigationScenarioV1[],
){
  if(!Array.isArray(alternatives)||alternatives.length<2||alternatives.length>12)throw Error("PV03_SCENARIO_COUNT_INVALID");
  const ids=new Set(["NO_IRRIGATION"]);
  const scenarios=[{scenario_id:"NO_IRRIGATION",events:[]},...structuredClone(alternatives)];
  const results=scenarios.map((scenario,index)=>{
    if(index&&(!/^[A-Za-z0-9_-]{1,80}$/.test(scenario.scenario_id)||ids.has(scenario.scenario_id)||!scenario.events.length||scenario.events.length>72))
      throw Error("PV03_SCENARIO_ID_OR_EVENTS_INVALID");
    ids.add(scenario.scenario_id);
    const map=new Map<number,bigint>();
    for(const e of scenario.events){
      const t=canonicalHourV1(e.application_time,"PV03_IRRIGATION_TIME_INVALID");
      const h=(Date.parse(t)-Date.parse(issued))/3600000+1;
      if(h<1||h>72||!Number.isInteger(h)||map.has(h))throw Error("PV03_IRRIGATION_HOUR_INVALID_OR_DUPLICATE");
      if(!/^(0|[1-9][0-9]*)\.[0-9]{6}$/.test(e.effective_irrigation_mm)||typeof e.assumption_ref!=="string"||!e.assumption_ref.trim())throw Error("PV03_IRRIGATION_AMOUNT_OR_REF_INVALID");
      const n=parseFixedDecimalV1(e.effective_irrigation_mm,6);if(n<=0n)throw Error("PV03_IRRIGATION_POSITIVE_REQUIRED");map.set(h,n);
    }
    const result=calculateCap04TrajectoryCoreV1({storage_mean_mm_decimal:initial.storage_mm,storage_variance_mm2_decimal:initial.storage_variance_mm2},
      math_config,math_config,math_config,forcing,map);
    return {scenario_id:scenario.scenario_id,events:scenario.events,epistemic_status:"ASSUMED" as const,execution_status:"NOT_EXECUTED" as const,
      ...result};
  });
  const baseline=results[0];
  const delta=(a:string,b:string)=>formatFixedDecimalV1(parseFixedDecimalV1(a,6)-parseFixedDecimalV1(b,6),6);
  const options=results.map(r=>({...r,delta_from_baseline:r.points.map((p,i)=>{
    const b=baseline.points[i];return {horizon_hour:p.horizon_hour,storage_mm:delta(p.storage_mean_mm,b.storage_mean_mm),
      depletion_mm:delta(p.depletion_from_field_capacity_mm,b.depletion_from_field_capacity_mm),available_water_fraction:delta(p.available_water_fraction,b.available_water_fraction),
      crop_et_mm:delta(p.actual_crop_et_mm,b.actual_crop_et_mm),drainage_mm:delta(p.drainage_mm,b.drainage_mm),runoff_mm:delta(p.surface_runoff_mm,b.surface_runoff_mm),
      overflow_mm:delta(p.saturation_overflow_mm,b.saturation_overflow_mm)};
  })}));
  return options;
}
export function executePv03PersistedPredictionScenariosV1(input:{
  customer_config:CustomerScalarRuntimeConfigV1;
  state:CustomerScalarStateV1;
  original_forecast:ReturnType<typeof executeCustomerPure72hForecastV1>;
  alternatives:readonly Pv03IrrigationScenarioV1[];
}){
  const {config,config_hash,math_config}=validateCustomerScalarRuntimeConfigV1(input.customer_config);
  const source=readCustomerScalarStateV1(input.state,config_hash);
  const original=input.original_forecast;
  if(original.config_hash!==config_hash||semanticHashV1(input.state.scope)!==semanticHashV1(config.scope))
    throw Error("PV03_PERSISTED_CONFIG_MISMATCH");
  // Use the stored forecast's forcing, not an alternate caller-supplied input.
  const baseline=executeCustomerPure72hForecastV1({customer_config:config,source:input.state,forcing:original.forcing});
  if(semanticHashV1(baseline)!==semanticHashV1(original))throw Error("PV03_PERSISTED_BASELINE_MISMATCH");
  const options=calculatePv03ScenarioOptionsV1(source,math_config,baseline.forcing,baseline.issued_at,input.alternatives);
  if(semanticHashV1(options[0].points)!==semanticHashV1(baseline.points)||
     semanticHashV1(options[0].pointTraces)!==semanticHashV1(baseline.point_traces)||
     options[0].trajectoryHash!==baseline.trajectory_hash)throw Error("PV03_SCENARIO_BASELINE_MISMATCH");
  return {schema_version:"mcft_pv03_persisted_prediction_scenarios_v1" as const,
    test_only:true as const,formal_eligible:false as const,production_eligible:false as const,action_authorized:false as const,
    source_mode:"EXACT_PERSISTED_CONTROLLED_TEST_CONFIG" as const,scope:config.scope,config_hash,
    source_state_ref:source.state_ref,original_forecast_hash:baseline.forecast_hash,issued_at:baseline.issued_at,
    forcing:baseline.forcing,forcing_hash:baseline.forcing_hash,baseline_trajectory_hash:baseline.trajectory_hash,
    options,limitations:baseline.limitations};
}

// Existing model output, not a new water-balance model or a recommendation.
// Controlled native inputs cannot establish actual field water demand, planting
// suitability, physiological stress, current crop stage or real weather.
function summarizeProductionTrajectoryV1(points:readonly Cap04ForecastPointV1[]){
 if(points.length!==72||points.some((p,i)=>p.horizon_hour!==i+1||p.mass_balance_error_mm!=="0.000000"))throw Error("MCFT_PRODUCTION_REFERENCE_TRAJECTORY_INVALID");
 const amount=(x:string)=>parseFixedDecimalV1(x,6),format=(x:bigint)=>formatFixedDecimalV1(x,6);
 const sum=(key:"gross_precipitation_assumption_mm"|"effective_precipitation_mm"|"reference_et0_mm"|"requested_crop_et_mm"|"actual_crop_et_mm"|"unmet_crop_et_mm"|"drainage_mm"|"saturation_overflow_mm"|"assumed_irrigation_mm")=>format(points.reduce((n,p)=>n+amount(p[key]),0n));
 const peak=points.reduce((a,b)=>amount(b.depletion_from_field_capacity_mm)>amount(a.depletion_from_field_capacity_mm)?b:a);
 const last=points[71];
 return {horizon_hours:72,window_start:points[0].interval_start,window_end:last.interval_end,
  gross_rain_assumption_mm:sum("gross_precipitation_assumption_mm"),effective_rain_model_mm:sum("effective_precipitation_mm"),
  et0_assumption_mm:sum("reference_et0_mm"),requested_crop_et_model_mm:sum("requested_crop_et_mm"),
  actual_crop_et_model_mm:sum("actual_crop_et_mm"),unmet_crop_et_model_mm:sum("unmet_crop_et_mm"),
  drainage_model_mm:sum("drainage_mm"),overflow_model_mm:sum("saturation_overflow_mm"),effective_irrigation_assumed_mm:sum("assumed_irrigation_mm"),
  terminal_storage_mm:last.storage_mean_mm,storage_change_mm:format(amount(last.storage_mean_mm)-amount(points[0].previous_storage_mm)),
  terminal_depletion_from_field_capacity_mm:last.depletion_from_field_capacity_mm,peak_depletion_from_field_capacity_mm:peak.depletion_from_field_capacity_mm,
  peak_depletion_at:peak.target_time,first_unmet_model_et_at:points.find(p=>amount(p.unmet_crop_et_mm)>0n)?.target_time??null,
  minimum_available_water_fraction:format(points.reduce((v,p)=>amount(p.available_water_fraction)<v?amount(p.available_water_fraction):v,1000000n))};
}
export function projectCustomerNativeProductionReferenceV1(input:{
 customer_config:CustomerScalarRuntimeConfigV1;
 state:CustomerScalarStateV1;
 original_forecast:ReturnType<typeof executeCustomerPure72hForecastV1>;
}){
 const {config,config_hash,math_config}=validateCustomerScalarRuntimeConfigV1(input.customer_config);
 const source=readCustomerScalarStateV1(input.state,config_hash);
 const original=input.original_forecast;
 const baseline=executeCustomerPure72hForecastV1({customer_config:config,source:input.state,forcing:original.forcing});
 if(semanticHashV1(baseline)!==semanticHashV1(original))throw Error("MCFT_PRODUCTION_REFERENCE_BASELINE_MISMATCH");
 const initial=parseFixedDecimalV1(source.storage_mm,6),capacity=parseFixedDecimalV1(math_config.field_capacity_storage_mm,6);
 const depletion=formatFixedDecimalV1(capacity>initial?capacity-initial:0n,6);
 const reference={
  schema_version:"mcft_native_production_reference_v1" as const,
  status:"SIMULATED_ZONE_CALCULATION_ONLY" as const,test_only:true as const,is_simulated:true as const,formal_eligible:false as const,production_eligible:false as const,action_authorized:false as const,
  scope:config.scope,source_state_ref:source.state_ref,forecast_hash:baseline.forecast_hash,forcing_hash:baseline.forcing_hash,config_hash,
  issued_at:baseline.issued_at,validity_for_current_field:"NOT_ESTABLISHED",scientific_qualification:"NOT_ESTABLISHED",
  spatial_support:{kind:config.support.kind,reference:config.support.support_ref,root_depth_mm:math_config.root_zone_depth_mm,boundary_version:null,whole_field_representative:false},
  crop_stage:{code:config.crop_stage_code,source_ref:config.crop_context_ref,epistemic_status:"ASSUMED_TEST_CONTEXT"},
  current_water:{storage_mm:source.storage_mm,field_capacity_storage_mm:math_config.field_capacity_storage_mm,depletion_mm:depletion,epistemic_status:"SIMULATED"},
  modeled_no_irrigation:summarizeProductionTrajectoryV1(baseline.points),
  source_refs:{hydraulic:config.hydraulic,dynamics:config.dynamics_source_ref,weather:[...new Set(baseline.forcing.map(p=>p.weather_source_ref))],et0:[...new Set(baseline.forcing.map(p=>p.et0_source_ref))]},
  actual_field:{sowing_depth_temperature:null,seedbed_moisture:null,trafficability:null,crop_stage:null,root_zone_depletion_mm:null,water_stress:null,forecast_rain_mm:null,net_irrigation_requirement_mm:null,gross_irrigation_requirement_mm:null,irrigation_window:null},
  missing_for_actual:["SOWING_DEPTH_SOIL_TEMPERATURE_AND_MOISTURE","SEEDBED_WORKABILITY_AND_TRAFFICABILITY_EVIDENCE","CURRENT_FIELD_WEATHER_AND_LOW_TEMPERATURE_RISK","CURRENT_CROP_STAGE_AND_ROOT_SUPPORT","FIELD_CALIBRATED_HYDRAULICS_AND_LAYER_MOISTURE","APPLICABLE_ET0_KC_EFFECTIVE_RAIN_AND_STRESS_CRITERIA","IRRIGATION_TARGET_AND_VERIFIED_APPLICATION_EFFICIENCY"],
  limitations:baseline.limitations};
 return {...reference,calculation_hash:semanticHashV1(reference)};
}
// Summaries of the existing explicitly requested scenario options. A delayed
// option is compared only to a single-event option with the exact same dose.
// Unmet ET means the existing model's storage constraint, not crop stress.
export function projectCustomerNativeScenarioComparisonV1(scenario:ReturnType<typeof executePv03PersistedPredictionScenariosV1>){
 const options=scenario.options.map(o=>({scenario_id:o.scenario_id,events:o.events,modeled:summarizeProductionTrajectoryV1(o.points)}));
 const delay_comparisons:{earlier_scenario_id:string;later_scenario_id:string;earlier_at:string;later_at:string;same_assumed_effective_irrigation_mm:string;delay_hours:number;terminal_depletion_delta_mm:string;peak_depletion_delta_mm:string;unmet_model_et_delta_mm:string}[]=[];
 const delta=(a:string,b:string)=>formatFixedDecimalV1(parseFixedDecimalV1(a,6)-parseFixedDecimalV1(b,6),6);
 for(const earlier of options)for(const later of options){
  if(earlier.events.length!==1||later.events.length!==1)continue;
  const a=earlier.events[0],b=later.events[0];
  if(a.effective_irrigation_mm!==b.effective_irrigation_mm||a.application_time>=b.application_time)continue;
  delay_comparisons.push({earlier_scenario_id:earlier.scenario_id,later_scenario_id:later.scenario_id,earlier_at:a.application_time,later_at:b.application_time,
   same_assumed_effective_irrigation_mm:a.effective_irrigation_mm,delay_hours:(Date.parse(b.application_time)-Date.parse(a.application_time))/3600000,
   terminal_depletion_delta_mm:delta(later.modeled.terminal_depletion_from_field_capacity_mm,earlier.modeled.terminal_depletion_from_field_capacity_mm),
   peak_depletion_delta_mm:delta(later.modeled.peak_depletion_from_field_capacity_mm,earlier.modeled.peak_depletion_from_field_capacity_mm),
   unmet_model_et_delta_mm:delta(later.modeled.unmet_crop_et_model_mm,earlier.modeled.unmet_crop_et_model_mm)});
 }
 const result={schema_version:"mcft_native_production_scenario_comparison_v1" as const,scope:scenario.scope,source_state_ref:scenario.source_state_ref,forecast_hash:scenario.original_forecast_hash,config_hash:scenario.config_hash,
  issued_at:scenario.issued_at,options,delay_comparisons,status:"SIMULATED_COMPARISON_NOT_IRRIGATION_RECOMMENDATION" as const,
  test_only:true as const,production_eligible:false as const,formal_eligible:false as const,action_authorized:false as const,
  actual_net_irrigation_mm:null,actual_gross_irrigation_mm:null,actual_recommended_window:null,
  reevaluate_on:["NEW_STATE_OR_FORECAST_REFERENCE","CHANGED_FORCING_OR_CROP_CONTEXT","CHANGED_HYDRAULICS_OR_ROOT_SUPPORT","VERIFIED_IRRIGATION_FEEDBACK_OR_EFFICIENCY_CHANGE"]};
 return {...result,calculation_hash:semanticHashV1(result)};
}
