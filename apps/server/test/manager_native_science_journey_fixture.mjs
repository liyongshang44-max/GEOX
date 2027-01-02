import assert from 'node:assert/strict';
import {digest} from '../src/domain/field/soil_csv_p2_v1.ts';
import {semanticHashV1} from '../src/domain/twin_runtime/canonical_identity_v1.ts';
import {composeManagerRawIrrigationV1,composeManagerModeledCalendarIrrigationV1} from '../src/domain/decision/manager_raw_irrigation_composition_v1.ts';
import {composeCustomerScienceReadersV1} from '../src/domain/decision/manager_customer_science_composition_v1.ts';

// Injected provider sources are synthetic; browser forms still create every manager record.
export function nativeScienceJourneyFixture({A,profile,subject,expires,query,sowing,includePK=false,restoredTestState=null,nativeVisibility=false,retainedRootZoneReader=null}){
 let epoch=0,pendingActivation=null,rootZoneSupportEpoch=null;
 const snapshots=new Map(),simulatedDepletion=new Map(),rawResults=new Map();
 const day=(offset)=>new Date(Date.now()+offset*86400000).toISOString().slice(0,10);
 const h=3600000, logical=restoredTestState?.logical??new Date(Math.floor(Date.now()/h)*h).toISOString(), nextHour=new Date(Date.parse(logical)+h).toISOString(), nextDay=new Date(Date.parse(nextHour)+24*h).toISOString();
 if(restoredTestState){
  assert.equal(restoredTestState.test_only,true);assert.equal(restoredTestState.field_id,A);assert(Number.isSafeInteger(restoredTestState.epoch));
  for(const [n,v] of restoredTestState.snapshots){assert(Number.isSafeInteger(n));assert.equal(v.scope.field_id,A);assert.equal(v.purpose,'TEST_ONLY_TRACE_CAPTURE_AND_READ');snapshots.set(n,v);}
  for(const [n,v] of restoredTestState.simulatedDepletion){assert(Number.isSafeInteger(n)&&Number.isFinite(v)&&v>=0&&v<=200);simulatedDepletion.set(n,v);}
  for(const [n,v] of restoredTestState.rawResults??[])rawResults.set(n,v);
  rootZoneSupportEpoch=restoredTestState.root_zone_support_epoch??null;
  assert(rootZoneSupportEpoch===null||Number.isSafeInteger(rootZoneSupportEpoch));
  epoch=restoredTestState.epoch;
 }
 const nativeSource=async(program,n,depletionMm=n===1?70:50,raw=null,sourceHour=logical)=>{
  const logical=sourceHour;
  if(!raw){assert(Number.isFinite(depletionMm)&&depletionMm>=0&&depletionMm<=200);simulatedDepletion.set(n,depletionMm);}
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
  const stateRef=raw?raw.trace.mcft.state_record.object_ref:'test:state-'+n;
  const points=raw?raw.trajectory:Array.from({length:72},(_,i)=>({horizon_hour:i+1,mass_balance_error_mm:'0.000000'}));
  const forcing=points.map(()=>({issued_at:logical,available_at:logical}));
  await store("state",{state:{state_ref:stateRef,...(raw?{raw_input_state:raw.state}: {})}});
  await store("forecast",{source_state_record_ref:exact.state_record_ref,source_state_record_hash:exact.state_record_hash,forecast:{source_state_ref:stateRef,issued_at:logical,points,forcing}});
  if(raw){
   raw.context.state_ref={ref:exact.state_record_ref,hash:exact.state_record_hash};raw.context.forecast_ref={ref:exact.forecast_record_ref,hash:exact.forecast_record_hash};
   for(const row of raw.selection){if(row.role==='irrigation.state_ref')Object.assign(row,{ref:exact.state_record_ref,sha256:exact.state_record_hash});if(row.role==='irrigation.forecast_ref')Object.assign(row,{ref:exact.forecast_record_ref,sha256:exact.forecast_record_hash});}
   rawResults.set(n,raw);
  }
  snapshots.set(n,{purpose:'TEST_ONLY_TRACE_CAPTURE_AND_READ',approval_ref:'test-science-approval-'+n,actor_id:'fdw_'+subject,mapping_version:'fdw-local-mapping-v1',
   valid_from:logical,valid_until:expires,scope,mcft:{runtime_chain_id:chain,exact_pair:exact}});
 };
 const fact=(p,name,more)=>{const body={scope:{...profile.scope,field_id:A},season_id:p.payload.season_id,fact_id:name,issued_at:p.occurred_at,...more};return {...body,content_sha256:digest(body)};};
 const ref=(r,x)=>({role:r,ref:x.fact_id,sha256:x.content_sha256});
 const waterRef=(name)=>({ref:name,hash:digest(name)});
 // Separate retained synthetic environment/science setup, NOT device output.
 const activateRaw=async(program,n,{fact_id,ts_ms,modeledThermal=null,retainedThermalIdentity=null}={})=>{
  const scope={...profile.scope,field_id:A,season_id:program.payload.season_id,zone_id:'test-zone'};
  let record,o,origin,device,currentBinding;
  if(!retainedRootZoneReader){
   // Legacy isolated scenario's explicitly configured simulated source.
   const row=(await query('SELECT record_json FROM public.facts WHERE fact_id=$1',[fact_id])).rows;
   assert.equal(row.length,1);record=row[0].record_json;o=record.payload;
   origin=(await query('SELECT record_json FROM public.facts WHERE fact_id=$1',[o.source_fact_id])).rows[0]?.record_json;
   device='TEST_ONLY-rootzone-scenario-probe';
   currentBinding=(await query('SELECT field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2 LIMIT 2',[scope.tenant_id,device])).rows;
   assert(currentBinding.length===1&&currentBinding[0].field_id===A&&Number(currentBinding[0].bound_ts_ms)<=ts_ms,'RAW_SOIL_SCOPE_BINDING');
   assert.equal(o.observed_at_ts_ms,ts_ms);
  }

  const period=(await query('SELECT start_date::text AS start_date,end_date::text AS end_date FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3',[scope.tenant_id,A,scope.season_id])).rows[0];
  assert(period);const sowing=program.payload.manager_reported_sowing;
  if(!modeledThermal)assert(sowing&&sowing.earliest_date===sowing.latest_date&&sowing.earliest_date>=period.start_date);else assert(!sowing&&modeledThermal.input.season_start===period.start_date&&modeledThermal.input.season_end===period.end_date);
  if(retainedThermalIdentity){assert(!modeledThermal&&retainedThermalIdentity.program_fact_id===program.fact_id&&retainedThermalIdentity.crop_code===program.payload.crop_code&&retainedThermalIdentity.scope.field_id===A&&retainedThermalIdentity.scope.season_id===scope.season_id&&retainedThermalIdentity.thermal_method_id===program.payload.crop_skill_snapshot?.thermal_method_id);}
  const cultivar=modeledThermal?.input.cultivar_id??retainedThermalIdentity?.cultivar_id??program.payload.variety_code??'TEST_ONLY-virtual-maize-cultivar';
  const boundary=(await query('SELECT updated_ts_ms,polygon_geojson_json FROM public.field_polygon_v1 WHERE tenant_id=$1 AND field_id=$2',[scope.tenant_id,A])).rows[0];assert(boundary);
  const tscope={...profile.scope,field_id:A,season_id:scope.season_id,program_fact_id:program.fact_id,boundary_version:String(boundary.updated_ts_ms),boundary_sha256:digest(boundary)};
  const mk=(name,value)=>({ref:'test:'+name,hash:semanticHashV1(value)}),sr=(name,value)=>{const x=mk(name,value);return {source_ref:x.ref,source_sha256:x.hash};};
  // Only the synthetic modeled-calendar world rolls its hourly source on
  // the actual independently retained observation timestamp. Do not move
  // observation timestamps or change real source/time validity checks.
  const sourceHour=modeledThermal?new Date(Math.floor(ts_ms/h)*h).toISOString():logical;
  const nextHour=new Date(Date.parse(sourceHour)+h).toISOString();
  const logicalHour=sourceHour;
  const end=new Date(Date.parse(nextHour)+72*h).toISOString();
  const days=[];for(let t=modeledThermal?Date.parse(logicalHour):Date.parse(sowing.earliest_date+'T00:00:00.000Z');t<Date.parse(logicalHour.slice(0,10)+'T00:00:00.000Z');t+=86400000)days.push({local_date:new Date(t).toISOString().slice(0,10),coverage:'COMPLETE',min_temp_f:60,max_temp_f:76});
  // Separate synthetic retained cultivar policy, not inferred from the
  // incoming identity or the label's FAO value. B must match that retained
  // record, otherwise the source is unavailable; older test modes retain
  // their original independently configured policy.
  const retainedPolicies={'TEST-CORN-FAO':{maturity_gdu:1600,conservative_r5_reference_min_remaining_gdu:400},'TEST-CORN-OTHER':{maturity_gdu:1450,conservative_r5_reference_min_remaining_gdu:400}};
  const policy=retainedThermalIdentity?retainedPolicies[cultivar]:{maturity_gdu:1600,conservative_r5_reference_min_remaining_gdu:400};
  assert(policy,'TEST_ONLY_RETAINED_CULTIVAR_POLICY_MISSING');
  const tsrc=modeledThermal?null:{scope:tscope,history_semantics:'FIELD_BOUND_HISTORICAL_LOCAL_DAY_EXTREMA_F',approval_ref:'TEST_ONLY-thermal-setup',available_at:logicalHour,valid_until:end,local_time_zone:'UTC',days,history_ref:sr('history',days),admitted_context_sha256:digest({tscope,days,sowing,policy}),
   actual_sowing:{...sowing,crop_code:'CORN',cultivar_id:cultivar,...sr('virtual-actual-sowing',{scope,sowing,cultivar})},
   cultivar_stage_policy:{cultivar_id:cultivar,policy,...sr('virtual-cultivar-policy',policy)},
   stage_qualification:{semantics:'EXACT_FIELD_REGION_CULTIVAR_THERMAL_POLICY',zone_id:scope.zone_id,region_id:'TEST_ONLY-virtual-region',crop_code:'CORN',cultivar_id:cultivar,boundary_sha256:tscope.boundary_sha256,method_id:'CORN_BASE50_DAILY_EXTREMA_CAP86_FLOOR50_V1',stage_system:'CORN_RESIDUAL_TO_MATURITY_MODEL_V1',region_ref:sr('region',tscope),cultivar_identity_ref:sr('identity',cultivar),method_ref:sr('method',policy),uncertainty_ref:sr('uncertainty','TEST_ONLY-temporal-range'),available_at:logicalHour,valid_from:logicalHour,valid_until:end}};
  const thermal=modeledThermal?null:{scope:tscope,crop_code:'CORN',thermal_method_id:program.payload.crop_skill_snapshot?.thermal_method_id,cultivar_id:cultivar,season_start:period.start_date,season_end:period.end_date,manager_sowing:sowing,source:tsrc,as_of:logicalHour};
  const parameter=(value,definition)=>({value,definition,source_ref:'test:virtual-soil-setup'});
  const soilConfig={schema_version:'mcft_customer_scalar_runtime_config_v1',test_only:true,scope,effective_from:logicalHour,effective_until:end,support:{kind:'SINGLE_EFFECTIVE_ROOT_ZONE',soil_type:'TEST_ONLY virtual mineral soil',support_ref:'test:virtual-root-zone-support'},hydraulic:{root_depth_mm:parameter('1000.000000','Root depth'),field_capacity_fraction:parameter('0.310000','Field capacity'),wilting_point_fraction:parameter('0.190000','Wilting point'),saturation_fraction:parameter('0.450000','Saturation')},dynamics:{runoff_fraction:'0.000000',drainage_coefficient_per_hour:'0.100000',structural_process_stddev_mm_per_hour:'0.010000',rainfall_relative_stddev:'0.100000',crop_et_relative_stddev:'0.100000',executed_irrigation_relative_stddev:'0.100000'},dynamics_source_ref:'test:virtual-soil-setup',parameter_uncertainty:'UNKNOWN_NOT_PROPAGATED'};
  const hours=Array.from({length:72},(_,i)=>({end:new Date(Date.parse(nextHour)+(i+1)*h).toISOString(),et0_mm:0.25,rain_mm:0}));
  const mapping={R5_DENT_OR_LATER_PRE_R6_MODEL_ESTIMATE:['LATE_SEASON']},schedule=[{stage_code:'LATE_SEASON',kc:0.6}];
  const input={program,...(modeledThermal?{modeledThermal:{...modeledThermal,wall_as_of:logicalHour}}:{thermal}),soil:{...soilConfig,ref:mk('soil',soilConfig)},weather:{scope,available_at:logicalHour,valid_until:end,semantics:'FAO56_GRASS_PM_HOURLY_ET0_RAIN_MM',ref:mk('weather',hours),hours},waterUse:{scope,available_at:logicalHour,valid_until:end,ref:mk('water-use',{mapping,schedule}),mapping,schedule},methodComparison:fact(program,'test-method-evidence-raw-'+n,{scope,program_fact_id:program.fact_id,valid_until:end,semantics:'VERIFIED_METHOD_EFFICIENCY_COMPARISON_TEST_ONLY',options:[{method:'TEST_ONLY 滴灌',facility_ref:'test-facility',efficiency:0.8},{method:'TEST_ONLY 喷灌',facility_ref:'test-facility',efficiency:0.7}]})};
  let raw;
  if(retainedRootZoneReader){
   // Product reader discovers the current eligible device from independently
   // admitted installation support + live Skill and retained observations.
   // No fixture device ID or observed quantity is supplied to the reader.
   const selected=await retainedRootZoneReader(input);
   if(selected.status!=='REFERENCE_COMPOSED'){epoch=0;return {status:'HOLD',reason:selected.reason};}
   raw=selected.reference;
  }else{
   const bindingId='test:virtual-rootzone-installation',bound=Number(currentBinding[0].bound_ts_ms);
   // Keep the first admitted installation epoch across subsequent observations
   // and fixture recovery; a later current binding cannot upgrade old evidence.
   rootZoneSupportEpoch??=bound;
   const supportBinding={scope,device_id:device,field_bound_ts_ms:rootZoneSupportEpoch,binding_id:bindingId,test_only:true,
    support:{kind:'SYNTHETIC_ROOT_ZONE_MEAN',root_zone_depth_mm:'1000.000000',support_ref:'test:virtual-root-zone-support'},
    operator:{test_only:true,kind:'SYNTHETIC_ROOT_ZONE_MEAN_H1_V1',binding_id:bindingId,support_ref:'test:virtual-root-zone-support',
     observation_variance:0.000025,variance_source_ref:'test:virtual-synthetic-observation-variance',
     effective_from:new Date(rootZoneSupportEpoch).toISOString(),effective_until:end}};
   const compose=modeledThermal?composeManagerModeledCalendarIrrigationV1:composeManagerRawIrrigationV1;
   raw=compose({...input,observation:{raw_fact_id:o.source_fact_id,raw_record:origin,observation_fact_id:fact_id,observation_record:record,current_binding:{device_id:device,field_id:currentBinding[0].field_id,bound_ts_ms:bound},admitted_support:{...supportBinding,ref:mk('virtual-rootzone-installation',supportBinding)}}});
  }
  assert(raw,'RAW_IRRIGATION_EXACT_SOURCES_UNAVAILABLE');
  await nativeSource(program,n,null,raw,sourceHour);epoch=n;
  return {raw_observation_ref:raw.state.observation,model_stage:raw.stage.resolved_biological_stage,model_kc:raw.kc.kc,thermal_bounds:raw.thermal_bounds,thermal_history_reference:raw.thermal_history_reference,simulated_calendar_reference:raw.simulated_calendar_reference??null,depletion_mm:raw.context.daily_points.map(d=>d.depletion_mm),state_ref:raw.context.state_ref,forecast_ref:raw.context.forecast_ref};
 };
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
  const rawReplay=mode==='REPLAY'?[...rawResults].find(([_n,v])=>v.selection.every(x=>pins?.some(y=>y.role===x.role&&y.ref===x.ref&&y.sha256===x.sha256)))?.[0]:null;
  const n=mode==='REPLAY'?(rawReplay??Number(pins?.find(x=>x.role.endsWith('.depletion_ref'))?.ref.at(-1))):epoch,s=snapshots.get(n);
  if(!s||a.field_id!==A||!trace?.mcft)return null;
  const scope=s.scope,exact=s.mcft.exact_pair;
  const state={ref:exact.state_record_ref,hash:exact.state_record_hash},forecast={ref:exact.forecast_record_ref,hash:exact.forecast_record_hash};
  assert.equal(trace.mcft.state_record.object_ref,state.ref);
  const raw=rawResults.get(n);if(raw){assert.equal(trace.mcft.forecast_record.object_ref,raw.context.forecast_ref.ref);return {inputs:{irrigation:{scope,context:structuredClone(raw.context)}},selection:structuredClone(raw.selection),assertCurrent(){}};}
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
 return {day,logical,activateRaw, exportTestState(){return {test_only:true,field_id:A,logical,epoch,root_zone_support_epoch:rootZoneSupportEpoch,snapshots:[...snapshots],simulatedDepletion:[...simulatedDepletion],rawResults:[...rawResults]};}, async activate(plan,n,depletionMm){await nativeSource(plan,n,depletionMm);epoch=n;},clear(){epoch=0;},
  activateOnNextSelection(plan,n){assert(!pendingActivation);let done;const settled=new Promise(ok=>{done=ok;});pendingActivation={plan,n,done};return settled;},
  sources:{async select(a){
    if(a.field_id!==A)return null;
    if(pendingActivation){const p=pendingActivation;pendingActivation=null;await nativeSource(p.plan,p.n);epoch=p.n;p.done();}
    return snapshots.get(epoch)??null;
  },
    retained:(a)=>a.field_id===A?[...snapshots.values()]:[],readProductionScienceInputs:composeCustomerScienceReadersV1(scienceInputs,undefined,irrigation)}};
}
