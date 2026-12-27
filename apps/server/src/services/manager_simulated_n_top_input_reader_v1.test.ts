import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import type {PoolClient} from 'pg';
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import {admitSimulatedScenarioObservationV1 as admit,simulatedScenarioCalendarDigestV1 as calendarHash,type SimulatedScenarioCalendarV1,type SimulatedScenarioHistoryV1,type SimulatedScenarioEventV1} from './manager_simulated_scenario_calendar_v1.js';
import type {ObservedSimulatedMeasureReceiptV1} from './manager_simulated_measure_receipt_v1.js';
import {readManagerSimulatedNTopInputsV1 as read,type SimulatedNTopReferenceContextV1} from './manager_simulated_n_top_input_reader_v1.js';
const scope={tenant_id:'tenant',project_id:'project',group_id:'group',field_id:'field',season_id:'season',program_id:'original'};
const program_fact_id='program-fact',f={test_only:true,production_hold:true,physical_execution:false,action_authority:false} as const;
const phaseDay='2030-04-19',now=1000,until=5000,start='2030-04-01';
const bind=(device_id:string,observations:[string,string][])=>({device_id,source:'sim',max_age_ms:5000,modeled_day_metric:'day',calendar_sha256_metric:'calendar',observations:observations.map(([metric,unit])=>({metric,unit}))});
const c:SimulatedScenarioCalendarV1={...f,scope,program_fact_id,crop_code:'CORN',scenario_ref:'autonomous-test',start_day:start,end_day:'2030-10-31',bindings:[
 bind('probe',[['soil_temperature','celsius']]),bind('sower',[['token','sha256'],['qty','seed']]),bind('spreader',[['token','sha256'],['qty','kg']]),
 bind('camera-x',[['leaf_collar_count','count'],['exceptionally_cold_wet_spring','bool'],['low_mineralization_concern','bool']]),
 bind('lab-y',[['sample_nmin','kg_N/ha'],['sample_depth_top','cm'],['sample_depth_bottom','cm'],['sample_row_distance','cm']]),
 bind('surface-z',[['n_top_trafficable','bool']]),bind('weather-a',[['n_top_weather_access','bool'],['n_top_window_start','epoch_ms'],['n_top_window_end','epoch_ms']])
]};
const hash=calendarHash(c),window={...f,scope,program_fact_id,approval_ref:'approval',not_before_ms:10,valid_until_ms:until};
const sign=<T extends object>(b:T)=>({...b,content_sha256:digest(b)});
function fixture(day=phaseDay,includeStage=true){
 const raw=(device:string,metric:string,unit:string,value:number|string|boolean,t:number)=>{
  const id=createHash('sha256').update([scope.tenant_id,device,metric,t].join('|')).digest('hex');
  return {fact_id:'raw_'+id,source:'sim',record_json:{type:'raw_telemetry_v1',schema_version:1,entity:{tenant_id:scope.tenant_id,device_id:device},occurred_at:new Date(t).toISOString(),payload:{telemetry_id:id,source:'sim',metric,unit,value,ts_ms:t,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG'}}};
 };
 type Raw=ReturnType<typeof raw>;const retained=new Map<string,Raw>();
 let history:SimulatedScenarioHistoryV1|null=null;
 const add=(device:string,modeled_day:string,t:number,rows:Raw[],receipt?:ObservedSimulatedMeasureReceiptV1)=>{
  const all=[...rows,raw(device,'day','ISO_DATE',modeled_day,t),raw(device,'calendar','sha256',hash,t)];
  const event:SimulatedScenarioEventV1={source_event_ref:rows[0].fact_id,primary_raw_fact_id:rows[0].fact_id,device_id:device,modeled_day,wall_observed_at_ms:t,binding:{tenant_id:scope.tenant_id,field_id:scope.field_id,device_id:device,bound_at_ms:10},rows:all,kind:receipt?'SOWING_RECEIPT':'OBSERVATION'};
  const r=admit({calendar:c,expected_calendar_sha256:hash,window,wall_now_ms:now,grant_current:true,as_of_modeled_day:day,prior:history,event,...(receipt?{sowing_receipt:receipt}:{})});
  assert.equal(r.status,'ADMITTED');if(r.status!=='ADMITTED')throw Error('unexpected admission failure');history=r.history;all.forEach(v=>retained.set(v.fact_id,v));return r.admission;
 };
 const before=add('probe',start,100,[raw('probe','soil_temperature','celsius',12,100)]);
 const mkReceipt=(kind:'BASE_FERTILIZATION'|'SOWING',t:number)=>{
  const base=kind==='BASE_FERTILIZATION',device_id=base?'spreader':'sower',quantity_unit=base?'KG_PRODUCT' as const:'SEEDS' as const;
  const body={...f,scope,program_fact_id,candidate_id:base?'N_BASE_REFERENCE':'SOWING_REFERENCE',kind,quantity:100,quantity_unit,source_event_ref:before.source_event_ref,approval_ref:'approval',grant_ref:'grant',science_sha256:'a'.repeat(64),plan_semantic_sha256:'b'.repeat(64),resource_ref:'resource',resource_source_ref:'snapshot',capability_fact_ref:'raw_'+'c'.repeat(64)+':'+'c'.repeat(64),price_fact_ref:'raw_'+'d'.repeat(64)+':'+'d'.repeat(64),device_id,device_bound_at_ms:10,currency:'EUR' as const,unit_price:.5,modeled_cost:50,consent_sha256:'e'.repeat(64),binding_sha256:'f'.repeat(64),prepared_at_ms:150,valid_until_ms:500,science_window_ref:'window',proposed_window:{start_ms:150,end_ms:500},scientific_timing_established:true as const,actual_cost:null,actual_quantity:null};
  const receipt_id='sim-measure-'+digest([Object.values(scope),program_fact_id,body.candidate_id,body.approval_ref,body.grant_ref]),input_sha256=digest(body);
  const rows=[raw(device_id,'token','sha256',input_sha256,t),raw(device_id,'qty',base?'kg':'seed',100,t)];
  const receipt:ObservedSimulatedMeasureReceiptV1={...f,receipt_id,input_sha256,prepared:{...body,receipt_id,input_sha256},simulated_observed_quantity:100,quantity_unit,simulated_observed_at_ms:t,simulated_receipt_refs:rows.map(r=>r.fact_id+':'+digest([r.record_json.payload.value,r.record_json.payload.unit,t])),modeled_cost:50,currency:'EUR',actual_cost:null,actual_consumption:false,native_receipt:false,formal_eligible:false};
  add(device_id,start,t,rows,base?undefined:receipt);
  return receipt;
 };
 const base=mkReceipt('BASE_FERTILIZATION',200),sowing=mkReceipt('SOWING',300);
 // Deliberately not stage-first, and the day is not a fixed post-sowing day.
 add('weather-a',day,500,[raw('weather-a','n_top_weather_access','bool',true,500),raw('weather-a','n_top_window_start','epoch_ms',500,500),raw('weather-a','n_top_window_end','epoch_ms',4000,500)]);
 add('lab-y',day,600,[raw('lab-y','sample_nmin','kg_N/ha',80,600),raw('lab-y','sample_depth_top','cm',0,600),raw('lab-y','sample_depth_bottom','cm',60,600),raw('lab-y','sample_row_distance','cm',17,600)]);
 add('surface-z',day,700,[raw('surface-z','n_top_trafficable','bool',true,700)]);
 if(includeStage)add('camera-x',day,800,[raw('camera-x','leaf_collar_count','count',4,800),raw('camera-x','exceptionally_cold_wet_spring','bool',true,800),raw('camera-x','low_mineralization_concern','bool',true,800)]);
 const reference_context:SimulatedNTopReferenceContextV1={...f,source_lane:'SIMULATED_DEV_ONLY',site:{region:'NL',reference_applicability:'MAIZE_BROADCAST_REFERENCE_CONFIRMED'},fertilizer:{product_label:'TEST_ONLY 27% N',form:'MINERAL_SINGLE_N',n_mass_pct:27,p2o5_mass_pct:0,k2o_mass_pct:0,effective_n_fraction:1},credit_history:{basis:'BROADCAST_EQUIVALENT_EFFECTIVE_N_KG_HA',complete:true,excludes_sampled_n:true,residual_n_kg_ha:0,other_committed_effective_n_kg_ha:0},sample_support:sign({...f,scope,program_fact_id,calendar_sha256:hash,device_id:'lab-y',semantics:'INDEPENDENT_TEST_ONLY_N_SAMPLE_SUPPORT' as const,source_lane:'SIMULATED_DEV_ONLY' as const,representative:true as const,method:'DIRECT_MODELED_SOIL_SAMPLE' as const,approved_at_ms:10,valid_until_ms:until})};
 const db={async query(sql:string,args:any[]){return sql.includes('device_binding_index_v1')?{rows:[{tenant_id:scope.tenant_id,field_id:scope.field_id,device_id:args[1],bound_ts_ms:10}]}:{rows:args[0].map((id:string)=>retained.get(id)).filter(Boolean)};}} as unknown as Pick<PoolClient,'query'>;
 return {db,calendar:c,history:history!,previous_work:[base,sowing],planned_area_ha:10,wall_now_ms:now,valid_until_ms:until,reference_context,retained};
}
test('N_TOP source reads exact independently admitted evidence on different modeled days and out-of-order roles',async()=>{
 for(const day of [phaseDay,'2030-05-02']){
  const i=fixture(day),selected=await read(i);assert(selected);assert.equal(selected.evidence.stage.modeled_day,day);
  assert.equal(selected.evidence.stage.leaf_collars,4);assert.equal(selected.evidence.sample.value,80);assert.equal(selected.evidence.sample.representative,true);
  assert.equal(selected.evidence.credits.entries.length,1);assert.equal(selected.evidence.stage.action_authority,false);
  assert.equal(selected.inputs.nitrogen?.stage?.phase,'V3_V4');assert.deepEqual(await read(i),selected);
 }
});
test('missing observed stage cannot be inferred from modeled date, changed raw byte and missing prior verified work hold',async()=>{
 assert.equal(await read(fixture(phaseDay,false)),null);
 const i=fixture(),raw=[...i.retained.values()].find(r=>r.record_json.payload.metric==='sample_nmin')!;raw.record_json.payload.value=100;
 assert.equal(await read(i),null);
 const custody=fixture(),record=[...custody.retained.values()].find(r=>r.record_json.payload.metric==='sample_nmin')!;record.record_json.payload.source='foreign';assert.equal(await read(custody),null);
 const other=fixture();assert.equal(await read({...other,previous_work:[]}),null);
});
test('representative sample support must be independently valid, exact device and current authority',async()=>{
 const i=fixture(),{content_sha256,...sup}=i.reference_context.sample_support;
 const bad={...i,reference_context:{...i.reference_context,sample_support:sign({...sup,device_id:'other'})}};
 assert.equal(await read(bad),null);
 assert.equal(await read({...i,wall_now_ms:until}),null);
 assert.equal(await read({...i,reference_context:{...i.reference_context,sample_support:{...sup,content_sha256:'0'.repeat(64)}}}),null);
});
