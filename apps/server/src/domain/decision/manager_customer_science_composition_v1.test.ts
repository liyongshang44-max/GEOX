import test from 'node:test';
import assert from 'node:assert/strict';
import {composeCustomerScienceReadersV1} from './manager_customer_science_composition_v1.js';
import {evaluateProductionScienceV1,type ProductionScienceReaderV1} from './manager_production_science_v1.js';
import {reviewedSowingProjectionRole} from './manager_reviewed_sowing_reader_v1.js';
import {digest} from '../field/soil_csv_p2_v1.js';
const at='2028-05-02T10:00:00.000Z',end='2028-05-03T10:00:00.000Z';
const scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f'};
const key={...scope,season_id:'s',zone_id:'z'};
const plan={source:'manager/field-program/v1',fact_id:'original',occurred_at:at,
 payload:{...scope,program_id:'same-plan',season_id:'s',status:'DRAFT',crop_code:'CORN',
 targets:{planned_area_ha:20,yield_target_basis:{product_type:'GRAIN_MAIZE'}}}} as any;
const authority={...scope,action:'READ_DECISION_BASIS'} as any;
const declared={scope,decision_cutoff:at,program_id:'same-plan',program_fact_id:'original',season_id:'s',crop_code:'CORN',product_type:'GRAIN_MAIZE',test_only:true,action_authority:false,semantics:'MANAGER_DECLARED_INPUT_TRACE_ONLY'};
const e={...declared,input_sha256:digest(declared)};
const fact=(name:string,more:Record<string,unknown>)=>({scope,season_id:'s',fact_id:name,issued_at:at,content_sha256:digest([name,more]),...more});
const row=(role:string,id:string,hash:string)=>({role,ref:id,sha256:hash});
const obj=(name:string)=>({ref:name,hash:digest(name)});
const state=obj('state'),forecast=obj('forecast'),support=obj('support');
const native={mcft:{scope:key,state_record:{object_ref:state.ref,object_hash:state.hash},forecast_record:{object_ref:forecast.ref,object_hash:forecast.hash}}};

test('mixed selection keeps independent nutrition and water, preserves exact reader-specific replay and refuses revoked sources',async()=>{
 const bpin=digest('private-bundle'),rpin=digest('reviewed');
 const basePins=[row('independent.source_bundle','sha256:'+bpin,bpin),row('sowing.site','old',digest('old')),row('nitrogen.soil','soil',digest('soil'))];
 const sowPins=[row(reviewedSowingProjectionRole,'sha256:'+rpin,rpin),row('sowing.site','new',digest('new'))];
 const waterPins=[row('irrigation.state_ref',state.ref,state.hash)];
 let revoked=false,checks=0;
 const port=(expected:any,inputs:any):ProductionScienceReaderV1=>async(_a,_p,_e,_trace,mode,pins)=>{
  if(mode==='REPLAY')assert.deepEqual(pins,expected);
  return {inputs,selection:expected,assertCurrent(){checks++;if(revoked)throw Error('SOURCE_REVOKED');}};
 };
 const base=port(basePins,{sowing:{site:{name:'old'}},nitrogen:{soil:{name:'soil'}}});
 const reader=composeCustomerScienceReadersV1(base,port(sowPins,{sowing:{site:{name:'new'}}}),port(waterPins,{irrigation:{context:{native:true}}}));
 const saved=await reader(authority,plan,e,native,'CAPTURE');
 assert.equal(saved?.inputs.sowing?.site?.name,'new');
 assert.equal(saved?.inputs.nitrogen?.soil?.name,'soil');
 assert.deepEqual(saved?.inputs.irrigation?.context,{native:true});
 assert.equal(saved?.selection.filter(p=>p.role==='sowing.site').length,1);
 assert(saved?.selection.some(p=>p.role==='independent.shadow.sowing.site'));
 assert.deepEqual((await reader(authority,plan,e,native,'REPLAY',saved?.selection))?.inputs,saved?.inputs);
 assert.equal(checks,6);
 revoked=true;
 await assert.rejects(reader(authority,plan,e,native,'REPLAY',saved?.selection),/SOURCE_REVOKED/);
});

