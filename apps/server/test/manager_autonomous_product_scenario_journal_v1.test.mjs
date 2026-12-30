import {test} from 'node:test';
import assert from 'node:assert/strict';
import {digest,sha256} from '../src/domain/field/soil_csv_p2_v1.ts';
import {createIsolatedAutonomousProductJournalV1} from '../src/domain/program/manager_autonomous_native_checkpoint_store_v1.ts';
import {simulatedScenarioCalendarDigestV1} from '../src/services/manager_simulated_scenario_calendar_v1.ts';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
test('actual scenario journal reads raw bytes, admits monotonic modeled calendar, and cannot renew wall authority',{skip:!pg},async t=>{
 const {PGlite}=await import(pg),db=new PGlite();t.after(()=>db.close());
 await db.exec("CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text);INSERT INTO public.field_index_v1 VALUES ('t','p','g','f');CREATE TABLE public.device_binding_index_v1(tenant_id text,device_id text,field_id text,bound_ts_ms bigint);INSERT INTO public.device_binding_index_v1 VALUES ('t','d','f',10);");
 const query=async(sql,args)=>{const r=await db.query(sql,args);return {...r,rowCount:r.rows.length||r.affectedRows||0};},pool={connect:async()=>({query,release(){}})};
 const scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'pr',program_fact_id:'prf'},scope6={...scope};delete scope6.program_fact_id;
 const safe={test_only:true,production_hold:true,physical_execution:false,action_authority:false};
 const calendar={...safe,scope:scope6,program_fact_id:'prf',crop_code:'CORN',scenario_ref:'calendar-test',start_day:'2031-04-01',end_day:'2031-08-31',bindings:[{device_id:'d',source:'sim',max_age_ms:10000,modeled_day_metric:'day',calendar_sha256_metric:'calendar_hash',observations:[{metric:'soil_moisture',unit:'percent'}]}]},calendarHash=simulatedScenarioCalendarDigestV1(calendar);
 let now=1000,allow=true;const make=(approval,begin=100)=>createIsolatedAutonomousProductJournalV1({pool,scope,actor_id:'a',approval_ref:approval,valid_until_ms:100000,max_model_water_m3:10,max_model_operations:1,scenario_calendar:calendar,scenario_not_before_ms:begin,grantCurrent:()=>allow,clock:()=>now,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true});
 const emit=async(metric,unit,value,ts)=>{const telem=sha256(['t','d',metric,ts].join('|')),id='raw_'+telem,record={type:'raw_telemetry_v1',schema_version:1,entity:{tenant_id:'t',device_id:'d'},occurred_at:new Date(ts).toISOString(),payload:{telemetry_id:telem,source:'sim',metric,unit,value,ts_ms:ts,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG'}};await query('INSERT INTO public.facts VALUES($1,$2,$3,$4::jsonb)',[id,record.occurred_at,'sim',JSON.stringify(record)]);return id;};
 const event=async(ts,day)=>{const primary=await emit('soil_moisture','percent',25,ts),a=await emit('day','ISO_DATE',day,ts),b=await emit('calendar_hash','sha256',calendarHash,ts);return {source_event_ref:'obs_'+sha256(['t','f','d','soil_moisture',ts,primary].join('|')),primary_raw_fact_id:primary,device_id:'d',modeled_day:day,wall_observed_at_ms:ts,raw_fact_ids:[primary,a,b],kind:'OBSERVATION'};};
 const j=make('approval'),one=await event(200,'2031-04-01'),two=await event(300,'2031-04-02');
 const h=await j.admitCalendarEvents([one,two],'2031-04-02');assert.equal(h.admissions.length,2);assert.equal(h.admissions[1].modeled_day,'2031-04-02');assert.equal(h.admissions[0].actual_sowing_day,null);
 assert.deepEqual(await make('approval').readCalendarHistory(),h);assert.deepEqual(await j.admitCalendarEvents([one],'2031-04-02'),h);
 const future=await event(1500,'2031-04-03');await assert.rejects(j.admitCalendarEvents([future],'2031-04-03'),/SCENARIO_WALL_OBSERVATION_INVALID/);
 await assert.rejects(j.admitCalendarEvents([two],'2031-04-01'),/SCENARIO_MODELED_DAY_NOT_CURRENT|SCENARIO_HISTORY/);
 await assert.rejects(make('other',250).admitCalendarEvents([one],'2031-04-01'),/SCENARIO_WALL_OBSERVATION_INVALID/);
 now=2000;allow=false;await assert.rejects(j.admitCalendarEvents([future],'2031-04-03'),/PRODUCT_SCENARIO_ADMISSION_REQUIRED/);
 assert.deepEqual(await j.readCalendarHistory(),h);assert.equal((await query("SELECT count(*)::int n FROM public.facts WHERE source='manager/season-operating/v1'")).rows[0].n,0);
});

test('combined separately admitted season cannot spend water before verified sow effect and current resolved original thermal history',{skip:!pg},async t=>{
 const {PGlite}=await import(pg),db=new PGlite();t.after(()=>db.close());
 const {prepareManagerModeledThermalInputFromAdmittedHistoryV1}=await import('../src/services/manager_simulated_sowing_thermal_v1.ts'),{runAutonomousVirtualIrrigationV1}=await import('../src/services/manager_autonomous_virtual_irrigation_v1.ts'),{CROP_THERMAL_METHOD_V1}=await import('../../../packages/crop-skills/src/index.js');
 await db.exec("CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL); CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text);INSERT INTO public.field_index_v1 VALUES ('t','p','g','f');CREATE TABLE public.device_binding_index_v1(tenant_id text,device_id text,field_id text,bound_ts_ms bigint);INSERT INTO public.device_binding_index_v1 VALUES ('t','seedbed','f',10),('t','drill','f',10),('t','station','f',10),('t','root','f',10),('t','n-stage','f',10),('t','n-lab','f',10),('t','n-access','f',10),('t','n-weather','f',10);");
 const query=async(sql,args)=>{const r=await db.query(sql,args);return {...r,rowCount:r.rows.length||r.affectedRows||0};},pool={connect:async()=>({query,release(){}})};
 const scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'pr',program_fact_id:'prf'},scope6={...scope};delete scope6.program_fact_id;
 const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false},start=Date.parse('2031-04-01T00:00:00.000Z'),day=n=>new Date(start+n*86400000).toISOString().slice(0,10),iso=n=>new Date(n).toISOString(),bind=(device_id,observations)=>({device_id,source:'sim',max_age_ms:7200000,modeled_day_metric:'day',calendar_sha256_metric:'calendar_hash',observations:observations.map(([metric,unit])=>({metric,unit}))});
 const calendar={...flags,scope:scope6,program_fact_id:'prf',crop_code:'CORN',scenario_ref:'independent-calendar',start_day:day(0),end_day:day(110),bindings:[bind('seedbed',[['soil_temperature','celsius']]),bind('drill',[['receipt_token','sha256'],['receipt_quantity','seed']]),bind('station',[['daily_min_temp_f','degF'],['daily_max_temp_f','degF']]),bind('root',[['soil_moisture','%VWC']]),bind('n-stage',[['leaf_collar_count','count']]),bind('n-lab',[['sample_nmin','kg_N/ha']]),bind('n-access',[['n_top_trafficable','bool']]),bind('n-weather',[['n_top_weather_access','bool']])]},calendarHash=simulatedScenarioCalendarDigestV1(calendar);
 const base={candidate_id:'N_BASE_REFERENCE',kind:'BASE_FERTILIZATION',quantity_unit:'KG_PRODUCT',max_quantity:50,currency:'EUR',max_cost:5},sow={candidate_id:'SOWING_REFERENCE',kind:'SOWING',quantity_unit:'SEEDS',max_quantity:100,currency:'EUR',max_cost:10};
 const approval_ref='combined-trial',actor_id='a',created_at_ms=1000,valid_until_ms=9001000,preseason_work_approval_ref='separate-preseason',season_work_approval_ref='separate-season',work_limits=[base,sow],interval_ms=5000,max_model_water_m3=1;
 let wall=created_at_ms,current=true;
 const config={pool,scope,actor_id,approval_ref,valid_until_ms,max_model_water_m3,max_model_operations:1,work_limits,preseason_work_approval_ref,season_work_approval_ref,scenario_calendar:calendar,scenario_not_before_ms:created_at_ms,interval_ms,require_product_consent_journal:true,grantCurrent:()=>current,clock:()=>wall,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true};
 const consent={scope,actor_id,approval_ref,owner_ref:'owner-policy',created_at_ms,valid_until_ms,interval_ms,max_model_water_m3,max_model_operations:1,work_limits,preseason_work_approval_ref,season_work_approval_ref,scenario_calendar:calendar,test_only:true,production_hold:true,physical_execution:false};
 const put=async(event,reason)=>{const body={consent,event,reason},id='fop_product_trial_'+digest([scope,approval_ref,event]);await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',[id,'fop/autonomous/product-consent/test-only/v1',JSON.stringify({type:'fop_autonomous_product_consent_test_only_v1',payload:{...scope,approval_ref,event,body,body_sha256:digest(body)}})]);};
 assert.throws(()=>createIsolatedAutonomousProductJournalV1({...config,scenario_calendar:undefined}),/PRODUCT_COMBINED_SEASON_ADMISSION_REQUIRED/);
 assert.throws(()=>createIsolatedAutonomousProductJournalV1({...config,preseason_work_approval_ref:undefined}),/PRODUCT_COMBINED_SEASON_ADMISSION_REQUIRED/);
 assert.throws(()=>createIsolatedAutonomousProductJournalV1({...config,max_model_operations:2}),/PRODUCT_COMBINED_SEASON_ADMISSION_REQUIRED/);
 assert.throws(()=>createIsolatedAutonomousProductJournalV1({...config,season_work_approval_ref:undefined}),/PRODUCT_PRESEASON_WORK_ADMISSION_REQUIRED/);
 await put('CONSENT',null);
 const j=createIsolatedAutonomousProductJournalV1(config);
 const topLimit={candidate_id:'TEST_ONLY_N_TOP_WORK',kind:'TOP_DRESSING_SIMULATION',quantity_unit:'KG_PRODUCT',engineering_source_ref:'n-top-qualification-source',max_quantity:500,currency:'EUR',max_cost:100};
 const topConfig={...config,work_limits:[base,sow,topLimit],n_top_work_approval_ref:'independent-top-approval'};
 assert.throws(()=>createIsolatedAutonomousProductJournalV1({...config,work_limits:[base,sow,topLimit]}),/PRODUCT_WORK_LIMITS/);
 assert.throws(()=>createIsolatedAutonomousProductJournalV1({...topConfig,n_top_work_approval_ref:season_work_approval_ref}),/PRODUCT_N_TOP_MODELED_ADMISSION_REQUIRED/);
 assert.throws(()=>createIsolatedAutonomousProductJournalV1({...topConfig,work_limits:[base,sow]}),/PRODUCT_N_TOP_MODELED_ADMISSION_REQUIRED/);
 const noDurableTop=createIsolatedAutonomousProductJournalV1(topConfig);
 assert.equal(await noDurableTop.readCurrentNTopReviewRecord(),null,'old durable consent cannot become new top permission');
 assert.equal(await noDurableTop.readWorkReceiptState({scope,actor_id}),null);
 assert.equal(await j.readCurrentNTopReviewRecord(),null,'legacy consent cannot issue modeled top qualification');
 const emit=async(device_id,metric,unit,value,ts)=>{const telemetry_id=sha256(['t',device_id,metric,ts].join('|')),fact_id='raw_'+telemetry_id,record={type:'raw_telemetry_v1',schema_version:1,entity:{tenant_id:'t',device_id},occurred_at:iso(ts),payload:{telemetry_id,source:'sim',metric,unit,value,ts_ms:ts,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG'}};await query('INSERT INTO public.facts VALUES($1,$2,$3,$4::jsonb)',[fact_id,record.occurred_at,'sim',JSON.stringify(record)]);return {fact_id,ref:fact_id+':'+digest([value,unit,ts]),metric,value};};
 const event=async(device_id,n,ts,values,kind='OBSERVATION')=>{const obs=[];for(const [metric,unit,value] of values)obs.push(await emit(device_id,metric,unit,value,ts));const primary=obs[0],a=await emit(device_id,'day','ISO_DATE',day(n),ts),b=await emit(device_id,'calendar_hash','sha256',calendarHash,ts),ref=typeof primary.value==='number'?'obs_'+sha256(['t','f',device_id,primary.metric,ts,primary.fact_id].join('|')):primary.fact_id;return {obs,event:{source_event_ref:ref,primary_raw_fact_id:primary.fact_id,device_id,modeled_day:day(n),wall_observed_at_ms:ts,raw_fact_ids:[...obs,a,b].map(x=>x.fact_id),kind}};};
 const plan=(rev,mark,lines)=>({scope:scope6,program_fact_id:'prf',status:'REFERENCE_ARRANGEMENT',revision:rev,semantic_sha256:mark.repeat(64),source_science_sha256:mark.repeat(64),resource_source_ref:'resource-'+mark,lines,changes:[],resource_status:'SIMULATED_RESOURCE_REFERENCE_CURRENT',optimization_status:'NO_COMPARABLE_SCIENTIFIC_YIELD_COST_OUTCOMES',...flags});
 const cp=(rev,ref,p,state='WAIT')=>({scope:scope6,approval_ref,revision:rev,source_event_ref:ref,program_fact_id:state==='STOPPED'?null:'prf',state,reason:state==='REVIEW_REQUIRED'?'IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED':state==='STOPPED'?'AUTHORITY_REVOKED':'TEST_ONLY_WAIT',checked_at_ms:wall,next_check_at_ms:state==='STOPPED'?null:wall+5000,candidate_ids:state==='REVIEW_REQUIRED'?['IRRIGATION_REVIEW']:[],...(p?{plan_review:p}:{}),...flags});
 const window={start_ms:1500,end_ms:50000},sowLine={candidate_id:sow.candidate_id,phase:'PRE_SOWING',measure:{kind:sow.kind,area_ha:1,condition:'TEST_ONLY'},required_quantity:100,quantity_unit:'SEEDS',resource_ref:'seed',resource_available_quantity:100,shortfall_quantity:0,status:'CONDITIONAL_SCHEDULE_REFERENCE',reason:'SUPPORTED_WINDOW',proposed_window:window,science_window_ref:'science-window',action_authority:false},baseZero={candidate_id:base.candidate_id,measure:{kind:base.kind},required_quantity:0,status:'NO_WORK_NEEDED',action_authority:false};
 wall=2000;const origin=await event('seedbed',0,wall,[['soil_temperature','celsius',12]]);await j.admitCalendarEvents([origin.event],day(0));
 const first=cp(1,origin.event.source_event_ref,plan(1,'a',[baseZero,sowLine]));await j.checkpoint.persist(0,first);
 const rawRef=n=>'raw_'+n.repeat(64)+':'+n.repeat(64),preparedBody={scope:scope6,program_fact_id:'prf',candidate_id:sow.candidate_id,kind:sow.kind,quantity:100,quantity_unit:'SEEDS',source_event_ref:first.source_event_ref,approval_ref,grant_ref:'sow-grant',science_sha256:first.plan_review.source_science_sha256,plan_semantic_sha256:first.plan_review.semantic_sha256,resource_ref:'seed',resource_source_ref:first.plan_review.resource_source_ref,capability_fact_ref:rawRef('1'),price_fact_ref:rawRef('2'),device_id:'drill',device_bound_at_ms:10,currency:'EUR',unit_price:.1,modeled_cost:10,consent_sha256:'c'.repeat(64),binding_sha256:'d'.repeat(64),prepared_at_ms:wall,valid_until_ms:50000,science_window_ref:'science-window',proposed_window:window,scientific_timing_established:true,...flags,actual_cost:null,actual_quantity:null};
 const prepared={...preparedBody,receipt_id:'sim-measure-'+digest([['t','p','g','f','s','pr'],'prf',sow.candidate_id,approval_ref,preparedBody.grant_ref]),input_sha256:digest(preparedBody)};
 assert.equal((await j.claim('before-sow',{water_m3:.5,source_event_ref:first.source_event_ref})).status,'UNKNOWN');
 assert.equal((await j.claimWork(prepared)).status,'CLAIMED');wall=3000;
 const sownEvent=await event('drill',0,wall,[['receipt_quantity','seed',100],['receipt_token','sha256',prepared.input_sha256]],'SOWING_RECEIPT');
 await assert.rejects(j.admitCalendarEvents([sownEvent.event],day(0)),/SCENARIO_VERIFIED_SOWING_RECEIPT_REQUIRED/);
 const receipt={receipt_id:prepared.receipt_id,input_sha256:prepared.input_sha256,prepared,simulated_observed_quantity:100,quantity_unit:'SEEDS',simulated_observed_at_ms:wall,simulated_receipt_refs:sownEvent.obs.map(x=>x.ref),modeled_cost:10,currency:'EUR',actual_cost:null,actual_consumption:false,native_receipt:false,formal_eligible:false,...flags};
 await j.finishWork(receipt);await j.admitCalendarEvents([sownEvent.event],day(0));wall++;
 const effectBody={scope,source_ref:'test:seedbed-effect-actual',approval_ref,actual_retained_at:iso(wall),receipt_id:receipt.receipt_id,receipt_sha256:digest(receipt),work_kind:'SOWING',normalized_receipt_ref:sownEvent.event.source_event_ref,field_transition:'NOT_SOWN_TO_SIMULATED_SOWING_OBSERVED',formal_eligible:false,source_lane:'SIMULATED_DEV_ONLY',...flags},effect={...effectBody,source_sha256:digest(effectBody)},sowingProof={sowing_receipt_id:receipt.receipt_id,sowing_effect_ref:effect.source_ref,sowing_effect_sha256:effect.source_sha256,sowing_effect_retained_at_ms:wall};
 const signed=b=>({...b,content_sha256:digest(b)}),identity={scope:scope6,program_fact_id:'prf',crop_code:'CORN',cultivar_id:'TEST_ONLY-maize',thermal_method_id:CROP_THERMAL_METHOD_V1,season_start:day(0),season_end:day(110)};
 const policy=signed({...scope6,scope:scope6,program_fact_id:'prf',crop_code:'CORN',cultivar_id:identity.cultivar_id,source_ref:'test-retained-cultivar',semantics:'VIRTUAL_CULTIVAR_THERMAL_POLICY_NOT_FIELD_QUALIFICATION',method_id:CROP_THERMAL_METHOD_V1,available_at:iso(start),policy:{maturity_gdu:1600,conservative_r5_reference_min_remaining_gdu:400},test_only:true,source_lane:'SIMULATED_DEV_ONLY',formal_eligible:false,physical_execution:false});
 const catalog=[signed({policy,version:'v1',status:'ACTIVE',valid_from:iso(start),valid_until:iso(start+110*86400000)})];
 const thermal=async()=>{const history=await j.readCalendarHistory(),prepared=await prepareManagerModeledThermalInputFromAdmittedHistoryV1({identity,calendar,history,catalog,readRawFacts:async ids=>(await query('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[ids])).rows});assert.equal(prepared.status,'SIMULATED_THERMAL_INPUT_READY');return j.projectCalendarThermal(prepared.input);};
 const advance=async(from,to)=>{const batch=[];for(let n=from;n<=to;n++){wall+=100;const a=await event('station',n,wall,[['daily_min_temp_f','degF',60],['daily_max_temp_f','degF',76]]);batch.push(a.event);}await j.admitCalendarEvents(batch,day(to));};
 const irrigationPlan=(rev,mark)=>plan(rev,mark,[{candidate_id:'IRRIGATION_REVIEW',resource_ref:'water',action_authority:false}]);
 const inputs=(checkpoint,h,mark,transition=sowingProof)=>({bound:{program_fact_id:'prf',candidate_id:'IRRIGATION_REVIEW',action_authority:false,test_only:true,gross_upper_bound_mm:10,plan_daily_limit_mm:8,facility_ref:'facility',source_event_ref:checkpoint.source_event_ref,source_science_sha256:checkpoint.plan_review.source_science_sha256,resource_source_ref:checkpoint.plan_review.resource_source_ref,cycle_proof:{logical_time:iso(h),source_event_ref:checkpoint.source_event_ref,source_ref:'native-source-'+mark,state_record_ref:'state-'+mark,state_record_hash:mark.repeat(64),forecast_record_ref:'forecast-'+mark,forecast_record_hash:mark.repeat(64),previous_effect_receipt_id:null},sowing_transition_proof:transition,single_facility_refill_bound:{semantics:'SINGLE_FACILITY_MODEL_GROSS_REFILL_UPPER_BOUND_NOT_PRESCRIPTION',scope:{...scope6,zone_id:'zone'},program_fact_id:'prf',support_ref:'support',support_sha256:'d'.repeat(64),approval_ref:'independent-efficiency',facility_ref:'facility',device_binding_ref:'binding',device_binding_sha256:'e'.repeat(64),efficiency:.8,window_start:iso(h+86400000),review_before:iso(h+172800000),valid_until:iso(wall+600000),net_upper_bound_mm:8,gross_upper_bound_mm:10,gross_upper_bound_m3:1,area_ha:.01,...flags}},grant:{scope,approval_ref,grant_ref:'water-grant',valid_until_ms:wall+600000,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false,allowed_gross_depth_mm:5,area_m2:100,flow_lpm:100,efficiency:.8,available_water_m3:1,water_price_currency:'EUR',water_price_per_m3:2,resource_ref:'water',price_ref:'price',binding_ref:'binding',device_id:'pump',valve_id:'valve'}});
 let actualWaterClaims=0;
 const run=async(cp,x)=>runAutonomousVirtualIrrigationV1(cp,x.bound,x.grant,{clock:()=>wall,grantCurrent:async()=>current,async claim(id,reservation){
  const r=await j.claim(id,reservation);
  if(r.status==='CLAIMED'){
   actualWaterClaims++;
   const scoped=await j.readWorkReceiptState({scope,actor_id});
   assert(scoped);assert.equal(scoped.work_pending,false);assert.deepEqual(scoped.work_receipts,[receipt]);
   assert.equal(await j.readWorkReceiptState({scope:{...scope,field_id:'foreign'},actor_id}),null);
   assert.equal(await j.readWorkReceiptState({scope,actor_id:'foreign'}),null);
  }
  return r;
 },async finish(r){
  // Exact original pure virtual timing is verified under the durable
  // current journal. A different claimed modeled end is not a receipt.
  await assert.rejects(j.finish({...r,simulation:{...r.simulation,virtual_execution_time:{...r.simulation.virtual_execution_time,end_ts:r.simulation.virtual_execution_time.end_ts+1}}}),/PRODUCT_MULTI_CYCLE_RECEIPT_INVALID/);
  await j.finish(r);
 }});
 // Early stage cannot be upgraded to a water operation even by supplying a
 // contract-shaped hypothetical reference. No effect, no resolved stage.
 await advance(1,2);
 assert.equal(await j.projectCalendarNTopInputHold('N_TOP_REFERENCE_SOURCE_ADMISSION_REQUIRED'),null,'no raw review roles, no invented HOLD');
 const nEvents=[];
 for(const [device,metric,unit,value] of [['n-stage','leaf_collar_count','count',3],['n-lab','sample_nmin','kg_N/ha',40],['n-access','n_top_trafficable','bool',true],['n-weather','n_top_weather_access','bool',true]]){wall++;nEvents.push((await event(device,2,wall,[[metric,unit,value]])).event);}
 await j.admitCalendarEvents(nEvents,day(2));
 assert.equal((await j.projectCalendarNTopInputHold('N_TOP_REFERENCE_SOURCE_ADMISSION_REQUIRED')).reason,'N_TOP_REFERENCE_SOURCE_ADMISSION_REQUIRED');
 assert.equal((await j.projectCalendarNTopInputHold('N_TOP_REFERENCE_SOURCE_ADMISSION_REQUIRED')).status,'HOLD');
 await assert.rejects(j.projectCalendarNTopReview({}, {},()=>false),/N_TOP_SOURCE_PERMISSION_NOT_CURRENT/);
 wall=3600100;let root=await event('root',2,wall,[['soil_moisture','%VWC',16]]);await j.admitCalendarEvents([root.event],day(2));const early=await thermal();assert.equal(early.stage.resolved_biological_stage,null);await assert.rejects(j.projectCalendarHarvestDecisionHold({raw_hold_reason:'HARVEST_SOURCE_ORIGINAL_OR_RIGHTS_NOT_ESTABLISHED'}),/PRODUCT_SCENARIO_HARVEST_DECISION_THERMAL_NOT_CURRENT/);
 const cpEarly=cp(2,root.event.source_event_ref,irrigationPlan(2,'b'),'REVIEW_REQUIRED');await j.checkpoint.persist(1,cpEarly);
 assert.equal((await run(cpEarly,inputs(cpEarly,3600000,'b'))).status,'HOLD');
 await query('INSERT INTO public.facts VALUES($1,$2,$3,$4::jsonb)',[effect.source_ref,effect.actual_retained_at,'test-only/independent-seedbed-effect/v1',JSON.stringify({type:'simulated_seedbed_work_effect_v1',payload:effect})]);
 assert.equal((await run(cpEarly,inputs(cpEarly,3600000,'b'))).status,'HOLD','actual sow effect does not establish early stage');
 // Actual same original journal and durable sow receipt/effect. A predictable
 // fertilizer precondition hold does not stop independently retained water
 // reference reads. No legitimate early water execution is established.
 const {createManagerAutonomousVirtualRuntimeV1,candidatePreconditionHoldV1}=await import('../src/services/manager_autonomous_virtual_runtime_v1.ts'),{projectManagerAutonomousSeasonPlanV1}=await import('../src/domain/program/manager_autonomous_season_plan_v1.ts');
 let notify,latestRoot=root,waterSourceCurrent=true,referenceReads=0,actions=0,localHolds=[],runtimeError=null;
 const nutrient={candidate_id:'N_TOP_REFERENCE',action_authority:false,measure:{kind:'TOP_DRESSING',area_ha:1,product_label:'N',product_rate_kg_per_ha:null,condition:'UNKNOWN SCIENTIFIC INPUT'}};
 const water={candidate_id:'IRRIGATION_REVIEW',action_authority:false,measure:{kind:'IRRIGATION',area_ha:1,gross_depth_mm:null,condition:'REFERENCE NOT PRESCRIPTION'}};
 const readSnapshot=async()=>{
  const currentWork=await j.readWorkReceiptState({scope,actor_id});assert(currentWork?.work_receipts.some(r=>r.receipt_id===receipt.receipt_id));
  const sowEffect=(await query('SELECT record_json FROM public.facts WHERE fact_id=$1',[sowingProof.sowing_effect_ref])).rows;assert.equal(sowEffect[0]?.record_json?.payload?.source_sha256,sowingProof.sowing_effect_sha256);
  const obs=waterSourceCurrent?(await query('SELECT record_json FROM public.facts WHERE fact_id=$1',[latestRoot.event.primary_raw_fact_id])).rows[0]?.record_json:null;
  if(obs)assert.equal(obs.payload.metric,'soil_moisture');
  const preview={status:'CURRENT_REFERENCE_PREVIEW',test_only:true,production_eligible:false,action_authority:false,persisted:false,input_sha256:digest([latestRoot.event.primary_raw_fact_id,obs?.payload?.value??null]),decision_time:iso(wall),candidates:obs?[nutrient,water]:[nutrient]};
  referenceReads++;return {scope:scope6,program_fact_id:'prf',program_status:'ACTIVE',production_plan:{program_fact_id:'prf',season_id:scope6.season_id,sources:{current_science_preview:preview}},test_only:true,action_authority:false};
 };
 const failAction=async()=>{actions++;throw Error('NO_EARLY_WATER_ACTION_AUTHORITY');};
 const refRuntime=createManagerAutonomousVirtualRuntimeV1({scope:scope6,approval_ref,valid_until_ms,interval_ms:5000,test_only:true,production_hold:true},{
  reference:{clock:()=>wall,grantCurrent:async()=>current,readCheckpoint:j.checkpoint.readCheckpoint,persist:j.checkpoint.persist,readSnapshot,projectSeasonPlan:async(snap,previous)=>projectManagerAutonomousSeasonPlanV1({scope:scope6,program_fact_id:'prf',crop_code:'CORN',planned_area_ha:1,season_start:day(0),season_end:day(110),preview:snap.production_plan.sources.current_science_preview,resources:null,now_ms:wall},previous)},
  virtual:{clock:()=>wall,grantCurrent:failAction,claim:failAction,finish:failAction},resolveVirtualInputs:failAction,applyModeledReceipt:failAction,onOutcome:()=>{actions++;},onError:e=>{runtimeError=e;},subscribe:fn=>{notify=fn;fn(latestRoot.event.source_event_ref);return ()=>{};},
  async processScheduledWork(cp){
   const line=cp.plan_review.lines.find(r=>r.candidate_id==='N_TOP_REFERENCE');assert(line);assert.equal(line.status,'AWAIT_QUANTITY');
   const local_hold=candidatePreconditionHoldV1(cp,line.candidate_id,line.reason);assert(local_hold);assert.equal(local_hold.claim_state,'NO_NEW_CLAIM');localHolds.push(local_hold);
   return {handled:true,followup:null,local_hold};
  }
 });
 try{
  wall++;latestRoot=await event('root',2,wall,[['soil_moisture','%VWC',17]]);await j.admitCalendarEvents([latestRoot.event],day(2));
  refRuntime.start();notify(latestRoot.event.source_event_ref);await refRuntime.settled();assert.ifError(runtimeError);
  const before=await j.checkpoint.readCheckpoint();assert.equal(before.revision,3);assert(before.plan_review.lines.some(r=>r.candidate_id==='IRRIGATION_REVIEW'));assert.equal(before.next_check_at_ms,wall+5000);
  waterSourceCurrent=false;wall+=5001;notify(nEvents.at(-1).source_event_ref);await refRuntime.settled();assert.ifError(runtimeError);
  const absent=await j.checkpoint.readCheckpoint();assert.equal(absent.revision,4);assert(!absent.plan_review.lines.some(r=>r.candidate_id==='IRRIGATION_REVIEW'));
  waterSourceCurrent=true;wall++;latestRoot=await event('root',2,wall,[['soil_moisture','%VWC',18]]);await j.admitCalendarEvents([latestRoot.event],day(2));notify(latestRoot.event.source_event_ref);await refRuntime.settled();assert.ifError(runtimeError);
  const recovered=await j.checkpoint.readCheckpoint();assert.equal(recovered.revision,5);assert(recovered.plan_review.lines.some(r=>r.candidate_id==='IRRIGATION_REVIEW'));assert.notEqual(recovered.plan_review.source_science_sha256,before.plan_review.source_science_sha256);assert.equal(recovered.next_check_at_ms,wall+5000);
  assert(referenceReads>=3);assert.equal(actions,0);assert(localHolds.length>=3);assert(localHolds.every(h=>h.candidate_id==='N_TOP_REFERENCE'&&h.category==='SCIENCE'));assert.equal((await j.readWorkReceiptState({scope,actor_id})).work_pending,false);
  const snapshot=await j.readPort.read({scope,actor_id});assert.equal(snapshot.receipt,null);assert.equal(snapshot.work_receipts.length,1);
 }finally{refRuntime.stop();await refRuntime.settled();}
 // Independently admitted complete modeled extrema drive the ORIGINAL
 // thermal evaluator. Test-only quantity/source contract; no claim of
 // actual qualified irrigation science or field operation.
 await advance(3,80);wall=7200100;root=await event('root',80,wall,[['soil_moisture','%VWC',16]]);await j.admitCalendarEvents([root.event],day(80));
 const modeled=await thermal();assert.equal(modeled.stage.resolved_biological_stage,'R5_DENT_OR_LATER_PRE_R6_MODEL_ESTIMATE');
 const cpWater=cp(6,root.event.source_event_ref,irrigationPlan(3,'c'),'REVIEW_REQUIRED');await j.checkpoint.persist(5,cpWater);
 assert.equal((await run(cpWater,inputs(cpWater,7200000,'c',{...sowingProof,sowing_effect_sha256:'0'.repeat(64)}))).status,'HOLD');
 const x=inputs(cpWater,7200000,'c'),result=await run(cpWater,x);assert.equal(result.status,'SIMULATED');assert.deepEqual(result.receipt.sowing_transition_proof,sowingProof);
 assert.equal((await run(cpWater,x)).status,'REPLAY');const restored=await j.readPort.read({scope,actor_id});assert.equal(restored.receipt.receipt_id,result.receipt.receipt_id);assert.equal(restored.work_receipts[0].receipt_id,receipt.receipt_id);assert.equal(restored.calendar_history.admissions.find(a=>a.kind==='SOWING_RECEIPT').sowing_receipt_id,receipt.receipt_id);
 const n=(await query("SELECT record_json#>>'{payload,kind}' AS kind,count(*)::int n FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' GROUP BY 1")).rows;const counts=Object.fromEntries(n.map(r=>[r.kind,r.n]));assert.equal(counts.CLAIM,1);assert.equal(counts.RECEIPT,1);assert.equal(counts.WORK_CLAIM,1);assert.equal(counts.WORK_RECEIPT,1);assert.equal(actualWaterClaims,1);
 await advance(81,91);const late=await thermal();assert.equal(late.stage.resolved_biological_stage,'R6_OR_LATER_MODEL_ESTIMATE');
 const hold=await j.projectCalendarHarvestDecisionHold({raw_hold_reason:'HARVEST_SOURCE_ORIGINAL_OR_RIGHTS_NOT_ESTABLISHED'});
 assert.equal(hold.status,'HOLD');assert.equal(hold.reason,'HARVEST_SOURCE_ORIGINAL_OR_RIGHTS_NOT_ESTABLISHED');assert.equal(hold.scientific_qualification,'NOT_ESTABLISHED');assert.equal(hold.harvest_schedule_established,false);assert.equal(hold.modeled_harvest_effect_established,false);assert.equal(hold.modeled_harvest_mass_kg,null);
 await j.projectCalendarHarvestDecisionHold({raw_hold_reason:'HARVEST_SOURCE_ORIGINAL_OR_RIGHTS_NOT_ESTABLISHED'});
 const later=await j.readPort.read({scope,actor_id});
 assert.equal(later.scenario_review_holds.filter(h=>h.reason==='N_TOP_REFERENCE_SOURCE_ADMISSION_REQUIRED').length,1);
 const harvestHolds=later.scenario_review_holds.filter(h=>h.review==='HARVEST');assert.equal(harvestHolds.length,1);assert.deepEqual(harvestHolds[0].harvest_decision,hold);assert(harvestHolds[0].next_check_at_ms>=wall&&harvestHolds[0].next_check_at_ms<=valid_until_ms);
 assert.equal(later.scenario_harvest_review,null);assert.equal(later.harvest_observations,undefined);assert.equal(later.receipt.receipt_id,result.receipt.receipt_id);assert.equal(later.work_receipts.length,1);
 await put('TERMINAL','AUTHORITY_REVOKED');wall++;current=false;
 let stoppedReason=null,stopError=null;
 const revokedRuntime=createManagerAutonomousVirtualRuntimeV1({scope:scope6,approval_ref,valid_until_ms,interval_ms:5000,test_only:true,production_hold:true},{
  reference:{clock:()=>wall,grantCurrent:async()=>current,readCheckpoint:j.checkpoint.readCheckpoint,persist:j.checkpoint.persist,readSnapshot:failAction},virtual:{clock:()=>wall,grantCurrent:failAction,claim:failAction,finish:failAction},resolveVirtualInputs:failAction,applyModeledReceipt:failAction,processScheduledWork:failAction,onOutcome:()=>{actions++;},onError:e=>{stopError=e;},onStopped:r=>{stoppedReason=r;},subscribe:()=>()=>{}
 });
 revokedRuntime.start();await revokedRuntime.settled();assert.ifError(stopError);assert.equal(stoppedReason,'AUTHORITY_REVOKED');assert.equal((await j.checkpoint.readCheckpoint()).state,'STOPPED');assert.equal(actions,0);assert.equal(await j.readWorkReceiptState({scope,actor_id}),null);assert.equal((await run(cpWater,x)).status,'HOLD');
});
