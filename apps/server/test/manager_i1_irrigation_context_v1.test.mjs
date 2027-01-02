import test from 'node:test';
import assert from 'node:assert/strict';
import {builtinCropSkillV1} from '../../../packages/crop-skills/src/index.ts';
import {semanticHashV1} from '../src/domain/twin_runtime/canonical_identity_v1.ts';
import {digest} from '../src/domain/field/soil_csv_p2_v1.ts';
import {validateCustomerScalarRuntimeConfigV1} from '../src/domain/twin_runtime/customer_scalar_runtime_config_v1.ts';
import {executeCustomerHourlyWaterBalanceV1} from '../src/domain/soil_water/hourly_water_balance_v1.ts';
import {assimilateCustomerScalarTestV1} from '../src/domain/soil_water/customer_scalar_assimilation_v1.ts';
import {executeCustomerPure72hForecastV1} from '../src/domain/twin_runtime/pure_72h_forecast_math_v1.ts';
import {resolveManagerObservedModelMaizeStageKcV1} from '../src/domain/decision/manager_observed_model_maize_stage_kc_v1.ts';
import {resolveManagerIrrigationStageKcV1} from '../src/domain/decision/manager_raw_irrigation_composition_v1.ts';
import {evaluateMaizeIrrigationReferenceV1,FAO56_2025_STANDARD_REFERENCE_PINS_V1 as rev1} from '../src/domain/agronomy/maize-irrigation-reference-v1.mjs';
import {createCustomerAdmittedIrrigationV1} from '../../../scripts/product/e2e01/customer-admitted-irrigation.mjs';
import {customerWorkspaceProfile} from '../../../scripts/product/e2e01/contract.mjs';
import {evaluateProductionScienceV1} from '../src/domain/decision/manager_production_science_v1.ts';
import {composeCustomerScienceReadersV1} from '../src/domain/decision/manager_customer_science_composition_v1.ts';
import {composeManagerI1AdmittedIrrigationContextV1 as compose} from '../../../scripts/product/e2e01/manager-i1-irrigation-context.mjs';

const H=Date.parse('2026-06-15T10:00:00.000Z'),h=3600000,iso=(t)=>new Date(t).toISOString();
const subject='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const policy={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',
 subject,farm_name:'TEST_ONLY I1 source context',revision:1,status:'ACTIVE',create_status:'ACTIVE',approval_ref:'fixture-owner',
 expires_at:iso(H+10*h),field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','READ_PRODUCTION_INPUTS','READ_DECISION_BASIS','CAPTURE_DECISION_BASIS']};
const profile=customerWorkspaceProfile(policy,subject);
const scope={...profile.scope,field_id:profile.field_id,season_id:'season',zone_id:'zone'};
const program={fact_id:'program-fact',source:'manager/field-program/v1',occurred_at:iso(H-h),payload:{...scope,program_id:'program',status:'DRAFT',crop_code:'CORN',crop_skill_snapshot:builtinCropSkillV1('CORN'),targets:{planned_area_ha:20,yield_target_basis:{product_type:'GRAIN_MAIZE'}}}};
const fullScope={...scope,program_id:program.payload.program_id,program_fact_id:program.fact_id};
const cutoff=iso(H+1000),end=iso(H+72*h);
const signed=body=>({...body,content_sha256:semanticHashV1(body)});
const reSigned=(record,patch)=>{const {content_sha256,...b}=record;return signed({...b,...patch});};
const sr=(name,body)=>({source_ref:'test:'+name,source_sha256:semanticHashV1(body)});
const mk=(name,value)=>({ref:'test:'+name,hash:semanticHashV1(value)});

// D17 already tested this independently declared synthetic thermal policy and
// late-season FAO56 Kc schedule (in manager_native_science_journey_fixture).
// Reuse its semantics in an isolated contract test; this is NOT the H
// production acceptance fixture nor a real customer stage qualification.
function fixture({unresolved=false,directObserved=false,revised=false,observedVwc=.23}={}){
 const sowingDay=iso(Date.parse('2026-06-15T00:00:00.000Z')-80*24*h).slice(0,10),sowing={earliest_date:sowingDay,latest_date:sowingDay};
 const days=Array.from({length:80},(_,i)=>({local_date:iso(Date.parse(sowingDay+'T00:00:00Z')+i*24*h).slice(0,10),coverage:'COMPLETE',min_temp_f:60,max_temp_f:76}));
 const cultivar='TEST-CORN-FAO',thermalScope={tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id,season_id:scope.season_id,program_fact_id:program.fact_id,boundary_version:'1',boundary_sha256:digest('independent-test-boundary')};
 const policy={maturity_gdu:1600,conservative_r5_reference_min_remaining_gdu:400};
 const tsrc={scope:thermalScope,history_semantics:'FIELD_BOUND_HISTORICAL_LOCAL_DAY_EXTREMA_F',approval_ref:'TEST_ONLY-thermal-source-admission',available_at:iso(H),valid_until:end,local_time_zone:'UTC',days,history_ref:sr('history',days),admitted_context_sha256:digest({thermalScope,days,sowing,policy}),
  actual_sowing:{...sowing,crop_code:'CORN',cultivar_id:cultivar,...sr('test-retained-sowing',{scope,sowing,cultivar})},
  cultivar_stage_policy:{cultivar_id:cultivar,policy,...sr('cultivar-policy',policy)},
  stage_qualification:{semantics:'EXACT_FIELD_REGION_CULTIVAR_THERMAL_POLICY',zone_id:scope.zone_id,region_id:'TEST_ONLY-region',crop_code:'CORN',cultivar_id:cultivar,boundary_sha256:thermalScope.boundary_sha256,method_id:'CORN_BASE50_DAILY_EXTREMA_CAP86_FLOOR50_V1',stage_system:'CORN_RESIDUAL_TO_MATURITY_MODEL_V1',region_ref:sr('region',thermalScope),cultivar_identity_ref:sr('identity',cultivar),method_ref:sr('method',policy),uncertainty_ref:sr('uncertainty','TEST_ONLY-temporal-range'),available_at:iso(H),valid_from:iso(H),valid_until:end}};
 const thermal={scope:thermalScope,crop_code:'CORN',thermal_method_id:'CORN_BASE50_DAILY_EXTREMA_CAP86_FLOOR50_V1',cultivar_id:cultivar,season_start:sowingDay,season_end:'2026-10-01',manager_sowing:null,source:tsrc,as_of:iso(H)};
 const mapping={R5_DENT_OR_LATER_PRE_R6_MODEL_ESTIMATE:['LATE_SEASON']},schedule=[{stage_code:'LATE_SEASON',kc:.6}];
 const {zone_id,...scopeWithoutZone}=scope;
 const identity={scope:{...scopeWithoutZone,program_id:program.payload.program_id},program_fact_id:program.fact_id,crop_code:'CORN',cultivar_id:cultivar,thermal_method_id:thermal.thermal_method_id,season_start:thermal.season_start,season_end:thermal.season_end};
 let cropWaterUse={identity,boundary_version:thermalScope.boundary_version,boundary_sha256:thermalScope.boundary_sha256,thermal,waterUse:{scope,available_at:iso(H),valid_until:end,ref:mk('water-use',{mapping,schedule}),mapping,schedule}};
 let stage=resolveManagerIrrigationStageKcV1({program,scope,asOf:iso(H),until:end,observedAt:iso(H),thermal,modeled:null,waterUse:cropWaterUse.waterUse});
 assert(stage,'expected existing thermal projection');assert.equal(stage.kc.stage_code,'LATE_SEASON');assert.equal(stage.kc.kc,.6);
 let directPorts={};if(directObserved){
 const directFlags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false,source_lane:'SIMULATED_DEV_ONLY'},seal=body=>({...body,content_sha256:digest(body)});
 const cropIdentity={scope:fullScope,crop_code:'CORN',cultivar_id:'TEST-MB-HYBRID',seed_fact_id:'saved-photo',seed_label_sha256:digest('original seed photo'),maturity_system:'CHU',maturity_value:'2200'};
 cropIdentity.program_fact_id=program.fact_id;
 const proof={sowing_effect_ref:'actual-retained-model-effect',sowing_effect_sha256:digest('effect'),sowing_receipt_id:'receipt',sowing_effect_retained_at_ms:H-3600000},receipt={receipt_id:'receipt'};
 const anchor={scope:fullScope,program_fact_id:program.fact_id,sowing_receipt_sha256:digest(receipt),sowing_effect_proof:proof};
 const settledSnapshot=seal({anchor,source_context_sha256:digest(anchor),sowing_receipt:receipt,sowing_effect_proof:proof,identity:cropIdentity,logical_as_of:'2027-07-01T12:00:00.000Z',days:[{actual_retained_at_ms:H-10000}],valid_until_ms:H+60000,source_semantics:'INDEPENDENT_POST_SETTLEMENT_MODELED_ENVIRONMENT_NOT_ACTUAL_WEATHER',...directFlags});
 const phenotype=seal({scope:fullScope,program_fact_id:program.fact_id,region:'CA-MB',crop_code:'CORN',product_type:'GRAIN_MAIZE',...Object.fromEntries(['cultivar_id','seed_fact_id','seed_label_sha256','maturity_system','maturity_value'].map(z=>[z,cropIdentity[z]])),settled_source_snapshot_sha256:settledSnapshot.content_sha256,sowing_effect_ref:proof.sowing_effect_ref,sowing_effect_sha256:proof.sowing_effect_sha256,model_logical_day:'2027-07-01',source_method_id:'MANITOBA_DIRECT_MODEL_R1_CANOPY_FROZEN_MID_KC_V1',semantics:'INDEPENDENT_CURRENT_MODELED_R1_CANOPY_OBSERVATION_NOT_REAL_PHENOLOGY',mb_phenology_source_sha256:'d97f99709fa5db8c6b2b49f1420c9b8d57de4af9aed677576b61ba84edaa99e2',cap09_mapping_sha256:'ffda0cb23c0e0ec81b04288a269b219b2383048c2fad13397d44a526e6ab0b7b',source_ref:'retained-source',source_approval_ref:'independent-phenology',source_evidence_sha256:digest('raw'),actual_observed_at_ms:H-9000,actual_retained_at_ms:H-8000,valid_until_ms:H+60000,stage_transition_not_before_ms:Date.parse(end),stability_support_ref:'independent stability',stability_support_sha256:digest('forecast support'),representative_model_support:true,representative_support_ref:'independent representative support',representative_support_sha256:digest('support'),sample_count:20,silks_visible_outside_husk_count:20,tassels_fully_emerged_count:20,dent_count:0,black_layer_count:0,senescent_leaf_count:0,row_leaf_intermingling_observed:true,near_complete_soil_shading_observed:true,green_canopy_active:true,harvest_or_termination_observed:false,raw_refs:[1,2,3].map(x=>({ref:'raw'+x,sha256:digest(x)})),...directFlags});
 const waterUse={scope,available_at:iso(H),valid_until:end,ref:{ref:'test:existing-water',hash:'sha256:'+digest('existing-water')},mapping:{R1_SILKING:['MID_SEASON']},schedule:[{stage_code:'MID_SEASON',kc:1.2}]};
 const standardReference=seal({scope:fullScope,program_fact_id:program.fact_id,region:'CA-MB',cultivar_id:cropIdentity.cultivar_id,phenotype_sha256:phenotype.content_sha256,semantics:'INDEPENDENT_TEST_ONLY_FAO56_STANDARD_MODEL_CLIMATE_NOT_ACTUAL_WEATHER',source_method_id:'FAO56-GRAIN-MAIZE-ROOT-ZONE-REFERENCE',rights_status:'EXISTING_TEST_ONLY_REFERENCE_NOT_COMMERCIAL_CLEARANCE',source_ref:'standard-source',source_approval_ref:'independent-model-standard',source_evidence_sha256:digest('original climate model assumptions'),rh_min_pct:45,wind_speed_m_s:2,kc_mid:1.2,actual_retained_at_ms:H-5000,valid_until_ms:H+60000,standard_model_support_until_ms:Date.parse(end),water_use_ref:waterUse.ref.ref,water_use_sha256:waterUse.ref.hash.slice(7),...directFlags,...(revised?rev1:{})});

 const direct={settledSnapshot,phenotype,cropIdentity,standardReference};
 const evidence={settledSnapshot,phenotype,cropIdentity};
 cropWaterUse={identity:cropIdentity,boundary_version:thermalScope.boundary_version,boundary_sha256:thermalScope.boundary_sha256,direct,waterUse};
 directPorts={assertDirectObservedEvidenceCurrent:x=>digest(x)===digest(evidence),assertDirectStandardReferenceCurrent:(k,u)=>digest(k)===digest(standardReference)&&digest(u)===digest(waterUse)};
 stage=resolveManagerObservedModelMaizeStageKcV1({program,scope,asOf:iso(H),until:end,...direct,waterUse,assertSettledCurrent:x=>digest(x)===digest(settledSnapshot),assertPhenotypeCurrent:x=>digest(x)===digest(phenotype),assertCropIdentityCurrent:x=>digest(x)===digest(cropIdentity),assertWaterUseCurrent:(u,k)=>directPorts.assertDirectStandardReferenceCurrent(k,u)});
 assert(stage);assert.equal(stage.kc.stage_code,'MID_SEASON');
 }
 const param=(value,definition)=>({value,definition,source_ref:'test:virtual-soil-setup'});
 const config={schema_version:'mcft_customer_scalar_runtime_config_v1',test_only:true,scope,effective_from:iso(H-h),effective_until:end,crop_stage_code:unresolved?'TEST_STAGE':stage.kc.stage_code,crop_context_ref:unresolved?'test:generic-math':stage.stageRef.ref,kc_decimal:unresolved?'1.000000':stage.kc.kc.toFixed(6),
  support:{kind:'SINGLE_EFFECTIVE_ROOT_ZONE',soil_type:'TEST_ONLY virtual mineral soil',support_ref:'test:virtual-root-zone-support'},
  hydraulic:{root_depth_mm:param('1000.000000','Root depth'),field_capacity_fraction:param('0.310000','Field capacity'),wilting_point_fraction:param('0.190000','Wilting point'),saturation_fraction:param('0.450000','Saturation')},
  dynamics:{runoff_fraction:'0.000000',drainage_coefficient_per_hour:'0.100000',structural_process_stddev_mm_per_hour:'0.010000',rainfall_relative_stddev:'0.100000',crop_et_relative_stddev:'0.100000',executed_irrigation_relative_stddev:'0.100000'},dynamics_source_ref:'test:virtual-soil-setup',parameter_uncertainty:'UNKNOWN_NOT_PROPAGATED'};
 const c=validateCustomerScalarRuntimeConfigV1(config);
 const historical={interval_start:iso(H-h),interval_end:iso(H),available_at:iso(H),rainfall_mm:'0.000000',et0_mm:'0.250000',rainfall_source_ref:'test:historical-weather',et0_source_ref:'test:historical-et0',irrigation_zero_source_ref:'test:no-action'};
 const previous={config_hash:c.config_hash,logical_time:iso(H-h),state_ref:'test:previous',storage_mm:(observedVwc*1000).toFixed(6),storage_variance_mm2:'25.000000000000'};
 const prior=executeCustomerHourlyWaterBalanceV1({customer_config:config,previous,interval_start_exclusive:historical.interval_start,interval_end_inclusive:historical.interval_end,gross_rainfall_mm_decimal:historical.rainfall_mm,historical_et0_mm_decimal:historical.et0_mm,crop_stage_code:config.crop_stage_code,kc_decimal:config.kc_decimal,rainfall_source_ref:historical.rainfall_source_ref,et0_source_ref:historical.et0_source_ref,irrigation_zero_source_ref:historical.irrigation_zero_source_ref});
 const observation={test_only:true,scope,source_record_id:'test:obs-native',binding_id:'test:retained-synthetic-binding',observed_at:iso(H-300000),available_at:iso(H-299000),value_fraction:observedVwc,quality_status:'PASS',support:{kind:'SYNTHETIC_ROOT_ZONE_MEAN',root_zone_depth_mm:'1000.000000',support_ref:config.support.support_ref}};
 const operator={test_only:true,kind:'SYNTHETIC_ROOT_ZONE_MEAN_H1_V1',binding_id:observation.binding_id,support_ref:config.support.support_ref,observation_variance:.000025,variance_source_ref:'test:variance',effective_from:iso(H-h),effective_until:end};
 const update=assimilateCustomerScalarTestV1({customer_config:config,prior,observation,operator});assert.equal(update.status,'APPLIED_SYNTHETIC_ROOT_ZONE_MEAN');
 const state=update.applied_state;
 const forcing=Array.from({length:72},(_,i)=>({horizon_hour:i+1,interval_start:iso(H+i*h),interval_end:iso(H+(i+1)*h),target_time:iso(H+(i+1)*h),precipitation_assumption_mm:'0.000000',et0_assumption_mm:'0.250000',crop_stage_code:config.crop_stage_code,kc:config.kc_decimal,weather_source_ref:'test:virtual-weather',et0_source_ref:'test:virtual-et0',available_at:iso(H-h),issued_at:iso(H-h)}));
 const forecast=executeCustomerPure72hForecastV1({customer_config:config,source:state,forcing});
 const source={fact_id:'retained-closed-hour-source-fact',body:signed({scope:fullScope,source_approval_ref:'root-zone-admission',boundary_version:'1',boundary_sha256:thermalScope.boundary_sha256,logical_time:iso(H),actual_retained_at:iso(H-1000),valid_until_ms:H+2*h,test_only:true,production_hold:true,physical_execution:false,source_lane:'SIMULATED_DEV_ONLY',customer_config:config,historical,future:forcing,...(directObserved?{stageKc:{modeledReference:stage.modeledReference,settled_source_snapshot_sha256:stage.settled_source_snapshot_sha256,settled_stage_evidence_sha256:stage.settled_stage_evidence_sha256,settled_stage_method_id:stage.settled_stage_method_id}}:{}),observation_receipt:{raw_fact_id:'raw-native',observation_fact_id:'obs-native',actual_commit_ack_at:observation.available_at}})};
 // This unit deliberately has no PostgreSQL; native object record hashes
 // represent fixture envelope identities. The real caller must read the
 // exact pair using its original verified DB repository.
 const record=(type,x)=>({object_ref:'mcft_customer_'+type+'_'+semanticHashV1(x).slice(7,31),object_hash:semanticHashV1(x),source_fact_ref:'fact_mcft_customer_'+type+'_'+semanticHashV1(x).slice(7,31),logical_time:iso(H)});
 const sr0=record('state',state),fr0=record('forecast',forecast);
 const pair={schema_version:'mcft_customer_native_runtime_read_v1',request_scope:scope,runtime_chain_id:'test:i1-plan-isolated-unit',status:'TEST_ONLY_NOT_FOR_OPERATIONAL_USE',test_only:true,formal_eligible:false,production_eligible:false,state_record:sr0,forecast_record:fr0,state,forecast,scenario_config:config,selected_evidence_refs:[source.fact_id,'raw-native','obs-native']};
 const exact_pair={state_record_ref:sr0.object_ref,state_record_hash:sr0.object_hash,forecast_record_ref:fr0.object_ref,forecast_record_hash:fr0.object_hash};
 const scientific_admission=signed({purpose:'I1_FAO56_REFERENCE_ONLY_TEST_ONLY',scope:fullScope,test_only:true,production_hold:true,physical_execution:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED',source_lane:'SIMULATED_DEV_ONLY',approval_ref:'independent-simulated-science-admission',source_approval_ref:source.body.source_approval_ref,source_fact_id:source.fact_id,source_content_sha256:source.body.content_sha256,admitted_at:cutoff,valid_until:iso(H+h),config_hash:c.config_hash,runtime_chain_id:pair.runtime_chain_id,exact_pair,forcing_hash:forecast.forcing_hash,forecast_hash:forecast.forecast_hash,crop_water_use_sha256:semanticHashV1(cropWaterUse),
  scientific_support:{hydraulic_semantics:'EFFECTIVE_ROOT_ZONE_FC_PWP_STORAGE_MM',hydraulic_support_ref:config.support.support_ref,stage_status:'RESOLVED',stage_basis:'INDEPENDENT_RETAINED_CROP_WATER_USE_PROJECTION_TEST_ONLY',stage_code:config.crop_stage_code,stage_ref:config.crop_context_ref,stage_projection_hash:stage.stageRef.hash,kc_projection_hash:stage.kcRef.hash,kc_semantics:'RESOLVED_STAGE_SINGLE_CROP_COEFFICIENT',kc_decimal:config.kc_decimal,et0_semantics:'FAO56_GRASS_PM_HOURLY_ET0_RAIN_MM',depletion_semantics:'END_OF_DAY_NO_ACTION_FORECAST',valid_from:iso(H),valid_until:end}});
 // Explicit independent fixture authority. Not an actual source grant.
 let enabled=true;
 return {program,source,pair,scientific_admission,cropWaterUse,decision_cutoff:cutoff,assertScientificAdmission:a=>enabled&&a.content_sha256===scientific_admission.content_sha256,...directPorts,revoke:()=>enabled=false};
}
test('original retained crop/thermal projection and computed exact hourly native pair project two complete future daily intervals; original ADR reference consumes them',()=>{
 const i=fixture(),r=compose(i);
 assert.equal(r.status,'COMPOSED_REFERENCE_CONTEXT_TEST_ONLY',JSON.stringify(r));
 assert.equal(r.context.daily_points.length,2);
 assert.deepEqual(r.context.daily_points.map(x=>x.day_start),[iso(H+24*h),iso(H+48*h)]);
 assert.deepEqual(r.context.daily_points.map(x=>x.et0_mm_day),[6,6]);
 assert.deepEqual(r.context.daily_points.map(x=>x.depletion_mm),[48,72].map(h=>Number(i.pair.forecast.points[h-1].depletion_from_field_capacity_mm)));
 assert.equal(r.context.root_depth_cm,100);assert.equal(r.context.taw_mm,120);
 const adr=evaluateMaizeIrrigationReferenceV1({test_only:true,program,scope,decision_cutoff:cutoff,context:r.context});
 assert.equal(adr.status,'REFERENCE_EVALUATED',JSON.stringify(adr));
 assert.equal(adr.gross_depth_mm,null);assert.equal(adr.scientific_qualification,'NOT_ESTABLISHED');assert.equal(adr.action_authority,false);
 assert.equal(adr.points.length,2);assert.equal(adr.candidate_work[0].kind,'IRRIGATION_REVIEW');
 assert.equal(adr.points[0].depletion_mm,r.context.daily_points[0].depletion_mm);
 assert.equal(compose(i).context_sha256,r.context_sha256);
 i.revoke();assert.equal(compose(i).reason,'I1_IRRIGATION_SCIENTIFIC_ADMISSION_NOT_CURRENT');
});
test('H-style TEST_STAGE generic fixture remains numerically valid but cannot become a scientific work candidate',()=>{
 const i=fixture({unresolved:true});assert.equal(i.pair.forecast.points.length,72);
 assert.equal(compose(i).reason,'I1_IRRIGATION_STAGE_KC_ET0_HYDRAULIC_APPLICABILITY_NOT_ESTABLISHED');
});
test('missing separate admission, wrong scope, changed source/pair, tampered hourly output, missing retained thermal, and revoked source hold',()=>{
 const i=fixture();
 for(const bad of [
  {...i,scientific_admission:undefined},
  {...i,scientific_admission:reSigned(i.scientific_admission,{approval_ref:i.source.body.source_approval_ref})},
  {...i,program:{...program,fact_id:'different-program'}},
  {...i,pair:{...i.pair,state_record:{...i.pair.state_record,object_hash:'sha256:'+'0'.repeat(64)}}},
  {...i,source:{...i.source,body:{...i.source.body,valid_until_ms:H+3*h}}},
  {...i,pair:{...i.pair,forecast:{...i.pair.forecast,points:[{...i.pair.forecast.points[0],depletion_from_field_capacity_mm:'1.000000'},...i.pair.forecast.points.slice(1)]}}},
  {...i,cropWaterUse:undefined},
  {...i,decision_cutoff:iso(H+4*h)},
 ])assert.equal(compose(bad).status,'HOLD');
});

