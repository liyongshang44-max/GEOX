import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';
import {evaluateNlGrainMaizeSowingV1 as evaluate} from './nl-grain-maize-sowing-v1.mjs';
import {computeManagerProductionScienceReferenceV1 as aggregate} from './manager-production-science-reference-v1.mjs';
import {MANITOBA_GRAIN_SOWING_SOURCE_V1 as source,MANITOBA_GRAIN_SOWING_SOURCE_DIGEST_V1 as sourceHash,verifyManitobaGrainSowingOriginalsV1 as verify} from './manitoba-grain-maize-sowing-source-v1.mjs';
const stable=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(stable).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}',h=v=>createHash('sha256').update(stable(v)).digest('hex'),seal=b=>({...b,content_sha256:h(b)});
const stamp='2026-12-28T09:20:00.000Z',cutoff='2026-12-28T09:21:00.000Z',end='2026-12-28T10:00:00.000Z',until='2026-12-28T11:00:00.000Z';
const scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f'},p={...scope,program_id:'program',season_id:'season',crop_code:'CORN',status:'DRAFT',targets:{yield_target_basis:{product_type:'GRAIN_MAIZE'},planned_area_ha:1}};
const program={source:'manager/field-program/v1',fact_id:'programfact',occurred_at:stamp,payload:p};
const labelHash=h('independent synthetic MB seed label test only');
const seed={crop_code:'CORN',variety_name:'TEST-ONLY-MB-HYBRID',lot_code:'TEST-MB-LOT',supplier:'TEST-ONLY-SOURCE',source_kind:'RETAINED_ORIGINAL',original_sha256:labelHash,maturity_system:'CHU',maturity_value:'2200'};
const e={scope,program_fact_id:program.fact_id,program_id:p.program_id,season_id:p.season_id,decision_cutoff:cutoff,semantics:'MANAGER_DECLARED_INPUT_TRACE_ONLY',test_only:true,action_authority:false,crop_code:'CORN',product_type:'GRAIN_MAIZE',seed,seasonal_ref:{fact_id:'retained-label',original_sha256:labelHash}};
const evidence={...e,input_sha256:h(e)},flags={test_only:true,action_authority:false,physical_execution:false,scientific_qualification:'NOT_ESTABLISHED'};
const fact=(fact_id,b)=>seal({scope,program_id:p.program_id,program_fact_id:program.fact_id,season_id:p.season_id,fact_id,issued_at:stamp,...b});
const siteBody={region:'CA-MB',reference_applicability:'REFERENCE_DOMAIN_MATCHED',season_start_date:'2026-12-01',season_end_date:'2026-12-31',
 source_manifest_sha256:sourceHash,source_content_sha256:source.source_sha256,source_version:source.version,source_rights_status:source.rights,source_attribution:source.attribution,source_bytes_retained:true,source_lane:'INDEPENDENT_SIMULATED_DEV_ONLY',source_approval_ref:'independent-local-science',
 boundary_ref:'boundary',boundary_sha256:h('boundary'),region_support_ref:'region',region_support_sha256:h('region'),model_calendar_ref:'calendar',model_calendar_sha256:h('calendar'),
 applicability_support_ref:'ordinary-hybrid-support',applicability_support_sha256:h('independent simulated local hybrid evidence'),applicability_semantics:'INDEPENDENT_LOCAL_HYBRID_ENVIRONMENT_ORDINARY_GRAIN_MODEL_SUPPORT',
 ordinary_conditions:true,well_drained:true,fertility_suitable:true,seed_zone_moisture_suitable:true,texture:'ORDINARY_LOAM',target_established_plants_per_acre:25000,cultivar_name:seed.variety_name,cultivar_maturity_system:seed.maturity_system,cultivar_maturity_value:seed.maturity_value,valid_until:until,...flags};
