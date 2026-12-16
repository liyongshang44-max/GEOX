import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { GEOX_CBS_ARCHIVE_REGION_REFERENCE_V1 as ref, readPinnedCbsArchiveRegionDerivativeV1 as read } from './manager-cbs-archive-region-reference-v1.mjs';

const times = { acquired_at: '2026-12-16T09:00:00.000Z', decision_cutoff: '2026-12-16T09:00:01.000Z' };
test('archive identity cannot impersonate PDOK, qualify science or confer authority', () => {
  assert.equal(ref.source_id, 'CBS-AGRICULTURAL-REGIONS-ARCHIVE-2026-RFC7946');
  assert.equal(new URL(ref.source_url).hostname, 'geodata.cbs.nl');
  assert.equal(ref.feature_count, 65);
  assert.equal(ref.scientific_qualification, 'NOT_ESTABLISHED');
  assert.equal(ref.action_authority, false);
  assert.ok(Object.isFrozen(ref));
});
test('reject pre-edition, future-to-decision and noncanonical retrieval times', () => {
  for (const acquired_at of ['2026-07-29T15:17:28.107Z', '2026-12-16T09:00:02.000Z', '2026-12-16T09:00:00Z']) {
    assert.throws(() => read({ ...times, acquired_at }), /CBS_ARCHIVE_REFERENCE_TIME_INVALID/);
  }
});
test('reject non-binary, wrong length and substituted bytes', () => {
  for (const bytes of [null, '{}', Buffer.alloc(1)]) {
    assert.throws(() => read({ ...times, bytes }), /CBS_ARCHIVE_DERIVATIVE_SIZE_INVALID/);
  }
  assert.throws(() => read({ ...times, bytes: Buffer.alloc(ref.derivative_byte_length) }), /CBS_ARCHIVE_DERIVATIVE_DIGEST_MISMATCH/);
});
const retainedPath = process.env.GEOX_CBS_ARCHIVE_2026_RETAINED_GEOJSON;
test('locally retained official derivative validates and cannot be mutated', { skip: !retainedPath }, () => {
  const bytes = readFileSync(retainedPath);
  const seen = read({ bytes, ...times });
  assert.equal(seen.status, 'PINNED_ARCHIVE_BYTES_VALIDATED_REFERENCE_ONLY');
  assert.equal(seen.features.length, 65);
  assert.equal(new Set(seen.features.map(f => f.properties.statcode)).size, 65);
  assert.ok(Object.isFrozen(seen.features[0].geometry.coordinates));
  bytes[0] ^= 1;
  assert.throws(() => read({ bytes, ...times }), /CBS_ARCHIVE_DERIVATIVE_DIGEST_MISMATCH/);
});