test('grain-maize private review does not block other crops or unknown product type; exact review still fails closed',async()=>{
 const calls:string[]=[];
 const base:ProductionScienceReaderV1=async()=>null;
 const reviewed:ProductionScienceReaderV1=async(_a,p)=>{calls.push(p.payload.crop_code);throw Error('REVIEW_REVOKED');};
 const reader=composeCustomerScienceReadersV1(base,reviewed);
 for(const other of [
  {...plan,payload:{...plan.payload,crop_code:'SOYBEAN'}},
  {...plan,payload:{...plan.payload,targets:{...plan.payload.targets,yield_target_basis:null}}},
  {...plan,payload:{...plan.payload,targets:{...plan.payload.targets,yield_target_basis:{product_type:'SILAGE_MAIZE'}}}}
 ]){
  assert.equal(await reader(authority,other,e,null,'CAPTURE'),null);
  assert.equal(await reader(authority,other,e,null,'CURRENT'),null);
 }
 assert.deepEqual(calls,[]);
 await assert.rejects(reader(authority,plan,e,null,'CAPTURE'),/REVIEW_REVOKED/);
 const pin=row(reviewedSowingProjectionRole,'sha256:'+digest('review'),digest('review'));
 await assert.rejects(reader(authority,{...plan,payload:{...plan.payload,crop_code:'SOYBEAN'}},e,null,'REPLAY',[pin]),/REVIEW_REVOKED/);
 assert.deepEqual(calls,['CORN','SOYBEAN']);
});