for(const kind of ['thermal','direct-reviewed-2025'])test('existing admitted-irrigation source reader and production-science entry consume composed retained bytes ('+kind+'); source revoke rejects',async()=>{
 const i=kind==='thermal'?fixture():fixture({directObserved:true,revised:true}),r=compose(i);assert.equal(r.status,'COMPOSED_REFERENCE_CONTEXT_TEST_ONLY');
 const a={...profile.scope,field_id:profile.field_id,actor_id:'fdw_'+subject,mapping_version:'fdw-local-mapping-v1',action:'CAPTURE_DECISION_BASIS',valid_until_ms:H+h};
 const selection={purpose:'TEST_ONLY_TRACE_CAPTURE_AND_READ',approval_ref:i.scientific_admission.approval_ref,actor_id:a.actor_id,mapping_version:a.mapping_version,
  valid_from:cutoff,valid_until:i.scientific_admission.valid_until,scope,mcft:{runtime_chain_id:i.pair.runtime_chain_id,exact_pair:i.scientific_admission.exact_pair}};
 const {valid_from,valid_until,...id}=selection;
 const trace={approval_ref:selection.approval_ref,selection_identity:digest(id),authority_state:'TRACE_ONLY',action_authority:false,adr:null,
  mcft:{scope,runtime_chain_id:i.pair.runtime_chain_id,state_record:i.pair.state_record,forecast_record:i.pair.forecast_record,
   semantics:'TEST_ONLY_NATIVE_PAIR_TRACE_NOT_DECISION_QUALIFIED',freshness:'NOT_ESTABLISHED',action_authority:false}};
 const row={mode:'CURRENT',program_fact_id:program.fact_id,context_sha256:r.context_sha256,selection};
 const adapter=createCustomerAdmittedIrrigationV1({testOnly:true,subject,readPolicy:()=>policy,readAdmissions:()=>[row],readContext:hash=>hash===r.context_sha256?r.context_bytes:null,
  assertAuthority(){},assertCurrentAdmission:(_a,_p,x)=>digest(x)===digest(row)&&i.assertScientificAdmission(i.scientific_admission),clock:()=>Date.parse(cutoff)});
 const reader=composeCustomerScienceReadersV1(async()=>null,undefined,adapter.readInputs);
 const e={decision_cutoff:cutoff,input_sha256:digest('test-evidence'),product_type:'GRAIN_MAIZE',crop_code:'CORN'};
 const out=await evaluateProductionScienceV1(a,program,e,trace,reader);
 assert.equal(out.result.results.irrigation.status,'REFERENCE_EVALUATED');assert.equal(out.result.results.irrigation.gross_depth_mm,null);
 if(kind==='direct-reviewed-2025')assert.equal(out.result.results.irrigation.source.table_p_at_5_mm_day,.50);
 assert.ok(out.result.candidates.some(x=>x.candidate_id==='IRRIGATION_REVIEW'));assert.equal(out.result.production_eligible,false);assert.equal(out.result.action_authority,false);assert.equal(out.result.results.irrigation.points.length,2);
 assert.ok(out.selection.some(x=>x.role==='irrigation.source_bundle'&&x.sha256===r.context_sha256));
 i.revoke();await assert.rejects(evaluateProductionScienceV1(a,program,e,trace,reader),/CUSTOMER_IRRIGATION_SOURCE_NOT_CURRENT/);
});

async function samePlanScienceFixture(beforeReadInputs,mode='CAPTURE'){
 const {productionReferenceSummary}=await import('../src/domain/decision/manager_decision_time_basis_v1.ts');
 const a={...profile.scope,field_id:profile.field_id,actor_id:'fdw_'+subject,mapping_version:'fdw-local-mapping-v1',action:mode==='CURRENT'?'READ_DECISION_BASIS':'CAPTURE_DECISION_BASIS',valid_until_ms:H+h};
 const {zone_id,...scoped}=scope;const runScope={...scoped,program_id:program.payload.program_id};
 let input=fixture({directObserved:true,revised:true});
 const resultFor=async()=>{
  const composed=input&&compose(input);
  let reader=composeCustomerScienceReadersV1(async()=>null,undefined,async()=>null),trace=null;
  if(composed?.status==='COMPOSED_REFERENCE_CONTEXT_TEST_ONLY'){
   const selection={purpose:'TEST_ONLY_TRACE_CAPTURE_AND_READ',approval_ref:input.scientific_admission.approval_ref,actor_id:a.actor_id,mapping_version:a.mapping_version,valid_from:cutoff,valid_until:input.scientific_admission.valid_until,scope,mcft:{runtime_chain_id:input.pair.runtime_chain_id,exact_pair:input.scientific_admission.exact_pair}};
   const {valid_from,valid_until,...identity}=selection;
   trace={approval_ref:selection.approval_ref,selection_identity:digest(identity),authority_state:'TRACE_ONLY',action_authority:false,adr:null,mcft:{scope,action_authority:false,runtime_chain_id:input.pair.runtime_chain_id,state_record:input.pair.state_record,forecast_record:input.pair.forecast_record,semantics:'TEST_ONLY_NATIVE_PAIR_TRACE_NOT_DECISION_QUALIFIED',freshness:'NOT_ESTABLISHED'}};
   const row={mode:'CURRENT',program_fact_id:program.fact_id,context_sha256:composed.context_sha256,selection};
   const selectedInput=input;
   const adapter=createCustomerAdmittedIrrigationV1({testOnly:true,subject,readPolicy:()=>policy,readAdmissions:()=>[row],readContext:hash=>hash===composed.context_sha256?composed.context_bytes:null,assertAuthority(){},assertCurrentAdmission:(_a,_p,x)=>input===selectedInput&&digest(x)===digest(row)&&selectedInput.assertScientificAdmission(selectedInput.scientific_admission),clock:()=>Date.parse(cutoff)});
   reader=composeCustomerScienceReadersV1(async()=>null,undefined,async(...args)=>{await beforeReadInputs?.();return adapter.readInputs(...args);});
  }
  const out=await evaluateProductionScienceV1(a,program,{decision_cutoff:cutoff,input_sha256:digest('three-state-same-plan'),product_type:'GRAIN_MAIZE',crop_code:'CORN'},trace,reader,undefined,mode);
  return {...out.result,status:'CURRENT_REFERENCE_PREVIEW',test_only:true,production_eligible:false,persisted:false,action_authority:false,reference_summary:productionReferenceSummary(out.result.results,program.fact_id)};
 };
 const readSnapshot=async()=>({scope:runScope,program_fact_id:program.fact_id,program_status:'DRAFT',test_only:true,action_authority:false,production_plan:{program_fact_id:program.fact_id,season_id:scope.season_id,sources:{current_science_preview:await resultFor()}}});
 return {runScope,readSnapshot,setSource:x=>{input=x;}};
}

