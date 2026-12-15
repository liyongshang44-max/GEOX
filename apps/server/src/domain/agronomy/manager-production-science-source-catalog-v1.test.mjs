import test from 'node:test';
import {parseSoilCsv,header as soilCsvHeader} from '../field/soil_csv_p2_v1.ts';
import assert from 'node:assert/strict';
import {
 GEOX_PRODUCTION_KNOWLEDGE_CATALOG_VERSION,
 resolveGeoxProductionKnowledgeV1,
 buildGeoxProductionScienceSiteContextV1,
 replayGeoxProductionScienceSiteContextV1
} from './manager-production-science-source-catalog-v1.mjs';

const scope={tenant_id:'customer-test',project_id:'farm-test',group_id:'group-test',field_id:'field-test'};
const boundary={...scope,boundary_version:'42',boundary_sha256:'a'.repeat(64),geometry_sha256:'b'.repeat(64),region_hint:{country_code:'NL',source_sha256:'c'.repeat(64),semantics:'COARSE_REGION_ROUTING_HINT_NOT_JURISDICTION_OR_AGRONOMIC_APPLICABILITY',scientific_qualification:'NOT_ESTABLISHED',action_authority:false}};
const issued_at='2026-12-15T10:00:00.000Z';

test('NL grain maize resolves CBGV N/P/K with attribution and refuses unverified sowing reuse',()=>{
 const catalog=resolveGeoxProductionKnowledgeV1({country_code:'NL',crop_code:'CORN',product_type:'GRAIN_MAIZE'});
 assert.equal(catalog.routes.nitrogen.source_rights,'ADVICE_REUSE_ALLOWED_WITH_ATTRIBUTION');
 assert.equal(catalog.routes.phosphorus_potassium.source_rights,'ADVICE_REUSE_ALLOWED_WITH_ATTRIBUTION');
 assert.equal(catalog.routes.nitrogen.source_url,'https://edepot.wur.nl/413891');
 assert.equal(catalog.routes.nitrogen.consumer_scope.nitrogen[0],'GRAIN_MAIZE');
 assert.equal(catalog.routes.nitrogen.status,'METHOD_CROSSWALK_REQUIRED');
 assert.equal(catalog.routes.nitrogen.method_crosswalk_status,'NOT_ESTABLISHED');
 assert.equal(catalog.routes.nitrogen.method_crosswalk_required,'NMIN_METHOD_PROFILE_TO_CBGV_NMIN');
 assert.equal(catalog.routes.nitrogen.method_profiles.length,2);
 assert.equal(catalog.routes.nitrogen.method_profiles[0].extractant,'1 M KCl');
 assert.equal(catalog.routes.nitrogen.method_profiles[1].soil_solution_ratio,'1:10 m/v');
 assert.equal(catalog.routes.nitrogen.method_profiles[1].license,'CC BY 4.0');
 assert.equal(catalog.routes.phosphorus_potassium.source_rights_locator,'Colophon, page 4');
 assert.deepEqual(catalog.routes.phosphorus_potassium.consumer_scope.phosphorus,['GRAIN_MAIZE','SILAGE_MAIZE']);
 assert.deepEqual(catalog.routes.phosphorus_potassium.consumer_scope.potassium,['SILAGE_MAIZE']);
 assert.equal(catalog.routes.sowing.status,'SOURCE_RIGHTS_NOT_ESTABLISHED');
 assert.equal(catalog.routes.sowing.source_rights,'REUSE_RIGHTS_NOT_ESTABLISHED_FOR_COMMERCIAL_USE');
 assert.equal(catalog.excluded_sources[0].rights_status,'PRIOR_WRITTEN_PERMISSION_REQUIRED');
 assert.equal(catalog.source_artifact_status,'SOURCE_URL_AND_EDITION_PINNED_RAW_BYTES_NOT_RETAINED');
 assert.equal(catalog.production_eligible,false);
 assert.equal(catalog.action_authority,false);
});

