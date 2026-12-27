import {test} from 'node:test';
import assert from 'node:assert/strict';
import {accumulateCornBase50CalendarGduBoundsV1,projectManagerSeasonThermalProgressV1} from './manager_season_thermal_progress_v1.js';
import type {CornBase50ThermalDayV1} from '../twin_runtime/biological_stage_authority_v1.js';
const row=(local_date:string):CornBase50ThermalDayV1=>({local_date,coverage:'COMPLETE',max_temp_f:70,min_temp_f:50});
const calendar={start_date:'2026-05-01',end_date:'2026-05-03'};
test('the expected calendar identifies absent whole rows and first/last missing dates',()=>{
  const complete=accumulateCornBase50CalendarGduBoundsV1({...calendar,days:[row('2026-05-01'),row('2026-05-02'),row('2026-05-03')]});
  assert.deepEqual([complete.lower_gdu,complete.upper_gdu,complete.expected_day_count,complete.absent_date_count],[30,30,3,0]);
  const missing=accumulateCornBase50CalendarGduBoundsV1({...calendar,days:[row('2026-05-01'),row('2026-05-03')]});
  assert.deepEqual([missing.lower_gdu,missing.upper_gdu,missing.missing_or_invalid_day_count,missing.absent_dates],[20,56,1,['2026-05-02']]);
  const edges=accumulateCornBase50CalendarGduBoundsV1({...calendar,days:[row('2026-05-02')]});
  assert.deepEqual([edges.lower_gdu,edges.upper_gdu,edges.absent_dates],[10,82,['2026-05-01','2026-05-03']]);
  const explicit=accumulateCornBase50CalendarGduBoundsV1({...calendar,days:[row('2026-05-01'),{...row('2026-05-02'),coverage:'MISSING_OR_INVALID'},row('2026-05-03')]});
  assert.deepEqual([explicit.lower_gdu,explicit.upper_gdu,explicit.missing_or_invalid_day_count,explicit.absent_date_count],[20,56,1,0]);
});
test('duplicates, invalid date, outside window, invalid extrema, oversized calendar fail closed',()=>{
  assert.throws(()=>accumulateCornBase50CalendarGduBoundsV1({...calendar,days:[row('2026-05-01'),row('2026-05-01')]}),/THERMAL_DUPLICATE_SOURCE_DATE/);
  assert.throws(()=>accumulateCornBase50CalendarGduBoundsV1({...calendar,days:[row('2026-02-30')]}),/THERMAL_CALENDAR_DATE_INVALID/);
  assert.throws(()=>accumulateCornBase50CalendarGduBoundsV1({...calendar,days:[row('2026-04-30')]}),/THERMAL_SOURCE_DATE_OUTSIDE_WINDOW/);
  assert.throws(()=>accumulateCornBase50CalendarGduBoundsV1({...calendar,days:[{...row('2026-05-01'),max_temp_f:null}]}),/THERMAL_SOURCE_EXTREMA_INVALID/);
  assert.throws(()=>accumulateCornBase50CalendarGduBoundsV1({...calendar,end_date:'2030-05-01',days:[]}),/THERMAL_CALENDAR_WINDOW_INVALID/);
});
const input={crop_code:'CORN',season_start:'2026-04-01',season_end:'2026-10-01',sowing:{earliest_date:'2026-05-01',latest_date:'2026-05-02'},as_of:'2026-05-03T22:30:00.000Z',history:{local_time_zone:'Europe/Amsterdam',days:[row('2026-05-01'),row('2026-05-02'),row('2026-05-03')]}};
test('local date, range and uncertain planting day; start/end coverage independent from sparse records',()=>{
  const result=projectManagerSeasonThermalProgressV1(input);
  assert.equal(result.status,'THERMAL_REFERENCE_ONLY');
  assert.deepEqual([result.bounds?.lower_gdu,result.bounds?.upper_gdu,result.bounds?.planting_uncertain_day_count],[10,30,2]);
  assert.equal(result.stage,null);
  assert.equal(result.action_authority,false);
  assert.equal(result.science_authority,false);
  const midnightInUtc={...input,history:{...input.history,local_time_zone:'UTC',days:input.history.days.slice(0,2)}};
  assert.equal(projectManagerSeasonThermalProgressV1(midnightInUtc).bounds?.expected_day_count,2);
  assert.throws(()=>projectManagerSeasonThermalProgressV1({...input,history:{...input.history,local_time_zone:'UTC'}}),/THERMAL_SOURCE_DATE_OUTSIDE_WINDOW/);
});
test('unknown sowing, no bound history, wrong crop, all missing and wrong season stay unqualified',()=>{
  assert.equal(projectManagerSeasonThermalProgressV1({...input,sowing:null}).reason_code,'ACTUAL_SOWING_DATE_UNKNOWN');
  assert.equal(projectManagerSeasonThermalProgressV1({...input,history:null}).reason_code,'APPLICABLE_HISTORICAL_DAILY_TEMPERATURE_NOT_BOUND');
  assert.equal(projectManagerSeasonThermalProgressV1({...input,crop_code:'SOYBEAN'}).reason_code,'THERMAL_METHOD_NOT_SUPPORTED_FOR_CROP');
  assert.equal(projectManagerSeasonThermalProgressV1({...input,history:{...input.history,days:[]}}).bounds,null);
  assert.throws(()=>projectManagerSeasonThermalProgressV1({...input,season_start:'2026-05-02'}),/THERMAL_SOWING_OUTSIDE_SEASON/);
});
test('DST calendar days remain distinct, no unqualified stage or observed claim, incomplete disables model stage',()=>{
  const x=accumulateCornBase50CalendarGduBoundsV1({start_date:'2026-03-28',end_date:'2026-03-30',days:[row('2026-03-28'),row('2026-03-29'),row('2026-03-30')]});
  assert.equal(x.expected_day_count,3);
  const policy={maturity_gdu:100,conservative_r5_reference_min_remaining_gdu:95};
  const y=projectManagerSeasonThermalProgressV1({...input,applicable_policy:policy});
  assert.ok(y.stage);assert.equal(y.science_authority,false);
  const missing=projectManagerSeasonThermalProgressV1({...input,applicable_policy:policy,history:{...input.history,days:[row('2026-05-01'),row('2026-05-03')]}});
  assert.equal(missing.stage,null);assert.equal(missing.reason_code,'HISTORICAL_DATES_INCOMPLETE');
});