test('same plan yields need, below threshold, and evidence missing from original modeled root observations and science, not scripted FOP decisions',async()=>{
 const {createManagerAutonomousReferenceLoopV1}=await import('../src/services/manager_autonomous_reference_loop_v1.ts');
 const {runScope,readSnapshot,setSource}=await samePlanScienceFixture();
 let clock=Date.parse(cutoff),checkpoint=null;
 const loop=createManagerAutonomousReferenceLoopV1({scope:runScope,approval_ref:'same-plan-three-state',valid_until_ms:clock+30000,interval_ms:1000,test_only:true,production_hold:true},{clock:()=>clock,grantCurrent:async()=>true,readCheckpoint:async()=>checkpoint,persist:async(rev,cp)=>{assert.equal(rev,checkpoint?.revision??0);checkpoint=cp;},readSnapshot});
 try{
  const need=await loop.tick('independent-dry-observation');assert(need.candidate_ids.includes('IRRIGATION_REVIEW'),JSON.stringify(need));assert.equal(need.reason,'IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED');
  setSource(fixture({directObserved:true,revised:true,observedVwc:.29}));clock+=1000;
  const no=await loop.tick('independent-wet-observation');assert.equal(no.reason,'BELOW_REFERENCE_THRESHOLD_RECHECK');assert.equal(no.candidate_ids.length,0);
  setSource(null);clock+=1000;
  const missing=await loop.tick('independent-source-loss');assert.equal(missing.reason,'NO_APPLICABLE_CURRENT_IRRIGATION_REFERENCE');assert.equal(missing.candidate_ids.length,0);
  for(const cp of [need,no,missing]){assert.equal(cp.program_fact_id,program.fact_id);assert.equal(cp.action_authority,false);}
  console.log('D137_SAME_PLAN_THREE_SCIENCE_STATES',{need:need.reason,below:no.reason,missing:missing.reason,scope:'original model math and FOP reference loop, isolated source fixture',physical_execution:false});
 }finally{loop.stop();}
});

test('direct observed independent source uses existing exact I1 state+forecast/ADR, no CHU GDU conversion; missing/revoked/cross source fails closed',()=>{const f=fixture({directObserved:true}),r=compose(f);assert.equal(r.status,'COMPOSED_REFERENCE_CONTEXT_TEST_ONLY',r.reason);assert.equal(r.context.daily_points.length,2);assert.ok(r.context.daily_points.every(d=>d.stage_code==='MID_SEASON'&&d.kc===1.2));for(const patch of [{assertDirectObservedEvidenceCurrent:()=>false},{assertDirectStandardReferenceCurrent:()=>false},{assertDirectObservedEvidenceCurrent:undefined},{cropWaterUse:{...f.cropWaterUse,thermal:{}}}])assert.equal(compose({...f,...patch}).status,'HOLD');});

