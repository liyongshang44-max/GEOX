import test from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import {evaluateNlGrainMaizeSowingV1 as evaluate} from '../agronomy/nl-grain-maize-sowing-v1.mjs';
import {computeManagerProductionScienceReferenceV1 as aggregate} from '../agronomy/manager-production-science-reference-v1.mjs';
import {MANITOBA_GRAIN_SOWING_SOURCE_V1 as source,MANITOBA_GRAIN_SOWING_SOURCE_DIGEST_V1 as sourceHash,verifyManitobaGrainSowingOriginalsV1 as verify} from '../agronomy/manitoba-grain-maize-sowing-source-v1.mjs';
const stable=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(stable).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}',h=v=>createHash('sha256').update(stable(v)).digest('hex'),seal=b=>({...b,content_sha256:h(b)});
const stamp='2026-12-28T09:20:00.000Z',cutoff='2026-12-28T09:21:00.000Z',end='2026-12-28T10:00:00.000Z',until='2026-12-28T11:00:00.000Z';
const scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f'},p={...scope,program_id:'program',season_id:'season',crop_code:'CORN',status:'DRAFT',targets:{yield_target_basis:{product_type:'GRAIN_MAIZE'},planned_area_ha:1}};
const program={source:'manager/field-program/v1',fact_id:'programfact',occurred_at:stamp,payload:p};
const labelHash=h('independent synthetic MB seed label test only');
const seed={crop_code:'CORN',variety_name:'TEST-ONLY-MB-HYBRID',lot_code:'TEST-MB-LOT',supplier:'TEST-ONLY-SOURCE',source_kind:'RETAINED_ORIGINAL',original_sha256:labelHash,maturity_system:'CHU',maturity_value:'2200'};
const e={scope,program_fact_id:program.fact_id,program_id:p.program_id,season_id:p.season_id,decision_cutoff:cutoff,semantics:'MANAGER_DECLARED_INPUT_TRACE_ONLY',test_only:true,action_authority:false,crop_code:'CORN',product_type:'GRAIN_MAIZE',historical_records:[],scientific_qualification:'NOT_ESTABLISHED',seed,seasonal_ref:{fact_id:'retained-label',original_sha256:labelHash}};
const evidence={...e,input_sha256:h(e)},flags={test_only:true,action_authority:false,physical_execution:false,scientific_qualification:'NOT_ESTABLISHED'};
const fact=(fact_id,b)=>seal({scope,program_id:p.program_id,program_fact_id:program.fact_id,season_id:p.season_id,fact_id,issued_at:stamp,...b});
const siteBody={region:'CA-MB',whole_seed_requirement_version:'WHOLE_SEED_REQUIREMENT_V1',reference_applicability:'REFERENCE_DOMAIN_MATCHED',season_start_date:'2026-12-01',season_end_date:'2026-12-31',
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
import {reviewedSowingSeedDemandV1,prepareSourceBoundMeasureV1,summarizeProductionMeasureV1} from './preseason_soil_work_draft_v1.ts';
import {projectManagerAutonomousSeasonPlanV1} from './manager_autonomous_season_plan_v1.ts';
import {prepareManagerSimulatedMeasureV1} from '../../services/manager_simulated_measure_receipt_v1.ts';
const aggregateCurrent=()=>aggregate(program,evidence,{sowing:{site:fact('site',siteBody),seed_quality:fact('lot',qualityBody),conditions:[fact('field',conditionBody)]}});
const candidateOf=a=>a.candidates.find(x=>x.candidate_id==='SOWING_REFERENCE');
const currentContext=(a,c,evidenceContext=evidence)=>({program,evidence:evidenceContext,aggregate:a,candidate:c});
const consume=(a,c,evidenceContext=evidence)=>reviewedSowingSeedDemandV1(c.measure,c.details,a.results.sowing,currentContext(a,c,evidenceContext));
test('original Manitoba ADR aggregate whole seeds is consumed unchanged by original Plan and work reference, not execution',async()=>{
 const a=aggregateCurrent(),r=a.results.sowing,c=candidateOf(a);assert(c);assert.equal(r.status,'REFERENCE_CANDIDATE');
 assert.equal(r.seed_requirements.seeds,68641);assert.equal(c.measure.seed_rate_seeds_per_ha,25000/0.40468564224/.9);
 const q=consume(a,c);assert.equal(q,68641);
 const preview={status:'CURRENT_REFERENCE_PREVIEW',persisted:false,test_only:true,production_eligible:false,action_authority:false,input_sha256:evidence.input_sha256,decision_time:cutoff,candidates:[{candidate_id:c.candidate_id,measure:c.measure,seed_requirement_seeds:q,action_authority:false}],sowing_window_reference:{status:r.status,sowing_readiness:r.sowing_readiness,scope:r.scope,program_fact_id:r.program_fact_id,season_id:r.season_id,candidate_windows:r.candidate_windows,test_only:true,production_eligible:false,action_authority:false}};
 const fullScope={...scope,program_id:p.program_id,season_id:p.season_id},startMs=Date.parse(r.candidate_windows[0].start),endMs=Date.parse(r.candidate_windows[0].end);
 const resources={scope:fullScope,program_fact_id:program.fact_id,source_ref:'independent-modeled-stock-reference',observed_at_ms:startMs,valid_until_ms:endMs,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows:[{candidate_id:c.candidate_id,resource_ref:'lot-stock',available_quantity:68641,quantity_unit:'SEEDS',duration_ms:1000,windows:[{start_ms:startMs,end_ms:endMs}]}]};
 const plan=projectManagerAutonomousSeasonPlanV1({scope:fullScope,program_fact_id:program.fact_id,crop_code:'CORN',planned_area_ha:1,season_start:siteBody.season_start_date,season_end:siteBody.season_end_date,preview,resources,now_ms:startMs});
 assert.equal(plan.lines[0].required_quantity,68641);assert.equal(plan.lines[0].measure.seed_rate_seeds_per_ha,c.measure.seed_rate_seeds_per_ha);assert.equal(plan.lines[0].status,'CONDITIONAL_SCHEDULE_REFERENCE');assert.equal(plan.action_authority,false);
 const basis={fact_id:'basis',basis:{manager_production_evidence:{result:evidence},manager_production_science:{result:a,result_sha256:h(a),selection:[{}]}}};
 const draft=prepareSourceBoundMeasureV1(program,basis,'SOWING','SOWING_REFERENCE');assert.equal(draft.seed_requirement_seeds,68641);assert.equal(summarizeProductionMeasureV1(draft.measure,draft.seed_requirement_seeds).declared_quantity,68641);assert.equal(draft.binding.action_authority,false);
 // Original measure/model path refuses the reference when independently
 // authorized resources/device/permission are absent. No invented execution.
 const consent={scope:fullScope,program_fact_id:program.fact_id,candidate_id:'SOWING_REFERENCE',kind:'SOWING',approval_ref:'none',grant_ref:'none',max_quantity:68641,quantity_unit:'SEEDS',valid_until_ms:endMs,test_only:true,production_hold:true,physical_execution:false,action_authority:false};
 const work=await prepareManagerSimulatedMeasureV1({plan,candidate_id:'SOWING_REFERENCE',source_event_ref:'source',consent},{clock:()=>startMs,bindings:[],grantCurrent:async()=>false,readResources:async()=>resources,db:{query(){throw Error('MUST_NOT_READ_DEVICE');}}});
 assert.equal(work.status,'HOLD');
});
test('reject cross scope, source/result/candidate/lot tamper and false integer; no marker means old reference remains unrounded',()=>{
 const a=aggregateCurrent(),c=candidateOf(a),r=a.results.sowing;
 const altered=(rPatch={},cPatch={},eContext=evidence)=>{
  const {result_sha256:_,...r0}=r,rb={...r0,...rPatch},rr={...rb,result_sha256:h(rb)};
  const cc={...c,...cPatch,source_result_sha256:h(rr)}, {result_sha256:__,...ab}=a,ar={...ab,results:{...a.results,sowing:rr},candidates:a.candidates.map(x=>x.candidate_id===c.candidate_id?cc:x),production_evidence_sha256:eContext.input_sha256};
  return {aa:{...ar,result_sha256:h(ar)},cc};
 };
 for(const patch of [{source_parameters_sha256:'0'.repeat(64)},{scope:{...scope,field_id:'other'}},{seed_fact_id:'wrong-seed'},{whole_seed_requirement_reference:{...r.whole_seed_requirement_reference,lot_code:'wrong-lot'}},{whole_seed_requirement_reference:{...r.whole_seed_requirement_reference,seed_label_sha256:'0'.repeat(64)}},{seed_requirements:{...r.seed_requirements,seeds:68640}}]){
  const {aa,cc}=altered(patch);assert.throws(()=>consume(aa,cc),/WORK_REVIEWED_SEED_REQUIREMENT_INVALID/);
 }
 const {aa,cc}=altered({}, {details:{...c.details,seed_requirements:{...c.details.seed_requirements,seeds:68640}}});assert.throws(()=>consume(aa,cc),/WORK_REVIEWED_SEED_REQUIREMENT_INVALID/);
 const tamper={...a,result_sha256:'0'.repeat(64)};assert.throws(()=>consume(tamper,c),/WORK_REVIEWED_SEED_REQUIREMENT_INVALID/);
 const {whole_seed_requirement_reference:marker,...old}=r;assert.equal(reviewedSowingSeedDemandV1(c.measure,c.details,old,currentContext(a,c)),undefined);assert.equal(summarizeProductionMeasureV1(c.measure).declared_quantity,25000/0.40468564224/.9);
});
