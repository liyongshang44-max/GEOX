// W3: independent TEST_ONLY seasonal reference; no field forecast or action authority.
// FAO-56 chapter 8 Eq. 90, Table 24 (seasonal maize Ky = 1.25).
const sourceUrl = 'https://www.fao.org/4/x0490e/x0490e0e.htm';
const ky = 1.25;
export type SeasonalMaizeWaterYieldInputV1 = Readonly<{
  area_ha: number;
  ym_t_per_ha: number;
  etm_mm: number;
  eta_mm: number;
}>;
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const decimal = (v: number): number => {
  if (!Number.isFinite(v) || Math.abs(v) > Number.MAX_SAFE_INTEGER / 1e6) throw Error('W3_REFERENCE_NUMERIC_RANGE');
  return Number(v.toFixed(6));
};
export function evaluateSeasonalMaizeWaterYieldReferenceV1(input: SeasonalMaizeWaterYieldInputV1) {
  if (!input || typeof input !== 'object' || Object.keys(input).length !== 4 ||
      !positive(input.area_ha) || !positive(input.ym_t_per_ha) || !positive(input.etm_mm) ||
      typeof input.eta_mm !== 'number' || !Number.isFinite(input.eta_mm) || input.eta_mm < 0 || input.eta_mm > input.etm_mm)
    throw Error('W3_REFERENCE_INPUT_INVALID');
  const etaFraction = input.eta_mm / input.etm_mm;
  const yieldFraction = 1 - ky * (1 - etaFraction);
  // Do not clamp an out-of-domain linear result into an apparently valid crop forecast.
  if (etaFraction < 0.2) throw Error('W3_REFERENCE_LINEAR_DOMAIN_EXCEEDED');
  const ya = input.ym_t_per_ha * Math.max(0, yieldFraction); // only guards floating-point roundoff at ETa/ETm = 0.2
  return {
    model: 'FAO56_EQ90_TABLE24_SEASONAL_MAIZE_REFERENCE_V1' as const,
    crop: 'CORN' as const, harvest_product: 'GRAIN' as const,
    input: { area_ha: input.area_ha, ym_t_per_ha: input.ym_t_per_ha, etm_mm: input.etm_mm, eta_mm: input.eta_mm },
    ky, source_url: sourceUrl, source_locator: 'Chapter 8, Equation 90 and Table 24',
    eta_over_etm: decimal(etaFraction), relative_yield: decimal(Math.max(0, yieldFraction)),
    ya_t_per_ha: decimal(ya), total_yield_t: decimal(ya * input.area_ha),
    test_only: true as const, input_basis: 'DECLARED_RESEARCH_SCENARIO' as const,
    moisture_basis: 'NOT_DECLARED' as const, field_calibration: 'NOT_ESTABLISHED' as const,
    field_forecast: false as const, production_eligible: false as const, action_authority: false as const,
    limitations: ['SEASONAL_WATER_DEFICIT_REFERENCE_ONLY', 'NO_LOCAL_CULTIVAR_OR_STAGE_CALIBRATION',
      'NO_SUPPLY_TO_ETA_CONVERSION', 'NO_72H_FORECAST_EXTRAPOLATION', 'NO_OTHER_STRESS_OR_YIELD_VALIDATION'] as const,
  };
}
// The approved research scenarios are supplied by the server, not entered by the ordinary manager.
export function buildW3MaizeWaterYieldReferencesV1() {
  return [480, 520, 540].map(eta_mm => evaluateSeasonalMaizeWaterYieldReferenceV1({ area_ha: 100, ym_t_per_ha: 12, etm_mm: 600, eta_mm }));
}
