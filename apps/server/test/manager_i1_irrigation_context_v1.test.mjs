import test from 'node:test';
import assert from 'node:assert/strict';
import {builtinCropSkillV1} from '../../../packages/crop-skills/src/index.ts';
import {semanticHashV1} from '../src/domain/twin_runtime/canonical_identity_v1.ts';
import {digest} from '../src/domain/field/soil_csv_p2_v1.ts';
import {validateCustomerScalarRuntimeConfigV1} from '../src/domain/twin_runtime/customer_scalar_runtime_config_v1.ts';
import {executeCustomerHourlyWaterBalanceV1} from '../src/domain/soil_water/hourly_water_balance_v1.ts';
import {assimilateCustomerScalarTestV1} from '../src/domain/soil_water/customer_scalar_assimilation_v1.ts';
import {executeCustomerPure72hForecastV1} from '../src/domain/twin_runtime/pure_72h_forecast_math_v1.ts';
import {resolveManagerIrrigationStageKcV1} from '../src/domain/decision/manager_raw_irrigation_composition_v1.ts';
import {evaluateMaizeIrrigationReferenceV1} from '../src/domain/agronomy/maize-irrigation-reference-v1.mjs';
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
function fixture({unresolved=false}={}){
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
 const cropWaterUse={identity,boundary_version:thermalScope.boundary_version,boundary_sha256:thermalScope.boundary_sha256,thermal,waterUse:{scope,available_at:iso(H),valid_until:end,ref:mk('water-use',{mapping,schedule}),mapping,schedule}};
 const stage=resolveManagerIrrigationStageKcV1({program,scope,asOf:iso(H),until:end,observedAt:iso(H),thermal,modeled:null,waterUse:cropWaterUse.waterUse});
 assert(stage,'expected existing thermal projection');assert.equal(stage.kc.stage_code,'LATE_SEASON');assert.equal(stage.kc.kc,.6);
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
 const source={fact_id:'retained-closed-hour-source-fact',body:signed({scope:fullScope,source_approval_ref:'root-zone-admission',boundary_version:'1',boundary_sha256:thermalScope.boundary_sha256,logical_time:iso(H),actual_retained_at:iso(H-1000),valid_until_ms:H+2*h,test_only:true,production_hold:true,physical_execution:false,source_lane:'SIMULATED_DEV_ONLY',customer_config:config,historical,future:forcing,observation_receipt:{raw_fact_id:'raw-native',observation_fact_id:'obs-native',actual_commit_ack_at:observation.available_at}})};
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
 return {program,source,pair,scientific_admission,cropWaterUse,decision_cutoff:cutoff,assertScientificAdmission:a=>enabled&&a.content_sha256===scientific_admission.content_sha256,revoke:()=>enabled=false};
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
