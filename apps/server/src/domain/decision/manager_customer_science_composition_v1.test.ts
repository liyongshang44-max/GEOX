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
 const fresh=await evaluateProductionScienceV1(authority,plan,e,native,reader);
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