import {projectRetainedManagerThermalSourceV1,type ManagerRetainedThermalSourceV1,type ManagerThermalReadScopeV1} from './manager_season_thermal_progress_v1.js';
const scope:ManagerThermalReadScopeV1={tenant_id:'t',project_id:'p',group_id:'g',field_id:'field_A',season_id:'season_A',program_fact_id:'program_A',boundary_version:'123',boundary_sha256:'a'.repeat(64)};
const ref={source_ref:'retained-temperature',source_sha256:'sha256:'+'b'.repeat(64)};
const retained:ManagerRetainedThermalSourceV1={scope,history_semantics:'FIELD_BOUND_HISTORICAL_LOCAL_DAY_EXTREMA_F',approval_ref:'fixture-only-source-approval',available_at:'2026-05-03T22:10:00.000Z',valid_until:'2026-05-05T00:00:00.000Z',history_ref:ref,local_time_zone:'Europe/Amsterdam',days:input.history.days};
const qualifiedInput={scope,crop_code:input.crop_code,cultivar_id:null,season_start:input.season_start,season_end:input.season_end,manager_sowing:input.sowing,as_of:input.as_of,source:retained};
test('existing independent retained source may yield exact-scope GDU reference, not scientific authority',()=>{
 const result=projectRetainedManagerThermalSourceV1(qualifiedInput);
 assert.equal(result.status,'THERMAL_REFERENCE_ONLY');assert.equal(result.bounds?.upper_gdu,30);
 assert.equal(result.stage,null);assert.equal(result.science_authority,false);
 for(const [key,value] of [['tenant_id','other'],['field_id','field_B'],['season_id','season_B'],['program_fact_id','other_program'],['boundary_version','124'],['boundary_sha256','f'.repeat(64)]]){
  assert.throws(()=>projectRetainedManagerThermalSourceV1({...qualifiedInput,source:{...retained,scope:{...scope,[key]:value}}}),/THERMAL_RETAINED_SOURCE_SCOPE_OR_RIGHTS_INVALID/);
 }
 assert.throws(()=>projectRetainedManagerThermalSourceV1({...qualifiedInput,source:{...retained,valid_until:input.as_of}}),/THERMAL_RETAINED_SOURCE_SCOPE_OR_RIGHTS_INVALID/);
 assert.throws(()=>projectRetainedManagerThermalSourceV1({...qualifiedInput,source:{...retained,available_at:'2026-05-04T00:00:00.000Z'}}),/THERMAL_RETAINED_SOURCE_SCOPE_OR_RIGHTS_INVALID/);
 assert.throws(()=>projectRetainedManagerThermalSourceV1({...qualifiedInput,source:{...retained,available_at:'2026-05-03T21:00:00.000Z'}}),/THERMAL_RETAINED_SOURCE_DATE_AFTER_AVAILABILITY/);
});
test('retained exact sowing fact takes precedence over an absent declaration; conflict requires review',()=>{
 const actual_sowing={earliest_date:'2026-05-02',latest_date:'2026-05-02',source_ref:'actual-sowing-ref',source_sha256:'sha256:'+'c'.repeat(64)};
 const source={...retained,actual_sowing,days:retained.days.slice(1)};
 const actual=projectRetainedManagerThermalSourceV1({...qualifiedInput,source,manager_sowing:null});
 assert.equal(actual.bounds?.expected_day_count,2);
 assert.equal(actual.bounds?.lower_gdu,10);
 assert.throws(()=>projectRetainedManagerThermalSourceV1({...qualifiedInput,source:{...retained,actual_sowing:{...actual_sowing,latest_date:'2026-05-04'}}}),/THERMAL_RETAINED_SOWING_AFTER_AVAILABILITY/);
 const conflict=projectRetainedManagerThermalSourceV1({...qualifiedInput,source,manager_sowing:{earliest_date:'2026-05-01',latest_date:'2026-05-01'}});
 assert.equal(conflict.reason_code,'ACTUAL_SOWING_SOURCE_CONFLICT');
 assert.equal(conflict.bounds,null);
});

