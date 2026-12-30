import {createHash} from "node:crypto";
import {computeManagerProductionScienceReferenceV1,reconstructManagerHistoricalNminReferenceV1} from "./manager-production-science-reference-v1.mjs";
import test from 'node:test';
import {parseSoilCsv,header as soilCsvHeader} from '../field/soil_csv_p2_v1.ts';
import assert from 'node:assert/strict';
import {
 GEOX_PRODUCTION_KNOWLEDGE_CATALOG_VERSION,
 GEOX_PRODUCTION_KNOWLEDGE_CATALOG_VERSION_V2,
 GEOX_CBS_AGRICULTURAL_REGION_SOURCE_V1,
 resolveGeoxAgriculturalRegionV1,
 resolveGeoxCurrentPublicAgriculturalRegionV1,
 resolveGeoxProductionKnowledgeV1,
 buildGeoxProductionScienceSiteContextV1,
 replayGeoxProductionScienceSiteContextV1,
 buildGeoxProductionScienceSiteContextV2,
 replayGeoxProductionScienceSiteContextV2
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


test('V2 resolves the latest CBS agricultural region from the saved field polygon and replays the exact Basis selection',()=>{
 const geometry={type:'Polygon',coordinates:[[[4.0,52.0],[4.01,52.0],[4.01,52.01],[4.0,52.01],[4.0,52.0]]]};
 const feature2025={type:'Feature',properties:{jaarcode:2025,statcode:'LB01',statnaam:'Noordelijk Weidegebied'},geometry:{type:'Polygon',coordinates:[[[3.8,51.8],[4.2,51.8],[4.2,52.2],[3.8,52.2],[3.8,51.8]]]}};
 const feature2026={...feature2025,properties:{...feature2025.properties,jaarcode:2026}};
 const boundaryV2={...scope,boundary_version:'43',boundary_sha256:'d'.repeat(64),geometry_sha256:'e'.repeat(64),geometry};
 const rr=resolveGeoxAgriculturalRegionV1({field_geometry:geometry,boundary_sha256:boundaryV2.boundary_sha256,features:[feature2025,feature2026],dataset_updated_at:GEOX_CBS_AGRICULTURAL_REGION_SOURCE_V1.source_updated_at,retrieved_at:'2026-12-15T14:00:00.000Z'});
 assert.equal(rr.status,'MATCHED');assert.equal(rr.country_code,'NL');assert.equal(rr.agricultural_region_code,'LB01');assert.equal(rr.source_version,'2026');
 const built=buildGeoxProductionScienceSiteContextV2({scope,season_id:'season-test',crop_code:'CORN',product_type:'GRAIN_MAIZE',boundary:{...boundaryV2,region_resolution:rr},issued_at,season_start_date:'2026-04-01',season_end_date:'2026-10-31'});
 assert.equal(built.catalog.catalog_version,GEOX_PRODUCTION_KNOWLEDGE_CATALOG_VERSION_V2);
 assert.equal(built.inputs.nitrogen.site.region,'NL');
 assert.equal(built.inputs.nitrogen.site.agricultural_region_code,'LB01');
 assert.equal(built.inputs.nitrogen.site.agricultural_region_name,'Noordelijk Weidegebied');
 assert.equal(built.inputs.nitrogen.site.source_method_crosswalk_status,'NOT_ESTABLISHED');
 assert.equal(built.inputs.nitrogen.site.source_method_profiles.length,2);
 assert.equal(built.inputs.nitrogen.site.season_start_date,'2026-04-01');
 assert.ok(built.selection.some(x=>x.role==='independent.knowledge_catalog'));
 assert.ok(built.selection.some(x=>x.role==='independent.agricultural_region'));
 assert.ok(!built.selection.some(x=>x.role==='independent.region_hint'));
 const replay=replayGeoxProductionScienceSiteContextV2({scope,season_id:'season-test',crop_code:'CORN',product_type:'GRAIN_MAIZE',evidence:{decision_cutoff:issued_at},selection:built.selection,season_start_date:'2026-04-01',season_end_date:'2026-10-31'});
 assert.deepEqual(replay.selection,built.selection);assert.deepEqual(replay.inputs,built.inputs);
 const changed=structuredClone(built.selection);changed.find(x=>x.role==='independent.agricultural_region').sha256='0'.repeat(64);
 assert.throws(()=>replayGeoxProductionScienceSiteContextV2({scope,season_id:'season-test',crop_code:'CORN',product_type:'GRAIN_MAIZE',evidence:{decision_cutoff:issued_at},selection:changed,season_start_date:'2026-04-01',season_end_date:'2026-10-31'}),/REPLAY_SELECTION_CHANGED/);
});
test('V2 ignores coarse country hints and fails closed when the actual polygon crosses no single CBS agricultural region',()=>{
 const geometry={type:'Polygon',coordinates:[[[4.09,52.0],[4.11,52.0],[4.11,52.01],[4.09,52.01],[4.09,52.0]]]};
 const feature={type:'Feature',properties:{jaarcode:2026,statcode:'LB01',statnaam:'Noordelijk Weidegebied'},geometry:{type:'Polygon',coordinates:[[[3.8,51.8],[4.1,51.8],[4.1,52.2],[3.8,52.2],[3.8,51.8]]]}};
 const boundaryV2={...scope,boundary_version:'44',boundary_sha256:'f'.repeat(64),geometry_sha256:'a'.repeat(64),geometry};
 const rr=resolveGeoxAgriculturalRegionV1({field_geometry:geometry,boundary_sha256:boundaryV2.boundary_sha256,features:[feature],dataset_updated_at:GEOX_CBS_AGRICULTURAL_REGION_SOURCE_V1.source_updated_at,retrieved_at:'2026-12-15T14:00:00.000Z'});
 assert.equal(rr.status,'NOT_RESOLVED');assert.equal(rr.reason,'NO_SINGLE_AGRICULTURAL_REGION_CONTAINS_FIELD');
 const built=buildGeoxProductionScienceSiteContextV2({scope,season_id:'season-test',crop_code:'CORN',product_type:'GRAIN_MAIZE',boundary:{...boundaryV2,region_resolution:rr,region_hint:{country_code:'NL',source_sha256:'b'.repeat(64),semantics:'COARSE_REGION_ROUTING_HINT_NOT_JURISDICTION_OR_AGRONOMIC_APPLICABILITY',scientific_qualification:'NOT_ESTABLISHED',action_authority:false}},issued_at,season_start_date:'2026-04-01',season_end_date:'2026-10-31'});
 assert.equal(built.inputs.sowing.site.region,'UNKNOWN');
 assert.equal(built.inputs.sowing.site.source_rights_status,'REGION_UNRESOLVED');
 assert.equal(built.inputs.nitrogen,undefined);
 assert.equal(built.inputs.phosphorus_potassium,undefined);
 assert.ok(!built.selection.some(x=>x.role==='independent.agricultural_region'));
});
 
test('the current public agricultural region reader only loads an edition that covers the season',async()=>{
 const box=(x,y,w)=>({type:'Polygon',coordinates:[[[x,y],[x+w,y],[x+w,y+w],[x,y+w],[x,y]]]});
 const geometry=box(5.71,52.73,0.001);
 const feature={type:'Feature',properties:{jaarcode:'2026',statcode:'LB2401',statnaam:'Fixture region',rubriek:'landbouwgebied'},geometry:box(5.70,52.72,0.03)};
 const edition={features:[feature],dataset_updated_at:GEOX_CBS_AGRICULTURAL_REGION_SOURCE_V1.source_updated_at,retrieved_at:'2026-12-16T12:00:00.000Z'};
 let calls=0, data=edition;
 const run=(start,end)=>resolveGeoxCurrentPublicAgriculturalRegionV1({field_geometry:geometry,boundary_sha256:'a'.repeat(64),season_start_date:start,season_end_date:end,loadEdition:async()=>{calls++;return data;}});
 for(const [a,b] of [['2027-04-01','2027-10-31'],['2026-12-01','2027-02-01'],['2026-02-30','2026-10-31']])assert.equal((await run(a,b)).reason,'PUBLIC_EDITION_NOT_COVERED_FOR_SEASON');
 assert.equal(calls,0);
 assert.equal((await run('2026-04-01','2026-10-31')).agricultural_region_code,'LB2401');
 data={...edition,features:[{...feature,properties:{...feature.properties,jaarcode:'2025'}}]};
 assert.equal((await run('2026-04-01','2026-10-31')).reason,'PUBLIC_EDITION_MISMATCH');
 data=null;assert.equal((await run('2026-04-01','2026-10-31')).reason,'PUBLIC_EDITION_UNAVAILABLE');assert.equal(calls,3);
});

test('Manager nitrogen: invalid source versions cannot select historical arithmetic and methods stay distinct',()=>{
 const season_id='n-test',crop_code='CORN',product_type='GRAIN_MAIZE';
 const canonical=v=>v===null||typeof v!=='object'?JSON.stringify(v):'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
 const program={source:'manager/field-program/v1',fact_id:'program-f1',occurred_at:issued_at,
  payload:{...scope,season_id,program_id:'program',crop_code,status:'DRAFT',targets:{yield_target_basis:{product_type}}}};
 const e={scope,program_id:'program',program_fact_id:program.fact_id,season_id,crop_code,product_type,
  decision_cutoff:issued_at,test_only:true,action_authority:false,semantics:'MANAGER_DECLARED_INPUT_TRACE_ONLY'};
 const evidence={...e,input_sha256:createHash('sha256').update(canonical(e)).digest('hex')};
 const record=(id,fields)=>({scope,season_id,fact_id:id,issued_at,content_sha256:'a'.repeat(64),...fields});
 const geometry={type:'Polygon',coordinates:[[[4,52],[4.01,52],[4.01,52.01],[4,52.01],[4,52]]]};
 const feature={type:'Feature',properties:{jaarcode:2026,statcode:'LB01',statnaam:'TEST_ONLY'},
  geometry:{type:'Polygon',coordinates:[[[3.9,51.9],[4.1,51.9],[4.1,52.1],[3.9,52.1],[3.9,51.9]]]}};
 const region_resolution=resolveGeoxAgriculturalRegionV1({field_geometry:geometry,boundary_sha256:boundary.boundary_sha256,
  features:[feature],dataset_updated_at:GEOX_CBS_AGRICULTURAL_REGION_SOURCE_V1.source_updated_at,retrieved_at:issued_at});
 const ctx=buildGeoxProductionScienceSiteContextV2({scope,season_id,crop_code,product_type,boundary:{...boundary,geometry,region_resolution},
  issued_at,season_start_date:'2026-04-01',season_end_date:'2026-10-31'});
 const {site}=ctx.inputs.nitrogen;
 assert.equal(site.source_method_profiles.length,2);
 for(const profile of site.source_method_profiles){
  const soil=record('soil',{method:profile.code,method_profile_id:profile.id,method_profile_sha256:profile.profile_sha256,
   analyte:'NMIN_N',unit:'kg_N/ha',depth_top_cm:0,depth_bottom_cm:30,value:40,sampled_at:issued_at,
   timing_support:'SHORTLY_BEFORE_SOWING',representative:true});
  const check=(siteChange,soilChange,reason)=>{
   const result=computeManagerProductionScienceReferenceV1(program,evidence,{nitrogen:{
    site:{...site,...siteChange},soil:{...soil,...soilChange},stage:record('stage',{phase:'PRE_SOWING'}),
    history:record('history',{prior_slurry_m3_ha_year:50,representative_history:true}),
    credits:record('ledger',{basis:'BROADCAST_EQUIVALENT_EFFECTIVE_N_KG_HA',excludes_sampled_n:true,
     complete:true,residual_n_kg_ha:10,other_committed_effective_n_kg_ha:20})}});
   assert.equal(result.results.nitrogen.status,'NOT_EVALUATED');
   assert.equal(result.results.nitrogen.reason,reason);
   assert.ok(!result.candidates.some(x=>x.source==='nitrogen'));
  };
  check({source_catalog_version:'UNKNOWN'},{},'NMIN_CATALOG_VERSION_REQUIRED');
  check({source_version:'2013'},{},'NMIN_ADVICE_SOURCE_MISMATCH');
  check({region:'US'},{},'REFERENCE_SCOPE_NOT_ESTABLISHED');
  check({},{depth_bottom_cm:90},'NMIN_INPUT_NOT_APPLICABLE');
  check({source_method_crosswalk_status:'VERIFIED'},{},'NMIN_METHOD_CROSSWALK_NOT_ESTABLISHED');

  // D19: Even when all independently modelled late-season facts meet
  // the existing V3/V4 secondary-dose reference conditions, the current
  // catalogue method must not fall back to historic arithmetic or produce
  // an N_TOP work candidate. A claim in a source record is not a crosswalk.
  const topdressSoil={...soil,depth_bottom_cm:60,
   timing_support:'V3_V4_15_20_CM_FROM_ROW'};
  const topdressStage=record('v3-v4-stage',{phase:'V3_V4',
   exceptionally_cold_wet_spring:true,low_mineralization_concern:true});
  const topdressCredits=record('topdress-ledger',{basis:'BROADCAST_EQUIVALENT_EFFECTIVE_N_KG_HA',
   excludes_sampled_n:true,complete:true,residual_n_kg_ha:0,other_committed_effective_n_kg_ha:20});
  const fertilizer=record('current-label',{product_label:'TEST_ONLY single N',form:'MINERAL_SINGLE_N',
   n_mass_pct:50,p2o5_mass_pct:0,k2o_mass_pct:0,effective_n_fraction:1});
  const review=computeManagerProductionScienceReferenceV1(program,evidence,{nitrogen:{
   site:{...site,source_method_crosswalk_status:'VERIFIED'},soil:{...topdressSoil,method_crosswalk_status:'VERIFIED'},
   stage:topdressStage,credits:topdressCredits,fertilizer}});
  assert.equal(review.results.nitrogen.status,'NOT_EVALUATED');
  assert.equal(review.results.nitrogen.reason,'NMIN_METHOD_CROSSWALK_NOT_ESTABLISHED');
  assert.deepEqual(review.results.nitrogen.missing_inputs,['NMIN_METHOD_CROSSWALK_TO_CBGV_NMIN']);
  assert.equal(review.results.nitrogen.scientific_qualification,'NOT_ESTABLISHED');
  assert.equal(review.results.nitrogen.action_authority,false);
  assert.equal(review.production_eligible,false);
  assert.ok(!review.candidates.some(x=>x.candidate_id==='N_TOP_REFERENCE'));
 }
});

test('historical Nmin reconstruction preserves the old result but never changes current eligibility',()=>{
 const season_id='n-replay',crop_code='CORN',product_type='GRAIN_MAIZE';
 const canon=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(canon).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}';
 const digest=v=>createHash('sha256').update(canon(v)).digest('hex');
 const program={source:'manager/field-program/v1',fact_id:'historical-fact',occurred_at:issued_at,payload:{...scope,season_id,program_id:'historical-program',crop_code,status:'DRAFT',targets:{planned_area_ha:10}}};
 const body={scope,program_id:program.payload.program_id,program_fact_id:program.fact_id,season_id,crop_code,product_type,decision_cutoff:issued_at,test_only:true,action_authority:false,semantics:'MANAGER_DECLARED_INPUT_TRACE_ONLY'};
 const evidence={...body,input_sha256:digest(body)};
 const record=(id,x)=>({scope,season_id,fact_id:id,issued_at,content_sha256:digest(x),...x});
 const nitrogen={
  site:record('site',{region:'NL',reference_applicability:'MAIZE_BROADCAST_REFERENCE_CONFIRMED',source_catalog_version:'UNKNOWN'}),
  soil:record('soil',{analyte:'NMIN_N',unit:'kg_N/ha',value:40,depth_top_cm:0,depth_bottom_cm:30,sampled_at:issued_at,timing_support:'SHORTLY_BEFORE_SOWING',representative:true}),
  stage:record('stage',{phase:'PRE_SOWING'}),history:record('history',{prior_slurry_m3_ha_year:50,representative_history:true}),
  credits:record('credits',{basis:'BROADCAST_EQUIVALENT_EFFECTIVE_N_KG_HA',complete:true,excludes_sampled_n:true,residual_n_kg_ha:10,other_committed_effective_n_kg_ha:20})
 };
 const current=computeManagerProductionScienceReferenceV1(program,evidence,{nitrogen});
 const historical=reconstructManagerHistoricalNminReferenceV1(program,evidence,{nitrogen});
 assert.equal(historical.results.nitrogen.candidate.effective_n_kg_ha,110);
 assert.equal(historical.results.nitrogen.action_authority,false);
 assert.equal(current.results.nitrogen.reason,'NMIN_CATALOG_VERSION_REQUIRED');
 assert.equal(current.candidates.some(x=>x.source==='nitrogen'),false);
 assert.notEqual(digest(historical),digest(current));
 assert.deepEqual(computeManagerProductionScienceReferenceV1(program,evidence,{nitrogen}),current);
});
