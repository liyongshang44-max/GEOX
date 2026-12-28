import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {digest} from '../field/soil_csv_p2_v1.js';
import {projectSimulatedNTopReviewSlotV1 as project,type SimulatedNTopReviewInputV1} from './manager_simulated_n_top_review_slot_v1.js';
import {projectManagerModeledNTopQualificationV1 as qualify,type ModeledNTopQualificationInputV1} from './manager_modeled_n_top_qualification_v1.js';
import {projectManagerAutonomousSeasonPlanV1} from './manager_autonomous_season_plan_v1.js';
import {admitSimulatedScenarioObservationV1 as admit,simulatedScenarioCalendarDigestV1 as cd,type SimulatedScenarioCalendarV1,type SimulatedScenarioHistoryV1,type SimulatedScenarioEventV1} from '../../services/manager_simulated_scenario_calendar_v1.js';
import type {ObservedSimulatedMeasureReceiptV1} from '../../services/manager_simulated_measure_receipt_v1.js';
// @ts-ignore existing mjs reference calculator
import {computeManagerProductionScienceReferenceV1} from '../agronomy/manager-production-science-reference-v1.mjs';
const scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'original'},program_fact_id='original-fact',f={test_only:true,production_hold:true,physical_execution:false,action_authority:false} as const;
const d='2030-05-01',now=900,iso=(n:number)=>new Date(n).toISOString(),record=(name:string)=>({fact_id:name,content_sha256:digest(name)});
const cal:SimulatedScenarioCalendarV1={...f,scope,program_fact_id,crop_code:'CORN',scenario_ref:'test',start_day:'2030-03-01',end_day:'2030-10-01',bindings:[{device_id:'seed',source:'sim',max_age_ms:5000,modeled_day_metric:'day',calendar_sha256_metric:'calendar',observations:[{metric:'token',unit:'sha256'},{metric:'amount',unit:'seed'}]},{device_id:'base',source:'sim',max_age_ms:5000,modeled_day_metric:'day',calendar_sha256_metric:'calendar',observations:[{metric:'token',unit:'sha256'},{metric:'amount',unit:'kg'}]},{device_id:'stage',source:'sim',max_age_ms:5000,modeled_day_metric:'day',calendar_sha256_metric:'calendar',observations:[{metric:'leaf',unit:'count'}]},{device_id:'lab',source:'sim',max_age_ms:5000,modeled_day_metric:'day',calendar_sha256_metric:'calendar',observations:[{metric:'Nmin',unit:'kg_N/ha'}]}]};
const calendar_sha256=cd(cal),window={...f,scope,program_fact_id,approval_ref:'approval',not_before_ms:10,valid_until_ms:5000};
function raw(device:string,metric:string,unit:string,value:number|string,t:number){const h=createHash('sha256').update([scope.tenant_id,device,metric,t].join('|')).digest('hex');return {fact_id:'raw_'+h,source:'sim',record_json:{type:'raw_telemetry_v1',schema_version:1,entity:{tenant_id:scope.tenant_id,device_id:device},occurred_at:iso(t),payload:{telemetry_id:h,source:'sim',metric,unit,value,ts_ms:t,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG'}}};}
function observation(device:string,modeled_day:string,t:number,rows:ReturnType<typeof raw>[],prior:SimulatedScenarioHistoryV1|null){
 const e:SimulatedScenarioEventV1={source_event_ref:rows[0].fact_id,primary_raw_fact_id:rows[0].fact_id,device_id:device,modeled_day,wall_observed_at_ms:t,binding:{tenant_id:scope.tenant_id,field_id:scope.field_id,device_id:device,bound_at_ms:10},rows:[...rows,raw(device,'day','ISO_DATE',modeled_day,t),raw(device,'calendar','sha256',calendar_sha256,t)],kind:'OBSERVATION'};
 const a=admit({calendar:cal,expected_calendar_sha256:calendar_sha256,window,wall_now_ms:now,grant_current:true,as_of_modeled_day:d,prior,event:e});
 assert.equal(a.status,'ADMITTED');if(a.status!=='ADMITTED')throw Error('ADMISSION_FAILED');return a;
}
function fixture(nmin=80):SimulatedNTopReviewInputV1{
 const p={...f,scope,program_fact_id,candidate_id:'N_BASE_REFERENCE',kind:'BASE_FERTILIZATION' as const,quantity:100,quantity_unit:'KG_PRODUCT' as const,source_event_ref:'orig',approval_ref:window.approval_ref,grant_ref:'grant',science_sha256:'a'.repeat(64),plan_semantic_sha256:'b'.repeat(64),resource_ref:'n',resource_source_ref:'stock',capability_fact_ref:'raw_'+'c'.repeat(64)+':'+'c'.repeat(64),price_fact_ref:'raw_'+'d'.repeat(64)+':'+'d'.repeat(64),device_id:'base',device_bound_at_ms:10,currency:'EUR' as const,unit_price:.5,modeled_cost:50,consent_sha256:'e'.repeat(64),binding_sha256:'f'.repeat(64),prepared_at_ms:100,valid_until_ms:300,science_window_ref:'window',proposed_window:{start_ms:100,end_ms:300},scientific_timing_established:true as const,actual_cost:null,actual_quantity:null};
 const receipt_id='sim-measure-'+digest([Object.values(scope),program_fact_id,p.candidate_id,p.approval_ref,p.grant_ref]),input_sha256=digest(p),t=200,rows=[raw('base','token','sha256',input_sha256,t),raw('base','amount','kg',100,t)];
 const receipt:ObservedSimulatedMeasureReceiptV1={...f,receipt_id,input_sha256,prepared:{...p,receipt_id,input_sha256},simulated_observed_quantity:100,quantity_unit:'KG_PRODUCT',simulated_observed_at_ms:t,simulated_receipt_refs:rows.map(r=>r.fact_id+':'+digest([r.record_json.payload.value,r.record_json.payload.unit,t])),modeled_cost:50,currency:'EUR',actual_cost:null,actual_consumption:false,native_receipt:false,formal_eligible:false};
 const a=observation('base','2030-04-01',t,rows,null),pre=observation('stage','2030-04-01',210,[raw('stage','leaf','count',0,210)],a.history);
 const sowBody={...p,candidate_id:'SOWING_REFERENCE',kind:'SOWING' as const,quantity:1000,quantity_unit:'SEEDS' as const,source_event_ref:pre.admission.source_event_ref,device_id:'seed',unit_price:.01,modeled_cost:10,prepared_at_ms:230,valid_until_ms:400,proposed_window:{start_ms:230,end_ms:400}};
 const sowId='sim-measure-'+digest([Object.values(scope),program_fact_id,sowBody.candidate_id,sowBody.approval_ref,sowBody.grant_ref]),sowInput=digest(sowBody),sowRows=[raw('seed','token','sha256',sowInput,300),raw('seed','amount','seed',1000,300)];
 const sowReceipt:ObservedSimulatedMeasureReceiptV1={...f,receipt_id:sowId,input_sha256:sowInput,prepared:{...sowBody,receipt_id:sowId,input_sha256:sowInput},simulated_observed_quantity:1000,quantity_unit:'SEEDS',simulated_observed_at_ms:300,simulated_receipt_refs:sowRows.map(r=>r.fact_id+':'+digest([r.record_json.payload.value,r.record_json.payload.unit,300])),modeled_cost:10,currency:'EUR',actual_cost:null,actual_consumption:false,native_receipt:false,formal_eligible:false};
 const sowEvent:SimulatedScenarioEventV1={kind:'SOWING_RECEIPT',source_event_ref:sowRows[0].fact_id,primary_raw_fact_id:sowRows[0].fact_id,device_id:'seed',modeled_day:'2030-04-01',wall_observed_at_ms:300,binding:{tenant_id:scope.tenant_id,field_id:scope.field_id,device_id:'seed',bound_at_ms:10},rows:[...sowRows,raw('seed','day','ISO_DATE','2030-04-01',300),raw('seed','calendar','sha256',calendar_sha256,300)]};
 const sown=admit({calendar:cal,expected_calendar_sha256:calendar_sha256,window,wall_now_ms:now,grant_current:true,as_of_modeled_day:d,prior:pre.history,event:sowEvent,sowing_receipt:sowReceipt});
 assert.equal(sown.status,'ADMITTED');if(sown.status!=='ADMITTED')throw Error('SOW_NOT_ADMITTED');
 const b=observation('stage',d,500,[raw('stage','leaf','count',3,500)],sown.history),c=observation('lab',d,550,[raw('lab','Nmin','kg_N/ha',nmin,550)],b.history);
 const fact=(name:string,more:Record<string,unknown>)=>({...record(name),scope,season_id:scope.season_id,issued_at:iso(600),...more});
 const stageRecord=fact('stage-ref',{phase:'V3_V4',exceptionally_cold_wet_spring:true,low_mineralization_concern:true}),soilRecord=fact('soil-ref',{analyte:'NMIN_N',unit:'kg_N/ha',depth_top_cm:0,depth_bottom_cm:60,value:nmin,sampled_at:iso(550),timing_support:'V3_V4_15_20_CM_FROM_ROW',representative:true}),creditRecord=fact('credit-ref',{basis:'BROADCAST_EQUIVALENT_EFFECTIVE_N_KG_HA',complete:true,excludes_sampled_n:true,residual_n_kg_ha:0,other_committed_effective_n_kg_ha:0});
 const program={fact_id:program_fact_id,source:'manager/field-program/v1',occurred_at:iso(50),payload:{...scope,crop_code:'CORN',status:'DRAFT',targets:{planned_area_ha:10}}},eb={scope,program_fact_id,program_id:scope.program_id,season_id:scope.season_id,decision_cutoff:iso(700),test_only:true,action_authority:false,semantics:'MANAGER_DECLARED_INPUT_TRACE_ONLY',crop_code:'CORN',product_type:'GRAIN_MAIZE'};
 const science=computeManagerProductionScienceReferenceV1(program,{...eb,input_sha256:digest(eb)},{nitrogen:{site:fact('site',{region:'NL',reference_applicability:'MAIZE_BROADCAST_REFERENCE_CONFIRMED'}),stage:stageRecord,soil:soilRecord,credits:creditRecord,fertilizer:fact('fert',{product_label:'test 50%',form:'MINERAL_SINGLE_N',n_mass_pct:50,p2o5_mass_pct:0,k2o_mass_pct:0,effective_n_fraction:1})}});
 assert.equal(science.results.nitrogen.status,'REFERENCE_N_BUDGET');if(nmin<175)assert.equal(science.results.nitrogen.candidate.timing,'BEFORE_V6_CONDITIONAL_REVIEW');
 const preview={status:'CURRENT_REFERENCE_PREVIEW',persisted:false,test_only:true,production_eligible:false,action_authority:false,input_sha256:'a'.repeat(64),decision_time:iso(800),candidates:science.candidates.map((x:any)=>({candidate_id:x.candidate_id,measure:x.measure,action_authority:false}))};
 const resources={scope,program_fact_id,source_ref:'resource',observed_at_ms:800,valid_until_ms:2000,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows:[{candidate_id:'N_TOP_REFERENCE',resource_ref:'n',quantity_unit:'KG_PRODUCT',available_quantity:3000,duration_ms:100,windows:[{start_ms:950,end_ms:1600}]}]} as const;
 const res=structuredClone(resources) as unknown as SimulatedNTopReviewInputV1['resources'];
 const plan=projectManagerAutonomousSeasonPlanV1({scope,program_fact_id,crop_code:'CORN',planned_area_ha:10,season_start:'2030-03-01',season_end:'2030-10-01',preview,resources:res,now_ms:now});
 const ev={...f,scope,program_fact_id,crop_code:'CORN',source_lane:'SIMULATED_DEV_ONLY',modeled_day:d,calendar_sha256,valid_until_ms:2000} as const;
 return {scope,program_fact_id,crop_code:'CORN',calendar_sha256,calendar:cal,timeline:c.history,as_of_modeled_day:d,wall_now_ms:now,grant_current:true,grant_until_ms:5000,preview,science,expected_science_result_sha256:science.result_sha256,plan,
 stage:{...ev,ref:record('stage-ref'),observed_at_ms:500,method:'DIRECT_LEAF_COLLAR_COUNT',observation_unit:'count',leaf_collars:3,phase:'V3_V4',exceptionally_cold_wet_spring:true,low_mineralization_concern:true,independent_observation_ref:b.admission.source_event_ref},
 sample:{...ev,ref:record('soil-ref'),observed_at_ms:550,method:'DIRECT_MODELED_SOIL_SAMPLE',analyte:'NMIN_N',unit:'kg_N/ha',depth_top_cm:0,depth_bottom_cm:60,distance_from_row_cm:17,representative:true,phase_at_sampling:'V3_V4',value:nmin,independent_observation_ref:c.admission.source_event_ref},
 credits:{...ev,ref:record('credit-ref'),observed_at_ms:650,basis:'BROADCAST_EQUIVALENT_EFFECTIVE_N_KG_HA',complete:true,excludes_sampled_n:true,soil_sample_ref:record('soil-ref'),other_committed_effective_n_kg_ha:0,residual_n_kg_ha:0,entries:[{source_ref:{fact_id:receipt_id,content_sha256:digest(receipt)},modeled_day:'2030-04-01',observed_at_ms:200,kind:'BASE_N',simulated_base_receipt_id:receipt_id,disposition:'IN_SAMPLE_EXCLUDED',effective_n_kg_ha:10,verification_ref:record('base-credit-verification')}]},
 previous_base_receipts:[receipt],access:{...ev,observed_at_ms:800,ref:record('access'),field_access:'ACCESS_REVIEW_AVAILABLE',weather_access:'WEATHER_REVIEW_AVAILABLE',operation:'N_TOP_REVIEW_ONLY',windows:[{start_ms:1000,end_ms:1500}],field_access_ref:record('field'),weather_ref:record('weather')},resources:res};
}

const pdf='39fed62a2d9edeb8287e61aa8b4c8279f24eb3b245f363654e22742ea4dd68ec',full={...scope,program_fact_id};
function sourceFixture(nmin=80){
 const i=fixture(nmin),r=project(i);if(nmin<175)assert.equal(r.status,'CONDITIONAL_REVIEW_SLOT');
 const source_ref='synthetic-model-n-top-work',admission={...f,scope:full,schema:'geox.local-owner-n-top-modeled-work.v1',decision:'AUTHORIZE_N_TOP_MODELED_WORK_ONLY',status:'ACTIVE',approval_ref:'owner-n-top-work',
  engineering_source_ref:source_ref,source_version:'CBGV2026-DIRECT_MODEL_N_TOP_V1',source_pdf_sha256:pdf,source_rights:'ADVICE_REUSE_ALLOWED_WITH_ATTRIBUTION',
  actor_id:'manager',consent_approval_ref:'approval',source_approval_ref:'native-n-top',science_approval_ref:'independent-n-science',nmin_semantics:'DIRECT_MODELED_MINERAL_N_INVENTORY_NO3_N_PLUS_NH4_N_KG_N_HA',
  real_method_qualification:false,scientific_qualification:'NOT_ESTABLISHED',max_quantity:3000,max_cost:2000,currency:'EUR',approved_at_ms:20,valid_until_ms:2000};
 const consent={...f,scope:full,approval_ref:'approval',owner_ref:'owner',actor_id:'manager',n_top_work_approval_ref:'owner-n-top-work',valid_until_ms:2000,
  work_limits:[{candidate_id:'TEST_ONLY_N_TOP_WORK',kind:'TOP_DRESSING_SIMULATION',quantity_unit:'KG_PRODUCT',max_quantity:3000,max_cost:2000,currency:'EUR',engineering_source_ref:source_ref}]};
 const np={...f,scientific_qualification:'NOT_ESTABLISHED',source_ref:'support-proof',source_sha256:digest('support-proof'),actual_retained_at:iso(100),program_fact_id,calendar_sha256};
 const sb={...f,scope,program_fact_id,calendar_sha256,device_id:'lab',source_lane:'SIMULATED_DEV_ONLY',source_ref:np.source_ref,source_approval_ref:'native-n-top',
  semantics:'INDEPENDENT_TEST_ONLY_N_SAMPLE_SUPPORT',representative:true,method:'DIRECT_MODELED_SOIL_SAMPLE',approved_at_ms:100,valid_until_ms:2000};
 const nutrition_source={approval_ref:'independent-n-science',raw_source_approval_ref:'native-n-top',proof:np,sample_support:{...sb,content_sha256:digest(sb)}};
 const stage=i.timeline.admissions.find(a=>a.source_event_ref===i.stage.independent_observation_ref)!;
 const pb={...f,scope:full,source_lane:'SIMULATED_DEV_ONLY',formal_eligible:false,source_ref:'phenotype-native',stage_semantics:'INDEPENDENT_DIRECT_MODELED_LEAF_STAGE_STABLE_NOT_REAL_PHENOLOGY_QUALIFICATION',
  calendar_sha256,modeled_day:d,source_approval_ref:'native-n-top',source_event_ref:stage.source_event_ref,stage_admission_sha256:stage.admission_sha256,primary_raw_fact_id:stage.primary_raw_fact_id,
  stage_device_id:stage.device_id,device_bound_at_ms:stage.device_bound_at_ms,raw_refs:stage.raw_refs,raw_fact_ids:stage.raw_refs.map(r=>r.split(':')[0]),
  leaf_collar_count:3,actual_observed_at_ms:500,actual_retained_at_ms:510,valid_until_ms:1800,next_change_not_before_ms:1800};
 const phenotype={...pb,proof_sha256:digest(pb)};
 let live=true;
 const input:ModeledNTopQualificationInputV1={review_input:i,review:r.status==='CONDITIONAL_REVIEW_SLOT'?r:null,consent,admission,nutrition_source,phenotype,wall_now_ms:now,
  assertReviewCurrent:()=>live,assertPhenotypeCurrent:()=>live,assertAdmissionCurrent:()=>live,assertNutritionCurrent:()=>live};
 return {input,stop(){live=false;}};
}
const sealPhenotype=(p:any,change:any)=>{const {proof_sha256,...b}=p,x={...b,...change};return {...x,proof_sha256:digest(x)};};
test('exact original N_TOP review and independent modeled phenotype permit only bounded modeled qualification, stable identity across polls',()=>{
 const {input}=sourceFixture(),o=qualify(input);
 assert.equal(o.status,'MODEL_N_TOP_QUALIFIED',o.reason??undefined);if(o.status!=='MODEL_N_TOP_QUALIFIED')return;
 assert.equal(o.application_schedule_established,false);assert.equal(o.scientific_timing_established,false);
 assert.equal(o.qualification.real_method_qualification,false);
 assert.equal(o.qualification.model_qualification,'MODEL_N_TOP_WINDOW');
 assert.equal(o.qualification.quantity,2600);assert.equal(o.qualification.review_sha256,input.review!.review_sha256);
 assert.ok(o.qualification.window.end_ms<input.phenotype.next_change_not_before_ms);
 assert.deepEqual(qualify({...input,wall_now_ms:950}),o);
});
test('expiry, V6 boundary, foreign scope/source, method claim, unavailable full amount, and missing/revoked proof HOLD',()=>{
 const {input,stop}=sourceFixture();
 for(const bad of [
  {...input,wall_now_ms:1800},
  {...input,phenotype:sealPhenotype(input.phenotype,{leaf_collar_count:6})},
  {...input,phenotype:sealPhenotype(input.phenotype,{valid_until_ms:1100,next_change_not_before_ms:1100})},
  {...input,phenotype:sealPhenotype(input.phenotype,{scope:{...full,field_id:'foreign'}})},
  {...input,phenotype:sealPhenotype(input.phenotype,{source_approval_ref:'foreign'})},
  {...input,phenotype:{...input.phenotype,actual_retained_at_ms:520}},
  {...input,admission:{...input.admission,method_profile_id:'fake-lab',method_crosswalk_status:'VERIFIED'}},
  {...input,admission:{...input.admission,real_method_qualification:true}},
  {...input,admission:{...input.admission,source_pdf_sha256:digest('wrong')}},
  {...input,admission:{...input.admission,max_quantity:100}},
  {...input,review:{...input.review,reference_quantity:100}},
  {...input,nutrition_source:{...input.nutrition_source,sample_support:{...input.nutrition_source.sample_support,method:'NMIN_KCL_1M'}}},
 ])assert.equal(qualify(bad as ModeledNTopQualificationInputV1).status,'HOLD');
 stop();assert.equal(qualify(input).status,'HOLD');
});
test('complete exact model Nmin at economic threshold is a source-specific no-work finding, not absent evidence',()=>{
 const {input}=sourceFixture(175),o=qualify(input);assert.equal(o.status,'NO_WORK_BY_CBGV_RULE',o.reason??undefined);
 assert.equal(o.qualification,null);assert.equal(o.action_authority,false);
 assert.equal(qualify({...input,assertNutritionCurrent:()=>false}).status,'HOLD');
});