import {projectManagerFopStageReviewV1} from './manager_season_thermal_progress_v1.js';
const stageRef=(source_ref:string,digit:string)=>({source_ref,source_sha256:'sha256:'+digit.repeat(64)});
const qualifiedSource:ManagerRetainedThermalSourceV1={...retained,admitted_context_sha256:'d'.repeat(64),
 actual_sowing:{earliest_date:'2026-05-01',latest_date:'2026-05-01',crop_code:'CORN',cultivar_id:'synthetic-cultivar',...stageRef('actual-sow','e')},
 cultivar_stage_policy:{cultivar_id:'synthetic-cultivar',policy:{maturity_gdu:100,conservative_r5_reference_min_remaining_gdu:90},...stageRef('policy','c')},
 stage_qualification:{semantics:'EXACT_FIELD_REGION_CULTIVAR_THERMAL_POLICY',zone_id:'zone-a',region_id:'region-a',crop_code:'CORN',cultivar_id:'synthetic-cultivar',boundary_sha256:scope.boundary_sha256,
  method_id:'CORN_BASE50_DAILY_EXTREMA_CAP86_FLOOR50_V1',stage_system:'CORN_RESIDUAL_TO_MATURITY_MODEL_V1',region_ref:stageRef('region','a'),cultivar_identity_ref:stageRef('identity','b'),
  method_ref:stageRef('method','c'),uncertainty_ref:stageRef('uncertainty','d'),available_at:retained.available_at,valid_from:retained.available_at,valid_until:retained.valid_until}};
