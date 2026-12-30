import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {prepareManagerSimulatedMeasureV1,verifyManagerSimulatedMeasureReceiptV1,validatePreparedSimulatedMeasureIntegrityV1,validateObservedSimulatedMeasureReceiptIntegrityV1,projectCoupledWorkPreclaimDiagnosticV1,type SimulatedMeasureConsentV1,type SimulatedMeasurePrepareInputV1,type SimulatedMeasurePortsV1,type SimulatedMeasureBindingV1} from './manager_simulated_measure_receipt_v1.js';
const now=Date.parse('2027-04-01T00:00:00Z'),end=now+3600000;
const scope={tenant_id:'tenant',project_id:'project',group_id:'group',field_id:'field',season_id:'season',program_id:'program'};
const program='program-fact',device='device',source='sim-device-test';
function raw(metric:string,unit:string,value:unknown,ts=now){
 const telemetry_id=createHash('sha256').update([scope.tenant_id,device,metric,ts].join('|')).digest('hex');
 return {fact_id:'raw_'+telemetry_id,source,record_json:{type:'raw_telemetry_v1',schema_version:1,occurred_at:new Date(ts).toISOString(),entity:{tenant_id:scope.tenant_id,device_id:device},payload:{telemetry_id,metric,unit,value,ts_ms:ts,source,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG'}}};
}
function fixture(kind:'SOWING'|'BASE_FERTILIZATION'='SOWING'){
 const unit=kind==='SOWING'?'SEEDS':'KG_PRODUCT',quantity=kind==='SOWING'?125000:100,candidate=kind==='SOWING'?'SOWING_REFERENCE':'N_BASE_REFERENCE';
 const binding:SimulatedMeasureBindingV1={scope,program_fact_id:program,candidate_id:candidate,kind,resource_ref:'stock',device_id:device,source,max_age_ms:3600000,capability_metric:'ready',price_metric:'price',currency:'CNY',receipt_token_metric:'receipt_token',receipt_quantity_metric:'receipt_quantity'};
 const c:SimulatedMeasureConsentV1={scope,program_fact_id:program,candidate_id:candidate,kind,approval_ref:'approval',grant_ref:'grant',max_quantity:quantity,quantity_unit:unit,valid_until_ms:end,test_only:true,production_hold:true,physical_execution:false,action_authority:false};
 const rows=[raw('ready','bool',true),raw('price',kind==='SOWING'?'CNY/seed':'CNY/kg',kind==='SOWING'?0.1:2)];
 const measure=kind==='SOWING'?{kind,area_ha:1,depth_cm:3.5,seed_rate_seeds_per_ha:quantity,condition:'TEST_ONLY'}:{kind,area_ha:1,product_label:'TEST_ONLY N',product_rate_kg_per_ha:quantity,condition:'TEST_ONLY'};
 const line:SimulatedMeasurePrepareInputV1['plan']['lines'][number]={candidate_id:candidate,phase:'SOWING',measure,required_quantity:quantity,quantity_unit:unit,resource_ref:'stock',resource_available_quantity:quantity,shortfall_quantity:0,status:'CONDITIONAL_SCHEDULE_REFERENCE',reason:'EARLIEST_SUPPORTED_CONDITIONAL_WINDOW_NOT_RESERVATION',proposed_window:{start_ms:now,end_ms:end},science_window_ref:'science-window',action_authority:false};
 const plan={scope,program_fact_id:program,status:'REFERENCE_ARRANGEMENT',revision:1,semantic_sha256:'a'.repeat(64),source_science_sha256:'b'.repeat(64),resource_source_ref:'resource-snapshot',lines:[line],changes:[],resource_status:'SIMULATED_RESOURCE_REFERENCE_CURRENT',optimization_status:'NO_COMPARABLE_SCIENTIFIC_YIELD_COST_OUTCOMES',test_only:true,production_hold:true,physical_execution:false,action_authority:false} as SimulatedMeasurePrepareInputV1['plan'];
 const input:SimulatedMeasurePrepareInputV1={plan,candidate_id:candidate,source_event_ref:'observation-1',consent:c};
 let field='field',bound=now-1000,allow=true,t=now,quantityCurrent=quantity;
 const r={scope,program_fact_id:program,source_ref:'resource-snapshot',observed_at_ms:now,valid_until_ms:end,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows:[{candidate_id:candidate,resource_ref:'stock',available_quantity:quantity,quantity_unit:unit,duration_ms:3600000,windows:[{start_ms:now,end_ms:end}]}]} as const;
 const ports:SimulatedMeasurePortsV1={clock:()=>t,bindings:[binding],grantCurrent:async()=>allow,readResources:async()=>({...r,rows:[{...r.rows[0],available_quantity:quantityCurrent,windows:[...r.rows[0].windows]}]}),db:{async query(sql,v){assert.match(sql,/^SELECT/);if(sql.includes('device_binding_index'))return {rows:[{field_id:field,bound_ts_ms:bound}]};return {rows:rows.filter(x=>x.record_json.payload.metric===v[2])};}}};
 return {input,ports,rows,quantity,rawUnit:kind==='SOWING'?'seed':'kg',setField:(x:string)=>field=x,setBound:(x:number)=>bound=x,allow:(x:boolean)=>allow=x,setNow:(x:number)=>t=x,setAvailable:(x:number)=>quantityCurrent=x};
}
test('sowing and base nutrient exact scientific timing and raw device/price inputs -> modeled calculation -> paired simulated receipt; no actual state writes',async()=>{
 for(const kind of ['SOWING','BASE_FERTILIZATION'] as const){
  const f=fixture(kind),p=await prepareManagerSimulatedMeasureV1(f.input,f.ports);
  if(p.status!=='PREPARED')throw Error(p.reason);assert.equal(p.status,'PREPARED');
  assert.equal(validatePreparedSimulatedMeasureIntegrityV1(p.prepared),true);assert.equal(validatePreparedSimulatedMeasureIntegrityV1({...p.prepared,quantity:p.prepared.quantity+1}),false);assert.equal(p.prepared.quantity,f.quantity);assert.equal(p.prepared.modeled_cost,kind==='SOWING'?12500:200);assert.equal(p.prepared.actual_cost,null);
  assert.equal((await verifyManagerSimulatedMeasureReceiptV1(p.prepared,f.input.consent,f.ports)).status,'HOLD');
  f.setNow(now+1000);f.rows.push(raw('receipt_token','sha256',p.prepared.input_sha256,now+1000),raw('receipt_quantity',f.rawUnit,f.quantity,now+1000));
  const v=await verifyManagerSimulatedMeasureReceiptV1(p.prepared,f.input.consent,f.ports);
  if(v.status!=='SIMULATED_OBSERVED')throw Error(v.reason);assert.equal(v.status,'SIMULATED_OBSERVED');
  assert.equal(validateObservedSimulatedMeasureReceiptIntegrityV1(v.receipt),true);assert.equal(validateObservedSimulatedMeasureReceiptIntegrityV1({...v.receipt,modeled_cost:0}),false);assert.equal(v.receipt.actual_cost,null);assert.equal(v.receipt.actual_consumption,false);assert.equal(v.receipt.native_receipt,false);assert.equal(v.receipt.action_authority,false);
  assert.deepEqual(await verifyManagerSimulatedMeasureReceiptV1(p.prepared,f.input.consent,f.ports),v);
  f.setNow(now);const other=await prepareManagerSimulatedMeasureV1({...f.input,source_event_ref:'observation-2'},f.ports);
  if(other.status!=='PREPARED')throw Error(other.reason);assert.equal(other.status,'PREPARED');
  assert.equal(other.prepared.receipt_id,p.prepared.receipt_id,'single candidate grant claim, not observation based');assert.notEqual(other.prepared.input_sha256,p.prepared.input_sha256);
 }
});
test('missing scientific timing, wrong kind/unit/quantity, stale device, cross field, consent, and resource shortfall HOLD',async()=>{
 const f=fixture();const h=async(input=f.input)=>assert.equal((await prepareManagerSimulatedMeasureV1(input,f.ports)).status,'HOLD');
 const line=f.input.plan.lines[0];
 await h({...f.input,plan:{...f.input.plan,lines:[{...line,status:'AWAIT_SCIENCE_WINDOW'}]}});
 await h({...f.input,plan:{...f.input.plan,lines:[{...line,science_window_ref:null}]}});
 await h({...f.input,plan:{...f.input.plan,lines:[{...line,quantity_unit:'KG_PRODUCT'}]}});
 await h({...f.input,consent:{...f.input.consent,kind:'BASE_FERTILIZATION'}});
 await h({...f.input,consent:{...f.input.consent,max_quantity:1}});
 f.setAvailable(1);await h();f.setAvailable(f.quantity);
 f.setField('foreign');await h();f.setField('field');
 f.rows[0]=raw('ready','bool',false);await h();f.rows[0]=raw('ready','bool',true,now-3600000);await h();
 f.rows[0]=raw('ready','bool',true);f.allow(false);await h();
});
test('wrong quantity, receipt token and unit, foreign binding, duplicate tied raw rows or stale consent reject',async()=>{
 const f=fixture();const r=await prepareManagerSimulatedMeasureV1(f.input,f.ports);if(r.status!=='PREPARED')throw Error(r.reason);
 const p=r.prepared;f.setNow(now+1000);
 const check=async()=>assert.equal((await verifyManagerSimulatedMeasureReceiptV1(p,f.input.consent,f.ports)).status,'HOLD');
 f.rows.push(raw('receipt_token','sha256','c'.repeat(64),now+1000),raw('receipt_quantity',f.rawUnit,f.quantity,now+1000));await check();
 f.rows[2]=raw('receipt_token','sha256',p.input_sha256,now+1000);f.rows[3]=raw('receipt_quantity',f.rawUnit,1,now+1000);await check();
 f.rows[3]=raw('receipt_quantity','kg',f.quantity,now+1000);await check();
 f.rows[3]=raw('receipt_quantity',f.rawUnit,f.quantity,now+1000);f.rows.push(f.rows[3]);await check();f.rows.pop();
 f.setField('foreign');await check();f.setField('field');f.setBound(now);await check();f.setBound(now-1000);f.allow(false);await check();
});

test('ordinary scientific reference cannot be promoted to engineering action merely by renaming kind/candidate or extending old grant',async()=>{
 const f=fixture('BASE_FERTILIZATION');
 const candidate_id='TEST_ONLY_N_TOP_WORK',kind='TOP_DRESSING_SIMULATION' as const;
 const plan={...f.input.plan,lines:[{...f.input.plan.lines[0],candidate_id,measure:{kind,area_ha:null,condition:'ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC' as const}}]};
 f.ports.bindings[0]={...f.ports.bindings[0],candidate_id,kind};
 assert.equal((await prepareManagerSimulatedMeasureV1({...f.input,candidate_id,plan,consent:{...f.input.consent,candidate_id,kind}},f.ports)).status,'HOLD');
 assert.equal((await prepareManagerSimulatedMeasureV1({...f.input,candidate_id,plan,consent:{...f.input.consent,candidate_id,kind,engineering_source_ref:'test-source'}},f.ports)).status,'HOLD');
});

test('model window engineering qualification remains separate from actual trigger, validates exact current throughput and observed receipt, rejects source withdrawal',async()=>{
 const {digest}=await import('../domain/field/soil_csv_p2_v1.js');
 const f=fixture('BASE_FERTILIZATION'),candidate_id='TEST_ONLY_N_TOP_WORK',kind='TOP_DRESSING_SIMULATION' as const;
 const body={scope,program_fact_id:program,candidate_id:'TEST_ONLY_N_TOP_WORK' as const,kind,quantity:100,quantity_unit:'KG_PRODUCT' as const,source_ref:'independent-source',source_version:'v1',review_ref:'review',evidence_sha256:'a'.repeat(64),approved_at_ms:now-1000,valid_until_ms:end,window:{start_ms:now,end_ms:end},qualification:'ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC' as const,model_qualification:'MODEL_N_TOP_WINDOW' as const,real_method_qualification:false as const,source_event_ref:'exact-stage-event',review_sha256:'b'.repeat(64),calendar_sha256:'c'.repeat(64),phenotype_proof_sha256:'d'.repeat(64),source_pdf_sha256:'e'.repeat(64),modeled_day:'2027-04-01',model_work_approval_ref:'owner-top',test_only:true as const,production_hold:true as const,physical_execution:false as const,action_authority:false as const};
 const q={...body,contract_sha256:digest(body)},line={...f.input.plan.lines[0],candidate_id,measure:{kind,area_ha:null,condition:'ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC' as const},engineering_qualification:q,science_window_ref:q.contract_sha256};
 const input:SimulatedMeasurePrepareInputV1={...f.input,candidate_id,plan:{...f.input.plan,lines:[line]},source_event_ref:'exact-weather-or-delivery-trigger',consent:{...f.input.consent,candidate_id,kind,engineering_source_ref:q.source_ref}};
 const oldResources=f.ports.readResources;let throughput=1000,qualified=true;
 f.ports.readResources=async req=>{const r=await oldResources(req);return r&&{...r,rows:r.rows.map(row=>({...row,candidate_id,simulated_throughput_kg_h:throughput}))};};
 f.ports.readEngineeringQualifications=async()=>qualified?[q]:[];
 f.ports.bindings[0]={...f.ports.bindings[0],candidate_id,kind};
 const p=await prepareManagerSimulatedMeasureV1(input,f.ports);assert.equal(p.status,'PREPARED');if(p.status!=='PREPARED')return;
 assert.equal(p.prepared.source_event_ref,input.source_event_ref);assert.equal(p.prepared.engineering_qualification?.source_event_ref,'exact-stage-event');
 assert.equal(p.prepared.scientific_timing_established,false);assert.equal(p.prepared.actual_quantity,null);
 const receiptInput=p.prepared;
 f.setNow(now+1000);f.rows.push(raw('receipt_token','sha256',receiptInput.input_sha256,now+1000),raw('receipt_quantity','kg',100,now+1000));
 assert.equal((await verifyManagerSimulatedMeasureReceiptV1(receiptInput,input.consent,f.ports)).status,'SIMULATED_OBSERVED');
 qualified=false;assert.equal((await verifyManagerSimulatedMeasureReceiptV1(receiptInput,input.consent,f.ports)).status,'HOLD');
 qualified=true;throughput=1;assert.equal((await prepareManagerSimulatedMeasureV1(input,f.ports)).status,'HOLD');
});

for(const combined of [false,true])test('independent generic sow original Plan and PGlite durable claim, actual modeled run and source/lot/permission boundaries: '+(combined?'capability set':'single'),{skip:!process.env.GEOX_TEST_SOWING_PGLITE_MODULE,timeout:60000},async()=>{
 const {PGlite}=await import(process.env.GEOX_TEST_SOWING_PGLITE_MODULE!),db=new PGlite();
 const {digest}=await import('../domain/field/soil_csv_p2_v1.js');
 const {projectManagerAutonomousSeasonPlanV1}=await import('../domain/program/manager_autonomous_season_plan_v1.js');
 const {createIsolatedAutonomousProductJournalV1}=await import('../domain/program/manager_autonomous_native_checkpoint_store_v1.js');
 const {createProductHostEpochV1}=await import('./manager_autonomous_product_host_epoch_v1.js');
 const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false} as const,iso={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true} as const;
 const query=async(sql:string,values?:any[])=>{const r=await db.query(sql,values);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
 const pool={connect:async()=>({query,release(){}})} as any;
 const f=fixture(),base=f.input;
 const c={...base.consent,model_sowing_approval_ref:'independent-sow-approval'};
 const fullScope={...scope,program_fact_id:program},actor_id='actor',approval_ref=c.approval_ref,work_limits=[{candidate_id:'SOWING_REFERENCE' as const,kind:'SOWING' as const,quantity_unit:'SEEDS' as const,max_quantity:f.quantity,max_cost:20000,currency:'CNY' as const}];
 const trialUntil=combined?end+3600000:end,policy=combined?{generic_capability_set_approval_ref:'independent-capability-set',generic_capability_kinds:['SOWING','IRRIGATION'] as const,generic_model_approval_ref:'independent-water',generic_model_allowed_kinds:['IRRIGATION'] as const,generic_model_max_cost:1,generic_model_currency:'EUR' as const}:{};
 const consent={scope:fullScope,actor_id,owner_ref:'owner',approval_ref,created_at_ms:now-1000,valid_until_ms:trialUntil,interval_ms:5000,max_model_operations:combined?2:0,max_model_water_m3:combined?.5:0,generic_sowing_approval_ref:c.model_sowing_approval_ref,work_limits,...policy,...flags};
 let current=true;
 try{
  await db.exec("CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text);CREATE TABLE public.device_binding_index_v1(tenant_id text,device_id text,field_id text,bound_ts_ms bigint);");
  await query('INSERT INTO public.field_index_v1 VALUES($1,$2,$3,$4)',[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id]);
  await query('INSERT INTO public.device_binding_index_v1 VALUES($1,$2,$3,$4)',[scope.tenant_id,device,scope.field_id,now-1000]);
  const addRaw=async(r:ReturnType<typeof raw>)=>query('INSERT INTO public.facts VALUES($1,$2::timestamptz,$3,$4::jsonb)',[r.fact_id,r.record_json.occurred_at,r.source,JSON.stringify(r.record_json)]);
  for(const r of f.rows)await addRaw(r);
  const emitConsent=async(event:'CONSENT'|'TERMINAL')=>{const body={consent,event,reason:event==='TERMINAL'?'AUTHORITY_REVOKED':null};return query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',['fop_product_trial_'+digest([fullScope,approval_ref,event]),'fop/autonomous/product-consent/test-only/v1',JSON.stringify({type:'fop_autonomous_product_consent_test_only_v1',payload:{...fullScope,approval_ref,event,body,body_sha256:digest(body)}})]);};
  await emitConsent('CONSENT');
  const epoch=createProductHostEpochV1({pool,scope:fullScope,actor_id,approval_ref,valid_until_ms:trialUntil,lease_duration_ms:60000,clock:f.ports.clock,...iso});assert(await epoch.claim());
  const journal=createIsolatedAutonomousProductJournalV1({pool,scope:fullScope,actor_id,approval_ref,valid_until_ms:trialUntil,max_model_water_m3:consent.max_model_water_m3,max_model_operations:consent.max_model_operations,work_limits,generic_sowing_approval_ref:c.model_sowing_approval_ref,...policy,interval_ms:5000,scenario_not_before_ms:now-1000,require_product_consent_journal:true,host_epoch:epoch,grantCurrent:()=>current,clock:f.ports.clock,...iso});
  const preview={status:'CURRENT_REFERENCE_PREVIEW',persisted:false,test_only:true,production_eligible:false,action_authority:false,input_sha256:'b'.repeat(64),decision_time:new Date(now).toISOString(),candidates:[{candidate_id:'SOWING_REFERENCE',measure:base.plan.lines[0].measure,action_authority:false}],sowing_window_reference:{status:'REFERENCE_CANDIDATE',sowing_readiness:'CONDITIONAL_WINDOW_AVAILABLE',test_only:true,production_eligible:false,action_authority:false,program_fact_id:program,season_id:scope.season_id,scope,candidate_windows:[{start:new Date(now).toISOString(),end:new Date(end).toISOString(),condition_fact_id:'independent-sowing-window',status:'CONDITIONAL_REFERENCE_WINDOW'}]}};
  const resources=await f.ports.readResources({scope,program_fact_id:program,candidate_ids:['SOWING_REFERENCE']});
  const plan=projectManagerAutonomousSeasonPlanV1({scope,program_fact_id:program,crop_code:'CORN',planned_area_ha:1,season_start:'2027-04-01',season_end:'2027-10-31',preview,resources,now_ms:now});assert.equal(plan.lines[0].status,'CONDITIONAL_SCHEDULE_REFERENCE');
  const input={...base,plan,consent:c},line=plan.lines[0],ports={...f.ports,db:{query}};
  await journal.checkpoint.persist(0,{scope,program_fact_id:program,approval_ref,source_event_ref:input.source_event_ref,state:'WAIT',reason:'CURRENT_REFERENCE_RECHECK',checked_at_ms:now,next_check_at_ms:now+5000,revision:1,candidate_ids:[],plan_review:{...plan,lines:[{...line,reason:'INDEPENDENT_FUTURE_SOWING_FORECAST_REFERENCE_ONLY_NOT_EXECUTION',future_sowing_forecast_only:{native_resource_source_ref:'native-seed',native_resource_snapshot_sha256:'f'.repeat(64)}}]},...flags});
  const seal=(prefix:string,body:object)=>{const content_sha256=digest(body);return {...body,content_sha256,fact_id:prefix+content_sha256};};
  const seedLotFact={type:'independent_modeled_seed_lot_test_only',payload:{scope,program_fact_id:program,lot_ref:'lot-verified-model',...flags}},seedQualityFact={type:'independent_modeled_seed_quality_test_only',payload:{scope,program_fact_id:program,lot_ref:'lot-verified-model',quality_ref:'quality-current-model',...flags}};
  for(const [fact_id,record] of [['lot-verified-model',seedLotFact],['quality-current-model',seedQualityFact]] as const)await query('INSERT INTO public.facts VALUES($1,$2::timestamptz,$3,$4::jsonb)',[fact_id,new Date(now).toISOString(),'test-only/independent-seed-source/v1',JSON.stringify(record)]);
  const sourceBody={scope,program_fact_id:program,approval_ref,model_sowing_approval_ref:c.model_sowing_approval_ref,candidate_id:'SOWING_REFERENCE',source_event_ref:input.source_event_ref,science_sha256:plan.source_science_sha256,plan_semantic_sha256:plan.semantic_sha256,science_window_ref:line.science_window_ref,proposed_window:line.proposed_window,measure_sha256:digest(line.measure),quantity:f.quantity,quantity_unit:'SEEDS',resource_ref:'stock',resource_source_ref:plan.resource_source_ref,seed_lot_ref:'lot-verified-model',seed_lot_sha256:digest(seedLotFact),seed_quality_ref:'quality-current-model',seed_quality_sha256:digest(seedQualityFact),science_result_sha256:'d'.repeat(64),science_source_ref:'independent-local-method',science_source_version:'v1',other_prerequisites:'NO_UNRESOLVED_REQUIRED_PRE_SOWING_CONDITIONS_IN_MODEL_SCOPE',observed_at_ms:now,valid_until_ms:end,minimum_execution_budget_ms:1000,minimum_device_run_ms:100,semantics:'INDEPENDENT_MODELED_SOWING_SOURCE_NOT_ACTUAL_AGRONOMIC_QUALIFICATION',real_method_qualification:false,...flags};
  const sourceProof=seal('model-sowing-source-',sourceBody) as any;
  const retain=async(v:any,kind:'source'|'run')=>query('INSERT INTO public.facts VALUES($1,$2::timestamptz,$3,$4::jsonb)',[v.fact_id,new Date(kind==='source'?v.observed_at_ms:v.completed_at_ms).toISOString(),'test-only/independent-modeled-sowing-'+kind+'/v1',JSON.stringify({type:'modeled_sowing_'+kind+'_proof_v1',payload:v})]);
  assert.equal((await prepareManagerSimulatedMeasureV1(input,ports)).status,'HOLD');
  let proof:any=sourceProof;
  const admitted:SimulatedMeasurePortsV1={...ports,readCurrentModeledSowingProof:async()=>proof,grantCurrent:async()=>current};
  assert.equal((await prepareManagerSimulatedMeasureV1(input,admitted)).status,'HOLD');await retain(sourceProof,'source');
  for(const invalid of [{...sourceBody,scope:{...scope,field_id:'foreign'}},{...sourceBody,other_prerequisites:'UNKNOWN'},{...sourceBody,quantity:f.quantity+1},{...sourceBody,minimum_execution_budget_ms:3600000}]){
   proof=seal('model-sowing-source-',invalid);await retain(proof,'source');assert.equal((await prepareManagerSimulatedMeasureV1(input,admitted)).status,'HOLD');
  }
  proof=sourceProof;
  const prerequisite={...line,candidate_id:'N_BASE_REFERENCE',measure:{kind:'BASE_FERTILIZATION',area_ha:1,condition:'UNKNOWN',product_label:null,product_rate_kg_per_ha:null},required_quantity:null,quantity_unit:'KG_PRODUCT',status:'AWAIT_QUANTITY'};
  assert.equal((await prepareManagerSimulatedMeasureV1({...input,plan:{...plan,lines:[line,prerequisite as any]}},admitted)).status,'HOLD');
  const selected=await prepareManagerSimulatedMeasureV1(input,admitted);if(selected.status!=='PREPARED')throw Error(selected.reason);
  assert.equal(selected.prepared.scientific_timing_established,false);assert.equal(selected.prepared.model_sowing_proof?.seed_lot_ref,sourceBody.seed_lot_ref);
  const work=selected.prepared;
  assert.equal((await journal.claimWork(work,()=>current)).status,'UNKNOWN','FORECAST_ONLY_CANNOT_CLAIM_EVEN_WITH_PREPARED_CURRENT_PROOF');
  assert.equal((await journal.readWorkReceiptState({scope:fullScope,actor_id}))?.work_receipts?.length,0);
  await journal.checkpoint.persist(1,{scope,program_fact_id:program,approval_ref,source_event_ref:input.source_event_ref,state:'WAIT',reason:'CURRENT_REFERENCE_RECHECK',checked_at_ms:now,next_check_at_ms:now+5000,revision:2,candidate_ids:[],plan_review:plan,...flags});
  assert.equal((await journal.claimWork(work,()=>false)).status,'UNKNOWN');
  assert.equal((await journal.claimWork(work,()=>current)).status,'CLAIMED');assert.equal((await journal.claimWork(work,()=>current)).status,'UNKNOWN');
  const tick=performance.now();await new Promise(resolve=>setTimeout(resolve,125));const completed=now+Math.floor(performance.now()-tick);f.setNow(completed);
  await addRaw(raw('receipt_token','sha256',work.input_sha256,completed));await addRaw(raw('receipt_quantity','seed',f.quantity,completed));
  assert.equal((await verifyManagerSimulatedMeasureReceiptV1(work,c,admitted)).status,'HOLD');
  const runBody={scope,program_fact_id:program,approval_ref,model_sowing_approval_ref:c.model_sowing_approval_ref,prepared_input_sha256:work.input_sha256,source_proof_sha256:sourceProof.content_sha256,seed_lot_ref:sourceProof.seed_lot_ref,device_id:device,device_bound_at_ms:now-1000,started_at_ms:now,completed_at_ms:completed,observed_quantity:f.quantity,quantity_unit:'SEEDS',semantics:'INDEPENDENT_MODELED_SEEDER_RUN_NOT_ACTUAL',...flags};
  let run:any=seal('model-sowing-run-',runBody);admitted.readCurrentModeledSowingRun=async()=>run;
  assert.equal((await verifyManagerSimulatedMeasureReceiptV1(work,c,admitted)).status,'HOLD');
  for(const bad of [{...runBody,seed_lot_ref:'different-lot'},{...runBody,started_at_ms:completed-1},{...runBody,observed_quantity:f.quantity-1}]){
   run=seal('model-sowing-run-',bad);await retain(run,'run');assert.equal((await verifyManagerSimulatedMeasureReceiptV1(work,c,admitted)).status,'HOLD');await query('DELETE FROM public.facts WHERE fact_id=$1',[run.fact_id]);
  }
  run=seal('model-sowing-run-',runBody);await retain(run,'run');
  const duplicate=seal('model-sowing-run-',{...runBody,observed_quantity:f.quantity-1}) as any;await retain(duplicate,'run');assert.equal((await verifyManagerSimulatedMeasureReceiptV1(work,c,admitted)).status,'HOLD');await query('DELETE FROM public.facts WHERE fact_id=$1',[duplicate.fact_id]);
  const v=await verifyManagerSimulatedMeasureReceiptV1(work,c,admitted);if(v.status!=='SIMULATED_OBSERVED')throw Error(v.reason);assert(v.receipt.model_sowing_run);assert.equal(v.receipt.actual_consumption,false);assert.equal(v.receipt.actual_cost,null);
  await assert.rejects(journal.finishWork(v.receipt,()=>false),/PRODUCT_GENERIC_SOWING_RUN_OR_SOURCE_CHANGED/);
  await journal.finishWork(v.receipt,()=>current);const result=await journal.readPort.read({scope:fullScope,actor_id});assert.equal(result?.work_receipts?.length,1);assert.equal(result?.work_receipts?.[0].model_sowing_run?.seed_lot_ref,sourceBody.seed_lot_ref);assert.equal(result?.work_pending,false);
  assert.equal((await journal.claimWork(work,()=>current)).status,'RECORDED');
  let finalRevision=2;
  if(combined){
   const {runAutonomousVirtualIrrigationV1,selectBoundedVirtualIrrigationV1}=await import('./manager_autonomous_virtual_irrigation_v1.js');
   const {validGenericCapabilitySetPolicyV1}=await import('../domain/program/manager_autonomous_native_checkpoint_store_v1.js');assert(validGenericCapabilitySetPolicyV1(consent));assert(!validGenericCapabilitySetPolicyV1({...consent,generic_capability_kinds:['SOWING','SOWING']}));assert(!validGenericCapabilitySetPolicyV1({...consent,generic_capability_set_approval_ref:c.model_sowing_approval_ref}));
   // Independent device source fixture records actual absolute stock and
   // placement raw/normalized facts, not a claim interpreted as effect.
   const {sha256}=await import('../domain/field/soil_csv_p2_v1.js');const retainFact=async(id:string,t:number,source:string,record:any)=>query('INSERT INTO public.facts VALUES($1,$2::timestamptz,$3,$4::jsonb)',[id,new Date(t).toISOString(),source,JSON.stringify(record)]);
   const sourceRaw=async(dev:string,m:string,unit:string,value:unknown,t:number)=>{const telemetry_id=sha256([scope.tenant_id,dev,m,t].join('|')),id='raw_'+telemetry_id;await retainFact(id,t,'device_simulator_v1',{type:'raw_telemetry_v1',schema_version:1,occurred_at:new Date(t).toISOString(),entity:{tenant_id:scope.tenant_id,device_id:dev},payload:{telemetry_id,metric:m,unit,value,ts_ms:t,source:'device_simulator_v1',source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG'}});return id;};
   const observe=async(dev:string,m:string,unit:string,value:number,t:number,rawId:string)=>{const id='obs_'+sha256([scope.tenant_id,scope.field_id,dev,m,t,rawId].join('|'));await retainFact(id,t,'simulator',{type:'device_observation_v1',entity:{tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id,device_id:dev},payload:{source_fact_id:rawId,metric:m,unit,value,observed_at_ts_ms:t,source_lane:'SIMULATED_DEV_ONLY',dev_source:'DEVICE_SIMULATOR_V1',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG'}});return id;};
   const observed=completed+1000,stockBefore=150000,stockAfter=stockBefore-f.quantity;
   const stock_before_ref=await sourceRaw(device,'stock_quantity','seed',stockBefore,now),stock_after_ref=await sourceRaw(device,'stock_quantity','seed',stockAfter,observed),placement_token_ref=await sourceRaw(device,'placement_receipt_token','sha256',digest(v.receipt),observed),placed_count_ref=await sourceRaw(device,'modeled_placed_seed_count','seed',f.quantity,observed),placement_event_ref=await observe(device,'modeled_placed_seed_count','seed',f.quantity,observed,placed_count_ref);
   const effectBody={scope:fullScope,actor_id,consent_ref:approval_ref,model_sowing_approval_ref:c.model_sowing_approval_ref,receipt_id:v.receipt.receipt_id,receipt_sha256:digest(v.receipt),device_id:device,device_bound_at_ms:now-1000,stock_before:stockBefore,stock_after:stockAfter,stock_before_ref,stock_after_ref,placement_token_ref,placed_count_ref,placement_event_ref,observed_at_ms:observed,retained_at_ms:observed+10,semantics:'INDEPENDENT_MODELED_SEED_STOCK_AND_PLACEMENT_NOT_ACTUAL',...flags};
   // Advance only the isolated logical clock with ORIGINAL host epoch renew
   // at each real protocol horizon, never extending the owner/consent expiry.
   for(let t=completed+30000;t<end;t+=30000){f.setNow(t);assert(await epoch.renew());}const waterNow=end+1000;f.setNow(waterNow);assert(await epoch.renew());
   const soil='soil-probe';await query('INSERT INTO public.device_binding_index_v1 VALUES($1,$2,$3,$4)',[scope.tenant_id,soil,scope.field_id,now-1000]);const soilTime=end-300000,soilRaw=await sourceRaw(soil,'soil_moisture','%VWC',20,soilTime),soilObs=await observe(soil,'soil_moisture','%VWC',20,soilTime,soilRaw);
   const waterPreview={...preview,decision_time:new Date(waterNow).toISOString(),input_sha256:'c'.repeat(64),sowing_window_reference:null,candidates:[{candidate_id:'IRRIGATION_REVIEW',measure:{kind:'IRRIGATION',area_ha:1,gross_depth_mm:null,condition:'INDEPENDENT_TEST_ONLY_WATER_REFERENCE'},action_authority:false}]};
   const waterResources={scope,program_fact_id:program,source_ref:'current-water-resource',observed_at_ms:waterNow,valid_until_ms:waterNow+600000,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows:[{candidate_id:'IRRIGATION_REVIEW',resource_ref:'water-stock',available_quantity:1,quantity_unit:'M3_GROSS',duration_ms:10000,windows:[{start_ms:waterNow,end_ms:waterNow+600000}]}]} as any;
   const waterPlan=projectManagerAutonomousSeasonPlanV1({scope,program_fact_id:program,crop_code:'CORN',planned_area_ha:1,season_start:'2027-04-01',season_end:'2027-10-31',preview:waterPreview,resources:waterResources,now_ms:waterNow});
   const waterCp={scope,approval_ref,program_fact_id:program,revision:++finalRevision,source_event_ref:soilObs,state:'REVIEW_REQUIRED' as const,reason:'IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED',candidate_ids:['IRRIGATION_REVIEW'],checked_at_ms:waterNow,next_check_at_ms:waterNow+5000,plan_review:waterPlan,...flags};await journal.checkpoint.persist(finalRevision-1,waterCp);
   const cycle={logical_time:new Date(end).toISOString(),source_event_ref:soilObs,source_ref:'independent-native-pair',state_record_ref:'state-i1',state_record_hash:'sha256:'+'a'.repeat(64),forecast_record_ref:'forecast-i1',forecast_record_hash:'b'.repeat(64),previous_effect_receipt_id:null};
   const irrigation={bound:{program_fact_id:program,candidate_id:'IRRIGATION_REVIEW',action_authority:false as const,test_only:true as const,gross_upper_bound_mm:10,plan_daily_limit_mm:8,facility_ref:'water-facility',source_event_ref:soilObs,source_science_sha256:waterPlan.source_science_sha256!,resource_source_ref:waterPlan.resource_source_ref!,generic_model_approval_ref:'independent-water',cycle_proof:cycle,single_facility_refill_bound:{semantics:'SINGLE_FACILITY_MODEL_GROSS_REFILL_UPPER_BOUND_NOT_PRESCRIPTION' as const,scope:{...scope,zone_id:'zone'},program_fact_id:program,support_ref:'independent-efficiency',support_sha256:'d'.repeat(64),approval_ref:'efficiency-owner',facility_ref:'water-facility',device_binding_ref:'water-binding',device_binding_sha256:'e'.repeat(64),efficiency:.8,window_start:new Date(waterNow+86400000).toISOString(),review_before:new Date(waterNow+172800000).toISOString(),valid_until:new Date(waterNow+600000).toISOString(),net_upper_bound_mm:8,gross_upper_bound_mm:10,gross_upper_bound_m3:100,area_ha:1,...flags}},grant:{scope,approval_ref,grant_ref:'water-work',valid_until_ms:waterNow+600000,evidence_class:'TEST_ONLY' as const,source_lane:'SIMULATED_DEV_ONLY' as const,physical_execution:false as const,production_hold:true as const,allowed_gross_depth_mm:.05,area_m2:10000,flow_lpm:1000,efficiency:.8,available_water_m3:1,water_price_currency:'EUR' as const,water_price_per_m3:2,resource_ref:'water-stock',price_ref:'price',binding_ref:'water-binding',device_id:'pump',valve_id:'valve'}};
   const waterPorts={clock:f.ports.clock,grantCurrent:async()=>current,claim:async(...args:Parameters<typeof journal.claim>)=>{const x=await journal.claim(...args);if(x.status==='CLAIMED'){const state=await journal.readWaterReceiptState({scope:fullScope,actor_id});assert.equal(state?.water_claim_pending,true);assert.equal(state?.receipt,null);assert.deepEqual(state?.water_effect_pending_receipt_ids,[]);}return x;},finish:journal.finish};const selected=selectBoundedVirtualIrrigationV1(waterCp,irrigation,[],.5,waterNow,{approval_ref:'independent-water',max_cost:1,currency:'EUR'});assert(selected);
   assert.equal((await runAutonomousVirtualIrrigationV1(waterCp,selected.bound,selected.grant,waterPorts)).status,'HOLD');
   const sealEffect=(body:any)=>{const content_sha256=digest(body),fact_id='model-sowing-effect-'+content_sha256;return {fact_id,record:{...body,content_sha256},ref:{sowing_receipt_id:v.receipt.receipt_id,sowing_effect_ref:fact_id,sowing_effect_sha256:content_sha256,sowing_effect_retained_at_ms:body.retained_at_ms}};};
   const good=sealEffect(effectBody);assert.equal((await runAutonomousVirtualIrrigationV1(waterCp,{...selected.bound,generic_sowing_effect_proof:good.ref},selected.grant,waterPorts)).status,'HOLD');
   const bad=sealEffect({...effectBody,scope:{...fullScope,field_id:'foreign'}});await retainFact(bad.fact_id,bad.record.retained_at_ms,'test-only/independent-modeled-sowing-effect/v1',{type:'modeled_sowing_effect_proof_v1',payload:bad.record});assert.equal((await runAutonomousVirtualIrrigationV1(waterCp,{...selected.bound,generic_sowing_effect_proof:bad.ref},selected.grant,waterPorts)).status,'HOLD');await query('DELETE FROM public.facts WHERE fact_id=$1',[bad.fact_id]);
   await retainFact(good.fact_id,good.record.retained_at_ms,'test-only/independent-modeled-sowing-effect/v1',{type:'modeled_sowing_effect_proof_v1',payload:good.record});
   // Lost current field binding is not an independently settled effect.
   await query('UPDATE public.device_binding_index_v1 SET field_id=$1 WHERE device_id=$2',['other',device]);assert.equal((await runAutonomousVirtualIrrigationV1(waterCp,{...selected.bound,generic_sowing_effect_proof:good.ref},selected.grant,waterPorts)).status,'HOLD');await query('UPDATE public.device_binding_index_v1 SET field_id=$1 WHERE device_id=$2',[scope.field_id,device]);
   const a=await runAutonomousVirtualIrrigationV1(waterCp,{...selected.bound,generic_sowing_effect_proof:good.ref},selected.grant,waterPorts);if(a.status!=='SIMULATED')throw Error(JSON.stringify(a));assert.equal(a.receipt.cost.modeled_water_m3,.5);assert.equal(a.receipt.cost.modeled_total,1);assert.equal(a.receipt.cost.actual_cost,null);
   const known=await journal.readWaterReceiptState({scope:fullScope,actor_id});assert.equal(known?.water_claim_pending,false);assert.equal(known?.receipt?.receipt_id,a.receipt.receipt_id);assert.deepEqual(known?.water_effect_pending_receipt_ids,[a.receipt.receipt_id]);assert.equal(known?.work_pending,false);assert.equal(known?.harvest_pending,false);assert.equal(await journal.readWaterReceiptState({scope:{...fullScope,field_id:'foreign'},actor_id}),null);assert.equal((await journal.readCurrentActiveModelState({scope:fullScope,actor_id}))?.receipt?.receipt_id,a.receipt.receipt_id);assert.equal(await journal.readCurrentActiveModelState({scope:fullScope,actor_id:'foreign'}),null);
   assert.equal((await runAutonomousVirtualIrrigationV1(waterCp,{...selected.bound,generic_sowing_effect_proof:good.ref},selected.grant,waterPorts)).status,'REPLAY');const samePlan=await journal.readPort.read({scope:fullScope,actor_id});assert.equal(samePlan?.work_receipts?.length,1);assert.equal(samePlan?.receipts?.length,1);assert.equal(samePlan?.receipts?.[0].generic_sowing_effect_proof?.sowing_receipt_id,v.receipt.receipt_id);
  }
  await emitConsent('TERMINAL');assert.equal(await journal.readPort.read({scope:{...fullScope,field_id:'foreign'},actor_id}),null);assert.equal(await journal.readCurrentActiveModelState({scope:fullScope,actor_id}),null);assert.equal(await journal.readWaterReceiptState({scope:fullScope,actor_id}),null);
  await assert.rejects(journal.checkpoint.persist(finalRevision,{scope,program_fact_id:program,approval_ref,source_event_ref:'late',state:'WAIT',reason:'CURRENT_REFERENCE_RECHECK',checked_at_ms:f.ports.clock(),next_check_at_ms:f.ports.clock()+5000,revision:finalRevision+1,candidate_ids:[],...flags}),/PRODUCT_DURABLE_CONSENT_NOT_CURRENT/);
  const retained=(await query("SELECT record_json#>>'{payload,kind}' kind,count(*)::int n FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' GROUP BY kind")).rows;assert.equal(retained.find((r:any)=>r.kind==='WORK_CLAIM').n,1);assert.equal(retained.find((r:any)=>r.kind==='WORK_RECEIPT').n,1);
 }finally{await db.close();}
});

test('forecast-only original seed arrangement can never be prepared even if wall window and stock are otherwise current',async()=>{
 const f=fixture(),l=f.input.plan.lines[0],preview={...l,reason:'INDEPENDENT_FUTURE_SOWING_FORECAST_REFERENCE_ONLY_NOT_EXECUTION',future_sowing_forecast_only:{native_resource_source_ref:'native-seed',native_resource_snapshot_sha256:'f'.repeat(64)}};
 const r=await prepareManagerSimulatedMeasureV1({...f.input,plan:{...f.input.plan,lines:[preview]}},f.ports);
 assert.equal(r.status,'HOLD');assert.equal(r.reason,'SCIENTIFIC_TIMING_NOT_CURRENT');
 const plain={...preview,future_sowing_forecast_only:undefined};
 assert.equal((await prepareManagerSimulatedMeasureV1({...f.input,plan:{...f.input.plan,lines:[plain]}},f.ports)).status,'HOLD');
});

test('coupled preclaim diagnostic gives original prepare HOLD without making a claim or leaking identities',async()=>{
 const f=fixture(),line=f.input.plan.lines[0],forecast={...line,reason:'INDEPENDENT_FUTURE_SOWING_FORECAST_REFERENCE_ONLY_NOT_EXECUTION',future_sowing_forecast_only:{native_resource_source_ref:'native-seed',native_resource_snapshot_sha256:'f'.repeat(64)}};
 const held=await prepareManagerSimulatedMeasureV1({...f.input,plan:{...f.input.plan,lines:[forecast]}},f.ports);assert.equal(held.status,'HOLD');
 if(held.status!=='HOLD')assert.fail('original prepare must hold');
 const observed={phase:'SELECTION',reason:held.reason,checkpoint_revision:74,checked_at_ms:now,elapsed_ms:12,remaining_ms:null,minimum_execution_budget_ms:null,program_fact_id:'private-plan',source_event_ref:'private-source'};
 assert.deepEqual(projectCoupledWorkPreclaimDiagnosticV1(observed),{phase:'SELECTION',reason:'SCIENTIFIC_TIMING_NOT_CURRENT',checkpoint_revision:74,checked_at_ms:now,elapsed_ms:12,remaining_ms:null,minimum_execution_budget_ms:null,claim_state:'NOT_ATTEMPTED',test_only:true,action_authority:false});
});

test('coupled preclaim diagnostic preserves measured selection and budget rejection, not unmeasured values',()=>{
 const base={checkpoint_revision:74,checked_at_ms:now,elapsed_ms:49027,remaining_ms:712169,minimum_execution_budget_ms:677769};
 const selected=projectCoupledWorkPreclaimDiagnosticV1({...base,phase:'SELECTION',reason:'EXACT_PREPARED_CURRENT'});assert.equal(selected?.remaining_ms,712169);
 assert.equal(selected?.elapsed_ms,49027);assert.equal(selected?.claim_state,'NOT_ATTEMPTED');
 const budget=projectCoupledWorkPreclaimDiagnosticV1({...base,phase:'BUDGET',reason:'MODELED_JOINT_SOWING_PRECLAIM_BUDGET_NOT_CURRENT'});assert.equal(budget?.claim_state,'NOT_ATTEMPTED');
 const invalid=projectCoupledWorkPreclaimDiagnosticV1({...base,phase:'BEFORE_CLAIM_SOURCE',reason:'SIMULATED_WORK_SOURCE_CHANGED',elapsed_ms:NaN,remaining_ms:-1});assert.equal(invalid?.elapsed_ms,null);assert.equal(invalid?.remaining_ms,null);
});

test('coupled preclaim diagnostic native UNKNOWN is not no-new-claim; fixed phase/reason whitelist',()=>{
 const base={checkpoint_revision:74,checked_at_ms:now,elapsed_ms:42,remaining_ms:2,minimum_execution_budget_ms:100};
 assert.equal(projectCoupledWorkPreclaimDiagnosticV1({...base,phase:'NATIVE_CLAIM',reason:'NATIVE_CLAIM_UNKNOWN'})?.claim_state,'UNKNOWN');
 assert.equal(projectCoupledWorkPreclaimDiagnosticV1({...base,phase:'NATIVE_CLAIM',reason:'MODELED_JOINT_SOWING_PRECLAIM_BUDGET_NOT_CURRENT'})?.claim_state,'NO_NEW_CLAIM');
 assert.equal(projectCoupledWorkPreclaimDiagnosticV1({...base,phase:'NATIVE_CLAIM',reason:'raw-secret-token'}),null);
 assert.equal(projectCoupledWorkPreclaimDiagnosticV1({...base,phase:'SELECTION',reason:'NATIVE_CLAIM_UNKNOWN'}),null);
 assert.equal(projectCoupledWorkPreclaimDiagnosticV1({...base,phase:'__proto__',reason:'NATIVE_CLAIM_UNKNOWN'}),null);
});