test('existing calculators reevaluate native water and nutrition on the original plan; absent evidence is not a rate',async()=>{
 let generation=1,methods:"ABSENT"|"CURRENT"|"EXPIRED"|"ALTERED"="ABSENT";
 const nutrient:ProductionScienceReaderV1=async(_a,_p,_e,_trace,mode,pins)=>{
  const epoch=mode==='REPLAY'?Number(pins?.find(x=>x.role==='nitrogen.soil')?.ref.at(-1)):generation;
  const n={
   site:fact('nsite',{region:'NL',reference_applicability:'MAIZE_BROADCAST_REFERENCE_CONFIRMED'}),
   stage:fact('nstage',{phase:'PRE_SOWING'}),
   history:fact('nhistory',{prior_slurry_m3_ha_year:50,representative_history:true}),
   soil:fact('nsoil-'+epoch,{analyte:'NMIN_N',unit:'kg_N/ha',depth_top_cm:0,depth_bottom_cm:30,value:epoch===1?40:60,sampled_at:at,timing_support:'SHORTLY_BEFORE_SOWING',representative:true}),
   credits:fact('credits',{basis:'BROADCAST_EQUIVALENT_EFFECTIVE_N_KG_HA',excludes_sampled_n:true,complete:true,residual_n_kg_ha:10,other_committed_effective_n_kg_ha:20}),
   fertilizer:fact('label',{product_label:'TEST_ONLY 27% N',form:'MINERAL_SINGLE_N',n_mass_pct:27,p2o5_mass_pct:0,k2o_mass_pct:0,effective_n_fraction:1})};
  return {inputs:{nitrogen:n},selection:Object.entries(n).map(([k,x])=>row('nitrogen.'+k,x.fact_id,x.content_sha256)),assertCurrent(){}};
 };
 const irrigation:ProductionScienceReaderV1=async(_a,_p,_e,trace,mode,pins)=>{
  if(!trace)return null;
  const epoch=mode==='REPLAY'?Number(pins?.find(x=>x.role.endsWith('.depletion_ref'))?.ref.at(-1)):generation;
  const d={scope:key,day_start:at,day_end:end,hydraulic_support_hash:support.hash,stage_ref:obj('stage'),kc_ref:obj('kc'),et0_ref:obj('et0'),depletion_ref:obj('depletion-'+epoch),
   stage_status:'RESOLVED',stage_code:'MID_SEASON',stage_valid_from:at,stage_valid_until:end,et0_semantics:'FAO56_GRASS_PM_DAILY_MM',kc_semantics:'RESOLVED_STAGE_SINGLE_CROP_COEFFICIENT',depletion_time_role:'END_OF_DAY_NO_ACTION_FORECAST',et0_mm_day:5,kc:1.2,depletion_mm:epoch===1?70:50};
  const context={scope:key,program_fact_id:'original',science_reference_applicability:'FAO56_STANDARD_REFERENCE_MATCHED',evidence_kind:'ISOLATED_FIXTURE',state_ref:state,forecast_ref:forecast,hydraulic_support_ref:support,issued_at:at,valid_until:end,depletion_semantics:'DEPLETION_FROM_FIELD_CAPACITY_MM',capacity_semantics:'FC_MINUS_PWP_TOTAL_AVAILABLE_WATER_MM',taw_mm:120,root_depth_cm:100,daily_points:[d]};
  const refs=new Map([['state_ref',state],['forecast_ref',forecast],['hydraulic_support_ref',support],['daily.0.stage_ref',d.stage_ref],['daily.0.kc_ref',d.kc_ref],['daily.0.et0_ref',d.et0_ref],['daily.0.depletion_ref',d.depletion_ref]]);
  const selection=[...refs].map(([k,x])=>row('irrigation.'+k,x.ref,x.hash));
  const method={fact_id:'method-same-field',program_fact_id:'original',scope:key,
    semantics:'VERIFIED_METHOD_EFFICIENCY_COMPARISON_TEST_ONLY',issued_at:at,valid_until:methods==='EXPIRED'?at:end,
    options:[{method:'TEST_ONLY 滴灌',facility_ref:'f1',efficiency:0.8},{method:'TEST_ONLY 喷灌',facility_ref:'f1',efficiency:0.7}]};
  const hash=digest(method);
  if(methods!=='ABSENT')selection.push(row('irrigation.method_comparison',method.fact_id,hash));
  if(methods==='ALTERED')method.options[0].efficiency=1;
  return {inputs:{irrigation:{scope:key,context:{...context,...(methods==='ABSENT'?{}:{method_comparison:{...method,content_sha256:hash}})}}},selection,assertCurrent(){}};

 };
 const reader=composeCustomerScienceReadersV1(nutrient,undefined,irrigation);
 const first=await evaluateProductionScienceV1(authority,plan,e,native,reader);
 assert.equal(first.result.program_fact_id,'original');
 assert.equal(first.result.results.irrigation.candidate_work.length,1);
 assert.equal(first.result.results.irrigation.gross_depth_mm,null);
 assert(first.result.candidates.some((c:any)=>c.candidate_id==='IRRIGATION_REVIEW'&&c.action_authority===false));
 methods='CURRENT';
 const options=await evaluateProductionScienceV1(authority,plan,e,native,reader);
 assert.deepEqual(options.result.results.irrigation.method_comparison.options.map((o:any)=>[o.gross_upper_bound_mm,o.gross_upper_bound_m3]),[[87.5,17500],[100,20000]]);
 assert.equal(options.result.results.irrigation.gross_depth_mm,null);
 assert.equal((await evaluateProductionScienceV1(authority,plan,e,native,reader,options)).result_sha256,options.result_sha256);
 methods='EXPIRED';
 assert.equal((await evaluateProductionScienceV1(authority,plan,e,native,reader)).result.results.irrigation.method_comparison,undefined);
 methods='ALTERED';
 await assert.rejects(evaluateProductionScienceV1(authority,plan,e,native,reader),/PRODUCTION_SCIENCE_SOURCE_IDENTITY_INVALID/);
 methods='ABSENT';
 generation=2;
 let exactCurrent:any=null,privateCalls=0;
 const fresh=await evaluateProductionScienceV1(authority,plan,e,native,reader,undefined,'CURRENT',undefined,inputs=>{privateCalls++;exactCurrent=inputs;});
 assert.equal(privateCalls,1);assert.equal(exactCurrent.soil.value,60);assert.equal(exactCurrent.soil.fact_id,'nsoil-2');assert.equal(exactCurrent.stage.phase,'PRE_SOWING');assert.equal((fresh as any).nitrogen,undefined);assert.equal((fresh as any).inputs,undefined);
 const sourcePin=fresh.selection?.find(x=>x.role==='nitrogen.soil');assert.equal(sourcePin?.sha256,exactCurrent.soil.content_sha256);
 assert.equal((await evaluateProductionScienceV1(authority,plan,e,native,reader,fresh,'REPLAY',undefined,()=>{privateCalls++;})).result_sha256,fresh.result_sha256);assert.equal(privateCalls,1);
 const revoked:ProductionScienceReaderV1=async(...args)=>{const result=await reader(...args);return result?{...result,assertCurrent(){throw Error('CURRENT_SOURCE_REVOKED');}}:null;};await assert.rejects(evaluateProductionScienceV1(authority,plan,e,native,revoked,undefined,'CURRENT',undefined,()=>{privateCalls++;}),/CURRENT_SOURCE_REVOKED/);assert.equal(privateCalls,1);
 assert.equal(fresh.result.program_fact_id,'original');
 assert.equal(fresh.result.results.irrigation.candidate_work.length,0);
 assert.equal(first.result.results.nitrogen.candidate.effective_n_kg_ha,110);
 assert.equal(fresh.result.results.nitrogen.candidate.effective_n_kg_ha,90);
 assert.equal((await evaluateProductionScienceV1(authority,plan,e,native,reader,first)).result_sha256,first.result_sha256);
 const absent=await evaluateProductionScienceV1(authority,plan,e,null,reader);
 assert.equal(absent.result.results.irrigation.status,'NOT_EVALUATED');
 assert.equal(absent.result.results.irrigation.gross_depth_mm,null);
 const mismatch=structuredClone(native);mismatch.mcft.forecast_record.object_hash=digest('different-forecast');
 await assert.rejects(evaluateProductionScienceV1(authority,plan,e,mismatch,reader),/PRODUCTION_SCIENCE_SOURCE_IDENTITY_INVALID/);
});