test('exact independent region, cultivar, actual sowing, historical source and method qualification yield narrow model authority and stage-sensitive FOP review',()=>{
 const actual=projectRetainedManagerThermalSourceV1({...qualifiedInput,cultivar_id:'synthetic-cultivar',source:qualifiedSource});
 assert.ok('stage_authority' in actual&&actual.stage_authority);
 assert.equal(actual.stage_authority.epistemic_class,'THERMAL_MODEL_DERIVED');
 assert.equal(actual.stage_authority.resolved_biological_stage,'R5_DENT_OR_LATER_PRE_R6_MODEL_ESTIMATE');
 assert.equal(actual.stage_authority.observed_biological_stage_claimed,false);
 assert.equal(actual.science_authority,false);assert.equal(actual.action_authority,false);
 const base={context:actual,scope:{tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id,season_id:scope.season_id},program_fact_id:scope.program_fact_id,basis_fact_id:'basis-a',as_of:qualifiedInput.as_of,
  candidates:[{candidate_id:'sow-a',kind:'SOWING'},{candidate_id:'irrigation-a',kind:'IRRIGATION'},{candidate_id:'top-a',kind:'TOP_DRESSING'}],work:[{work_fact_id:'work-top',kind:'TOP_DRESSING'},{work_fact_id:'work-base',kind:'BASE_FERTILIZATION'}]};
 const review=projectManagerFopStageReviewV1(base);
 assert.equal(review.status,'REVIEW_QUALIFIED_STAGE_CONTEXT');assert.equal(review.stage_authority?.hash,actual.stage_authority.determinism_hash);
 assert.equal(review.stage_authority?.zone_id,'zone-a');assert.equal(review.stage_authority?.region_id,'region-a');
 assert.deepEqual(review.candidates.map(x=>x.candidate_id),['irrigation-a','top-a']);
 assert.deepEqual(review.work.map(x=>x.work_fact_id),['work-top']);
 assert.equal(review.action_authority,false);assert.equal(review.production_eligible,false);
 for(const changed of [{scope:{...base.scope,season_id:'wrong'}},{program_fact_id:'wrong'},{as_of:qualifiedSource.valid_until}]){
  const held=projectManagerFopStageReviewV1({...base,...changed});assert.equal(held.status,'STAGE_NOT_QUALIFIED');assert.deepEqual(held.candidates,[]);
 }
});
test('missing day, manager-only sowing, wrong land region, wrong cultivar, opaque unadmitted source and expired semantic qualification never trigger FOP review',()=>{
 const cases=[
  {...qualifiedSource,days:[row('2026-05-01'),row('2026-05-03')]},
  {...qualifiedSource,actual_sowing:undefined},
  {...qualifiedSource,admitted_context_sha256:undefined},
  {...qualifiedSource,stage_qualification:{...qualifiedSource.stage_qualification!,boundary_sha256:'f'.repeat(64)}},
  {...qualifiedSource,stage_qualification:{...qualifiedSource.stage_qualification!,cultivar_id:'another'}},
  {...qualifiedSource,stage_qualification:{...qualifiedSource.stage_qualification!,valid_until:qualifiedInput.as_of}},
  {...qualifiedSource,stage_qualification:{...qualifiedSource.stage_qualification!,available_at:qualifiedSource.valid_until,valid_from:qualifiedSource.valid_until}},
 ];
 for(const source of cases){
  const value=projectRetainedManagerThermalSourceV1({...qualifiedInput,cultivar_id:'synthetic-cultivar',source});
  assert.ok(!('stage_authority' in value)||!value.stage_authority);
 }
});

import {builtinCropSkillV1,cropThermalReferencesChangedV1,reviewedCropMethodAllowedV1,parseRegisteredCropDescriptorV1,CROP_THERMAL_METHOD_V1} from "../../../../../packages/crop-skills/src/index.js";
test('reviewed thermal method eligibility is independent of crop descriptors and cannot silently change an original plan',()=>{
 const corn=builtinCropSkillV1('CORN')!;
 const inactiveMethod={...corn,definition_fact_id:'definition-1',thermal_method_id:null,version:'1'};
 const restoredMethod={...corn,definition_fact_id:'definition-2',version:'2'};
 assert.equal(cropThermalReferencesChangedV1(inactiveMethod,corn,'CORN'),true);
 assert.equal(cropThermalReferencesChangedV1(restoredMethod,inactiveMethod,'CORN'),true);
 assert.equal(cropThermalReferencesChangedV1(restoredMethod,restoredMethod,'CORN'),false);
 assert.equal(cropThermalReferencesChangedV1(restoredMethod,undefined,'CORN'),false);
 assert.equal(reviewedCropMethodAllowedV1('thermal_method_id',CROP_THERMAL_METHOD_V1,'MAIZE'),true);
 assert.equal(reviewedCropMethodAllowedV1('thermal_method_id',CROP_THERMAL_METHOD_V1,'WHEAT'),false);
 assert.equal(parseRegisteredCropDescriptorV1({crop_code:'WHEAT',label:'Wheat',products:[{product_type:'WHEAT_GRAIN',label:'Wheat grain'}],methods:{thermal_method_id:CROP_THERMAL_METHOD_V1,reviewed_sowing_adapter:null,production_science_adapter:null}},'WHEAT'),null);
});