import {prepareManagerLocalI1ScientificSourceV1} from '../../../scripts/product/e2e01/manager-local-i1-scientific-source.mjs';
test('normal source selector retains independent direct world before H, reuses exact current water use, and invalidates on permission/source withdrawal',async()=>{
 const f=fixture({directObserved:true}),{standardReference,...evidence}=f.cropWaterUse.direct;
 const oldNow=Date.now,env=process.env.MCFT_I1_TEST_ONLY,oldEnv=process.env.NODE_ENV;Date.now=()=>H-5000;process.env.MCFT_I1_TEST_ONLY='1';process.env.NODE_ENV='test';
 const geometry={type:'Polygon',coordinates:[[[1,1],[1,2],[2,2],[1,1]]]},updated_ts_ms='1',nativeBoundary={updated_ts_ms,polygon_geojson_json:geometry},identityHash=digest({geometry,updated_ts_ms});
 evidence.cropIdentity={...evidence.cropIdentity,boundary_version:updated_ts_ms,boundary_sha256:identityHash};
 let currentBoundary=nativeBoundary;
 const facts=new Map(),writer={query:async(sql,args)=>{
 if(sql.includes('field_index_v1'))return {rows:[currentBoundary]};
 if(sql.includes('current_database()'))return {rows:[{db:'geox_pv02_i1_test',role:'geox_runtime_v1',session_role:'geox_runtime_v1',rolsuper:false,schema_create:false,facts_insert:true}]};
 if(sql.includes('clock_timestamp()'))return {rows:[{now:new Date(H-5000)}]};
 if(sql.includes('INSERT INTO public.facts')){const [fact_id,occurred_at,json]=args;facts.set(fact_id,{fact_id,occurred_at,source:'test-only/independent-adr-synthetic-world/v1',record_json:JSON.parse(json)});return {rows:[]};}
 if(sql.includes('FROM public.facts'))return {rows:facts.has(args[0])?[facts.get(args[0])]:[]};throw Error(sql);
 }};
 let enabled=true,standard=null,missingDirect=false,directReads=0,directReadGate=null,closedReads=0,pairReads=0;const model={scope:fullScope,actor_id:'fdw_'+profile.subject,test_only:true,production_hold:true,physical_execution:false,approval_ref:'model-consent',owner_ref:'model-owner',valid_until_ms:H+h};
 const grant={schema:'geox.local-owner-i1-synthetic-science.v1',decision:'AUTHORIZE_I1_SIMULATED_SCIENCE_REFERENCE_ONLY',status:'ACTIVE',scope:fullScope,actor_id:model.actor_id,approval_ref:'independent-science-approval',source_approval_ref:'independent-water-source',test_only:true,production_hold:true,physical_execution:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED',approved_at_ms:H-h,valid_until_ms:H+h,boundary_version:updated_ts_ms,boundary_sha256:identityHash,world:{crop_code:'CORN',product_type:'GRAIN_MAIZE',cultivar_id:evidence.cropIdentity.cultivar_id,phenology_semantics:'INDEPENDENT_DIRECT_MODEL_PHENOLOGY_WALL_RELATIVE_FORECAST_ONLY',source_ref:'test:world',water_use_ref:'test:world-water',mapping:f.cropWaterUse.waterUse.mapping,schedule:f.cropWaterUse.waterUse.schedule,et0_semantics:'FAO56_EQUIVALENT_SIM_V1_SCENARIO_ASSUMPTION_NOT_MEASURED',et0_assumption_mm_hour:'0.250000',rain_assumption_mm_hour:'0.000000',hydraulic:{root_depth_mm:'1000.000000',field_capacity_fraction:'0.310000',wilting_point_fraction:'0.190000',saturation_fraction:'0.450000'}}};
 try{
 const science=prepareManagerLocalI1ScientificSourceV1({writerPool:writer,pool:{query:writer.query},profile,readPolicy:()=>policy,consent:model,current:()=>enabled,scope:fullScope,readAdmission:()=>grant,readCurrentProgram:()=>program,readCurrentThermalIdentity:()=>{throw Error('legacy must not run')},readClosedHourSource:()=>{closedReads++;return null;},readPublishedPair:()=>{pairReads++;return null;},assertPublishedPairCurrent:()=>false,readDirectObservedEvidence:async()=>{directReads++;if(missingDirect)return null;if(directReadGate){const g=directReadGate;directReadGate=null;g.entered();await g.wait;}return evidence;},assertDirectObservedEvidenceCurrent:r=>enabled&&digest(r)===digest(evidence),readDirectStandardReference:({waterUse:u})=>{assert.equal(science.assertDirectWaterUseCurrent(u),true);const {content_sha256,...b}=standardReference,body={...b,water_use_ref:u.ref.ref,water_use_sha256:u.ref.hash.slice(7)};standard={...body,content_sha256:digest(body)};return standard;},assertDirectStandardReferenceCurrent:(r,u)=>enabled&&digest(r)===digest(standard)&&science.assertDirectWaterUseCurrent(u)});
 const req={scope:fullScope,logical_time:iso(H),source_snapshot:evidence.settledSnapshot},first=await science.readCurrentSettledStage(req);assert.ok(first,'DIRECT_ADR_ORIGINAL_CROP_BOUNDARY_PIN_MUST_MATCH_NATIVE_GEOMETRY');assert.equal(first.crop_stage_code,'MID_SEASON');assert.equal(first.kc_decimal,'1.200000');assert.equal(facts.size,1);assert.equal(science.assertCurrentSettledStage(first,evidence.settledSnapshot),true);science.clearContext();assert.equal(science.assertCurrentSettledStage(first,evidence.settledSnapshot),true);const second=await science.readCurrentSettledStage(req);assert.deepEqual(second,first);assert.equal(facts.size,1);assert.equal([...facts.values()][0].record_json.payload.boundary.boundary_sha256,digest(nativeBoundary),'MCFT native custody pin must be retained separately');
 missingDirect=true;
 assert.equal((await science.readStageKc(req)).reason,'I1_SCIENCE_DIRECT_MODELED_PHENOLOGY_NOT_CURRENT');
 assert.equal(facts.size,1);
 missingDirect=false;
 assert.deepEqual(await science.readCurrentSettledStage(req),first);
 currentBoundary={...nativeBoundary,polygon_geojson_json:{...geometry,coordinates:[[[1,1],[1,3],[2,2],[1,1]]]}};assert.equal((await science.readStageKc(req)).reason,'I1_SCIENCE_CURRENT_PROGRAM_OR_BOUNDARY_MISMATCH');assert.equal(facts.size,1);
 currentBoundary=nativeBoundary;grant.boundary_sha256=digest(nativeBoundary);assert.equal((await science.readStageKc(req)).reason,'I1_SCIENCE_CURRENT_PROGRAM_OR_BOUNDARY_MISMATCH');grant.boundary_sha256=identityHash;
 evidence.cropIdentity.boundary_sha256='a'.repeat(64);assert.equal((await science.readStageKc(req)).reason,'I1_SCIENCE_CURRENT_PROGRAM_OR_BOUNDARY_MISMATCH');evidence.cropIdentity.boundary_sha256=identityHash;assert.deepEqual(await science.readCurrentSettledStage(req),first);
 // The original scoped stage reader and the original science-context
 // refresh can coincide after the already-retained logical H. This is the
 // existing logical-clock fixture, not actual wall custody or a native pair.
 Date.now=()=>H+1000;
 let entered,release;const arrived=new Promise(ok=>entered=ok),wait=new Promise(ok=>release=ok);directReadGate={entered,wait};
 const startReads=directReads,startClosed=closedReads,startPair=pairReads,startElapsed=performance.now(),stageRead=science.readCurrentSettledStage(req);await arrived;
 const contextRead=science.refresh({logical_time:iso(H)});await new Promise(ok=>setImmediate(ok));release();
 const [currentStage,context]=await Promise.all([stageRead,contextRead]);
 console.log('ADR_SAME_H_STAGE_CONTEXT_OVERLAP',{stage_current:!!currentStage,context_reason:context.reason,direct_reads:directReads-startReads,closed_source_reads:closedReads-startClosed,pair_reads:pairReads-startPair,elapsed_ms:performance.now()-startElapsed});
 assert.deepEqual(currentStage,first,'context refresh must not cancel the same current exact stage');
 assert.equal(context.reason,'I1_SCIENCE_EXACT_PUBLISHED_PAIR_REQUIRED');assert.equal(directReads-startReads,1,'same in-flight exact H scientific derivation');assert.equal(closedReads-startClosed,1);assert.equal(pairReads-startPair,1);assert.deepEqual(science.readAdmissions({},program),[]);
 const startOverlap=async()=>{let entered,release;const arrived=new Promise(ok=>entered=ok),wait=new Promise(ok=>release=ok);directReadGate={entered,wait};const stage=science.readCurrentSettledStage(req);await arrived;return {stage,release};};
 const foreign=await startOverlap();const otherH=await science.refresh({logical_time:iso(H-h)});assert.equal(otherH.reason,'I1_SCIENCE_STAGE_READ_IN_PROGRESS');
 assert.equal((await science.readStageKc({...req,scope:{...fullScope,field_id:'wrong-field'}})).reason,'I1_SCIENCE_WRONG_STAGE_SCOPE');
 const wrongProgram=science.readStageKc({...req,program:{...program,payload:{...program.payload,field_id:'wrong-field'}}});foreign.release();assert.deepEqual(await foreign.stage,first);assert.equal((await wrongProgram).reason,'I1_SCIENCE_CURRENT_PROGRAM_OR_BOUNDARY_MISMATCH');
 const cleared=await startOverlap();const clearedContext=science.refresh({logical_time:iso(H)});await new Promise(ok=>setImmediate(ok));science.clearContext();cleared.release();assert.equal(await cleared.stage,null);assert.equal((await clearedContext).reason,'I1_SCIENCE_SOURCE_CLEARED');
 const revoked=await startOverlap();const revokedContext=science.refresh({logical_time:iso(H)});await new Promise(ok=>setImmediate(ok));enabled=false;revoked.release();assert.equal(await revoked.stage,null);assert.equal((await revokedContext).status,'HOLD');assert.equal(science.assertCurrentSettledStage(first,evidence.settledSnapshot),false);enabled=true;
 const changed=await startOverlap(),changedContext=science.refresh({logical_time:iso(H)});await new Promise(ok=>setImmediate(ok));evidence.cropIdentity.boundary_sha256='a'.repeat(64);changed.release();assert.equal(await changed.stage,null);assert.equal((await changedContext).status,'HOLD');evidence.cropIdentity.boundary_sha256=identityHash;
 assert.deepEqual(await science.readCurrentSettledStage(req),first);assert.equal(facts.size,1);
 Date.now=()=>H-5000;
 assert.deepEqual(science.readAdmissions({},program),[]);enabled=false;assert.equal(science.assertCurrentSettledStage(first,evidence.settledSnapshot),false);assert.equal(await science.readCurrentSettledStage(req),null);
 }finally{Date.now=oldNow;if(env===undefined)delete process.env.MCFT_I1_TEST_ONLY;else process.env.MCFT_I1_TEST_ONLY=env;if(oldEnv===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=oldEnv;}
});

test('publisher 2025 exact direct reference selects revised p=.50, original 1998 p=.55 preserved, same original formula',()=>{const a=fixture({directObserved:true}),b=fixture({directObserved:true,revised:true});const old=compose(a),current=compose(b);assert.equal(old.status,'COMPOSED_REFERENCE_CONTEXT_TEST_ONLY',old.reason);assert.equal(current.status,'COMPOSED_REFERENCE_CONTEXT_TEST_ONLY',current.reason);assert.equal(old.context.irrigation_reference_profile,undefined);assert.equal(current.context.irrigation_reference_profile.source_version,rev1.source_version);assert.equal(current.context.irrigation_reference_profile.table_p_at_5_mm_day,.50);const run=context=>evaluateMaizeIrrigationReferenceV1({test_only:true,program,scope,decision_cutoff:cutoff,context});const previous=run(old.context),next=run(current.context);assert.equal(previous.status,'REFERENCE_EVALUATED');assert.equal(next.status,'REFERENCE_EVALUATED');assert.equal(previous.source.table_p_at_5_mm_day,.55);assert.equal(next.source.table_p_at_5_mm_day,.50);assert.equal(next.source.source_original_sha256,rev1.source_original_sha256);assert.equal(next.points[0].adjusted_p,Number((previous.points[0].adjusted_p-.05).toFixed(6)));assert.notEqual(next.source_parameters_sha256,previous.source_parameters_sha256);assert.equal(next.scientific_qualification,'NOT_ESTABLISHED');for(const c of [{...current.context,irrigation_reference_profile:undefined},{...current.context,irrigation_reference_profile:{...current.context.irrigation_reference_profile,table_p_at_5_mm_day:.55}},{...current.context,root_depth_cm:40},{...current.context,daily_points:current.context.daily_points.map(d=>({...d,kc:.6}))}])assert.equal(run(c).status,'NOT_EVALUATED');assert.equal(compose({...b,assertDirectStandardReferenceCurrent:()=>false}).status,'HOLD');});

// This focused diagnostic uses the original D23 isolated native database and
// actual role grants for field, polygon and world facts. Direct phenotype and
// standard-climate inputs are the original declared synthetic test contract,
// not customer readings, not an A-world receipt, and never a native MCFT pair.
test('independent PostgreSQL direct ADR canonical boundary pin retains native world custody and rejects changed source', {skip:process.env.GEOX_TEST_ADR_BOUNDARY_REAL_PG!=='1'}, async t=>{
 assert.equal(process.env.NODE_ENV,'test');assert.equal(process.env.MCFT_I1_TEST_ONLY,'1');assert(process.env.GEOX_I1_REAL_CONNECTION_FILE);
 const {openManagerLocalIsolatedI1DatabaseV1}=await import('../../../scripts/product/e2e01/manager-local-isolated-i1-database.mjs');
 const db=await openManagerLocalIsolatedI1DatabaseV1({connectionFile:process.env.GEOX_I1_REAL_CONNECTION_FILE});t.after(()=>db.close());
 const prewarm=process.env.GEOX_TEST_ADR_PREWARM_REAL_PG==='1';
 const f=fixture({directObserved:true}),{standardReference,...evidence}=structuredClone(f.cropWaterUse.direct),stamp=Date.now(),actualH=Math.ceil((stamp+(prewarm?15*60000:60000))/h)*h,actualEnd=actualH+72*h;
 const actualPolicy={...policy,expires_at:iso(actualH+10*h)},localProfile=customerWorkspaceProfile(actualPolicy,subject);
 const localProgram={...program,occurred_at:iso(stamp)},geometry={type:'Polygon',coordinates:[[[1,1],[1,2],[2,2],[1,1]]]},updated_ts_ms=String(stamp);
 const identityHash=digest({geometry,updated_ts_ms}),nativeHash=digest({updated_ts_ms,polygon_geojson_json:geometry}),sealBody=x=>{const {content_sha256,...body}=x;return {...body,content_sha256:digest(body)}};
 // Preserve the logical model day and all original scientific observations.
 // The synthetic fixture's admissibility windows are declared relative to
 // current actual UTC; no wall-clock mocks, and only the world row below has
 // actual database custody. No synthetic source rows are asserted as real.
 evidence.cropIdentity={...evidence.cropIdentity,boundary_version:updated_ts_ms,boundary_sha256:identityHash};
 const effect={...evidence.settledSnapshot.sowing_effect_proof,sowing_effect_retained_at_ms:stamp-1000};
 const anchor={...evidence.settledSnapshot.anchor,sowing_effect_proof:effect,...(prewarm?{consent_ref:'model-consent',source_approval_ref:'independent-ambient-fixture'}:{})};
 evidence.settledSnapshot=sealBody({...evidence.settledSnapshot,anchor,source_context_sha256:digest(anchor),sowing_effect_proof:effect,identity:evidence.cropIdentity,days:prewarm?Array.from({length:71},(_,i)=>({actual_retained_at_ms:stamp-571+i,logical_day:iso(Date.parse('2027-04-21T00:00:00.000Z')+i*86400000).slice(0,10)})):[{actual_retained_at_ms:stamp-500}],valid_until_ms:actualH+60000});
 evidence.phenotype=sealBody({...evidence.phenotype,settled_source_snapshot_sha256:evidence.settledSnapshot.content_sha256,actual_observed_at_ms:stamp-400,actual_retained_at_ms:stamp-300,valid_until_ms:actualH+60000,stage_transition_not_before_ms:actualEnd});
 const [tenant,project,group,field]=[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id];
 assert.equal((await db.readerPool.query('SELECT count(*)::int n FROM public.facts')).rows[0].n,0);
 await db.pool.query("INSERT INTO public.field_index_v1(tenant_id,project_id,group_id,field_id,status,created_ts_ms,updated_ts_ms) VALUES($1,$2,$3,$4,'ACTIVE',$5,$5)",[tenant,project,group,field,stamp]);
 await db.pool.query('INSERT INTO public.field_polygon_v1(tenant_id,field_id,polygon_geojson_json,updated_ts_ms) VALUES($1,$2,$3::jsonb,$4)',[tenant,field,JSON.stringify(geometry),stamp]);
 await db.pool.query('INSERT INTO public.facts VALUES($1,$2,$3,$4::jsonb)',[localProgram.fact_id,localProgram.occurred_at,localProgram.source,JSON.stringify({type:'field_program_v1',payload:localProgram.payload})]);
 const readProgram=async()=>{const r=(await db.readerPool.query('SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE fact_id=$1',[localProgram.fact_id])).rows[0];return {fact_id:r.fact_id,occurred_at:r.occurred_at.toISOString(),source:r.source,payload:r.record_json.payload};};
 let enabled=true,standard=null,climate=null,directChecks=0,readDirectFixture=null,pgDirectGate=null,pgDirectReads=0;let readClosedFixture=null,readPairFixture=null,assertPairFixture=null;
 const model={scope:fullScope,...(prewarm?{generic_capability_set_approval_ref:'model-combined',generic_sowing_approval_ref:'model-sowing',generic_model_approval_ref:'model-water'}:{}),actor_id:'fdw_'+localProfile.subject,test_only:true,production_hold:true,physical_execution:false,approval_ref:'model-consent',owner_ref:'model-owner',valid_until_ms:actualH+h};
 const grant={schema:'geox.local-owner-i1-synthetic-science.v1',decision:'AUTHORIZE_I1_SIMULATED_SCIENCE_REFERENCE_ONLY',status:'ACTIVE',scope:fullScope,actor_id:model.actor_id,approval_ref:'independent-science-approval',source_approval_ref:'independent-water-source',test_only:true,production_hold:true,physical_execution:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED',approved_at_ms:stamp,valid_until_ms:actualH+h,boundary_version:updated_ts_ms,boundary_sha256:identityHash,world:{crop_code:'CORN',product_type:'GRAIN_MAIZE',cultivar_id:evidence.cropIdentity.cultivar_id,phenology_semantics:'INDEPENDENT_DIRECT_MODEL_PHENOLOGY_WALL_RELATIVE_FORECAST_ONLY',source_ref:'test:world',water_use_ref:'test:world-water',mapping:f.cropWaterUse.waterUse.mapping,schedule:f.cropWaterUse.waterUse.schedule,et0_semantics:'FAO56_EQUIVALENT_SIM_V1_SCENARIO_ASSUMPTION_NOT_MEASURED',et0_assumption_mm_hour:'0.250000',rain_assumption_mm_hour:'0.000000',hydraulic:{root_depth_mm:'1000.000000',field_capacity_fraction:'0.310000',wilting_point_fraction:'0.190000',saturation_fraction:'0.450000'}}};
 const science=prepareManagerLocalI1ScientificSourceV1({writerPool:db.writerPool,pool:db.readerPool,profile:localProfile,readPolicy:()=>actualPolicy,consent:model,current:()=>enabled,scope:fullScope,readAdmission:()=>grant,readCurrentProgram:readProgram,readCurrentThermalIdentity:()=>{throw Error('legacy must not run')},readClosedHourSource:(...a)=>readClosedFixture?.(...a)??null,readPublishedPair:(...a)=>readPairFixture?.(...a)??null,assertPublishedPairCurrent:x=>assertPairFixture?.(x)===true,readDirectObservedEvidence:async request=>{pgDirectReads++;if(pgDirectGate){const g=pgDirectGate;pgDirectGate=null;g.entered();await g.wait;}return readDirectFixture?readDirectFixture(request):evidence;},assertDirectObservedEvidenceCurrent:r=>{directChecks++;return enabled&&digest(r)===digest(evidence);},readDirectStandardReference:request=>{if(climate)return climate.prepareCurrentStandardReference(request);const {waterUse:u}=request;assert(science.assertDirectWaterUseCurrent(u));standard=sealBody({...standardReference,phenotype_sha256:evidence.phenotype.content_sha256,actual_retained_at_ms:stamp,valid_until_ms:actualH+60000,standard_model_support_until_ms:actualEnd,water_use_ref:u.ref.ref,water_use_sha256:u.ref.hash.slice(7)});return standard;},assertDirectStandardReferenceCurrent:(r,u)=>climate?climate.assertStandardModelClimateCurrent(r,u):enabled&&digest(r)===digest(standard)&&science.assertDirectWaterUseCurrent(u)});
 const req={scope:fullScope,logical_time:iso(actualH),source_snapshot:evidence.settledSnapshot};
 let stage;
 if(prewarm){
  assert(process.env.GEOX_FAO56_REV2025_ORIGINAL);const {readFileSync}=await import('node:fs'),{createHash}=await import('node:crypto');
  const {prepareManagerLocalStandardModelClimateSourceV1,fao56Rev2025StandardMaizeReferenceV1:d,fao56Rev2025PublisherDocumentV1:pub}=await import('../../../scripts/product/e2e01/manager-local-standard-model-climate-source.mjs');
  const {createSettledI1StagePreparationV1,readSettledI1DirectEvidenceV1}=await import('../../../scripts/product/e2e01/manager-local-registered-settled-i1-environment.mjs');
  const {inspect}=await import('node:util');
  const document=readFileSync(process.env.GEOX_FAO56_REV2025_ORIGINAL),sha=b=>createHash('sha256').update(b).digest('hex');assert.equal(sha(document),d.source_original_sha256);
  const safe={test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false,source_lane:'SIMULATED_DEV_ONLY'},semantics='INDEPENDENT_TEST_ONLY_FAO56_STANDARD_MODEL_CLIMATE_NOT_ACTUAL_WEATHER';
  const raw={schema:'geox.independent-model-climate-assumption.v1',scope:fullScope,source_approval_ref:'climate-independent',original_ref:'climate-original',semantics,rh_min_pct:45,rh_semantics:'MODELED_MEAN_DAILY_MINIMUM_RELATIVE_HUMIDITY_PCT',wind_speed_m_s:2,wind_semantics:'MODELED_MEAN_DAILY_WIND_2M_OVER_GRASS_M_S',standard_model_support_from_ms:stamp-1000,standard_model_support_until_ms:actualEnd,actual_weather_observed:false,...safe},bytes=Buffer.from(JSON.stringify(raw));
  const world={scope:fullScope,approval_ref:raw.source_approval_ref,approved_at_ms:stamp,valid_until_ms:actualH+h,mode:'TEST_ONLY',semantics,original_ref:raw.original_ref,original_sha256:sha(bytes),rh_min_pct:raw.rh_min_pct,wind_speed_m_s:raw.wind_speed_m_s,standard_model_support_from_ms:raw.standard_model_support_from_ms,standard_model_support_until_ms:raw.standard_model_support_until_ms,...safe};
  const review=sealBody({scope:fullScope,...safe,...d,...pub,source_method_id:'FAO56-GRAIN-MAIZE-ROOT-ZONE-REFERENCE',publisher:'FAO',approval_ref:'review-independent',rights_evidence_ref:'FAO-CD6621EN-rights-page',rights_evidence_sha256:d.source_original_sha256,source_ref:'FAO-CD6621EN-original',source_evidence_sha256:d.source_original_sha256,approved_at_ms:stamp,valid_until_ms:actualH+h});
  let reads=0,climateQueries=0,climateWrites=0,afterRead=null,climateOriginal=bytes,referenceOriginal=document,actualSnapshot=evidence.settledSnapshot,actualPhenotype=evidence.phenotype;
  const thermal={readCurrentSettledThermalHistory:()=>{reads++;return actualSnapshot;},assertCurrentSettledThermalHistory:r=>enabled&&digest(r)===digest(actualSnapshot)};
  const phen={readCurrentPhenotypeWithSnapshot:async()=>({settledSnapshot:await thermal.readCurrentSettledThermalHistory(),phenotype:actualPhenotype}),readCurrentPhenotype:()=>actualPhenotype,assertPhenotypeCurrent:(p,s)=>enabled&&digest(p)===digest(actualPhenotype)&&(!s||digest(s)===digest(actualSnapshot))};
  readDirectFixture=request=>readSettledI1DirectEvidenceV1({request,target:fullScope,live:()=>enabled,serviceCurrent:()=>enabled,settledThermalSource:thermal,phenotype:phen,getIdentity:()=>evidence.cropIdentity,observedCurrent:r=>enabled&&digest(r)===digest(evidence)});
  const observedReader={query:async(...a)=>{climateQueries++;const out=await db.readerPool.query(...a);if(afterRead&&a[1]?.[0]?.startsWith('test:standard-model-climate-reference-')){const hook=afterRead;afterRead=null;return hook(out)??out;}return out;}};
  const observedWriter={query:async(...a)=>{if(/^INSERT/.test(a[0]))climateWrites++;return db.writerPool.query(...a);}};
  climate=prepareManagerLocalStandardModelClimateSourceV1({writerPool:observedWriter,readerPool:observedReader,scope:fullScope,consent:model,current:()=>enabled,sourceCurrent:()=>enabled,worldAdmission:world,settledThermalSource:thermal,phenotypeSource:phen,readCurrentCropIdentity:()=>evidence.cropIdentity,assertCurrentCropIdentity:i=>enabled&&digest(i)===digest(evidence.cropIdentity),readIndependentModelClimateOriginal:()=>climateOriginal,readReviewedFAOReferenceAdmission:()=>review,readFAOReferenceOriginals:()=>({document:referenceOriginal}),assertFAOReferenceAdmissionCurrent:r=>enabled&&digest(r)===digest(review),assertWaterUseSourceCurrent:u=>science.assertDirectWaterUseCurrent(u)});
  t.after(()=>climate.close());
  const status={logical_time:iso(actualH)},source={status:()=>status},prep=createSettledI1StagePreparationV1({scope:fullScope,source,science,settledThermalSource:thermal,phenotypeSource:phen,live:()=>enabled});
  const count=async()=> (await db.readerPool.query("SELECT source,count(*)::int n FROM public.facts GROUP BY source ORDER BY source")).rows;
  for(const p of [{...actualPhenotype,scope:{...fullScope,zone_id:'foreign'}},{...actualPhenotype,valid_until_ms:actualH},{...actualPhenotype,stage_transition_not_before_ms:actualEnd-1},{...actualPhenotype,representative_model_support:false}])assert.equal(await prep(p),null);
  status.logical_time=iso(actualH-30*60000);assert.equal(await prep(actualPhenotype),null);status.logical_time=iso(Math.floor(Date.now()/h)*h);assert.equal(await prep(actualPhenotype),null);status.logical_time=iso(actualH);
  enabled=false;assert.equal(await prep(actualPhenotype),null);enabled=true;
  assert.equal(reads,0);
  const createReads=reads,createWrites=climateWrites;stage=await prep(actualPhenotype);assert(stage,inspect(await count()));assert.equal(reads-createReads,3,'initial climate context consumes same-call current ADR pair; final independent full thermal read is preserved');assert.equal(climateWrites-createWrites,2,'original support and reference writes only');assert.equal(stage.kc_decimal,'1.200000');assert.equal(stage.action_authority,undefined);assert.equal(stage.modeledReference.test_only,true);
  const before=await count(),climateRows=(await db.readerPool.query("SELECT occurred_at,record_json FROM public.facts WHERE source='test-only/independent-standard-model-climate/v1' ORDER BY occurred_at")).rows;
  assert.equal(climateRows.length,2);assert(climateRows.every(x=>x.occurred_at.getTime()<actualH-5*60000&&x.record_json.payload.actual_retained_at_ms===x.occurred_at.getTime()&&x.record_json.payload.action_authority===false));
  assert(!before.some(r=>/device_simulator|independent-source-admission|fop\/autonomous/.test(r.source)));
  const n=reads;assert.equal(await prep(actualPhenotype),null);assert.equal(reads,n,'same H/phenotype never reread by optional prewarm');
  for(let sample=0;sample<3;sample++){const dc=directChecks,readStart=reads,qStart=climateQueries,wStart=climateWrites,started=performance.now();assert.deepEqual(await science.readCurrentSettledStage(req),stage);console.log('D122_RETAINED_CLIMATE_RECHECK_PROFILE',JSON.stringify({sample,publish:true,direct_checks:directChecks-dc,thermal_reads:reads-readStart,climate_reader_queries:climateQueries-qStart,climate_writes:climateWrites-wStart,days:actualSnapshot.days.length,elapsed_ms:performance.now()-started}));assert.equal(climateWrites-wStart,0);}assert.deepEqual(await count(),before,'same H full original stage recheck not new facts');
  climateOriginal=Buffer.from('changed model original');assert.equal(await science.readCurrentSettledStage(req),null);climateOriginal=bytes;
  referenceOriginal=Buffer.from('changed FAO original');assert.equal(await science.readCurrentSettledStage(req),null);referenceOriginal=document;
  enabled=false;assert.equal(await science.readCurrentSettledStage(req),null);assert.equal(await prep(actualPhenotype),null);enabled=true;
  // A changed independent snapshot is never accepted as the originally
  // prepared source even where prior world/climate facts remain in PG.
  actualSnapshot=sealBody({...actualSnapshot,logical_as_of:'2027-07-02T12:00:00.000Z'});assert.equal(await science.readCurrentSettledStage(req),null);actualSnapshot=evidence.settledSnapshot;
  assert.deepEqual(await science.readCurrentSettledStage(req),stage);assert.deepEqual(await count(),before);
  // Mutate after actual retained climate SQL completes, before final
  // independent evidence acquisition. The retained address is not authority.
  for(const mutate of [()=>{actualSnapshot=sealBody({...actualSnapshot,logical_as_of:'2027-07-02T12:00:00.000Z'});},()=>{enabled=false;},()=>{referenceOriginal=Buffer.from('tampered after SQL');},()=>{climateOriginal=Buffer.from('tampered climate after SQL');}]){
   afterRead=()=>{mutate();};assert.equal(await science.readCurrentSettledStage(req),null);assert.equal(afterRead,null);
   actualSnapshot=evidence.settledSnapshot;enabled=true;referenceOriginal=document;climateOriginal=bytes;
  }
  afterRead=out=>({...out,rows:[]});const missRead=reads,missWrite=climateWrites;assert.deepEqual(await science.readCurrentSettledStage(req),stage);assert.equal(afterRead,null);assert.equal(climateWrites,missWrite);console.log('D122_RETAINED_CLIMATE_MISS_FALLBACK_PROFILE',JSON.stringify({thermal_reads:reads-missRead,climate_writes:climateWrites-missWrite}));
  afterRead=out=>({...out,rows:out.rows.map(r=>({...r,record_json:{...r.record_json,payload:{...r.record_json.payload,cultivar_id:'wrong candidate'}}}))});assert.equal(await science.readCurrentSettledStage(req),null);assert.equal(afterRead,null);assert.deepEqual(await count(),before);
  assert.deepEqual(await science.readCurrentSettledStage(req),stage);

  // Actual guarded PG and the original retained FAO bytes, with the
  // preclose fixture still using declared model thermal/phenotype inputs.
  // Two concurrent exact same-H direct readers share only the active
  // original derivation; a different actual closed hour cannot join.
  let entered,release;const arrived=new Promise(ok=>entered=ok),wait=new Promise(ok=>release=ok);pgDirectGate={entered,wait};
  const readStart=pgDirectReads,pgStageA=science.readCurrentSettledStage(req);await arrived;
  const pgStageB=science.readCurrentSettledStage(req);const otherHour=await science.refresh({logical_time:iso(Math.floor(Date.now()/h)*h)});assert.equal(otherHour.reason,'I1_SCIENCE_STAGE_READ_IN_PROGRESS');
  release();assert.deepEqual(await pgStageA,stage);assert.deepEqual(await pgStageB,stage);assert.equal(pgDirectReads-readStart,1);assert.deepEqual(await count(),before);
  const {readCurrentGenericSettledSourceV1}=await import('../../../scripts/product/e2e01/manager-local-i1-closed-hour-simulation.mjs');
  const options={scope:fullScope,logical_time:iso(actualH),target:fullScope,currentLogicalHour:()=>iso(actualH),sourceApprovalRef:actualSnapshot.anchor.source_approval_ref,settledThermalSource:thermal,readCurrentSettledStage:science.readCurrentSettledStage,assertCurrentSettledStage:science.assertCurrentSettledStage,valid:()=>enabled};
  const beforeTupleReads=reads,tuple=await readCurrentGenericSettledSourceV1(options);assert.deepEqual(tuple,{snapshot:actualSnapshot,stage});assert.equal(reads-beforeTupleReads,2,'MCFT consumes the original current ADR direct+climate thermal proofs, no competing third read');
  // Actual fresh PG ADR/standard climate derivation is used for the
  // temporarily unavailable native-pair gate; only the identical proof can
  // proceed to the original pair reader. These pair pins are fixture
  // addresses, not a claim that the native root-zone publisher ran.
  const {recoverCurrentPublishedSettledPairV1}=await import('../../../scripts/product/e2e01/manager-local-i1-closed-hour-simulation.mjs');
  const publishedPins={logical_time:iso(actualH),source_ref:'same-retained-source',exact_pair:{state:'same-state',forecast:'same-forecast'},snapshot:actualSnapshot,stage};
  let ready=false;
  const recoverArgs={logicalTime:iso(actualH),readPins:()=>structuredClone(publishedPins),assertWindow:()=>enabled,
   assertPair:()=>enabled&&ready&&science.assertCurrentSettledStage(stage,actualSnapshot),
   readFresh:async()=>{const v=await readCurrentGenericSettledSourceV1(options);ready=!!v;return v;}};
  assert.equal(recoverArgs.assertPair(),false);
  assert.equal(await recoverCurrentPublishedSettledPairV1(recoverArgs),true);
  assert.deepEqual(await count(),before);
  ready=false;referenceOriginal=Buffer.from('changed FAO original during consumption');
  assert.equal(await recoverCurrentPublishedSettledPairV1(recoverArgs),false);referenceOriginal=document;
  ready=false;enabled=false;assert.equal(await recoverCurrentPublishedSettledPairV1(recoverArgs),false);enabled=true;
  assert.deepEqual(await count(),before);
  console.log('D135_LOCAL_PUBLISHED_PAIR_CURRENT_SEAM',JSON.stringify({actual_pg_science_original:true,retained_same_proof_recovered:true,changed_reference_denied:true,withdrawn_denied:true,no_new_facts:true,native_pair_publisher_exercised:false}));
  const exactTuple=()=>science.readCurrentSettledStage({scope:fullScope,logical_time:iso(actualH),include_source_snapshot:true});
  assert.equal(await science.readCurrentSettledStage({...req,include_source_snapshot:true}),null,'include mode cannot substitute for supplied snapshot');
  assert.equal(await science.readCurrentSettledStage({scope:{...fullScope,field_id:'foreign'},logical_time:iso(actualH),include_source_snapshot:true}),null);
  for(const bad of [{scope:{...fullScope,field_id:'foreign'}},{logical_time:iso(actualH-h)},{sourceApprovalRef:'foreign-source'},{currentLogicalHour:()=>iso(actualH-h)}])assert.equal(await readCurrentGenericSettledSourceV1({...options,...bad}),null);
  for(const mutate of [v=>{v.snapshot.days[0].logical_day='wrong';},v=>{v.snapshot.valid_until_ms=Date.now()-1;},v=>{v.snapshot.anchor.scope.field_id='foreign';},v=>{v.stage.logical_time=iso(actualH-h);},v=>{v.stage.scope.field_id='foreign';}])assert.equal(await readCurrentGenericSettledSourceV1({...options,readCurrentSettledStage:async()=>{const v=await exactTuple();mutate(v);return v;}}),null);
  let readOnce=false;assert.equal(await readCurrentGenericSettledSourceV1({...options,currentLogicalHour:()=>readOnce?iso(actualH-h):iso(actualH),readCurrentSettledStage:async()=>{const v=await exactTuple();readOnce=true;return v;}}),null);
  assert.equal(await readCurrentGenericSettledSourceV1({...options,readCurrentSettledStage:async()=>{const v=await exactTuple();enabled=false;return v;}}),null);enabled=true;
  assert.equal(await readCurrentGenericSettledSourceV1({...options,readCurrentSettledStage:async()=>{const v=await exactTuple();actualSnapshot=sealBody({...actualSnapshot,logical_as_of:'2027-07-02T12:00:00.000Z'});return v;}}),null);actualSnapshot=evidence.settledSnapshot;
  assert.deepEqual(await readCurrentGenericSettledSourceV1(options),tuple);assert.deepEqual(await count(),before);
  console.log('D128_COHERENT_MCFT_ADR_SOURCE_TUPLE_REAL_PG',{current_snapshot_stage_same_hash:true,independent_thermal_reads:2,wrong_scope_hour_source_and_mutations_denied:true,original_facts_unchanged:true});

  console.log('D128_DIRECT_STAGE_OVERLAP_REAL_PG',{current_same_h_two_readers:true,unrelated_hour:otherHour.reason,direct_reads:pgDirectReads-readStart,original_retained_pg_facts_unchanged:true});

  console.log('PASS_REAL_PG_OPTIONAL_PRECLOSE_STAGE_WORLD_AND_ACTUAL_STANDARD_CLIMATE_PREPARATION',JSON.stringify({checked_at_ms:Date.now(),H:iso(actualH),remaining_ms:actualH-Date.now(),same_h_repeat_no_reads:true,retained_climate_rows:climateRows.length,actual_retained_at:climateRows.map(x=>x.occurred_at.toISOString()),retained_root_observation_or_work:0,stage:stage.crop_stage_code,kc:stage.kc_decimal,full_original_recheck:true,negative:'wrong scope, expiry, insufficient horizon, nonrepresentative, wrong H, revoked, model original/FAO bytes modified, changed snapshot',fixture_thermal_phenotype:true,actual_climate_source_pg:true}));
  // Same real PG scope and exact newly derived stage, not a separate
  // fixed-H scientific fixture. The external root observation/forcing
  // remains explicitly synthetic and the target H is a modeled fixture
  // cutoff, so this is not a real closed-hour business execution.
  const {persistCustomerNativeRuntimeTestOnlyV1:persist}=await import('../src/persistence/twin_runtime/postgres_customer_native_runtime_repository_v1.ts');
  const {resolveCustomerNativeParameterSourcesV1:resolveSources}=await import('../src/runtime/twin_runtime/customer_native_parameter_source_resolver_v1.ts');
  const {PostgresFieldTwinSnapshotRepositoryV1:Repo}=await import('../src/repositories/field_twin_read_model/postgres_field_twin_snapshot_repository_v1.ts');
  const {readCustomerNativeRuntimeSnapshotV1:readPair}=await import('../src/repositories/field_twin_read_model/postgres_customer_native_runtime_read_repository_v1.ts');
  const wr=(await db.readerPool.query('SELECT record_json FROM public.facts WHERE fact_id=$1',[stage.world_source_ref])).rows[0].record_json.payload;
  const std=(await db.readerPool.query("SELECT record_json FROM public.facts WHERE record_json->>'type'='standard_model_climate_reference_v1'")).rows[0].record_json.payload;
  const waterUse={scope,available_at:wr.actual_retained_at,valid_until:iso(actualEnd),ref:{ref:'test:'+stage.world_source_ref+':water-use',hash:wr.content_sha256},mapping:grant.world.mapping,schedule:grant.world.schedule};
  const currentCropWaterUse={identity:evidence.cropIdentity,boundary_version:updated_ts_ms,boundary_sha256:nativeHash,direct:{...evidence,standardReference:std},waterUse,world_source:{fact_id:stage.world_source_ref,content_sha256:wr.content_sha256,actual_retained_at:wr.actual_retained_at,semantics:'INDEPENDENT_DIRECT_MODEL_PHENOLOGY_WALL_RELATIVE_FORECAST_ONLY'}};
  assert.equal(semanticHashV1(currentCropWaterUse),stage.crop_water_use_sha256,'same actual retained stage and standard climate bytes');
  const actualClosedSeam=process.env.GEOX_TEST_ADR_REAL_CLOSED_HOUR_SEAM==='1';
  if(actualClosedSeam){const until=actualH-4*60000-Date.now();if(until>0){console.log('D135_LOCAL_REAL_CLOSED_HOUR_WAIT',JSON.stringify({H:iso(actualH),actual_preclose_ms:until,isolated:true,devices:false}));await new Promise(r=>setTimeout(r,until));}}
  const H0=iso(actualH),t0=iso(actualH-h),end0=iso(actualEnd),cutoff0=iso(actualH+1000),cfg={...f.source.body.customer_config,effective_from:t0,effective_until:end0,crop_stage_code:stage.crop_stage_code,kc_decimal:stage.kc_decimal,crop_context_ref:stage.stage_ref.ref};
  const configPin=validateCustomerScalarRuntimeConfigV1(cfg).config_hash,prior=executeCustomerHourlyWaterBalanceV1({customer_config:cfg,previous:{config_hash:configPin,logical_time:t0,state_ref:'test:prior-pg-fixture',storage_mm:'230.000000',storage_variance_mm2:'25.000000000000'},interval_start_exclusive:t0,interval_end_inclusive:H0,gross_rainfall_mm_decimal:'0.000000',historical_et0_mm_decimal:'0.250000',crop_stage_code:cfg.crop_stage_code,kc_decimal:cfg.kc_decimal,rainfall_source_ref:'test:rain',et0_source_ref:'test:et0',irrigation_zero_source_ref:'test:no-action'});
  const observation={test_only:true,scope,source_record_id:'test:obs-same-pg-model',binding_id:'test:synthetic-root-support',observed_at:iso(actualClosedSeam?Date.now():actualH-300000),available_at:iso(actualClosedSeam?Date.now():actualH-299000),value_fraction:.23,quality_status:'PASS',support:{kind:'SYNTHETIC_ROOT_ZONE_MEAN',root_zone_depth_mm:'1000.000000',support_ref:cfg.support.support_ref}};
  const assimilated=assimilateCustomerScalarTestV1({customer_config:cfg,prior,observation,operator:{test_only:true,kind:'SYNTHETIC_ROOT_ZONE_MEAN_H1_V1',binding_id:observation.binding_id,support_ref:cfg.support.support_ref,observation_variance:.000025,variance_source_ref:'test:variance',effective_from:t0,effective_until:end0}});
  assert.equal(assimilated.status,'APPLIED_SYNTHETIC_ROOT_ZONE_MEAN');
  const forcing=f.pair.forecast.forcing.map((v,k)=>({...v,interval_start:iso(actualH+k*h),interval_end:iso(actualH+(k+1)*h),target_time:iso(actualH+(k+1)*h),available_at:wr.actual_retained_at,issued_at:wr.actual_retained_at,crop_stage_code:cfg.crop_stage_code,kc:cfg.kc_decimal}));
  const forecast=executeCustomerPure72hForecastV1({customer_config:cfg,source:assimilated.applied_state,forcing});
  const independentSource={fact_id:'same-plan-synthetic-closed-source-fixture',body:reSigned(f.source.body,{scope:fullScope,boundary_version:updated_ts_ms,boundary_sha256:nativeHash,source_approval_ref:grant.source_approval_ref,logical_time:H0,actual_retained_at:actualClosedSeam?iso(Date.now()):wr.actual_retained_at,valid_until_ms:actualH+60000,stage_projection_sha256:semanticHashV1(stage),stageKc:stage,customer_config:cfg,historical:{...f.source.body.historical,interval_start:t0,interval_end:H0,available_at:H0},future:forcing,observation_receipt:{raw_fact_id:'raw-same-pg-model',observation_fact_id:'obs-same-pg-model',actual_commit_ack_at:observation.available_at}})};
  const runtime_chain_id='test:same-plan-real-pg-stage-native-fixture',parameter_sources=await resolveSources({pool:db.readerPool,scope,logical_time:H0,bindings:[]});
  if(actualClosedSeam){
   assert(Date.parse(independentSource.body.actual_retained_at)<actualH);
   await db.writerPool.query('INSERT INTO public.facts VALUES($1,$2,$3,$4::jsonb)',[independentSource.fact_id,independentSource.body.actual_retained_at,'test-only/independent-source-admission/v1',JSON.stringify({type:'simulated_environment_source_admission_v1',payload:independentSource.body})]);
   const ack=Date.now();assert(ack<actualH);console.log('D135_LOCAL_REAL_PRECLOSE_FIXTURE_CUSTODY',{ack,actualH,source_fixture:true});
   if(Date.now()<actualH)await new Promise(r=>setTimeout(r,Math.max(0,actualH-Date.now()+20)));
   assert(Date.now()>=actualH&&Date.now()<actualH+60000);
  }
  const retained=await persist({pool:db.writerPool,scope,runtime_chain_id,state:assimilated.applied_state,forecast,parameter_sources,selected_evidence_refs:[independentSource.fact_id,'raw-same-pg-model','obs-same-pg-model'],previous_state_record_ref:null,previous_state_record_hash:null,customer_config:cfg});
  const exact_pair={state_record_ref:retained.state_record.object_ref,state_record_hash:retained.state_record.object_hash,forecast_record_ref:retained.forecast_record.object_ref,forecast_record_hash:retained.forecast_record.object_hash};
  const pair=await new Repo(db.readerPool).withReadOnlyRequestSnapshot(scope,c=>readPair(c,runtime_chain_id,exact_pair));
  // Scope-local routing comparison with actual PG repository data and
  // the original stage/FAO reader. This test supplies the existing native
  // refresh dependency (including independent before/after stage reads),
  // not a new source or an actual closed-hour native publisher.
  const {refreshExactPublishedSettledPairV1}=await import('../../../scripts/product/e2e01/manager-local-i1-closed-hour-simulation.mjs');
  const exactPins={logical_time:H0,source_ref:independentSource.fact_id,exact_pair,snapshot:actualSnapshot,stage};
  let currentGate=false,tamperAfterRead=false,nativeRefreshes=0;
  const nativeRefresh=async()=>{
   nativeRefreshes++;
   const first=await readCurrentGenericSettledSourceV1(options);
   if(!first)return {status:'HOLD'};
   const actualPair=await new Repo(db.readerPool).withReadOnlyRequestSnapshot(scope,c=>readPair(c,runtime_chain_id,exact_pair));
   if(tamperAfterRead)referenceOriginal=Buffer.from('tampered after exact pair read');
   const after=await readCurrentGenericSettledSourceV1(options);
   currentGate=!!after&&digest(first)===digest(after)&&actualPair.status==='TEST_ONLY_NOT_FOR_OPERATIONAL_USE';
   return currentGate?{status:'NATIVE_PAIR_RETAINED',logical_time:H0,exact_pair}:{status:'HOLD'};
  };
  const pairArgs={logicalTime:H0,readPins:()=>structuredClone(exactPins),assertWindow:()=>enabled,
   assertPair:()=>enabled&&currentGate&&science.assertCurrentSettledStage(stage,actualSnapshot),refreshNative:nativeRefresh};
  const oldStart=pgDirectReads;
  assert(await recoverCurrentPublishedSettledPairV1({...pairArgs,readFresh:async()=>{const v=await readCurrentGenericSettledSourceV1(options);currentGate=!!v;return v;}}));
  assert.equal((await nativeRefresh()).status,'NATIVE_PAIR_RETAINED');
  const oldReads=pgDirectReads-oldStart;
  currentGate=false;
  const newStart=pgDirectReads;
  assert.equal((await refreshExactPublishedSettledPairV1(pairArgs))?.status,'NATIVE_PAIR_RETAINED');
  const newReads=pgDirectReads-newStart;
  assert.equal(oldReads,3);assert.equal(newReads,2);
  currentGate=false;tamperAfterRead=true;assert.equal(await refreshExactPublishedSettledPairV1(pairArgs),null);
  referenceOriginal=document;tamperAfterRead=false;enabled=false;
  const previousCalls=nativeRefreshes;assert.equal(await refreshExactPublishedSettledPairV1(pairArgs),null);assert.equal(nativeRefreshes,previousCalls);
  enabled=true;assert.equal((await refreshExactPublishedSettledPairV1(pairArgs))?.status,'NATIVE_PAIR_RETAINED');
  console.log('D136_LOCAL_RETAINED_PAIR_ROUTING_REAL_PG',JSON.stringify({original_retained_pair:true,reviewed_science_original:true,old_direct_derivations:oldReads,new_direct_derivations:newReads,changed_original_denied:true,revocation_denied:true,native_refresh_dependency_fixture:true,actual_native_publisher:false}));
  // Same-invocation handoff: the original before/after native verification
  // just completed; the next scientific read revalidates the original
  // stage, then reads the exact native repository pair again. The proof
  // does not survive a source change, a clone, a repeated use or revoke.
  const {isFreshSettledPublicationV1}=await import('../../../scripts/product/e2e01/manager-local-i1-closed-hour-simulation.mjs');
  const fresh=await nativeRefresh();assert.equal(fresh.status,'NATIVE_PAIR_RETAINED');
  let consumed=null;
  const handoff=receipt=>isFreshSettledPublicationV1({receipt,lastResult:fresh,usedReceipt:consumed,logicalTime:H0,publishedPair:exact_pair,assertCurrent:pairArgs.assertPair});
  const handoffStart=pgDirectReads;
  const checkedStage=await readCurrentGenericSettledSourceV1(options);assert(checkedStage&&digest(checkedStage.stage)===digest(stage));
  assert.equal(pgDirectReads-handoffStart,1);
  assert.equal(handoff(structuredClone(fresh)),false);assert.equal(handoff(fresh),true);
  const freshRead=await new Repo(db.readerPool).withReadOnlyRequestSnapshot(scope,c=>readPair(c,runtime_chain_id,exact_pair));
  assert.equal(freshRead.status,'TEST_ONLY_NOT_FOR_OPERATIONAL_USE');assert.equal(handoff(fresh),true);
  consumed=fresh;assert.equal(handoff(fresh),false);consumed=null;
  enabled=false;assert.equal(handoff(fresh),false);enabled=true;
  console.log('D137_LOCAL_FRESH_PAIR_HANDOFF_REAL_PG',JSON.stringify({same_invocation_native_verification_fixture:true,additional_direct_derivations:pgDirectReads-handoffStart,exact_repository_read:true,clone_denied:true,repeated_denied:true,revoked_denied:true,actual_native_publisher:false}));
  const admission=reSigned(f.scientific_admission,{scope:fullScope,source_approval_ref:grant.source_approval_ref,source_fact_id:independentSource.fact_id,source_content_sha256:independentSource.body.content_sha256,admitted_at:cutoff0,valid_until:iso(actualH+60000),config_hash:configPin,runtime_chain_id,exact_pair,forecast_hash:forecast.forecast_hash,forcing_hash:forecast.forcing_hash,crop_water_use_sha256:stage.crop_water_use_sha256,scientific_support:{...f.scientific_admission.scientific_support,stage_code:stage.crop_stage_code,stage_ref:stage.stage_ref.ref,stage_projection_hash:stage.stage_ref.hash,kc_projection_hash:stage.kc_ref.hash,kc_decimal:stage.kc_decimal,valid_from:H0,valid_until:end0}});
  const assertScientificAdmission=a=>enabled&&a.content_sha256===admission.content_sha256&&science.assertCurrentSettledStage(stage,actualSnapshot);
  const ci={program:localProgram,pair,source:independentSource,scientific_admission:admission,cropWaterUse:currentCropWaterUse,decision_cutoff:cutoff0,assertScientificAdmission,assertDirectObservedEvidenceCurrent:x=>enabled&&digest(x)===digest(evidence),assertDirectStandardReferenceCurrent:(x,u)=>climate.assertStandardModelClimateCurrent(x,u)};
  const composed=compose(ci);assert.equal(composed.status,'COMPOSED_REFERENCE_CONTEXT_TEST_ONLY',composed.reason);
  const selection={purpose:'TEST_ONLY_TRACE_CAPTURE_AND_READ',approval_ref:admission.approval_ref,actor_id:model.actor_id,mapping_version:'fdw-local-mapping-v1',valid_from:cutoff0,valid_until:admission.valid_until,scope,mcft:{runtime_chain_id,exact_pair}}, {valid_from,valid_until,...selectionId}=selection;
  const a={...localProfile.scope,field_id:localProfile.field_id,actor_id:model.actor_id,mapping_version:'fdw-local-mapping-v1',action:'CAPTURE_DECISION_BASIS',valid_until_ms:actualH+60000};
  const trace={approval_ref:selection.approval_ref,selection_identity:digest(selectionId),authority_state:'TRACE_ONLY',action_authority:false,adr:null,mcft:{scope,runtime_chain_id,state_record:pair.state_record,forecast_record:pair.forecast_record,semantics:'TEST_ONLY_NATIVE_PAIR_TRACE_NOT_DECISION_QUALIFIED',freshness:'NOT_ESTABLISHED',action_authority:false}};
  const row={mode:'CURRENT',program_fact_id:localProgram.fact_id,context_sha256:composed.context_sha256,selection};
  const adapter=createCustomerAdmittedIrrigationV1({testOnly:true,subject,readPolicy:()=>actualPolicy,readAdmissions:()=>[row],readContext:x=>x===row.context_sha256?composed.context_bytes:null,assertAuthority(){},assertCurrentAdmission:(_a,_p,x)=>assertScientificAdmission(admission)&&digest(x)===digest(row),clock:()=>Date.parse(cutoff0)});
  const reader=composeCustomerScienceReadersV1(async()=>null,undefined,adapter.readInputs),e={decision_cutoff:cutoff0,input_sha256:digest('same-plan-synthetic-evidence'),product_type:'GRAIN_MAIZE',crop_code:'CORN'};
  const result=await evaluateProductionScienceV1(a,localProgram,e,trace,reader);
  assert.equal(result.result.results.irrigation.status,'REFERENCE_EVALUATED');assert.equal(result.result.results.irrigation.source.table_p_at_5_mm_day,.50);
  assert(result.result.candidates.some(c=>c.candidate_id==='IRRIGATION_REVIEW'));assert.equal(result.result.action_authority,false);
  // Same retained PostgreSQL pair and reviewed source, same observation.
  // Exercise the actual serial coordinator at the modeled reference cutoff;
  // no execution adapter may be called, no fabricated new observation ID.
  {
  const {createManagerAutonomousVirtualRuntimeV1}=await import('../src/services/manager_autonomous_virtual_runtime_v1.ts');
  const runtimeScope={...scope,program_id:localProgram.payload.program_id},obsRef=independentSource.body.observation_receipt.observation_fact_id;
  let check=null,notify,ready=false,reads=0,actualReads=0,error=null,clock=Date.parse(cutoff0),review=0,mutations=0;
  const denied=async()=>{mutations++;throw Error('TEST_DO_NOT_EXECUTE');};
  const driver=createManagerAutonomousVirtualRuntimeV1({scope:runtimeScope,approval_ref:model.approval_ref,valid_until_ms:actualH+60000,interval_ms:5000,test_only:true,production_hold:true},{
   reference:{clock:()=>clock,grantCurrent:async()=>enabled,readCheckpoint:async()=>check,persist:async(rev,cp)=>{assert.equal(rev,check?.revision??0);check=cp;},readSnapshot:async()=>{
    reads++;let preview={status:'SOURCE_UNAVAILABLE',action_authority:false};
    if(ready){const fresh=await new Repo(db.readerPool).withReadOnlyRequestSnapshot(scope,c=>readPair(c,runtime_chain_id,exact_pair));
     assert.equal(fresh.state_record.object_hash,pair.state_record.object_hash);assert.equal(fresh.forecast_record.object_hash,pair.forecast_record.object_hash);
     const r=await evaluateProductionScienceV1(a,localProgram,e,{...trace,mcft:{...trace.mcft,state_record:fresh.state_record,forecast_record:fresh.forecast_record}},reader);
     actualReads++;assert(r.result.candidates.some(c=>c.candidate_id==='IRRIGATION_REVIEW'));
     preview={...r.result,status:'CURRENT_REFERENCE_PREVIEW',test_only:true,production_eligible:false,persisted:false,action_authority:false};
    }
    return {scope:runtimeScope,program_fact_id:localProgram.fact_id,program_status:'DRAFT',test_only:true,action_authority:false,production_plan:{program_fact_id:localProgram.fact_id,season_id:scope.season_id,sources:{current_science_preview:preview}}};
   }},
   virtual:{clock:()=>clock,grantCurrent:async()=>false,claim:denied,finish:denied},resolveVirtualInputs:async()=>{review++;return null;},applyModeledReceipt:denied,subscribe:fn=>{notify=fn;fn(obsRef);return()=>{};},onOutcome(){mutations++;},onError(e){error=e;}
  });
  try{driver.start();await driver.settled();assert.ifError(error);assert.equal(check.reason,'CURRENT_SCIENCE_UNAVAILABLE');assert.equal(reads,1);clock+=1000;ready=true;
   notify(obsRef);await driver.settled();assert.equal(reads,1);notify(obsRef,row.context_sha256);await driver.settled();assert.ifError(error);
   assert.equal(actualReads,1);assert.equal(reads,2);assert.equal(check.source_event_ref,obsRef);assert(check.candidate_ids.includes('IRRIGATION_REVIEW'));assert.equal(check.action_authority,false);assert.equal(mutations,0);
   enabled=false;notify(obsRef,'f'.repeat(64));await driver.settled();assert.ifError(error);assert.equal(check.state,'STOPPED');assert.equal(actualReads,1);enabled=true;
   console.log('LOCAL_SAME_OBSERVATION_SCIENCE_WAKE_REAL_PG',JSON.stringify({actual_native_pair_read:true,actual_adr_evaluation:true,original_observation_preserved:true,same_plan:localProgram.fact_id,modeled_cutoff_wake_ms:1000,ordinary_duplicate_reads:0,ready_reads:actualReads,review_callback:review,revocation_stopped:true,execution:false,checkpoint_fixture:true,test_only:true}));
  }finally{enabled=true;driver.stop();await driver.settled();}
  }
  if(actualClosedSeam){
   const repo=new Repo(db.readerPool);
   readClosedFixture=async(s,h)=>{if(digest(s)!==digest(fullScope)||h!==H0)return null;const rr=(await db.readerPool.query('SELECT occurred_at,record_json FROM public.facts WHERE fact_id=$1',[independentSource.fact_id])).rows;return rr.length===1&&digest(rr[0].record_json.payload)===digest(independentSource.body)?{fact_id:independentSource.fact_id,content_sha256:independentSource.body.content_sha256}:null;};
   readPairFixture=async(s,h)=>{if(digest(s)!==digest(fullScope)||h!==H0)return null;const rr=await readClosedFixture(s,h);if(!rr)return null;const exact=await repo.withReadOnlyRequestSnapshot(scope,c=>readPair(c,runtime_chain_id,exact_pair));return {scope:fullScope,program_fact_id:localProgram.fact_id,logical_time:H0,source:independentSource,source_ref:rr.fact_id,pair:exact,stageKc:stage};};
   assertPairFixture=x=>enabled&&Date.now()>=actualH&&Date.now()<actualH+60000&&digest(x.scope)===digest(fullScope)&&x.logical_time===H0&&x.source_ref===independentSource.fact_id&&digest(x.exact_pair)===digest(exact_pair)&&science.assertCurrentSettledStage(stage,actualSnapshot);
   const actual=await science.refresh({logical_time:H0});console.log('D135_LOCAL_REAL_CLOSED_SCIENCE_REFRESH',JSON.stringify({status:actual.status,reason:actual.reason??null,actual_clock:Date.now(),H:actualH,root_source_fixture:true}));
   assert.equal(actual.status,'SCIENTIFIC_CONTEXT_CURRENT_REFERENCE_ONLY',actual.reason);
   // A just-completed exact native verification can be handed directly
   // to the normal scientific source at the actual closed hour. The
   // publisher remains a fixture around the real PG repository, not an
   // actual registered-device producer or water operation.
   const originalPairPort=readPairFixture;
   const freshForConsumer=await nativeRefresh();assert.equal(freshForConsumer.status,'NATIVE_PAIR_RETAINED');
   let handoffConsumed=false;
   readPairFixture=async(s,h,token)=>{
    if(!isFreshSettledPublicationV1({receipt:token,lastResult:freshForConsumer,usedReceipt:handoffConsumed?freshForConsumer:null,logicalTime:H0,publishedPair:exact_pair,assertCurrent:pairArgs.assertPair}))return null;
    handoffConsumed=true;
    return originalPairPort(s,h);
   };
   const afterPublication=await science.refresh({logical_time:H0,freshPublication:freshForConsumer});
   assert.equal(afterPublication.status,'SCIENTIFIC_CONTEXT_CURRENT_REFERENCE_ONLY',afterPublication.reason);
   assert.equal(handoffConsumed,true);
   readPairFixture=originalPairPort;
   console.log('D137_LOCAL_REAL_CLOSED_FRESH_PAIR_SCIENCE_READY',JSON.stringify({actual_clock:Date.now(),H:actualH,original_science_refresh:true,same_call_handoff:true,actual_native_pg:true,source_fixture:true,native_device_publisher:false,execution:false}));
   const [actualRow]=science.readAdmissions(a,localProgram);assert(actualRow);const sel=actualRow.selection,{valid_from:af,valid_until:au,...sid}=sel;
   const actualTrace={...trace,approval_ref:sel.approval_ref,selection_identity:digest(sid)};
   const actualAdapter=createCustomerAdmittedIrrigationV1({testOnly:true,subject,readPolicy:()=>actualPolicy,readAdmissions:science.readAdmissions,readContext:science.readContext,assertAuthority(){},assertCurrentAdmission:science.assertCurrentAdmission,clock:Date.now});
   const actualReader=composeCustomerScienceReadersV1(async()=>null,undefined,actualAdapter.readInputs);
   const actualPlan=await evaluateProductionScienceV1(a,localProgram,{...e,decision_cutoff:af},actualTrace,actualReader);
   assert.equal(actualPlan.result.results.irrigation.status,'REFERENCE_EVALUATED');assert(actualPlan.result.candidates.some(c=>c.candidate_id==='IRRIGATION_REVIEW'));assert.equal(actualPlan.result.action_authority,false);
   enabled=false;assert.equal(science.readAdmissions(a,localProgram).length,0);enabled=true;
   console.log('D135_LOCAL_REAL_CLOSED_SAME_PLAN_REFERENCE_CONSUMED',JSON.stringify({actual_native_pg:true,actual_clock:Date.now(),H:actualH,original_science_refresh:true,candidate:'IRRIGATION_REVIEW',revocation_denied:true,source_fixture:true,native_device_publisher:false,execution:false}));
  }
  enabled=false;assert.equal(compose(ci).status,'HOLD');await assert.rejects(evaluateProductionScienceV1(a,localProgram,e,trace,reader),/CUSTOMER_IRRIGATION_SOURCE_NOT_CURRENT/);enabled=true;
  console.log('D135_LOCAL_SAME_PLAN_REAL_PG_NATIVE_STAGE_CONSUMER',JSON.stringify({same_program:localProgram.fact_id,same_stage_sha256:stage.crop_water_use_sha256,actual_native_state_forecast_pg:true,actual_retained_fao_science_pg:true,synthetic_source_fixture:true,actual_closed_hour:false,candidate:'IRRIGATION_REVIEW',revoked_denied:true,action_authority:false}));
 }else stage=await science.readStageKc(req);
 assert.equal(stage.status,'STAGE_KC_READY',stage.reason);assert.equal(stage.kc_decimal,'1.200000');
 const readWorld=async()=> (await db.readerPool.query("SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source='test-only/independent-adr-synthetic-world/v1'")).rows;
 const rows=await readWorld();assert.equal(rows.length,1);const row=rows[0],raw=row.record_json.payload;
 assert.equal(row.fact_id,stage.world_source_ref);assert.equal(raw.content_sha256,stage.world_source_sha256);const {content_sha256,...rawBody}=raw;assert.equal(semanticHashV1(rawBody),content_sha256);
 assert.equal(row.occurred_at.toISOString(),raw.actual_retained_at);assert(Date.parse(raw.actual_retained_at)>=stamp&&Date.parse(raw.actual_retained_at)<=Date.now()&&Date.parse(raw.actual_retained_at)<actualH);
 assert.equal(raw.boundary.boundary_sha256,nativeHash);assert.equal(raw.current_crop_identity.boundary_sha256,identityHash);assert.notEqual(nativeHash,identityHash);
 assert.deepEqual(await science.readCurrentSettledStage(req),stage);assert.equal((await readWorld()).length,1);
 await db.pool.query('UPDATE public.field_polygon_v1 SET polygon_geojson_json=$1::jsonb WHERE tenant_id=$2 AND field_id=$3',[JSON.stringify({...geometry,coordinates:[[[1,1],[1,3],[2,2],[1,1]]]}),tenant,field]);
 assert.equal((await science.readStageKc(req)).reason,'I1_SCIENCE_CURRENT_PROGRAM_OR_BOUNDARY_MISMATCH');
 await db.pool.query('UPDATE public.field_polygon_v1 SET polygon_geojson_json=$1::jsonb WHERE tenant_id=$2 AND field_id=$3',[JSON.stringify(geometry),tenant,field]);
 grant.boundary_sha256=nativeHash;assert.equal((await science.readStageKc(req)).reason,'I1_SCIENCE_CURRENT_PROGRAM_OR_BOUNDARY_MISMATCH');grant.boundary_sha256=identityHash;
 enabled=false;assert.equal((await science.readStageKc(req)).reason,'I1_SCIENCE_OWNER_PERMIT_NOT_CURRENT');assert.equal((await readWorld()).length,1);
 console.log(JSON.stringify({status:'PASS_REAL_ISOLATED_PG_DIRECT_ADR_BOUNDARY_WORLD_CUSTODY_ONLY',source_count:1,world_ref:row.fact_id,actual_retained_at:raw.actual_retained_at,logical_time:req.logical_time,stage:stage.crop_stage_code,kc:stage.kc_decimal,owner_geometry_pin:identityHash,native_row_pin:nativeHash,world_sha256:content_sha256,wrong_boundary_denied:true,wrong_hash_semantics_denied:true,revoked_denied:true,actual_customer:false,actual_business_complete:false,scientific_inputs:'ORIGINAL_SYNTHETIC_FIXTURE_PORTS_NOT_NATIVE_RAW_CUSTODY',test_only:true,production_hold:true,physical_execution:false}));
});

// Same direct/reviewed scientific fixture as the original local calculation,
// but the native state and forecast are written and independently read by
// the original PostgreSQL repositories. Declared historical model inputs,
// not an actual closed-hour sensor observation or production authorization.
test('actual PostgreSQL exact native pair is consumed by the existing direct reviewed irrigation production science', {skip:process.env.GEOX_TEST_ADR_BOUNDARY_REAL_PG!=='1'},async t=>{
 assert.equal(process.env.NODE_ENV,'test');assert.equal(process.env.MCFT_I1_TEST_ONLY,'1');
 const {openManagerLocalIsolatedI1DatabaseV1}=await import('../../../scripts/product/e2e01/manager-local-isolated-i1-database.mjs');
 const {persistCustomerNativeRuntimeTestOnlyV1}=await import('../src/persistence/twin_runtime/postgres_customer_native_runtime_repository_v1.ts');
 const {resolveCustomerNativeParameterSourcesV1}=await import('../src/runtime/twin_runtime/customer_native_parameter_source_resolver_v1.ts');
 const {PostgresFieldTwinSnapshotRepositoryV1}=await import('../src/repositories/field_twin_read_model/postgres_field_twin_snapshot_repository_v1.ts');
 const {readCustomerNativeRuntimeSnapshotV1}=await import('../src/repositories/field_twin_read_model/postgres_customer_native_runtime_read_repository_v1.ts');
 const db=await openManagerLocalIsolatedI1DatabaseV1({connectionFile:process.env.GEOX_I1_REAL_CONNECTION_FILE});t.after(()=>db.close());
 const i=fixture({directObserved:true,revised:true}),runtime_chain_id='test:i1-direct-reviewed-pg-fixture';
 const config=i.source.body.customer_config;
 const params=await resolveCustomerNativeParameterSourcesV1({pool:db.readerPool,scope,logical_time:iso(H),bindings:[]});
 assert.equal(params.runtime_config_buildable,false);
 // The already established synthetic inputs generate the original state and
 // forecast. Persist atomically under the existing isolated writer only.
 const persisted=await persistCustomerNativeRuntimeTestOnlyV1({pool:db.writerPool,scope,runtime_chain_id,state:i.pair.state,forecast:i.pair.forecast,parameter_sources:params,selected_evidence_refs:i.pair.selected_evidence_refs,previous_state_record_ref:null,previous_state_record_hash:null,customer_config:config});
 assert.equal(persisted.status,'INSERTED');
 const exact_pair={state_record_ref:persisted.state_record.object_ref,state_record_hash:persisted.state_record.object_hash,forecast_record_ref:persisted.forecast_record.object_ref,forecast_record_hash:persisted.forecast_record.object_hash};
 const repo=new PostgresFieldTwinSnapshotRepositoryV1(db.readerPool),pair=await repo.withReadOnlyRequestSnapshot(scope,c=>readCustomerNativeRuntimeSnapshotV1(c,runtime_chain_id,exact_pair));
 assert.equal(pair.state_record.object_hash,exact_pair.state_record_hash);assert.equal(pair.forecast_record.object_hash,exact_pair.forecast_record_hash);
 assert.equal(pair.forecast.points.length,72);
 // Verify the exact independent native result in the original scientific
 // consumer; the fixture source admission remains separately controlled.
 let current=true;
 const admission=reSigned(i.scientific_admission,{runtime_chain_id,exact_pair});
 const assertScientificAdmission=x=>current&&x.content_sha256===admission.content_sha256;
 const r=compose({...i,pair,scientific_admission:admission,assertScientificAdmission});
 assert.equal(r.status,'COMPOSED_REFERENCE_CONTEXT_TEST_ONLY',r.reason);
 const a={...profile.scope,field_id:profile.field_id,actor_id:'fdw_'+subject,mapping_version:'fdw-local-mapping-v1',action:'CAPTURE_DECISION_BASIS',valid_until_ms:H+h};
 const selection={purpose:'TEST_ONLY_TRACE_CAPTURE_AND_READ',approval_ref:admission.approval_ref,actor_id:a.actor_id,mapping_version:a.mapping_version,valid_from:cutoff,valid_until:admission.valid_until,scope,mcft:{runtime_chain_id,exact_pair}};
 const {valid_from,valid_until,...id}=selection;
 const trace={approval_ref:selection.approval_ref,selection_identity:digest(id),authority_state:'TRACE_ONLY',action_authority:false,adr:null,mcft:{scope,runtime_chain_id,state_record:pair.state_record,forecast_record:pair.forecast_record,semantics:'TEST_ONLY_NATIVE_PAIR_TRACE_NOT_DECISION_QUALIFIED',freshness:'NOT_ESTABLISHED',action_authority:false}};
 const row={mode:'CURRENT',program_fact_id:program.fact_id,context_sha256:r.context_sha256,selection};
 const adapter=createCustomerAdmittedIrrigationV1({testOnly:true,subject,readPolicy:()=>policy,readAdmissions:()=>[row],readContext:x=>x===r.context_sha256?r.context_bytes:null,assertAuthority(){},assertCurrentAdmission:(_a,_p,x)=>current&&digest(x)===digest(row),clock:()=>Date.parse(cutoff)});
 const reader=composeCustomerScienceReadersV1(async()=>null,undefined,adapter.readInputs);
 const e={decision_cutoff:cutoff,input_sha256:digest('test-evidence'),product_type:'GRAIN_MAIZE',crop_code:'CORN'};
 const out=await evaluateProductionScienceV1(a,program,e,trace,reader);
 assert.equal(out.result.results.irrigation.status,'REFERENCE_EVALUATED');assert.equal(out.result.results.irrigation.source.table_p_at_5_mm_day,.50);
 assert.ok(out.result.candidates.some(c=>c.candidate_id==='IRRIGATION_REVIEW'));
 assert.equal(out.result.action_authority,false);assert.equal(out.result.production_eligible,false);
 assert.equal(out.result.results.irrigation.gross_depth_mm,null);
 assert.equal(out.selection.some(x=>x.role==='irrigation.source_bundle'&&x.sha256===r.context_sha256),true);
 // Actual native PG pair + the existing ADR calculation, not a scripted
 // water candidate: deliver the readiness wake while a normal FOP review
 // is busy and an older ordinary observation is queued. Both wakes must
 // still read the same current source, with the expiring science first.
 const {createManagerAutonomousVirtualRuntimeV1}=await import('../src/services/manager_autonomous_virtual_runtime_v1.ts');
 const {productionReferenceSummary}=await import('../src/domain/decision/manager_decision_time_basis_v1.ts');
 const {zone_id,...scoped}=scope,runScope={...scoped,program_id:program.payload.program_id};
 let clock=Date.parse(cutoff),cp=null,notify,started,release,available=false,reads=0,action=0,error;
 const busy=new Promise(ok=>{started=ok;}),unlock=new Promise(ok=>{release=ok;}),checkpoints=[];
 const absentReader=composeCustomerScienceReadersV1(async()=>null,undefined,async()=>null);
 const denyWork=async()=>{action++;throw Error('REFERENCE_ONLY_FIXTURE_NO_WORK');};
 const driver=createManagerAutonomousVirtualRuntimeV1({scope:runScope,approval_ref:'exact-native-priority',valid_until_ms:clock+120000,interval_ms:5000,test_only:true,production_hold:true},{
  reference:{clock:()=>clock,grantCurrent:async()=>current,readCheckpoint:async()=>cp,persist:async(rev,value)=>{assert.equal(rev,cp?.revision??0);cp=value;checkpoints.push(value);},
   readSnapshot:async()=>{
    reads++;
    if(available){const fresh=await repo.withReadOnlyRequestSnapshot(scope,c=>readCustomerNativeRuntimeSnapshotV1(c,runtime_chain_id,exact_pair));assert.equal(fresh.state_record.object_hash,exact_pair.state_record_hash);assert.equal(fresh.forecast_record.object_hash,exact_pair.forecast_record_hash);}
    const science=await evaluateProductionScienceV1(a,program,e,available?trace:null,available?reader:absentReader);
    const preview={...science.result,status:'CURRENT_REFERENCE_PREVIEW',test_only:true,production_eligible:false,persisted:false,action_authority:false,reference_summary:productionReferenceSummary(science.result.results,program.fact_id)};
    return {scope:runScope,program_fact_id:program.fact_id,program_status:'DRAFT',test_only:true,action_authority:false,production_plan:{program_fact_id:program.fact_id,season_id:scope.season_id,sources:{current_science_preview:preview}}};
   },projectSeasonPlan:async()=>{if(reads===1){started();await unlock;}return null;}},
  virtual:{clock:()=>clock,grantCurrent:async()=>false,claim:denyWork,finish:denyWork},resolveVirtualInputs:async()=>null,applyModeledReceipt:denyWork,
  subscribe:fn=>{notify=fn;fn('initial-source-observation');return()=>{};},onOutcome(){action++;},onError(e){error=e;}
 });
 try{
  driver.start();await busy;notify('older-ordinary-observation');available=true;
  notify('exact-current-native-observation',r.context_sha256);clock+=43522;release();await driver.settled();assert.ifError(error);
  assert.equal(checkpoints[0].reason,'NO_APPLICABLE_CURRENT_IRRIGATION_REFERENCE');
  assert.equal(checkpoints[1].source_event_ref,'exact-current-native-observation');assert.equal(checkpoints[1].reason,'IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED');assert(checkpoints[1].candidate_ids.includes('IRRIGATION_REVIEW'));
  assert.equal(checkpoints[2].source_event_ref,'older-ordinary-observation');assert.equal(action,0);
  console.log('D137_LOCAL_REAL_PG_SCIENCE_PRIORITY',JSON.stringify({pair:exact_pair,receipt_count:0,review_order:checkpoints.map(v=>v.source_event_ref),reason:checkpoints[1].reason,actual_publisher:false,actual_work:false}));
 }finally{release();driver.stop();await driver.settled();}
 // The real PG repository can hold an intact native pair while its original
 // admitted source becomes noncurrent mid-consumption. Reproduce the typed
 // 409 from the existing ADR adapter, restore its current source and notify
 // the same evidence identity while the failed read is still returning.
 {
  const {ProgramHoldV1}=await import('../src/domain/program/manager_field_program_v1.ts');
  const entered=Promise.withResolvers(),continueRead=Promise.withResolvers(),failed=Promise.withResolvers(),continueReturn=Promise.withResolvers();
  let cp=null,notify,reads=0,reviews=0,executed=0,error=null,ready=false;
  const referenceClock=Date.parse(cutoff),ref='same-exact-native-observation',pin=r.context_sha256;
  const denied=async()=>{executed++;throw Error('REFERENCE_FIXTURE_NO_WORK');};
  const makeSnapshot=preview=>({scope:runScope,program_fact_id:program.fact_id,program_status:'DRAFT',test_only:true,action_authority:false,production_plan:{program_fact_id:program.fact_id,season_id:scope.season_id,sources:{current_science_preview:preview}}});
  const actual=createManagerAutonomousVirtualRuntimeV1({scope:runScope,approval_ref:'real-pg-source-invalidation',valid_until_ms:referenceClock+120000,interval_ms:5000,test_only:true,production_hold:true},{
   reference:{clock:()=>referenceClock,grantCurrent:async()=>true,readCheckpoint:async()=>cp,persist:async(rev,next)=>{assert.equal(rev,cp?.revision??0);cp=next;},
    readSnapshot:async()=>{
     reads++;
     if(!ready)return makeSnapshot({status:'SOURCE_UNAVAILABLE',action_authority:false});
     const exact=await repo.withReadOnlyRequestSnapshot(scope,c=>readCustomerNativeRuntimeSnapshotV1(c,runtime_chain_id,exact_pair));
     assert.equal(exact.state_record.object_hash,exact_pair.state_record_hash);assert.equal(exact.forecast_record.object_hash,exact_pair.forecast_record_hash);
     if(reads===2){entered.resolve();await continueRead.promise;}
     try{const evaluated=await evaluateProductionScienceV1(a,program,e,{...trace,mcft:{...trace.mcft,state_record:exact.state_record,forecast_record:exact.forecast_record}},reader);
      return makeSnapshot({...evaluated.result,status:'CURRENT_REFERENCE_PREVIEW',test_only:true,production_eligible:false,persisted:false,action_authority:false,reference_summary:productionReferenceSummary(evaluated.result.results,program.fact_id)});
     }catch(err){assert(err instanceof ProgramHoldV1);assert.equal(err.message,'CUSTOMER_IRRIGATION_SOURCE_NOT_CURRENT');failed.resolve();await continueReturn.promise;throw err;}
    }},
   virtual:{clock:()=>referenceClock,grantCurrent:async()=>false,claim:denied,finish:denied},resolveVirtualInputs:async()=>{reviews++;return null;},applyModeledReceipt:denied,
   subscribe:fn=>{notify=fn;return()=>{};},onOutcome(){executed++;},onError(e){error=e;}
  });
  try{
   actual.start();await actual.settled();ready=true;notify(ref,pin);
   await Promise.race([entered.promise,actual.settled().then(()=>{throw error??Error('no native reader');})]);
   current=false;continueRead.resolve();
   await Promise.race([failed.promise,actual.settled().then(()=>{throw error??Error('no native scientific rejection');})]);
   // The actual capability publisher deduplicates identical ready pins. A
   // transient typed rejection must not require a second publication.
   current=true;continueReturn.resolve();await actual.settled();assert.ifError(error);
   assert.equal(reads,3);assert.equal(reviews,1);assert.equal(executed,0);assert.equal(cp.reason,'IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED');assert.equal(cp.source_event_ref,ref);
   console.log('D137_NATIVE_PG_ADR_READ_INVALIDATION_RECOVERY',JSON.stringify({exact_native_pair:true,actual_admitted_source_rejection:true,source_reattached:true,reads,reviews,execution:executed,historical_fixture:true}));
  }finally{current=true;continueRead.resolve();continueReturn.resolve();actual.stop();await actual.settled();}
 }
 await assert.rejects(repo.withReadOnlyRequestSnapshot(scope,c=>readCustomerNativeRuntimeSnapshotV1(c,runtime_chain_id,{...exact_pair,state_record_hash:'sha256:'+'0'.repeat(64)})),/PV03_PERSISTED_PAIR_HASH_MISMATCH/);
 current=false;assert.equal(compose({...i,pair,scientific_admission:admission,assertScientificAdmission}).status,'HOLD');
 await assert.rejects(evaluateProductionScienceV1(a,program,e,trace,reader),/CUSTOMER_IRRIGATION_SOURCE_NOT_CURRENT/);
 const rows=(await db.readerPool.query("SELECT record_json->>'type' type,count(*)::int n FROM public.facts WHERE record_json#>>'{payload,runtime_chain_id}'=$1 GROUP BY 1 ORDER BY 1",[runtime_chain_id])).rows;
 assert.deepEqual(rows,[{type:'mcft_customer_native_forecast_fact_v1',n:1},{type:'mcft_customer_native_state_fact_v1',n:1}]);
 console.log('D135_LOCAL_ACTUAL_PG_PAIR_DIRECT_SCIENCE_CONSUMED',JSON.stringify({native_pair:rows,actual_native_db_writer:true,actual_native_readonly_reader:true,candidate:'IRRIGATION_REVIEW',reviewed_p:out.result.results.irrigation.source.table_p_at_5_mm_day,wrong_pair_denied:true,revocation_denied:true,actual_closed_hour_source:false,action_authority:false,execution:false}));
});


test('same observation recovers while an empty snapshot is still being planned, without replaying an action',async()=>{
 const {createManagerAutonomousVirtualRuntimeV1}=await import('../src/services/manager_autonomous_virtual_runtime_v1.ts');
 for(const mode of ['dry','wet','missing','revoked','stopped','unchanged-ready','pending','newer']){
  const {runScope,readSnapshot,setSource}=await samePlanScienceFixture();
  let cp=null,notify,fail,grant=true,reads=0,reviews=0,actions=0;
  const clock=Date.parse(cutoff),ref='same-observation',pin='a'.repeat(64);
  const busy=Promise.withResolvers(),release=Promise.withResolvers();
  const forbidden=async()=>{actions++;throw Error('no execution in this test');};
  const runtime=createManagerAutonomousVirtualRuntimeV1({scope:runScope,approval_ref:'same-event-test',valid_until_ms:clock+30000,interval_ms:5000,test_only:true,production_hold:true},{
   reference:{clock:()=>clock,grantCurrent:async()=>grant,readCheckpoint:async()=>cp,
    persist:async(rev,next)=>{assert.equal(rev,cp?.revision??0);cp=next;},
    readSnapshot:async()=>{reads++;return readSnapshot();},
    projectSeasonPlan:async()=>{
     if(reads===2){busy.resolve();await release.promise;}
     // Exercise a plan with zero typed lines as well as no plan projection.
     return reads===2&&mode==='dry'?{scope:runScope,program_fact_id:program.fact_id,
      lines:[],test_only:true,physical_execution:false,production_hold:true,action_authority:false}:null;
    }},
   processScheduledWork:async()=>({handled:mode==='pending',followup:null}),
   virtual:{clock:()=>clock,grantCurrent:async()=>false,claim:forbidden,finish:forbidden},
   resolveVirtualInputs:async()=>{reviews++;return null;},applyModeledReceipt:forbidden,
   subscribe:fn=>{notify=fn;return()=>{};},onOutcome(){actions++;},onError:e=>{fail=e;}
  });
  try{
   setSource(null);runtime.start();await runtime.settled();assert.ifError(fail);
   if(mode==='unchanged-ready')setSource(fixture({directObserved:true,revised:true}));
   notify(ref,pin);await Promise.race([busy.promise,runtime.settled().then(()=>{throw fail??Error('did not enter projection');})]);
   // Identical source and pin can be emitted again after a real HOLD.
   if(mode!=='missing')setSource(fixture({directObserved:true,revised:true,observedVwc:mode==='wet' ? .29 : .23}));
   notify(ref,pin);notify(ref,pin);
   if(mode==='newer')notify('new-observation','b'.repeat(64));
   if(mode==='revoked')grant=false;
   if(mode==='stopped')runtime.stop();
   release.resolve();await runtime.settled();assert.ifError(fail);
   assert.equal(actions,0,mode);
   assert.equal(reads,['dry','wet','missing','newer'].includes(mode)?3:2,mode);
   assert.equal(reviews,['dry','unchanged-ready','newer'].includes(mode)?1:0,mode);
   if(mode==='revoked')assert.equal(cp.state,'STOPPED');
   if(mode==='wet')assert.equal(cp.reason,'BELOW_REFERENCE_THRESHOLD_RECHECK');
   if(mode==='missing')assert.equal(cp.reason,'NO_APPLICABLE_CURRENT_IRRIGATION_REFERENCE');
   if(mode==='dry'||mode==='newer'){
    assert.equal(cp.reason,'IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED');
    assert.equal(cp.source_event_ref,mode==='newer'?'new-observation':ref);
   }
   assert.equal(cp.action_authority,false);
  }finally{release.resolve();runtime.stop();await runtime.settled();}
 }
});


test('original admitted source invalidation during a science-ready read remains a science wait and permits only bounded fresh recovery',async()=>{
 const {createManagerAutonomousVirtualRuntimeV1}=await import('../src/services/manager_autonomous_virtual_runtime_v1.ts');
 const {ProgramHoldV1}=await import('../src/domain/program/manager_field_program_v1.ts');
 for(const mode of ['dry','still-missing','pending','revoked','unrelated']){
  let calls=0,readCount=0,check=null,notify,error,grant=true,actions=0,reviews=0,failedReason=null;
  const entered=Promise.withResolvers(),allowRead=Promise.withResolvers(),failed=Promise.withResolvers(),allowReturn=Promise.withResolvers();
  const {runScope,readSnapshot,setSource}=await samePlanScienceFixture(async()=>{if(++calls===1){entered.resolve();await allowRead.promise;}});
  const ref='same-current-native-observation',pin='e'.repeat(64),clock=Date.parse(cutoff);
  const forbidden=async()=>{actions++;throw Error('NO_MODEL_EXECUTION');};
  const runtime=createManagerAutonomousVirtualRuntimeV1({scope:runScope,approval_ref:'same-admitted-source-recovery',valid_until_ms:clock+30000,interval_ms:5000,test_only:true,production_hold:true},{
   reference:{clock:()=>clock,grantCurrent:async()=>grant,readCheckpoint:async()=>check,persist:async(rev,cp)=>{assert.equal(rev,check?.revision??0);check=cp;},
    readSnapshot:async()=>{readCount++;try{return await readSnapshot();}
     catch(e){assert(e instanceof ProgramHoldV1);assert.equal(e.status,409);assert.equal(e.message,'CUSTOMER_IRRIGATION_SOURCE_NOT_CURRENT');failed.resolve();await allowReturn.promise;if(mode==='unrelated')throw Error('DATABASE_CONNECTION_LOST');throw e;}}},
   processScheduledWork:async cp=>{if(cp.revision===2)failedReason=cp.reason;return {handled:mode==='pending',followup:null};},
   virtual:{clock:()=>clock,grantCurrent:async()=>false,claim:forbidden,finish:forbidden},resolveVirtualInputs:async()=>{reviews++;return null;},applyModeledReceipt:forbidden,
   subscribe:fn=>{notify=fn;return()=>{};},onOutcome(){actions++;},onError:e=>{error=e;}
  });
  try{
   setSource(null);runtime.start();await runtime.settled();assert.ifError(error);
   const admitted=fixture({directObserved:true,revised:true});setSource(admitted);notify(ref,pin);
   await Promise.race([entered.promise,runtime.settled().then(()=>{throw error??Error('no admitted read');})]);
   // The normal adapter sees revoked/missing current custody after selection.
   // Reinstall only the same valid synthetic scope, never the old result.
   setSource(null);allowRead.resolve();
   await Promise.race([failed.promise,runtime.settled().then(()=>{throw error??Error('no source rejection');})]);
   if(mode!=='still-missing')setSource(fixture({directObserved:true,revised:true}));
   notify(ref,pin);notify(ref,pin);
   if(mode==='revoked')grant=false;
   allowReturn.resolve();await runtime.settled();assert.ifError(error);
   assert.equal(actions,0,mode);
   assert.equal(readCount,['dry','still-missing'].includes(mode)?3:2,mode);
   assert.equal(reviews,mode==='dry'?1:0,mode);
   if(mode==='dry')assert.equal(check.reason,'IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED');
   if(mode==='still-missing')assert.equal(check.reason,'NO_APPLICABLE_CURRENT_IRRIGATION_REFERENCE');
   if(mode==='pending')assert.equal(check.reason,'CURRENT_SCIENCE_UNAVAILABLE');
   if(mode==='revoked')assert.equal(check.state,'STOPPED');
   if(mode==='unrelated')assert.equal(check.reason,'SOURCE_OR_CONNECTION_UNAVAILABLE');
   assert.equal(check.action_authority,false);
   if(mode!=='revoked')assert.equal(failedReason,mode==='unrelated'?'SOURCE_OR_CONNECTION_UNAVAILABLE':'CURRENT_SCIENCE_UNAVAILABLE');
  }finally{allowRead.resolve();allowReturn.resolve();runtime.stop();await runtime.settled();}
 }
});

test('CURRENT irrigation gives the host two turns during a science read and rejects withdrawal at either boundary',async()=>{
 const {createProductHostEpochMaintenanceV1}=await import('../src/services/manager_autonomous_product_host_epoch_v1.ts');
 for(const withdrawAt of [0,1,2]){
  let pulses=0,lost=0,queued,reading=true;
  const host=createProductHostEpochMaintenanceV1({interval_ms:5000,renewCurrent:async()=>{pulses++;return true;},onLost:()=>{lost++;}});
  // The next two callbacks model pending heartbeat work, not elapsed seconds.
  const onTurn=async()=>{
   if(!reading)return;
   await host.pulse();
   if(pulses===withdrawAt)ctx.setSource(null);
   if(pulses<2)queued=setImmediate(onTurn);
  };
  const ctx=await samePlanScienceFixture(()=>{queued=setImmediate(onTurn);},'CURRENT');
  try{
   if(withdrawAt)await assert.rejects(ctx.readSnapshot(),/CUSTOMER_IRRIGATION_SOURCE_NOT_CURRENT/);
   else{
    const snapshot=await ctx.readSnapshot();
    assert(snapshot.production_plan.sources.current_science_preview.candidates.some(c=>c.candidate_id==='IRRIGATION_REVIEW'));
   }
   assert.equal(pulses,withdrawAt||2);
   assert.equal(lost,0);
  }finally{reading=false;clearImmediate(queued);await host.stop();}
 }
});