test("unknown specialist production method cannot invoke source reader or borrow another method; historical replay fails closed",async()=>{
 const p={...plan,payload:{...plan.payload,crop_skill_snapshot:{production_science_adapter:"NOT_INSTALLED_METHOD"}}};
 let calls=0;const reader:ProductionScienceReaderV1=async()=>{calls++;throw Error("unexpected provider");};
 const current=await evaluateProductionScienceV1(authority,p,e,native,reader,undefined,"CURRENT");
 assert.equal(calls,0);assert.equal(current.selection,null);assert.deepEqual(current.result.candidates,[]);
 await assert.rejects(evaluateProductionScienceV1(authority,p,e,native,reader,{selection:null,input_sha256:current.input_sha256}),/PRODUCTION_SCIENCE_SOURCE_IDENTITY_INVALID/);
 assert.equal(calls,0);
});

import {readFileSync} from 'node:fs';
import {builtinCropSkillV1} from '../../../../../packages/crop-skills/src/index.js';
import {productionReferenceSummary} from './manager_decision_time_basis_v1.js';
test('soybean source matching consumes exact retained independent ADR research result, with no maize source request or work candidate',async()=>{
 const result=JSON.parse(readFileSync(new URL('../../../test/fixtures/TEST_ONLY-MSU-SOYBEAN-DECISION-RESULT.json',import.meta.url),'utf8'));
 const p={...plan,payload:{...plan.payload,crop_code:'SOYBEAN',crop_skill_snapshot:builtinCropSkillV1('SOYBEAN'),targets:{...plan.payload.targets,yield_target_basis:{product_type:'SOYBEAN_GRAIN'}}}};
 const declared={...e,crop_code:'SOYBEAN',product_type:'SOYBEAN_GRAIN',seed:{crop_code:'SOYBEAN',variety_name:'TEST_ONLY-soy',source_kind:'RETAINED_ORIGINAL',original_sha256:'a'.repeat(64)},seasonal_ref:{fact_id:'same-season-seed',original_sha256:'a'.repeat(64)}};
 delete (declared as any).input_sha256;const ev={...declared,input_sha256:digest(declared)};
 const fact=(name:string,extra:any)=>{const rec={scope,program_fact_id:p.fact_id,season_id:'s',fact_id:name,issued_at:at,...extra};return {...rec,content_sha256:digest(rec)}};
 const flags={test_only:true,production_eligible:false,action_authority:false},method='MSU_SOYBEAN_15IN_PLANTING_POPULATION_REFERENCE_V1';
 const site=()=>fact('soy-scope',{...flags,region:'US',agricultural_region_code:'US-MI',row_spacing_in:15,reference_applicability:'INDEPENDENT_SYNTHETIC_SOURCE_CONTEXT_ONLY',
  method_id:method,season_start_date:'2028-04-01',season_end_date:'2028-10-01',region_source_ref:'independent-region',row_spacing_source_ref:'independent-row-spacing'});
 const ref=()=>fact('soy-reference',{...flags,schema:'GEOX_RETAINED_SOYBEAN_ESTABLISHMENT_REFERENCE_V1',method_id:method,source_use:'INTERNAL_TEST_ONLY_RETAINED_RESEARCH_REFERENCE_NOT_COMMERCIAL',
  crop_code:'SOYBEAN',product_type:'SOYBEAN_GRAIN',source_artifact_hash:'sha256:fd9d35b3d3dadc5ca1829e792689bb19690ed420efee101ddecf0f0082e3cc4d',
  season_start_date:'2028-04-01',season_end_date:'2028-10-01',valid_until:end,decision_result:result});
 let currentSite=site(),currentRef:any=ref(),revoked=false,missing=false,maizeCalls=0;
 const base:ProductionScienceReaderV1=async(_a,_p,_ev,_trace,mode,pins)=>{
  if(missing)return null;
  const inputs={sowing:{site:currentSite,population_reference:currentRef}};
  const bundle=digest(inputs),selection=[row('independent.source_bundle','sha256:'+bundle,bundle),row('sowing.site',currentSite.fact_id,currentSite.content_sha256),row('sowing.population_reference',currentRef.fact_id,currentRef.content_sha256)];
  if(mode==='REPLAY')assert.deepEqual(pins,selection);
  return {inputs,selection,assertCurrent(){if(revoked)throw Error('SOURCE_REVOKED')}};
 };
 const maize:ProductionScienceReaderV1=async()=>{maizeCalls++;throw Error('wrong-crop source must not be read');};
 const reader=composeCustomerScienceReadersV1(base,maize,maize);
 const snapshot=await evaluateProductionScienceV1(authority,p,ev,native,reader,undefined,'CURRENT');
 assert.equal(maizeCalls,0);assert.equal(snapshot.result.results.sowing.status,'REFERENCE_EVALUATED');
 assert.equal(snapshot.result.results.sowing.population_reference.quantity,Number(result.structuredAction.materialParameters[0].value.decimal));
 assert.equal(snapshot.result.results.sowing.population_reference.unit,'seed/acre');
 assert.equal(snapshot.result.results.sowing.measure,null);assert.deepEqual(snapshot.result.candidates,[]);
 assert.equal(snapshot.result.results.irrigation.status,'NOT_EVALUATED');assert.equal(snapshot.result.results.irrigation.source,undefined);
 assert.equal(productionReferenceSummary(snapshot.result.results,p.fact_id)?.sowing_population_reference?.quantity,snapshot.result.results.sowing.population_reference.quantity);
 const replay=await evaluateProductionScienceV1(authority,p,ev,native,reader,snapshot,'REPLAY');
 assert.equal(replay.result_sha256,snapshot.result_sha256);
 const checkHeld=async(reason:string)=>{
  const fresh=await evaluateProductionScienceV1(authority,p,ev,native,reader,undefined,'CURRENT');
  assert.equal(fresh.result.results.sowing.status,'NOT_EVALUATED');assert.deepEqual(fresh.result.results.sowing.reasons,[reason]);assert.deepEqual(fresh.result.candidates,[]);
 };
 currentSite=fact('wrong-region',{...(()=>{const{content_sha256,...r}=site();return r})(),agricultural_region_code:'US-OH'});
 await checkHeld('SOYBEAN_REGION_ROW_SPACING_METHOD_OR_SEASON_NOT_MATCHED');
 currentSite=fact('wrong-row',{...(()=>{const{content_sha256,...r}=site();return r})(),row_spacing_in:30});
 await checkHeld('SOYBEAN_REGION_ROW_SPACING_METHOD_OR_SEASON_NOT_MATCHED');
 currentSite=site();currentRef=fact('wrong-season',{...(()=>{const{content_sha256,...r}=ref();return r})(),season_id:'other'});
 await checkHeld('SOYBEAN_REGION_ROW_SPACING_METHOD_OR_SEASON_NOT_MATCHED');
 currentRef=fact('changed-result',{...(()=>{const{content_sha256,...r}=ref();return r})(),decision_result:{...result,disposition:'ABSTAIN'}});
 await checkHeld('SOYBEAN_REFERENCE_IDENTITY_RIGHTS_OR_VERSION_NOT_ESTABLISHED');
 currentRef=ref();revoked=true;await assert.rejects(evaluateProductionScienceV1(authority,p,ev,native,reader,snapshot,'REPLAY'),/SOURCE_REVOKED/);revoked=false;
 missing=true;await checkHeld('APPLICABLE_SOYBEAN_REFERENCE_NOT_ESTABLISHED');
 assert.equal(maizeCalls,0);
});

