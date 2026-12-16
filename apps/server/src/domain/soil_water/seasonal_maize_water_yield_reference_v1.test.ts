import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { buildW3MaizeWaterYieldReferencesV1, evaluateSeasonalMaizeWaterYieldReferenceV1 } from './seasonal_maize_water_yield_reference_v1.js';
const base = { area_ha: 100, ym_t_per_ha: 12, etm_mm: 600, eta_mm: 480 };
const run = (overrides: Partial<typeof base> = {}) => evaluateSeasonalMaizeWaterYieldReferenceV1({ ...base, ...overrides });
test('W3 exact three approved references and machine-readable receipt', () => {
  const rows = buildW3MaizeWaterYieldReferencesV1();
  assert.deepEqual(rows.map(x => [x.input.eta_mm, x.ya_t_per_ha, x.total_yield_t]), [[480, 9, 900], [520, 10, 1000], [540, 10.5, 1050]]);
  assert.deepEqual(rows.map(x => x.ky), [1.25, 1.25, 1.25]);
  console.log('W3_FAO56_REFERENCE_RECEIPT=' + JSON.stringify(rows));
});
test('maximum ET matches declared maximum yield', () => {
  const r = run({ eta_mm: 600 }); assert.equal(r.ya_t_per_ha, 12); assert.equal(r.total_yield_t, 1200);
});
test('area changes total only', () => {
  const r = run({ area_ha: 3.5 }); assert.equal(r.ya_t_per_ha, 9); assert.equal(r.total_yield_t, 31.5);
});
test('linear nonnegative domain edge and lower deficit rejection', () => {
  assert.equal(run({ eta_mm: 120 }).ya_t_per_ha, 0);
  for (const eta_mm of [0, 119.999, 1]) assert.throws(() => run({ eta_mm }), /LINEAR_DOMAIN_EXCEEDED/);
});
test('invalid or excess ET rejected, not clipped', () => {
  for (const eta_mm of [-1, 601, NaN, Infinity]) assert.throws(() => run({ eta_mm }), /INPUT_INVALID/);
});
test('invalid area, potential yield and maximum ET rejected', () => {
  for (const key of ['area_ha', 'ym_t_per_ha', 'etm_mm'] as const)
    for (const value of [0, -1, NaN, Infinity]) assert.throws(() => run({ [key]: value }), /INPUT_INVALID/);
});
test('numeric overflow is rejected', () => {
  assert.throws(() => run({ area_ha: Number.MAX_VALUE }), /NUMERIC_RANGE/);
});
test('supply or caller Ky cannot masquerade as ETa or maize coefficient', () => {
  assert.throws(() => evaluateSeasonalMaizeWaterYieldReferenceV1({ ...base, supply_m3_per_day: 2000 } as typeof base), /INPUT_INVALID/);
  assert.throws(() => evaluateSeasonalMaizeWaterYieldReferenceV1({ ...base, ky: 0.8 } as typeof base), /INPUT_INVALID/);
  assert.throws(() => evaluateSeasonalMaizeWaterYieldReferenceV1({ ...base, eta_mm: '480' } as unknown as typeof base), /INPUT_INVALID/);
});
test('outputs remain isolated, declared and non-authoritative', () => {
  const r = run(); assert.equal(r.test_only, true); assert.equal(r.input_basis, 'DECLARED_RESEARCH_SCENARIO');
  assert.equal(r.field_forecast, false); assert.equal(r.action_authority, false); assert.equal(r.production_eligible, false);
  assert.equal(r.field_calibration, 'NOT_ESTABLISHED'); assert.equal(r.moisture_basis, 'NOT_DECLARED');
  assert.ok(r.limitations.includes('NO_SUPPLY_TO_ETA_CONVERSION')); assert.ok(r.limitations.includes('NO_72H_FORECAST_EXTRAPOLATION'));
  assert.deepEqual(run(), r);
});
