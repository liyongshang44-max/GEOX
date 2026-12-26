import assert from 'node:assert/strict';
import {digest} from '../src/domain/field/soil_csv_p2_v1.ts';
import {semanticHashV1} from '../src/domain/twin_runtime/canonical_identity_v1.ts';
import {composeCustomerScienceReadersV1} from '../src/domain/decision/manager_customer_science_composition_v1.ts';

// Injected provider sources are synthetic; browser forms still create every manager record.
export function nativeScienceJourneyFixture({A,profile,subject,expires,query,sowing,includePK=false,restoredTestState=null,nativeVisibility=false}){
 let epoch=0,pendingActivation=null;
 const snapshots=new Map(),simulatedDepletion=new Map();
 const day=(offset)=>new Date(Date.now()+offset*86400000).toISOString().slice(0,10);
 const h=3600000, logical=restoredTestState?.logical??new Date(Math.floor(Date.now()/h)*h).toISOString(), nextHour=new Date(Date.parse(logical)+h).toISOString(), nextDay=new Date(Date.parse(nextHour)+24*h).toISOString();
 if(restoredTestState){
  assert.equal(restoredTestState.test_only,true);assert.equal(restoredTestState.field_id,A);assert(Number.isSafeInteger(restoredTestState.epoch));
  for(const [n,v] of restoredTestState.snapshots){assert(Number.isSafeInteger(n));assert.equal(v.scope.field_id,A);assert.equal(v.purpose,'TEST_ONLY_TRACE_CAPTURE_AND_READ');snapshots.set(n,v);}
  for(const [n,v] of restoredTestState.simulatedDepletion){assert(Number.isSafeInteger(n)&&Number.isFinite(v)&&v>=0&&v<=200);simulatedDepletion.set(n,v);}
  epoch=restoredTestState.epoch;
 }
 const nativeSource=async(program,n,depletionMm=n===1?70:50)=>{
  assert(Number.isFinite(depletionMm)&&depletionMm>=0&&depletionMm<=200);simulatedDepletion.set(n,depletionMm);
  const scope={...profile.scope,field_id:A,season_id:program.payload.season_id,zone_id:"test-zone"},chain="test:science-browser-"+n;
  const exact={};
  const store=async(lane,data)=>{
   const type="mcft_customer_native_"+lane+"_fact_v1",payload={object_type:type,scope,runtime_chain_id:chain,logical_time:logical,test_only:true,formal_eligible:false,production_eligible:false,is_simulated:true,parameter_source_resolution:{scope,logical_time:logical,runtime_config_buildable:false},selected_evidence_refs:[],...data};
   const hash=semanticHashV1(payload),id="mcft_customer_"+lane+"_"+hash.slice(7,31);
   const values=["fact_"+id,logical,JSON.stringify({type,payload:{...payload,object_id:id,determinism_hash:hash}})];
   if(nativeVisibility){
    // Actual private PG uses the original migration-owned visibility trigger;
    // the lightweight PGlite fixture below does not have that trigger.
    await query("INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2,'system',$3::jsonb)",values);
    const rows=(await query("SELECT count(*)::int AS n FROM public.twin_fact_visibility_index_v1 v JOIN public.twin_fact_visibility_epoch_v1 e ON e.visibility_epoch_id=v.visibility_epoch_id WHERE e.status='ACTIVE' AND v.fact_id=$1",[values[0]])).rows;
    assert.equal(rows[0].n,1,'NATIVE_VISIBILITY_TRIGGER_REQUIRED');
   }else await query("WITH new AS (INSERT INTO public.facts VALUES($1,$2,'system',$3::jsonb) RETURNING fact_id) INSERT INTO public.twin_fact_visibility_index_v1 SELECT fact_id,'visibility-epoch-testing',pg_current_xact_id() FROM new",values);
   exact[lane+"_record_ref"]=id;exact[lane+"_record_hash"]=hash;
  };
  // Explicitly synthetic TEST_ONLY stored native pair. The real repository
  // verifies ACL-admitted selection, provenance hash, visibility and pair identity.
  const stateRef='test:state-'+n;
  const points=Array.from({length:72},(_,i)=>({horizon_hour:i+1,mass_balance_error_mm:'0.000000'}));
  const forcing=points.map(()=>({issued_at:logical,available_at:logical}));
  await store("state",{state:{state_ref:stateRef}});
  await store("forecast",{source_state_record_ref:exact.state_record_ref,source_state_record_hash:exact.state_record_hash,forecast:{source_state_ref:stateRef,issued_at:logical,points,forcing}});
  snapshots.set(n,{purpose:'TEST_ONLY_TRACE_CAPTURE_AND_READ',approval_ref:'test-science-approval-'+n,actor_id:'fdw_'+subject,mapping_version:'fdw-local-mapping-v1',
   valid_from:logical,valid_until:expires,scope,mcft:{runtime_chain_id:chain,exact_pair:exact}});
 };
 const fact=(p,name,more)=>{const body={scope:{...profile.scope,field_id:A},season_id:p.payload.season_id,fact_id:name,issued_at:p.occurred_at,...more};return {...body,content_sha256:digest(body)};};
 const ref=(r,x)=>({role:r,ref:x.fact_id,sha256:x.content_sha256});
 const waterRef=(name)=>({ref:name,hash:digest(name)});
 const nutrient=async(a,p,_ev,_trace,mode,pins)=>{
  let n=mode==='REPLAY'?Number(pins?.find(x=>x.role==='nitrogen.soil')?.ref.at(-1)):epoch;
  if(!n||a.field_id!==A)return null;
  const f=(name,more)=>fact(p,name,more);
  const nitrogen={
   site:f('n-site',{region:'NL',reference_applicability:'MAIZE_BROADCAST_REFERENCE_CONFIRMED'}),
   stage:f('n-stage',{phase:'PRE_SOWING'}),history:f('n-history',{prior_slurry_m3_ha_year:50,representative_history:true}),
   soil:f('n-soil-'+n,{analyte:'NMIN_N',unit:'kg_N/ha',depth_top_cm:0,depth_bottom_cm:30,value:n===1?40:60,sampled_at:p.occurred_at,timing_support:'SHORTLY_BEFORE_SOWING',representative:true}),
   credits:f('n-credits',{basis:'BROADCAST_EQUIVALENT_EFFECTIVE_N_KG_HA',excludes_sampled_n:true,complete:true,residual_n_kg_ha:10,other_committed_effective_n_kg_ha:20}),
   fertilizer:f('n-label',{product_label:'TEST_ONLY 27% N',form:'MINERAL_SINGLE_N',n_mass_pct:27,p2o5_mass_pct:0,k2o_mass_pct:0,effective_n_fraction:1})};
  const phosphorus_potassium=includePK?{
   site:f('pk-site',{region:'NL',reference_applicability:'NL_MAIZE_PK_METHOD_CONFIRMED'}),
   soil:f('pk-lab',{representative:true,depth_top_cm:0,depth_bottom_cm:10,sampled_at:p.occurred_at,
     p_al:{method:'P_AL',unit:'mg_P2O5/100g_dry_soil',value:30},p_cacl2:{method:'P_CACL2',unit:'mg_P/kg_dry_soil',value:3},
     k_cacl2:{method:'K_CACL2',unit:'mg_K/kg_dry_soil',value:65}}),
   inputs:f('pk-ledger',{complete:true,broadcast_p2o5_kg_ha:0,row_p2o5_kg_ha:5,total_row_n_kg_ha:20,committed_k2o_kg_ha:10}),
   grain_analysis:f('pk-grain',{product_type:'GRAIN_MAIZE',basis:'KG_OXIDE_PER_TONNE_DRY_GRAIN',applicable_to_target:true,
      stover_retained:true,p2o5_kg_t_dm:3,k2o_kg_t_dm:5})
  }:null;
  return {inputs:{nitrogen,...(phosphorus_potassium?{phosphorus_potassium}:{})},
   selection:[...Object.entries(nitrogen).map(([k,x])=>ref('nitrogen.'+k,x)),
    ...Object.entries(phosphorus_potassium??{}).map(([k,x])=>ref('phosphorus_potassium.'+k,x))],assertCurrent(){}};
 };
 const scienceInputs=async(a,p,e,tr,mode,pins)=>{
  const isSeed=x=>x.role.startsWith('sowing.')||x.role==='independent.source_bundle';
  const [s,n]=await Promise.all([
   sowing&&(!pins||pins.some(isSeed))?sowing(a,p,e,tr,mode,pins?.filter(isSeed)):null,
   !pins||pins.some(x=>!isSeed(x))?nutrient(a,p,e,tr,mode,pins?.filter(x=>!isSeed(x))):null
  ]);
  if(!s&&!n)return null;
  return {inputs:{...s?.inputs,...n?.inputs},selection:[...(s?.selection??[]),...(n?.selection??[])],
   assertCurrent(){s?.assertCurrent();n?.assertCurrent();}};
 };
 const irrigation=async(a,p,_ev,trace,mode,pins)=>{
  const n=mode==='REPLAY'?Number(pins?.find(x=>x.role.endsWith('.depletion_ref'))?.ref.at(-1)):epoch,s=snapshots.get(n);
  if(!s||a.field_id!==A||!trace?.mcft)return null;
  const scope=s.scope,exact=s.mcft.exact_pair;
  const state={ref:exact.state_record_ref,hash:exact.state_record_hash},forecast={ref:exact.forecast_record_ref,hash:exact.forecast_record_hash};
  assert.equal(trace.mcft.state_record.object_ref,state.ref);
  const support=waterRef('hydraulic'),d={scope,day_start:nextHour,day_end:nextDay,hydraulic_support_hash:support.hash,stage_ref:waterRef('stage'),kc_ref:waterRef('kc'),et0_ref:waterRef('et0'),depletion_ref:waterRef('depletion-'+n),stage_status:'RESOLVED',stage_code:'MID_SEASON',stage_valid_from:nextHour,stage_valid_until:nextDay,et0_semantics:'FAO56_GRASS_PM_DAILY_MM',kc_semantics:'RESOLVED_STAGE_SINGLE_CROP_COEFFICIENT',depletion_time_role:'END_OF_DAY_NO_ACTION_FORECAST',et0_mm_day:5,kc:1.2,depletion_mm:simulatedDepletion.get(n)};
  const context={scope,program_fact_id:p.fact_id,science_reference_applicability:'FAO56_STANDARD_REFERENCE_MATCHED',evidence_kind:'ISOLATED_FIXTURE',state_ref:state,forecast_ref:forecast,hydraulic_support_ref:support,issued_at:logical,valid_until:nextDay,depletion_semantics:'DEPLETION_FROM_FIELD_CAPACITY_MM',capacity_semantics:'FC_MINUS_PWP_TOTAL_AVAILABLE_WATER_MM',taw_mm:120,root_depth_cm:100,daily_points:[d]};
  const rs={'state_ref':state,'forecast_ref':forecast,'hydraulic_support_ref':support,'daily.0.stage_ref':d.stage_ref,'daily.0.kc_ref':d.kc_ref,'daily.0.et0_ref':d.et0_ref,'daily.0.depletion_ref':d.depletion_ref};
  const method=fact(p,'test-method-evidence-'+n,{scope,program_fact_id:p.fact_id,valid_until:nextDay,
    semantics:'VERIFIED_METHOD_EFFICIENCY_COMPARISON_TEST_ONLY',
    options:[{method:'TEST_ONLY 滴灌',facility_ref:'test-facility',efficiency:0.8},
      {method:'TEST_ONLY 喷灌',facility_ref:'test-facility',efficiency:0.7}]});
  return {inputs:{irrigation:{scope,context:{...context,method_comparison:method}}},
    selection:[...Object.entries(rs).map(([k,x])=>({role:'irrigation.'+k,ref:x.ref,sha256:x.hash})),ref('irrigation.method_comparison',method)],assertCurrent(){}};
 };
 return {day, exportTestState(){return {test_only:true,field_id:A,logical,epoch,snapshots:[...snapshots],simulatedDepletion:[...simulatedDepletion]};}, async activate(plan,n,depletionMm){await nativeSource(plan,n,depletionMm);epoch=n;},clear(){epoch=0;},
  activateOnNextSelection(plan,n){assert(!pendingActivation);let done;const settled=new Promise(ok=>{done=ok;});pendingActivation={plan,n,done};return settled;},
  sources:{async select(a){
    if(a.field_id!==A)return null;
    if(pendingActivation){const p=pendingActivation;pendingActivation=null;await nativeSource(p.plan,p.n);epoch=p.n;p.done();}
    return snapshots.get(epoch)??null;
  },
    retained:(a)=>a.field_id===A?[...snapshots.values()]:[],readProductionScienceInputs:composeCustomerScienceReadersV1(scienceInputs,undefined,irrigation)}};
}
