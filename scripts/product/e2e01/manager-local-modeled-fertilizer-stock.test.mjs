// Focused disposable SQL evidence: verify actual retained raw receipt bytes
// through the original measure verifier, then project absolute same stock
// from durable receipts. No normal customer, source qualification or action.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {prepareManagerSimulatedMeasureV1,verifyManagerSimulatedMeasureReceiptV1} from '../../../apps/server/src/services/manager_simulated_measure_receipt_v1.ts';
import {projectManagerLocalModelStockStateV1,readManagerLocalSimulatedRawV1,projectManagerLocalSimulatedReservoirStateV1} from './manager-local-simulated-devices.mjs';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE,hash=s=>createHash('sha256').update(s).digest('hex');
test('D30 one fertilizer stock: original paired raw receipt verifier, historical base after later top, absolute receipt-accounted balance and no duplicate/unknown debit',{skip:!pg},async()=>{
 const {PGlite}=await import(pathToFileURL(pg).href),db=new PGlite();
 try{
 const now=Date.now()-20000,scope={tenant_id:'tenant',project_id:'project',group_id:'group',field_id:'field',season_id:'season',program_id:'program'},program_fact_id='program-fact',source='device_simulator_v1';
 await db.exec('CREATE TABLE facts(fact_id text PRIMARY KEY,occurred_at timestamptz,source text,record_json jsonb);CREATE TABLE device_binding_index_v1(tenant_id text,device_id text,field_id text,bound_ts_ms bigint);');
 const stockBase={role:'N_STOCK',candidate_id:'N_BASE_REFERENCE',kind:'BASE_FERTILIZATION',device_id:'fertilizer',resource_ref:'fertilizer-stock',quantity_unit:'KG_PRODUCT',unit:'kg',spec:{initial_stock:420,currency:'EUR',unit_price:.23}},stockSeed={role:'SEED_STOCK',candidate_id:'SOWING_REFERENCE',kind:'SOWING',device_id:'seed-drill',resource_ref:'seed-stock',quantity_unit:'SEEDS',unit:'seed',spec:{initial_stock:2500000,currency:'EUR',unit_price:.01}},stockTop={...stockBase,candidate_id:'TEST_ONLY_N_TOP_WORK',kind:'TOP_DRESSING_SIMULATION',stock_candidate_id:stockBase.candidate_id};
 const stocks=[stockSeed,stockBase],workStocks=[...stocks,stockTop],application={approval_ref:'TEST_ONLY-throughput',throughput_kg_h:10000,duration_ms:240000};
 const exact={approval_ref:'manager-consent',n_top_work_approval_ref:'TEST_ONLY-top-work',valid_until_ms:now+600000,work_limits:workStocks.map(x=>({candidate_id:x.candidate_id,kind:x.kind,quantity_unit:x.quantity_unit,currency:'EUR',max_quantity:2500000,max_cost:100000, ...(x===stockTop?{engineering_source_ref:'TEST_ONLY-model-qualification'}:{})}))};
 for(const x of stocks)await db.query('INSERT INTO device_binding_index_v1 VALUES($1,$2,$3,$4)',[scope.tenant_id,x.device_id,scope.field_id,now-1000]);
 const put=async(x,metric,unit,value,t)=>{
  const telemetry_id=hash([scope.tenant_id,x.device_id,metric,t].join('|')),fact_id='raw_'+telemetry_id,occurred_at=new Date(t).toISOString(),record={type:'raw_telemetry_v1',schema_version:1,occurred_at,entity:{tenant_id:scope.tenant_id,device_id:x.device_id},payload:{telemetry_id,metric,unit,value,ts_ms:t,source,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'}};
  await db.query('INSERT INTO facts VALUES($1,$2,$3,$4::jsonb)',[fact_id,occurred_at,source,JSON.stringify(record)]);return fact_id;
 };
 let t=now;
 async function receipt(x,quantity,available){
  const lim=exact.work_limits.find(y=>y.candidate_id===x.candidate_id),dur=x===stockTop?application.duration_ms:30000,window={start_ms:t,end_ms:t+dur};
  await put(x,'ready','bool',1,t);await put(x,'unit_price','EUR/'+x.unit,x.spec.unit_price,t);
  const b={scope,program_fact_id,candidate_id:x.candidate_id,kind:x.kind,resource_ref:x.resource_ref,device_id:x.device_id,source,max_age_ms:360000,capability_metric:'ready',price_metric:'unit_price',currency:'EUR',receipt_token_metric:'receipt_token',receipt_quantity_metric:'receipt_quantity'};
  const consent={scope,program_fact_id,candidate_id:x.candidate_id,kind:x.kind,approval_ref:exact.approval_ref,grant_ref:'bounded-'+x.candidate_id,max_quantity:lim.max_quantity,quantity_unit:x.quantity_unit,valid_until_ms:exact.valid_until_ms,...(lim.engineering_source_ref?{engineering_source_ref:lim.engineering_source_ref}:{}),test_only:true,production_hold:true,physical_execution:false,action_authority:false};
  const q=x===stockTop?{scope,program_fact_id,candidate_id:x.candidate_id,kind:x.kind,quantity,quantity_unit:x.quantity_unit,source_ref:lim.engineering_source_ref,source_version:'v1',review_ref:'test:ntop-review:'+hash('review'),evidence_sha256:hash('proof'),approved_at_ms:t,valid_until_ms:window.end_ms,window,qualification:'ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC',model_qualification:'MODEL_N_TOP_WINDOW',real_method_qualification:false,source_event_ref:'independent-stage',review_sha256:hash('review'),modeled_day:'2026-12-12',calendar_sha256:hash('calendar'),phenotype_proof_sha256:hash('phenotype'),source_pdf_sha256:hash('pdf'),model_work_approval_ref:exact.n_top_work_approval_ref,test_only:true,production_hold:true,physical_execution:false,action_authority:false}:null;
  const eq=q?{...q,contract_sha256:digest(q)}:undefined;
  const line={candidate_id:x.candidate_id,phase:'TEST_ONLY',measure:{kind:x.kind,area_ha:x===stockTop?null:1,condition:x===stockTop?'ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC':'TEST_ONLY'},...(eq?{engineering_qualification:eq}:{}),required_quantity:quantity,quantity_unit:x.quantity_unit,resource_ref:x.resource_ref,resource_available_quantity:available,shortfall_quantity:0,status:'CONDITIONAL_SCHEDULE_REFERENCE',reason:'TEST_ONLY',proposed_window:window,science_window_ref:eq?.contract_sha256??'science-window',action_authority:false};
  const plan={scope,program_fact_id,status:'REFERENCE_ARRANGEMENT',revision:1,semantic_sha256:hash('plan'),source_science_sha256:hash('science'),resource_source_ref:'resource-source',lines:[line],changes:[],resource_status:'SIMULATED_RESOURCE_REFERENCE_CURRENT',optimization_status:'NO_COMPARABLE_SCIENTIFIC_YIELD_COST_OUTCOMES',test_only:true,production_hold:true,physical_execution:false,action_authority:false};
  const resource={scope,program_fact_id,source_ref:plan.resource_source_ref,observed_at_ms:t,valid_until_ms:window.end_ms,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows:[{candidate_id:x.candidate_id,resource_ref:x.resource_ref,available_quantity:available,quantity_unit:x.quantity_unit,duration_ms:dur,windows:[window],...(eq?{simulated_throughput_kg_h:application.throughput_kg_h}:{})}]};
  const ports={db,bindings:[b],clock:()=>t,grantCurrent:async()=>true,readResources:async()=>resource,readEngineeringQualifications:async()=>eq?[eq]:[]};
  const p=await prepareManagerSimulatedMeasureV1({plan,candidate_id:x.candidate_id,source_event_ref:'checkpoint-'+x.candidate_id,consent},ports);assert.equal(p.status,'PREPARED',p.reason);
  t+=100;await put(x,'receipt_token','sha256',p.prepared.input_sha256,t);await put(x,'receipt_quantity',x.unit,quantity,t);
  const r=await verifyManagerSimulatedMeasureReceiptV1(p.prepared,consent,ports);assert.equal(r.status,'SIMULATED_OBSERVED',r.reason);t+=1000;return r.receipt;
 }
 const base=await receipt(stockBase,407.5,420),seed=await receipt(stockSeed,87500,2500000),top=await receipt(stockTop,100,1012.5);
 // Latest raw fertilizer quantity is the distinct top receipt; exact older
 // base receipt remains independently read by immutable actual wall timestamp.
 assert.equal((await readManagerLocalSimulatedRawV1(db,scope,stockBase.device_id,'receipt_quantity')).value,100);
 assert.equal((await readManagerLocalSimulatedRawV1(db,scope,stockBase.device_id,'receipt_quantity',true,base.simulated_observed_at_ms)).value,407.5);
 assert.equal((await readManagerLocalSimulatedRawV1(db,scope,stockBase.device_id,'receipt_token',true,base.simulated_observed_at_ms)).value,base.input_sha256);
 const config={stocks,workStocks,exact,application,seasonScope:scope,program_fact_id,delivered:1000};
 const project=(work_receipts,extra={})=>projectManagerLocalModelStockStateV1({...config,item:{work_receipts,work_pending:false},...extra});
 assert.equal(project([base,seed]).get(stockBase.candidate_id),1012.5);
 assert.equal(project([base,seed,top],{expected:top}).get(stockBase.candidate_id),912.5);
 assert.equal(project([base,seed,top],{expected:base}).get(stockSeed.candidate_id),2412500);
 assert.deepEqual(project([base,seed,top]),project([base,seed,top])); // absolute repeated read, not second debit
 assert.equal(project([base,seed,top,top]),null);assert.equal(project([base,top,seed]),null);
 assert.equal(project([base,seed],{expected:top}),null);assert.equal(project([base,seed,top],{delivered:0}),null);
 assert.equal(project([base,seed,top],{application:{...application,duration_ms:30000}}),null);
 assert.equal(project([base,seed,top],{item:{work_receipts:[base,seed,top],work_pending:true}}),null);
 assert.equal(project([base,seed,top],{exact:{...exact,n_top_work_approval_ref:'foreign'}}),null);
 // Existing combined-water absolute projection with the original verified
 // prior work receipts. Only current independently confirmed exact D30
 // third effect unlocks this compatibility; no physical water receipt here.
 const waterConsent={...exact,scope:{...scope,program_fact_id},max_model_operations:1,max_model_water_m3:100,season_work_approval_ref:'TEST_ONLY-season',preseason_work_approval_ref:'TEST_ONLY-preseason'};
 const devices={work_approval_ref:'water-work',reservoir_id:'reservoir',initial_water_m3:1000,reservoir_capacity_m3:1000,pump_flow_m3_h:2000,pump_ready:true};
 const water={approval_ref:waterConsent.approval_ref,grant_ref:devices.work_approval_ref,resource_ref:'water-stock',cost:{modeled_water_m3:10},
  simulation:{declared_test_binding:{device_id:devices.reservoir_id}},source_event_ref:'water-source',cycle_proof:{source_event_ref:'water-source',previous_effect_receipt_id:null},
  sowing_transition_proof:{sowing_receipt_id:seed.receipt_id,sowing_effect_retained_at_ms:seed.simulated_observed_at_ms+1}};
 const reservoir=(work_receipts,nTopEffectCurrent=false,consent=waterConsent)=>projectManagerLocalSimulatedReservoirStateV1({item:{work_receipts,receipt:water,model_pending:false},consent,devices,resource_ref:water.resource_ref,binding_ref:'water-binding',expected:water,nTopEffectCurrent});
 assert.equal(reservoir([base,seed]).tank_volume,990); // original D27 path unchanged
 assert.equal(reservoir([base,seed,top]),null); // unconfirmed effect cannot unlock
 assert.equal(reservoir([base,seed,top],true).tank_volume,990);
 assert.equal(reservoir([base,seed,top],true).tank_volume,990); // absolute not duplicate debit
 assert.equal(reservoir([base,seed,top],true,{...waterConsent,n_top_work_approval_ref:undefined}),null);
 assert.equal(reservoir([base,seed,top],true,{...waterConsent,n_top_work_approval_ref:'TEST_ONLY-foreign'}),null);
 assert.equal(reservoir([base,seed,{...top,simulated_observed_quantity:999}],true),null);
 console.log('PASS_D30_EXACT_PRIOR_TOP_EFFECT_RESERVOIR_COMPATIBILITY',{old_two:true,exact_third:true,unknown_effect_denied:true,wrong_scope_denied:true,remaining_model_water:990,physical_execution:false});
 console.log('PASS_D30_ABSOLUTE_FERTILIZER_MODEL_STOCK',JSON.stringify({base_kg:407.5,replenished_kg:1000,top_modeled_kg:100,remaining_kg:912.5,actual_consumption:false,receipt_count:3,base_historical:true,one_shared_stock:true,replay_idempotent:true}));
 }finally{await db.close();}
});