test('saved boundary automatically creates deterministic consumer site inputs without per-field science bundles',()=>{
 const a=buildGeoxProductionScienceSiteContextV1({scope,season_id:'season-test',crop_code:'CORN',product_type:'GRAIN_MAIZE',boundary,issued_at});
 const b=buildGeoxProductionScienceSiteContextV1({scope,season_id:'season-test',crop_code:'CORN',product_type:'GRAIN_MAIZE',boundary,issued_at:'2026-12-15T11:00:00.000Z'});
 assert.equal(a.inputs.nitrogen.site.region,'NL');
 assert.equal(a.inputs.nitrogen.site.reference_applicability,'MAIZE_BROADCAST_REFERENCE_CONFIRMED');
 assert.equal(a.inputs.phosphorus_potassium.site.reference_applicability,'NL_MAIZE_PK_METHOD_CONFIRMED');
 assert.equal(a.inputs.sowing.site.source_rights_status,'REUSE_RIGHTS_NOT_ESTABLISHED_FOR_COMMERCIAL_USE');
 assert.equal(a.inputs.nitrogen.site.source_catalog_version,GEOX_PRODUCTION_KNOWLEDGE_CATALOG_VERSION);
 assert.equal(a.inputs.nitrogen.site.source_method_crosswalk_status,'NOT_ESTABLISHED');
 assert.equal(a.inputs.nitrogen.site.source_method_crosswalk_required,'NMIN_METHOD_PROFILE_TO_CBGV_NMIN');
 assert.equal(a.inputs.nitrogen.site.source_method_profiles.length,2);
 assert.deepEqual(a.selection,b.selection);
 assert.equal(a.inputs.nitrogen.site.content_sha256,b.inputs.nitrogen.site.content_sha256);
 assert.ok(a.selection.some(x=>x.role==='independent.field_boundary'));
 assert.ok(a.selection.some(x=>x.role==='independent.region_hint'));
 assert.ok(a.selection.some(x=>x.role==='independent.knowledge_source.nitrogen'));
 assert.ok(a.selection.find(x=>x.role==='independent.knowledge_source.nitrogen').ref.includes('ADR#243/525a5228d53ce33f34300e4fc5c7855326162298'));
 assert.equal(a.inputs.nitrogen.site.source_consumer_reference,'ADR#243/525a5228d53ce33f34300e4fc5c7855326162298');
 assert.ok(a.selection.some(x=>x.role==='nitrogen.site'));
});

test('captured source selection replays exactly and rejects changed boundary identity',()=>{
 const a=buildGeoxProductionScienceSiteContextV1({scope,season_id:'season-test',crop_code:'CORN',product_type:'GRAIN_MAIZE',boundary,issued_at});
 const evidence={decision_cutoff:issued_at};
 const replay=replayGeoxProductionScienceSiteContextV1({scope,season_id:'season-test',crop_code:'CORN',product_type:'GRAIN_MAIZE',evidence,selection:a.selection});
 assert.deepEqual(replay.selection,a.selection);
 assert.deepEqual(replay.inputs,a.inputs);
 const changed=structuredClone(a.selection);
 changed[0].sha256='d'.repeat(64);
 assert.throws(()=>replayGeoxProductionScienceSiteContextV1({scope,season_id:'season-test',crop_code:'CORN',product_type:'GRAIN_MAIZE',evidence,selection:changed}),/REPLAY_SELECTION_CHANGED/);
});

test('unsupported and unresolved regions fail closed without borrowing Dutch references',()=>{
 const usBoundary={...boundary,region_hint:{...boundary.region_hint,country_code:'US'}};
 const us=buildGeoxProductionScienceSiteContextV1({scope,season_id:'season-test',crop_code:'CORN',product_type:'GRAIN_MAIZE',boundary:usBoundary,issued_at});
 assert.equal(us.inputs.nitrogen,undefined);
 assert.equal(us.inputs.phosphorus_potassium,undefined);
 assert.equal(us.inputs.sowing.site.source_rights_status,'LOCAL_SOURCE_DISCOVERY_REQUIRED');
 const unknownBoundary={...boundary,region_hint:null};
 const unknown=buildGeoxProductionScienceSiteContextV1({scope,season_id:'season-test',crop_code:'CORN',product_type:'GRAIN_MAIZE',boundary:unknownBoundary,issued_at});
 assert.equal(unknown.inputs.sowing.site.region,'UNKNOWN');
 assert.equal(unknown.inputs.sowing.site.source_rights_status,'REGION_UNRESOLVED');
 assert.ok(!unknown.selection.some(x=>x.role==='independent.region_hint'));
});

test('soil CSV recognizes both documented Dutch Nmin method labels without qualifying them',()=>{
 const polygon={type:'Polygon',coordinates:[[[4.9,51.9],[5.1,51.9],[5.1,52.1],[4.9,52.1],[4.9,51.9]]]};
 for(const method of ['NMIN_CACL2_0_01M','NMIN_KCL_1M']){
  const row=['sample-'+method,'2026-12-10','52','5','0','30','nmin_n','35','kg_N/ha',method];
  const csv=[soilCsvHeader.join(','),row.join(',')].join('\n');
  const parsed=parseSoilCsv(Buffer.from(csv),polygon,'2026-12-15')[0];
  assert.equal(parsed.method,method);
  assert.equal(parsed.unit,'kg_N/ha');
  assert.equal(parsed.scientific_qualification,'NOT_ESTABLISHED');
  assert.equal(parsed.laboratory_identity_verified,false);
 }
 const invalid=['sample-bad','2026-12-10','52','5','0','30','nmin_n','35','kg_N/ha','NMIN_UNKNOWN'];
 const csv=[soilCsvHeader.join(','),invalid.join(',')].join('\n');
 assert.throws(()=>parseSoilCsv(Buffer.from(csv),polygon,'2026-12-15'),/CSV_ANALYTE_UNIT_METHOD_UNSUPPORTED/);
});