const qualityBody={lot_code:seed.lot_code,variety_name:seed.variety_name,seed_label_sha256:labelHash,seeds_per_package:50000,field_emergence_fraction:.9,source_ref:'independent-lot',source_approval_ref:'independent-lot-approval',semantics:'INDEPENDENT_CURRENT_MODELED_SEED_LOT_QUALITY_NOT_REAL_CERTIFICATION',valid_until:until,...flags};
const obs=(x,v,t)=>({fact_id:'obs-'+x,raw_ref:'raw-'+x,content_sha256:h({x,v,t}),raw_sha256:h({v,t}),ts_ms:Date.parse(t),value:v});
const conditionBody={evidence_kind:'ISOLATED_FIXTURE',source_ref:'independent-physical-model-temp',source_approval_ref:'independent-temperature-approval',start:'2026-12-28T09:22:00.000Z',end,valid_until:until,depth_cm:(3.81+5.08)/2,
 temperature_support_semantics:'INDEPENDENT_MODELED_TEMPERATURE_AT_4_INCHES_NOT_SEED_DEPTH',temperature_support_depth_cm:10.16,soil_temperature_c:13,modeled_day:'2027-05-10',model_calendar_sha256:siteBody.model_calendar_sha256,seedbed_fine:true,trafficable:true,moist_seed_zone:true,no_frost_risk:true,no_rain_access_risk:true,
 raw_temperature_depth_observations:{semantics:'EXACT_SIMULATED_MB_FOUR_INCH_TEMPERATURE_OBSERVATION_PAIR_TEST_ONLY',source_support_ref:'independent-probe-depth',source_support_sha256:h('10.16cm support'),depth_cm:10.16,previous:obs('prev',13,'2026-12-28T09:18:00.000Z'),current:obs('cur',13,stamp)},...flags};
const run=(site={},q={},condition={})=>evaluate({test_only:true,program,evidence,site:fact('site',{...siteBody,...site}),seed_quality:fact('lot',{...qualityBody,...q}),conditions:[fact('field',{...conditionBody,...condition})]});
test('actual official originals verify against pinned custody, when private source directory is supplied',{skip:!process.env.GEOX_MB_SOWING_ORIGINAL_DIR},()=>{
 const folder=process.env.GEOX_MB_SOWING_ORIGINAL_DIR;assert(folder,'exact retained official sources required');
 const b={source:readFileSync(folder+'/seedbed.html'),supporting:readFileSync(folder+'/cool.html'),copyright:readFileSync(folder+'/manitoba-copyright.html'),rights:readFileSync(folder+'/OpenMB-Information-Data-Use-Licence.pdf')};
 assert(verify(b));assert(!verify({...b,source:Buffer.concat([b.source,Buffer.from('tampered')])}));
});
test('independent model input contract enters original CORN science aggregation with Manitoba target stand/lot method, not NL',()=>{
 const r=run();assert.equal(r.status,'REFERENCE_CANDIDATE',JSON.stringify(r));assert.equal(r.sowing_readiness,'CONDITIONAL_WINDOW_AVAILABLE');
 assert.equal(r.regional_method,'MANITOBA_GRAIN_ORDINARY_TARGET_STAND_REFERENCE_V1');assert.equal(r.fao_class,null);
 assert.equal(r.seed_requirements.seeds,Math.ceil(25000/0.40468564224/.9));assert.equal(r.measure.depth_cm,(3.81+5.08)/2);assert(Math.abs(r.seed_requirements.expected_established_plants_per_ha-25000/0.40468564224)<1e-8);
 assert.equal(r.action_authority,false);assert.equal(r.scientific_qualification,'NOT_ESTABLISHED');assert.equal(r.production_eligible,false);
 const agg=aggregate(program,evidence,{sowing:{site:fact('site',siteBody),seed_quality:fact('lot',qualityBody),conditions:[fact('field',conditionBody)]}});
 assert.equal(agg.source_versions.sowing,'MANITOBA_GRAIN_ORDINARY_TARGET_STAND_REFERENCE_V1');assert.equal(agg.candidates.find(x=>x.candidate_id==='SOWING_REFERENCE').measure.seed_rate_seeds_per_ha,r.measure.seed_rate_seeds_per_ha);
});
test('foreign/missing/expired legal source and field domain, seed lot support, depth/date/model or condition changes fail closed',()=>{
 for(const r of [run({region:'CA-XX'}),run({source_manifest_sha256:'a'.repeat(64)}),run({ordinary_conditions:false}),run({target_established_plants_per_acre:30000}),run({valid_until:stamp}),run({cultivar_name:'foreign'}),run({}, {field_emergence_fraction:null}),run({}, {lot_code:'foreign'}),run({}, {valid_until:stamp})])assert.equal(r.status,'NOT_EVALUATED');
 for(const r of [run({}, {},{temperature_support_depth_cm:4.445}),run({}, {},{modeled_day:'2027-06-10'}),run({}, {},{model_calendar_sha256:h('foreign')}),run({}, {},{soil_temperature_c:9}),run({}, {},{seedbed_fine:null}),run({}, {},{raw_temperature_depth_observations:null})])assert.equal(r.sowing_readiness,'WAIT_OR_CHECK');
});

