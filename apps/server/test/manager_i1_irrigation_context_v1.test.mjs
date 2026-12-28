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
function fixture({unresolved=false,directObserved=false,revised=false}={}){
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
 const previous={config_hash:c.config_hash,logical_time:iso(H-h),state_ref:'test:previous',storage_mm:'230.000000',storage_variance_mm2:'25.000000000000'};
 const prior=executeCustomerHourlyWaterBalanceV1({customer_config:config,previous,interval_start_exclusive:historical.interval_start,interval_end_inclusive:historical.interval_end,gross_rainfall_mm_decimal:historical.rainfall_mm,historical_et0_mm_decimal:historical.et0_mm,crop_stage_code:config.crop_stage_code,kc_decimal:config.kc_decimal,rainfall_source_ref:historical.rainfall_source_ref,et0_source_ref:historical.et0_source_ref,irrigation_zero_source_ref:historical.irrigation_zero_source_ref});
 const observation={test_only:true,scope,source_record_id:'test:obs-native',binding_id:'test:retained-synthetic-binding',observed_at:iso(H-300000),available_at:iso(H-299000),value_fraction:.23,quality_status:'PASS',support:{kind:'SYNTHETIC_ROOT_ZONE_MEAN',root_zone_depth_mm:'1000.000000',support_ref:config.support.support_ref}};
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

test('actual existing admitted-irrigation source reader and production-science entry consume composed retained bytes; source revoke rejects',async()=>{
 const i=fixture(),r=compose(i);assert.equal(r.status,'COMPOSED_REFERENCE_CONTEXT_TEST_ONLY');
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
 assert.ok(out.result.candidates.some(x=>x.candidate_id==='IRRIGATION_REVIEW'));assert.equal(out.result.production_eligible,false);assert.equal(out.result.action_authority,false);assert.equal(out.result.results.irrigation.points.length,2);
 assert.ok(out.selection.some(x=>x.role==='irrigation.source_bundle'&&x.sha256===r.context_sha256));
 i.revoke();await assert.rejects(evaluateProductionScienceV1(a,program,e,trace,reader),/CUSTOMER_IRRIGATION_SOURCE_NOT_CURRENT/);
});

test('direct observed independent source uses existing exact I1 state+forecast/ADR, no CHU GDU conversion; missing/revoked/cross source fails closed',()=>{const f=fixture({directObserved:true}),r=compose(f);assert.equal(r.status,'COMPOSED_REFERENCE_CONTEXT_TEST_ONLY',r.reason);assert.equal(r.context.daily_points.length,2);assert.ok(r.context.daily_points.every(d=>d.stage_code==='MID_SEASON'&&d.kc===1.2));for(const patch of [{assertDirectObservedEvidenceCurrent:()=>false},{assertDirectStandardReferenceCurrent:()=>false},{assertDirectObservedEvidenceCurrent:undefined},{cropWaterUse:{...f.cropWaterUse,thermal:{}}}])assert.equal(compose({...f,...patch}).status,'HOLD');});

import {prepareManagerLocalI1ScientificSourceV1} from '../../../scripts/product/e2e01/manager-local-i1-scientific-source.mjs';
test('normal source selector retains independent direct world before H, reuses exact current water use, and invalidates on permission/source withdrawal',async()=>{
 const f=fixture({directObserved:true}),{standardReference,...evidence}=f.cropWaterUse.direct;
 const oldNow=Date.now,env=process.env.MCFT_I1_TEST_ONLY,oldEnv=process.env.NODE_ENV;Date.now=()=>H-5000;process.env.MCFT_I1_TEST_ONLY='1';process.env.NODE_ENV='test';
 const facts=new Map(),writer={query:async(sql,args)=>{
 if(sql.includes('field_index_v1'))return {rows:[{updated_ts_ms:'1',polygon_geojson_json:{type:'Polygon',coordinates:[[[1,1],[1,2],[2,2],[1,1]]]}}]};
 if(sql.includes('current_database()'))return {rows:[{db:'geox_pv02_i1_test',role:'geox_runtime_v1',session_role:'geox_runtime_v1',rolsuper:false,schema_create:false,facts_insert:true}]};
 if(sql.includes('clock_timestamp()'))return {rows:[{now:new Date(H-5000)}]};
 if(sql.includes('INSERT INTO public.facts')){const [fact_id,occurred_at,json]=args;facts.set(fact_id,{fact_id,occurred_at,source:'test-only/independent-adr-synthetic-world/v1',record_json:JSON.parse(json)});return {rows:[]};}
 if(sql.includes('FROM public.facts'))return {rows:facts.has(args[0])?[facts.get(args[0])]:[]};throw Error(sql);
 }};
 let enabled=true,standard=null;const model={scope:fullScope,actor_id:'fdw_'+profile.subject,test_only:true,production_hold:true,physical_execution:false,approval_ref:'model-consent',owner_ref:'model-owner',valid_until_ms:H+h};
 const grant={schema:'geox.local-owner-i1-synthetic-science.v1',decision:'AUTHORIZE_I1_SIMULATED_SCIENCE_REFERENCE_ONLY',status:'ACTIVE',scope:fullScope,actor_id:model.actor_id,approval_ref:'independent-science-approval',source_approval_ref:'independent-water-source',test_only:true,production_hold:true,physical_execution:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED',approved_at_ms:H-h,valid_until_ms:H+h,world:{crop_code:'CORN',product_type:'GRAIN_MAIZE',cultivar_id:evidence.cropIdentity.cultivar_id,phenology_semantics:'INDEPENDENT_DIRECT_MODEL_PHENOLOGY_WALL_RELATIVE_FORECAST_ONLY',source_ref:'test:world',water_use_ref:'test:world-water',mapping:f.cropWaterUse.waterUse.mapping,schedule:f.cropWaterUse.waterUse.schedule,et0_semantics:'FAO56_EQUIVALENT_SIM_V1_SCENARIO_ASSUMPTION_NOT_MEASURED',et0_assumption_mm_hour:'0.250000',rain_assumption_mm_hour:'0.000000',hydraulic:{root_depth_mm:'1000.000000',field_capacity_fraction:'0.310000',wilting_point_fraction:'0.190000',saturation_fraction:'0.450000'}}};
 try{
 const science=prepareManagerLocalI1ScientificSourceV1({writerPool:writer,pool:{query:writer.query},profile,readPolicy:()=>policy,consent:model,current:()=>enabled,scope:fullScope,readAdmission:()=>grant,readCurrentProgram:()=>program,readCurrentThermalIdentity:()=>{throw Error('legacy must not run')},readClosedHourSource:()=>null,readPublishedPair:()=>null,assertPublishedPairCurrent:()=>false,readDirectObservedEvidence:()=>evidence,assertDirectObservedEvidenceCurrent:r=>enabled&&digest(r)===digest(evidence),readDirectStandardReference:({waterUse:u})=>{assert.equal(science.assertDirectWaterUseCurrent(u),true);const {content_sha256,...b}=standardReference,body={...b,water_use_ref:u.ref.ref,water_use_sha256:u.ref.hash.slice(7)};standard={...body,content_sha256:digest(body)};return standard;},assertDirectStandardReferenceCurrent:(r,u)=>enabled&&digest(r)===digest(standard)&&science.assertDirectWaterUseCurrent(u)});
 const req={scope:fullScope,logical_time:iso(H),source_snapshot:evidence.settledSnapshot},first=await science.readCurrentSettledStage(req);assert.ok(first);assert.equal(first.crop_stage_code,'MID_SEASON');assert.equal(first.kc_decimal,'1.200000');assert.equal(facts.size,1);assert.equal(science.assertCurrentSettledStage(first,evidence.settledSnapshot),true);science.clearContext();assert.equal(science.assertCurrentSettledStage(first,evidence.settledSnapshot),true);const second=await science.readCurrentSettledStage(req);assert.deepEqual(second,first);assert.equal(facts.size,1);assert.deepEqual(science.readAdmissions({},program),[]);enabled=false;assert.equal(science.assertCurrentSettledStage(first,evidence.settledSnapshot),false);assert.equal(await science.readCurrentSettledStage(req),null);
 }finally{Date.now=oldNow;if(env===undefined)delete process.env.MCFT_I1_TEST_ONLY;else process.env.MCFT_I1_TEST_ONLY=env;if(oldEnv===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=oldEnv;}
});

test('publisher 2025 exact direct reference selects revised p=.50, original 1998 p=.55 preserved, same original formula',()=>{const a=fixture({directObserved:true}),b=fixture({directObserved:true,revised:true});const old=compose(a),current=compose(b);assert.equal(old.status,'COMPOSED_REFERENCE_CONTEXT_TEST_ONLY',old.reason);assert.equal(current.status,'COMPOSED_REFERENCE_CONTEXT_TEST_ONLY',current.reason);assert.equal(old.context.irrigation_reference_profile,undefined);assert.equal(current.context.irrigation_reference_profile.source_version,rev1.source_version);assert.equal(current.context.irrigation_reference_profile.table_p_at_5_mm_day,.50);const run=context=>evaluateMaizeIrrigationReferenceV1({test_only:true,program,scope,decision_cutoff:cutoff,context});const previous=run(old.context),next=run(current.context);assert.equal(previous.status,'REFERENCE_EVALUATED');assert.equal(next.status,'REFERENCE_EVALUATED');assert.equal(previous.source.table_p_at_5_mm_day,.55);assert.equal(next.source.table_p_at_5_mm_day,.50);assert.equal(next.source.source_original_sha256,rev1.source_original_sha256);assert.equal(next.points[0].adjusted_p,Number((previous.points[0].adjusted_p-.05).toFixed(6)));assert.notEqual(next.source_parameters_sha256,previous.source_parameters_sha256);assert.equal(next.scientific_qualification,'NOT_ESTABLISHED');for(const c of [{...current.context,irrigation_reference_profile:undefined},{...current.context,irrigation_reference_profile:{...current.context.irrigation_reference_profile,table_p_at_5_mm_day:.55}},{...current.context,root_depth_cm:40},{...current.context,daily_points:current.context.daily_points.map(d=>({...d,kc:.6}))}])assert.equal(run(c).status,'NOT_EVALUATED');assert.equal(compose({...b,assertDirectStandardReferenceCurrent:()=>false}).status,'HOLD');});