import {createManagerSeasonThermalProjectorV1} from "./manager_season_thermal_progress_v1.js";
import {REVIEWED_CROP_METHODS_V1,type ReviewedCropMethodV1} from "../../../../../packages/crop-skills/src/index.js";
test("a specialist module can add a new choice without editing generic crop descriptor or projection consumers; fixture only",()=>{
 const method:ReviewedCropMethodV1={kind:"thermal_method_id",id:"TEST_THERMAL_REFERENCE_V2",crops:["TEST_CROP_EXTENSION"],label:"隔离测试热量参考",unit:"TEST_UNIT"};
 const catalog=[...REVIEWED_CROP_METHODS_V1,method];
 const crop="TEST_CROP_EXTENSION",manifest={crop_code:crop,label:"测试作物",products:[{product_type:"TEST_CROP_EXTENSION_GRAIN",label:"测试产物"}],methods:{thermal_method_id:method.id,reviewed_sowing_adapter:null,production_science_adapter:null}};
 assert.equal(parseRegisteredCropDescriptorV1(manifest,crop),null,"test-only implementation not available in deployed catalog");
 assert.equal(parseRegisteredCropDescriptorV1(manifest,crop,catalog)?.thermal_method_id,method.id);
 assert.equal(parseRegisteredCropDescriptorV1(manifest,crop,[...catalog,method]),null,"ambiguous method rejected");
 assert.equal(parseRegisteredCropDescriptorV1({...manifest,crop_code:"WHEAT",products:[{product_type:"WHEAT_GRAIN",label:"小麦"}]},"WHEAT",catalog),null);
 let called=0;
 const adapter=createManagerSeasonThermalProjectorV1({[method.id]:(request)=>{
  called++;
  assert.equal(request.applicable_policy,undefined,"corn stage policy cannot be passed to a new method");
  const original=projectManagerSeasonThermalProgressV1({...request,crop_code:"CORN",thermal_method_id:CROP_THERMAL_METHOD_V1});
  // Synthetic numerical transform proves a different adapter was dispatched.
  // It is not a biological law, never installed in production, and emits no stage.
  if(!original.bounds)return original;
  return {...original,stage:null,bounds:{...original.bounds,method_id:method.id,lower_gdu:original.bounds.lower_gdu*2,upper_gdu:original.bounds.upper_gdu*2}};
 }},catalog);
 const context={...input,crop_code:crop,thermal_method_id:method.id,applicable_policy:{maturity_gdu:100,conservative_r5_reference_min_remaining_gdu:95}};
 const result=adapter(context);
 const base=projectManagerSeasonThermalProgressV1(input);
 assert.equal(called,1);assert.equal(result.status,"THERMAL_REFERENCE_ONLY");
 assert.equal(result.bounds!.lower_gdu,2*base.bounds!.lower_gdu);assert.equal(result.stage,null);
 assert.equal(result.science_authority,false);assert.equal(result.action_authority,false);
 assert.equal(adapter({...context,crop_code:"WHEAT"}).status,"NOT_EVALUATED");assert.equal(called,1);
 assert.equal(projectManagerSeasonThermalProgressV1(context).status,"NOT_EVALUATED");
 assert.equal(createManagerSeasonThermalProjectorV1({},catalog)(context).status,"NOT_EVALUATED");
});

