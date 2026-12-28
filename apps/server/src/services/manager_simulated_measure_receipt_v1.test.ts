import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {prepareManagerSimulatedMeasureV1,verifyManagerSimulatedMeasureReceiptV1,validatePreparedSimulatedMeasureIntegrityV1,validateObservedSimulatedMeasureReceiptIntegrityV1,type SimulatedMeasureConsentV1,type SimulatedMeasurePrepareInputV1,type SimulatedMeasurePortsV1,type SimulatedMeasureBindingV1} from './manager_simulated_measure_receipt_v1.js';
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
