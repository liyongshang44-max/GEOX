import {buildGeoxProductionScienceSiteContextV2,replayGeoxProductionScienceSiteContextV2,resolveGeoxArchiveAgriculturalRegionV1,resolveGeoxAgriculturalRegionV1,GEOX_CBS_AGRICULTURAL_REGION_SOURCE_V1} from './manager-production-science-source-catalog-v1.mjs';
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

const area=(x,y,d)=>({type:'Polygon',coordinates:[[[x-d,y-d],[x+d,y-d],[x+d,y+d],[x-d,y+d],[x-d,y-d]]]});
const scope={tenant_id:'fixture',project_id:'fixture',group_id:'fixture',field_id:'fixture'};
const boundary={...scope,boundary_version:'42',boundary_sha256:'a'.repeat(64)};
const context={scope,season_id:'fixture-season',crop_code:'CORN',product_type:'GRAIN_MAIZE',issued_at:times.decision_cutoff,season_start_date:'2026-04-01',season_end_date:'2026-10-31'};
const withRegion=(region_resolution,settings=context)=>buildGeoxProductionScienceSiteContextV2({...settings,boundary:{...boundary,region_resolution}});
const replay=(selection,settings=context)=>replayGeoxProductionScienceSiteContextV2({...settings,evidence:{decision_cutoff:settings.issued_at},selection});
test('legacy PDOK wire pin remains exact and replays without a new source read',()=>{
 const region=resolveGeoxAgriculturalRegionV1({field_geometry:area(4,52,0.001),boundary_sha256:boundary.boundary_sha256,features:[{type:'Feature',properties:{jaarcode:2026,statcode:'LB01',statnaam:'Legacy Fixture'},geometry:area(4,52,0.2)}],dataset_updated_at:GEOX_CBS_AGRICULTURAL_REGION_SOURCE_V1.source_updated_at,retrieved_at:times.acquired_at});
 const built=withRegion(region),pin=built.selection.find(x=>x.role==='independent.agricultural_region');
 assert.equal(pin.ref,'CBS-LB-2026:LB01:Legacy%20Fixture:2026-01-27T10%3A38%3A01.000Z:2026-12-16T09%3A00%3A00.000Z');
 assert.equal(built.inputs.sowing.site.region_source_id,'CBS-AGRICULTURAL-REGIONS-OGC');
 assert.deepEqual(replay(built.selection),built);
});
test('archive capture and history replay retain distinct provenance, no read, and no 2027 inference',{skip: !retainedPath},()=>{
 const bytes=readFileSync(retainedPath),fixture={field_geometry:area(4.407625,52.015323,0.00001),boundary_sha256:boundary.boundary_sha256,bytes,...times,season_start_date:context.season_start_date,season_end_date:context.season_end_date};
 const region=resolveGeoxArchiveAgriculturalRegionV1(fixture);
 assert.equal(region.status,'MATCHED');assert.equal(region.agricultural_region_code,'LB2809');
 assert.equal(region.scientific_qualification,'NOT_ESTABLISHED');assert.equal(region.action_authority,false);
 const built=withRegion(region),pin=built.selection.find(x=>x.role==='independent.agricultural_region');
 assert.ok(pin.ref.startsWith('CBS-ARCHIVE-LB-2026@'+ref.derivative_sha256+':LB2809:'));
 assert.equal(built.inputs.sowing.site.region_source_id,ref.source_id);
 assert.equal(built.inputs.nitrogen.site.reference_applicability,'NOT_ESTABLISHED');
 assert.equal(built.inputs.phosphorus_potassium.site.reference_applicability,'NOT_ESTABLISHED');
 assert.equal(built.inputs.sowing.site.region_source_url,ref.source_url);
 assert.deepEqual(replay(built.selection),built);
 for(const substitute of [pin.ref.replace(ref.derivative_sha256,'0'.repeat(64)),pin.ref.replace('LB2809','LB9999'),pin.ref.replace('CBS-ARCHIVE-LB-2026@'+ref.derivative_sha256,'CBS-LB-2026')]){
   const corrupt=built.selection.map(x=>x===pin?{...x,ref:substitute}:x);
   assert.throws(()=>replay(corrupt),/REGION_RESOLUTION_INVALID|REPLAY_SELECTION_(CHANGED|INVALID)/);
 }
 const later={...context,season_start_date:'2027-04-01',season_end_date:'2027-10-31'};
 const unresolved=resolveGeoxArchiveAgriculturalRegionV1({...fixture,...later,bytes:undefined});
 assert.equal(unresolved.status,'NOT_RESOLVED');
 const laterPlan=withRegion(unresolved,later);
 assert.ok(!laterPlan.selection.some(x=>x.role==='independent.agricultural_region'));
 assert.deepEqual(replay(laterPlan.selection,later),laterPlan);
});
