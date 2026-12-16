import { createHash } from 'node:crypto';

// One independently audited derivative. This byte reader is not a runtime source
// selector: it does not fetch, accept coordinates, create authority or mint Basis pins.
const archiveUrl = 'https://geodata.cbs.nl/files/Gebiedsindelingen/cbsgebiedsindelingen2016_heden.zip';
const sourceUpdatedAt = '2026-07-29T15:17:28.108Z';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const metadata = Object.freeze({
  source_id: 'CBS-AGRICULTURAL-REGIONS-ARCHIVE-2026-RFC7946',
  source_edition: '2026',
  source_url: archiveUrl,
  source_archive_member: 'cbsgebiedsindelingen2026.gpkg',
  source_member_sha256: '158a414afb04a58fc796243b2399b0a52e94292ef11c1f99ad09ec10dfc21ce7',
  source_license: 'CC BY 4.0',
  source_license_url: 'https://data.overheid.nl/dataset/83494-cbs-gebiedsindelingen',
  attribution: 'Statistics Netherlands (CBS), CBS Gebiedsindelingen 2026, CC BY 4.0; transformed EPSG:28992 to CRS84',
  source_layer: 'landbouwgebied_gegeneraliseerd',
  source_updated_at: sourceUpdatedAt,
  original_crs: 'EPSG:28992',
  derivative_crs: 'OGC:CRS84',
  derivative_sha256: '03171dd4ad5718360516355076806d7ff72bedf6f7fa32b71556f9f1b55ca6e2',
  derivative_byte_length: 665011,
  feature_count: 65,
  coverage_semantics: 'OBSERVED_PUBLISHED_CODE_SET_NOT_UNIVERSAL_COVERAGE',
  geometry_semantics: 'GENERALIZED_STATISTICAL_REGION_NOT_PARCEL_BOUNDARY',
  scientific_qualification: 'NOT_ESTABLISHED',
  action_authority: false,
});
const expectedCodes = Object.freeze(["LB2002","LB2003","LB2004","LB2005","LB2006","LB2101","LB2102","LB2103","LB2104","LB2201","LB2202","LB2203","LB2204","LB2205","LB2301","LB2302","LB2303","LB2304","LB2401","LB2402","LB2501","LB2502","LB2503","LB2504","LB2505","LB2506","LB2507","LB2508","LB2601","LB2602","LB2603","LB2604","LB2605","LB2701","LB2702","LB2703","LB2704","LB2705","LB2706","LB2707","LB2708","LB2801","LB2802","LB2803","LB2804","LB2805","LB2806","LB2807","LB2808","LB2809","LB2901","LB2902","LB2903","LB3001","LB3002","LB3003","LB3004","LB3005","LB3006","LB3007","LB3008","LB3009","LB3010","LB3101","LB3102"]);
export const isPinnedCbsArchiveRegionCodeV1 = code => expectedCodes.includes(code);
const codesDigest = sha(JSON.stringify(expectedCodes));
const freeze = x => {
  if (x && typeof x === 'object') {
    for (const value of Object.values(x)) freeze(value);
    Object.freeze(x);
  }
  return x;
};
const fail = code => { throw new Error(code); };
const utc = x => typeof x === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(x) && Number.isFinite(Date.parse(x)) && x === new Date(x).toISOString();
const position = x => Array.isArray(x) && x.length === 2 && Number.isFinite(x[0]) && Number.isFinite(x[1]) && Math.abs(x[0]) <= 180 && Math.abs(x[1]) <= 90;
const ring = r => Array.isArray(r) && r.length >= 4 && r.every(position) && r[0][0] === r.at(-1)[0] && r[0][1] === r.at(-1)[1];
const polygon = p => Array.isArray(p) && p.length > 0 && p.every(ring);

export const GEOX_CBS_ARCHIVE_REGION_REFERENCE_V1 = Object.freeze({
  ...metadata,
  sorted_region_codes_sha256: codesDigest,
});
export function readPinnedCbsArchiveRegionDerivativeV1({ bytes, acquired_at, decision_cutoff } = {}) {
  if (!utc(acquired_at) || !utc(decision_cutoff) || acquired_at < sourceUpdatedAt || acquired_at > decision_cutoff) {
    fail('CBS_ARCHIVE_REFERENCE_TIME_INVALID');
  }
  if (!(bytes instanceof Uint8Array) || bytes.byteLength !== metadata.derivative_byte_length) {
    fail('CBS_ARCHIVE_DERIVATIVE_SIZE_INVALID');
  }
  const retained = Buffer.from(bytes);
  if (sha(retained) !== metadata.derivative_sha256) fail('CBS_ARCHIVE_DERIVATIVE_DIGEST_MISMATCH');
  let data;
  try { data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(retained)); }
  catch { fail('CBS_ARCHIVE_DERIVATIVE_JSON_INVALID'); }
  if (data?.type !== 'FeatureCollection' || Object.hasOwn(data, 'crs') ||
      !Array.isArray(data.features) || data.features.length !== metadata.feature_count) fail('CBS_ARCHIVE_DERIVATIVE_COLLECTION_INVALID');
  const codes = new Set();
  for (const f of data.features) {
    const p = f?.properties;
    const g = f?.geometry;
    const validGeometry = g?.type === 'Polygon' ? polygon(g.coordinates)
      : g?.type === 'MultiPolygon' && Array.isArray(g.coordinates) && g.coordinates.length > 0 && g.coordinates.every(polygon);
    if (f?.type !== 'Feature' || !/^LB[A-Z0-9]{2,8}$/.test(p?.statcode ?? '') ||
        p.jrstatcode !== metadata.source_edition + p.statcode || typeof p.statnaam !== 'string' || !p.statnaam.trim() ||
        !validGeometry || codes.has(p.statcode)) fail('CBS_ARCHIVE_DERIVATIVE_FEATURE_INVALID');
    codes.add(p.statcode);
  }
  if (sha(JSON.stringify([...codes].sort())) !== codesDigest) fail('CBS_ARCHIVE_DERIVATIVE_CODE_SET_MISMATCH');
  return freeze({
    status: 'PINNED_ARCHIVE_BYTES_VALIDATED_REFERENCE_ONLY',
    provenance: GEOX_CBS_ARCHIVE_REGION_REFERENCE_V1,
    acquired_at,
    features: data.features,
  });
}