test('fresh whole-seed version signs original exact seed count and current retained lot/label; old source replay unmodified',()=>{
 const old=run(),newResult=run({whole_seed_requirement_version:'WHOLE_SEED_REQUIREMENT_V1'});
 assert.equal(old.whole_seed_requirement_reference,undefined);
 assert.equal(old.result_sha256,'4aa26daa81e995f6ab89c2b51eb175bf40ca063d8dd2e49c507fa04a3ca4efd1'); // actual pre-marker D49 evaluator replay
 assert.equal(newResult.seed_requirements.seeds,old.seed_requirements.seeds);
 assert.deepEqual(newResult.measure,old.measure);
 assert.deepEqual(newResult.whole_seed_requirement_reference,{semantics:'WHOLE_SEED_REQUIREMENT_CEIL_ONCE_REFERENCE_NOT_ACTUAL',quantity_unit:'SEEDS',seed_fact_id:'retained-label',seed_label_sha256:labelHash,lot_code:seed.lot_code,seed_quality_ref:{fact_id:'lot',content_sha256:fact('lot',qualityBody).content_sha256}});
 const {result_sha256,...body}=newResult;assert.equal(h(body),result_sha256);
 assert.notEqual(result_sha256,old.result_sha256);
 assert.equal(run({whole_seed_requirement_version:'UNKNOWN'}).status,'NOT_EVALUATED');
 assert.equal(run({whole_seed_requirement_version:'WHOLE_SEED_REQUIREMENT_V1'},{lot_code:'foreign'}).whole_seed_requirement_reference,undefined);
});
test('D104 model calendar May 2027 with December 2026 independent wall clock must use logical day, not actual date',()=>{
 const current=run({season_start_date:'2027-05-01',season_end_date:'2027-10-31',production_hold:true,model_season_clock:'INDEPENDENT_LOGICAL_MODEL_SEASON_NOT_WALL_CLOCK_V1',model_season_day:'2027-05-10',whole_seed_requirement_version:'WHOLE_SEED_REQUIREMENT_V1'},{},{production_hold:true});
 assert.equal(current.status,'REFERENCE_CANDIDATE');
 console.log('D104_CURRENT_RESULT',JSON.stringify({readiness:current.sowing_readiness,condition_checks:current.condition_checks,windows:current.candidate_windows}));
 assert.equal(current.sowing_readiness,'CONDITIONAL_WINDOW_AVAILABLE');
});

test('explicit modeled calendar never admits foreign/out-of-season day, forged calendar or expired wall window',()=>{
 const site={season_start_date:'2027-05-01',season_end_date:'2027-10-31',production_hold:true,model_season_clock:'INDEPENDENT_LOGICAL_MODEL_SEASON_NOT_WALL_CLOCK_V1',model_season_day:'2027-05-10',whole_seed_requirement_version:'WHOLE_SEED_REQUIREMENT_V1'};
 assert.equal(run({...site,model_season_day:'2026-05-10'}).status,'NOT_EVALUATED');
 for(const c of [{modeled_day:'2027-05-11'},{model_calendar_sha256:h('wrong')},{valid_until:stamp},{start:stamp}])assert.equal(run(site,{},{production_hold:true,...c}).sowing_readiness,'WAIT_OR_CHECK');
 const r=run(site,{},{production_hold:true});assert.equal(r.candidate_windows[0].model_calendar_reference.modeled_day,'2027-05-10');assert.equal(r.candidate_windows[0].model_calendar_reference.action_authority,false);assert.equal(r.production_eligible,false);
});