import {readFileSync} from 'node:fs';
import {digest,sha256} from '../field/soil_csv_p2_v1.js';
import {projectGeoxProductionEvidenceV1} from '../agronomy/production-evidence-v1.mjs';
import {selectManagerThermalCultivarIdentityV1} from './manager_season_thermal_progress_v1.js';
test('confirmed same-season phone photo identity selects existing independent cultivar policy without a manually entered Program cultivar',()=>{
 const bytes=readFileSync(new URL('../../../test/fixtures/TEST_ONLY-MAIZE-FAO-PHONE.jpg',import.meta.url));
 assert.ok(bytes.length>65536);
 const cultivar='TEST-CORN-FAO',fScope={tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id};
 const program={fact_id:scope.program_fact_id,source:'manager/field-program/v1',occurred_at:'2026-05-01T00:00:00.000Z',
   payload:{...fScope,season_id:scope.season_id,program_id:'program-a',crop_code:'CORN',status:'DRAFT',variety_code:null}};
 const request_id='seed-photo-confirmation',fact_id='asset_inputs_'+digest([...Object.values(fScope),scope.season_id,request_id]);
 const current={fact_id,occurred_at:'2026-05-02T00:00:00.000Z',original_sha256:sha256(bytes),
  intent:{request_id,seed:{crop_code:'CORN',variety_name:cultivar,supplier:null,lot_code:null,label_version:null,maturity_system:'FAO',maturity_value:'220',
   original:{name:'TEST_ONLY-MAIZE-FAO-PHONE.jpg',media_type:'image/jpeg',base64:bytes.toString('base64')},
   provenance:{source_kind:'RETAINED_ORIGINAL',source_ref:'confirmed-photo',source_date:'2026-05-02'}}}};
 const seasonal={scope:fScope,fact_id,item:{field_id:scope.field_id,season:{season_id:scope.season_id,crop:'CORN'},
  current,versions:[current],semantics:'MANAGER_DECLARED_SEASONAL_INPUTS_ONLY',scientific_qualification:'NOT_ESTABLISHED',action_authority:false}};
 const evidence=projectGeoxProductionEvidenceV1({program,decision_cutoff:qualifiedInput.as_of,mode:'CAPTURE',seasonal});
 const selected=selectManagerThermalCultivarIdentityV1(program,evidence);
 assert.equal(selected.status,'IDENTITY_ONLY');assert.equal(selected.cultivar_id,cultivar);
 assert.equal(selected.identity_reference?.seasonal_fact_id,fact_id);
 assert.equal(selected.identity_reference?.original_sha256,sha256(bytes));
 const source={...qualifiedSource,actual_sowing:{...qualifiedSource.actual_sowing!,cultivar_id:cultivar},
  cultivar_stage_policy:{...qualifiedSource.cultivar_stage_policy!,cultivar_id:cultivar},
  stage_qualification:{...qualifiedSource.stage_qualification!,cultivar_id:cultivar}};
 const result=projectRetainedManagerThermalSourceV1({...qualifiedInput,cultivar_id:selected.cultivar_id,source});
 assert.equal(result.status,'THERMAL_REFERENCE_ONLY');
 assert.ok('stage_authority' in result&&result.stage_authority);
 assert.equal(result.stage_authority.observed_biological_stage_claimed,false);
 assert.equal(result.action_authority,false);
 // Photo FAO label never supplies independent thermal policy parameters.
 const withoutPolicy=projectRetainedManagerThermalSourceV1({...qualifiedInput,cultivar_id:selected.cultivar_id,source:{...source,cultivar_stage_policy:undefined}});
 assert.equal(withoutPolicy.stage,null);
 const conflict=selectManagerThermalCultivarIdentityV1({...program,payload:{...program.payload,variety_code:'different-cultivar'}} as any,evidence);
 assert.equal(conflict.reason_code,'CULTIVAR_IDENTITY_CONFLICT');
 assert.equal(conflict.cultivar_id,null);
 assert.equal(selectManagerThermalCultivarIdentityV1(program,null).reason_code,'CULTIVAR_IDENTITY_SOURCE_NOT_AUTHORIZED');
 assert.equal(selectManagerThermalCultivarIdentityV1(program,{...evidence,season_id:'another'}).reason_code,'CULTIVAR_IDENTITY_SOURCE_INVALID');
 assert.equal(selectManagerThermalCultivarIdentityV1(program,{...evidence,seed:{...evidence.seed,variety_name:'tampered'}}).reason_code,'CULTIVAR_IDENTITY_SOURCE_INVALID');
});