test('independent single facility evidence converts only net upper bound; exact source pin, current scope, expiry and revocation fail closed',async()=>{
 const d={scope:key,day_start:at,day_end:end,hydraulic_support_hash:support.hash,
  stage_ref:obj('stage'),kc_ref:obj('kc'),et0_ref:obj('et0'),depletion_ref:obj('depletion'),
  stage_status:'RESOLVED',stage_code:'MID_SEASON',stage_valid_from:at,stage_valid_until:end,
  et0_semantics:'FAO56_GRASS_PM_DAILY_MM',kc_semantics:'RESOLVED_STAGE_SINGLE_CROP_COEFFICIENT',
  depletion_time_role:'END_OF_DAY_NO_ACTION_FORECAST',et0_mm_day:5,kc:1.2,depletion_mm:70};
 const context={scope:key,program_fact_id:'original',science_reference_applicability:'FAO56_STANDARD_REFERENCE_MATCHED',
  evidence_kind:'MCFT_AUTHORIZED_TEST_ONLY',state_ref:state,forecast_ref:forecast,hydraulic_support_ref:support,
  issued_at:at,valid_until:end,depletion_semantics:'DEPLETION_FROM_FIELD_CAPACITY_MM',
  capacity_semantics:'FC_MINUS_PWP_TOTAL_AVAILABLE_WATER_MM',taw_mm:120,root_depth_cm:100,daily_points:[d]};
 const payload={semantics:'INDEPENDENT_SINGLE_FACILITY_EFFICIENCY_TEST_ONLY',fact_id:'native-device-binding',
  scope:key,program_fact_id:'original',approval_ref:'independent-asset-owner',facility_ref:'fixture-single',
  device_binding_ref:'native-device-binding',device_binding_sha256:digest('native-binding'),efficiency:.8,
  issued_at:at,valid_until:'2028-05-02T11:00:00.000Z',test_only:true,production_hold:true,
  physical_execution:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED'};
 const seal=(x:any)=>({...x,content_sha256:digest(x)});
 let current:any=seal(payload),revoked=false,pin=true;
 const reader:ProductionScienceReaderV1=async()=>{
  const refs=new Map([['state_ref',state],['forecast_ref',forecast],['hydraulic_support_ref',support],
   ['daily.0.stage_ref',d.stage_ref],['daily.0.kc_ref',d.kc_ref],['daily.0.et0_ref',d.et0_ref],['daily.0.depletion_ref',d.depletion_ref]]);
  const selection=[...refs].map(([k,x])=>row('irrigation.'+k,x.ref,x.hash));
  if(current&&pin)selection.push(row('irrigation.single_facility_refill_support',current.fact_id,current.content_sha256));
  return {inputs:{irrigation:{scope:key,context:{...context,...(current?{single_facility_refill_support:current}:{})}}},selection,
   assertCurrent(){if(revoked)throw Error('SOURCE_REVOKED');}};
 };
 const run=()=>evaluateProductionScienceV1(authority,plan,e,native,reader);
 const first=await run(),i=first.result.results.irrigation,b=i.single_facility_refill_bound;
 assert.equal(i.status,'REFERENCE_EVALUATED');assert.equal(i.gross_depth_mm,null);
 assert.equal(i.method_comparison,undefined);assert.equal(b.semantics,'SINGLE_FACILITY_MODEL_GROSS_REFILL_UPPER_BOUND_NOT_PRESCRIPTION');
 assert.equal(b.support_ref,payload.fact_id);assert.equal(b.support_sha256,current.content_sha256);
 assert.equal(b.net_upper_bound_mm,70);assert.equal(b.gross_upper_bound_mm,87.5);assert.equal(b.gross_upper_bound_m3,17500);
 assert.equal(b.valid_until,payload.valid_until);assert.equal(b.action_authority,false);
 assert.equal(b.physical_execution,false);assert.equal(b.production_hold,true);
 for(const [field,value] of [['scope',{...key,field_id:'other'}],['program_fact_id','other-plan'],
  ['valid_until',at],['issued_at',end],['action_authority',true],['physical_execution',true],
  ['scientific_qualification','ESTABLISHED'],['efficiency',0],['device_binding_ref','different-binding'],
  ['device_binding_sha256','invalid']] as const){
  current=seal({...payload,[field]:value});const out=(await run()).result.results.irrigation;
  assert.equal(out.single_facility_refill_bound,undefined,field);assert.equal(out.gross_depth_mm,null,field);
 }
 current=null;assert.equal((await run()).result.results.irrigation.single_facility_refill_bound,undefined);
 current={...seal(payload),efficiency:1};
 await assert.rejects(run(),/PRODUCTION_SCIENCE_SOURCE_IDENTITY_INVALID/);
 current=seal(payload);pin=false;
 await assert.rejects(run(),/PRODUCTION_SCIENCE_SOURCE_IDENTITY_INVALID/);
 pin=true;revoked=true;await assert.rejects(run(),/SOURCE_REVOKED/);
});
