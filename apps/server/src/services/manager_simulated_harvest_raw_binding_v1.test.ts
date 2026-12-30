import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import {readManagerSimulatedHarvestReviewInputV1 as read,verifySimulatedHarvestRawBindingV1 as verify,SIMULATED_HARVEST_RAW_METRICS_V1 as M,type SimulatedPreharvestRawSupportV1} from './manager_simulated_harvest_raw_binding_v1.js';
import {NL_GRAIN_MAIZE_TECHNICAL_HARVEST_SOURCE_SHA256_V1,type SimulatedHarvestTechnicalReviewInputV1,type SimulatedHarvestSourceAdmissionV1} from './manager_simulated_harvest_reference_v1.js';
import {prepareManagerSimulatedMeasureV1,verifyManagerSimulatedMeasureReceiptV1,type SimulatedMeasureConsentV1,type SimulatedMeasurePrepareInputV1,type SimulatedMeasurePortsV1,type SimulatedMeasureBindingV1,type ObservedSimulatedMeasureReceiptV1} from './manager_simulated_measure_receipt_v1.js';
import type {SimulatedSowingThermalInputV1} from './manager_simulated_sowing_thermal_v1.js';
import {CROP_THERMAL_METHOD_V1} from '../../../../packages/crop-skills/src/index.js';
import {admitSimulatedScenarioObservationV1 as admit,simulatedScenarioCalendarDigestV1 as cd,type SimulatedScenarioCalendarV1,type SimulatedScenarioHistoryV1} from './manager_simulated_scenario_calendar_v1.js';
const scope={tenant_id:'tenant',project_id:'project',group_id:'group',field_id:'field',season_id:'season',program_id:'program'},flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false} as const,day='2030-08-01',program_fact_id='program-fact';
const config=(device_id:string,metrics:readonly (readonly [string,string])[])=>({device_id,source:'sim',max_age_ms:1000,modeled_day_metric:'day',calendar_sha256_metric:'calendar',observations:metrics.map(([metric,unit])=>({metric,unit}))});
async function fixture(includeSow=false){
 const calendar:SimulatedScenarioCalendarV1={...flags,scope,program_fact_id,crop_code:'CORN',scenario_ref:'sim',start_day:day,end_day:day,bindings:[config('seeder',[['ready','bool'],['receipt_token','sha256'],['receipt_quantity','seed']]),config('meter',[M.moisture,M.uncertainty,M.sample]),config('camera',[M.phenology]),config('access',[M.access]),config('weather',[M.weather,M.weatherStart,M.weatherEnd]),config('combine',[M.equipment,M.equipmentStart,M.equipmentEnd])]};
 const hash=cd(calendar),window={...flags,scope,program_fact_id,approval_ref:'approval',not_before_ms:100,valid_until_ms:10000};
 let h:SimulatedScenarioHistoryV1|null=null,t=200;const all:any[]=[],bindings:any[]=[];
 const row=(d:string,metric:string,unit:string,value:unknown)=>{const x=createHash('sha256').update([scope.tenant_id,d,metric,t].join('|')).digest('hex');return {fact_id:'raw_'+x,source:'sim',record_json:{type:'raw_telemetry_v1',schema_version:1,occurred_at:new Date(t).toISOString(),entity:{tenant_id:scope.tenant_id,device_id:d},payload:{source:'sim',source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',telemetry_id:x,metric,unit,value,ts_ms:t}}};};
 const event=(d:string,values:readonly (readonly [readonly [string,string],unknown])[],receipt?:ObservedSimulatedMeasureReceiptV1,increment=true)=>{if(increment)t+=10;const rows=values.map(([m,v])=>row(d,...m,v)),p=rows[0],binding={tenant_id:scope.tenant_id,field_id:scope.field_id,device_id:d,bound_at_ms:100};rows.push(row(d,'day','ISO_DATE',day),row(d,'calendar','sha256',hash));const r=admit({calendar,expected_calendar_sha256:hash,window,wall_now_ms:500,grant_current:true,as_of_modeled_day:day,prior:h,event:{source_event_ref:p.fact_id,primary_raw_fact_id:p.fact_id,device_id:d,modeled_day:day,wall_observed_at_ms:t,binding,rows,kind:receipt?'SOWING_RECEIPT':'OBSERVATION'},...(receipt?{sowing_receipt:receipt}:{})});if(r.status!=='ADMITTED')throw Error(JSON.stringify(r));h=r.history;all.push(...rows);if(!bindings.some(b=>b.device_id===d))bindings.push(binding);return {id:p.fact_id,hash:digest([p.record_json.payload.value,p.record_json.payload.unit,t])};};
 if(includeSow){
  const ready=event('seeder',[[['ready','bool'],true]]);
  const consent:SimulatedMeasureConsentV1={scope,program_fact_id,candidate_id:'SOWING_REFERENCE',kind:'SOWING',approval_ref:'approval',grant_ref:'grant',max_quantity:100,quantity_unit:'SEEDS',valid_until_ms:10000,...flags};
  const binding:SimulatedMeasureBindingV1={scope,program_fact_id,candidate_id:'SOWING_REFERENCE',kind:'SOWING',resource_ref:'stock',device_id:'seeder',source:'sim',max_age_ms:1000,capability_metric:'ready',price_metric:'price',currency:'EUR',receipt_token_metric:'receipt_token',receipt_quantity_metric:'receipt_quantity'};
  const measure={kind:'SOWING',area_ha:1,depth_cm:3.5,seed_rate_seeds_per_ha:100,condition:'TEST_ONLY'};
  const line={candidate_id:'SOWING_REFERENCE',phase:'SOWING',measure,required_quantity:100,quantity_unit:'SEEDS',resource_ref:'stock',resource_available_quantity:100,shortfall_quantity:0,status:'CONDITIONAL_SCHEDULE_REFERENCE',reason:'EARLIEST_SUPPORTED_CONDITIONAL_WINDOW_NOT_RESERVATION',proposed_window:{start_ms:200,end_ms:10000},science_window_ref:'science',action_authority:false};
  const plan={scope,program_fact_id,status:'REFERENCE_ARRANGEMENT',revision:1,semantic_sha256:'a'.repeat(64),source_science_sha256:'b'.repeat(64),resource_source_ref:'resource-snapshot',lines:[line],changes:[],resource_status:'SIMULATED_RESOURCE_REFERENCE_CURRENT',optimization_status:'NO_COMPARABLE_SCIENTIFIC_YIELD_COST_OUTCOMES',...flags} as SimulatedMeasurePrepareInputV1['plan'];
  const rows=[row('seeder','ready','bool',true),row('seeder','price','EUR/seed',.1)];
  const resource={scope,program_fact_id,source_ref:'resource-snapshot',observed_at_ms:t,valid_until_ms:10000,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows:[{candidate_id:'SOWING_REFERENCE',resource_ref:'stock',available_quantity:100,quantity_unit:'SEEDS',duration_ms:9800,windows:[{start_ms:200,end_ms:10000}]}]} as const;
  const ports:SimulatedMeasurePortsV1={clock:()=>t,bindings:[binding],grantCurrent:async()=>true,readResources:async()=>({...resource,rows:resource.rows.map(r=>({...r,windows:[...r.windows]}))}),db:{async query(sql,v){assert.match(sql,/^SELECT/);if(sql.includes('device_binding_index'))return {rows:[{field_id:scope.field_id,bound_ts_ms:100}]};return {rows:rows.filter(r=>r.record_json.payload.metric===v[2])};}}};
  const prepared=await prepareManagerSimulatedMeasureV1({plan,candidate_id:'SOWING_REFERENCE',source_event_ref:ready.id,consent},ports);
  if(prepared.status!=='PREPARED')throw Error(prepared.reason);
  t+=10;const values=[[['receipt_quantity','seed'],100],[['receipt_token','sha256'],prepared.prepared.input_sha256]] as const;
  rows.push(...values.map(([m,v])=>row('seeder',m[0],m[1],v)));
  const receipt=await verifyManagerSimulatedMeasureReceiptV1(prepared.prepared,consent,ports);
  if(receipt.status!=='SIMULATED_OBSERVED')throw Error(receipt.reason);
  event('seeder',values,receipt.receipt,false);
 }
 const start=day+'T13:00:00.000Z',end=day+'T16:00:00.000Z';
 const k=event('meter',[[M.moisture,34],[M.uncertainty,.3],[M.sample,'sample-a']]),p=event('camera',[[M.phenology,true]]),a=event('access',[[M.access,true]]),w=event('weather',[[M.weather,true],[M.weatherStart,start],[M.weatherEnd,end]]),e=event('combine',[[M.equipment,true],[M.equipmentStart,start],[M.equipmentEnd,end]]);
 const input={scope,program_fact_id,crop_code:'CORN',logical_day:day,wall_as_of_ms:500,kernel:{source_ref:k.id,samples:[{raw_fact_ref:k.id,raw_fact_sha256:k.hash,sample_id:'sample-a',moisture_pct_wet_basis:34,absolute_uncertainty_pct:.3}]},phenology:{source_ref:p.id,sample_ref:p.id,sample_sha256:p.hash},access:{source_ref:a.id},weather:{source_ref:w.id,forecast:{start,end}},equipment:{source_ref:e.id,window:{start,end}}} as unknown as SimulatedHarvestTechnicalReviewInputV1;
 return {input,calendar,h:h!,all,bindings};
}
test('preharvest reference must match retained same-day distinct raw device events and field bindings',async()=>{const f=await fixture(),ok=()=>verify(f.input,f.calendar,f.h,f.all,f.bindings);assert(ok());f.input.kernel.samples[0].absolute_uncertainty_pct=0;assert(!ok());f.input.kernel.samples[0].absolute_uncertainty_pct=.3;assert(ok());f.input.weather.forecast.end=day+'T17:00:00.000Z';assert(!ok());f.input.weather.forecast.end=day+'T16:00:00.000Z';assert(ok());f.bindings[0].field_id='foreign';assert(!ok());f.bindings[0].field_id=scope.field_id;assert(ok());f.input.wall_as_of_ms+=1000;assert(!ok());f.input.wall_as_of_ms=500;assert(ok());f.all[0].record_json.payload.value=1;assert(!ok());});


const signed=<T extends object>(body:T)=>({...body,content_sha256:digest(body)});
const revise=<T extends {content_sha256:string}>(r:T,delta:object)=>{const {content_sha256,...body}=r;return signed({...body,...delta}) as T;};
async function rawReaderFixture(){
 const f=await fixture(true),polygon={updated_ts_ms:100,polygon_geojson_json:{type:'Polygon',coordinates:[[[0,0],[1,0],[1,1],[0,0]]]}};
 const sown=f.h.admissions.find(a=>a.kind==='SOWING_RECEIPT')!;
 const asOf=day+'T12:00:00.000Z',common={scope,program_fact_id,crop_code:'CORN',cultivar_id:'TEST_ONLY-cultivar',test_only:true,physical_execution:false,formal_eligible:false,source_lane:'SIMULATED_DEV_ONLY'} as const;
 const source:SimulatedHarvestSourceAdmissionV1=signed({...common,region:'NL',product_type:'GRAIN_MAIZE',boundary_sha256:digest(polygon),source_ref:'harvest-reference',semantics:'NONCOMMERCIAL_ISOLATED_REFERENCE_ADMISSION',source_manifest_sha256:NL_GRAIN_MAIZE_TECHNICAL_HARVEST_SOURCE_SHA256_V1,source_rights:'NONCOMMERCIAL_ONLY',noncommercial_use:true,rights_approved:true,rights_evidence_ref:'owner-rights',rights_evidence_sha256:'d'.repeat(64),approved_at_ms:100,valid_until_ms:10000} as const);
 const support:SimulatedPreharvestRawSupportV1=signed({...flags,scope,program_fact_id,calendar_sha256:f.h.calendar_sha256,source_admission_sha256:source.content_sha256,semantics:'INDEPENDENT_TEST_ONLY_PREHARVEST_SUPPORT',source_lane:'SIMULATED_DEV_ONLY',formal_eligible:false,kernel:{device_id:'meter',representative:true,direct_measurement:true,postharvest:false},phenology:{device_id:'camera',representative:true,direct_observation:true,postharvest:false},approved_at_ms:100,valid_until_ms:10000} as const);
 const thermal:Omit<SimulatedSowingThermalInputV1,'receipt'>={scope,program_fact_id,crop_code:'CORN',thermal_method_id:CROP_THERMAL_METHOD_V1,cultivar_id:common.cultivar_id,season_start:day,season_end:day,
  calendar:{semantics:'SIMULATED_LOGICAL_CALENDAR_NOT_WALL_CLOCK',logical_as_of:asOf,local_time_zone:'UTC',modeled_sowing_day:sown.modeled_day,sowing_admission_sha256:sown.admission_sha256},
  history:signed({...common,source_ref:'weather-history',semantics:'VIRTUAL_FIELD_COMPLETE_LOCAL_DAY_EXTREMA_F',local_time_zone:'UTC',available_at:asOf,days:[]} as const),
  policy:signed({...common,source_ref:'cultivar-policy',semantics:'VIRTUAL_CULTIVAR_THERMAL_POLICY_NOT_FIELD_QUALIFICATION',method_id:CROP_THERMAL_METHOD_V1,available_at:asOf,policy:{maturity_gdu:1000,conservative_r5_reference_min_remaining_gdu:200}} as const),test_only:true,production_hold:true,physical_execution:false};
 let changedBoundary=false,p=source.product_type as string;
 const db:any={async query(sql:string,values:any[]){
  assert.match(sql,/^SELECT/);
  if(sql.includes('field_polygon_v1'))return {rows:[changedBoundary?{...polygon,updated_ts_ms:999}:polygon]};
  if(sql.includes('WHERE fact_id=$1'))return {rows:[{record_json:{payload:{crop_code:'CORN',targets:{yield_target_basis:{product_type:p}}}}}]};
  if(sql.includes('device_binding_index_v1'))return {rows:f.bindings.filter(b=>values[1].includes(b.device_id)).map(b=>({...b,bound_ts_ms:b.bound_at_ms}))};
  if(sql.includes('WHERE fact_id=ANY'))return {rows:f.all.filter(r=>values[0].includes(r.fact_id))};
  throw Error('Unexpected read query');
 }};
 const input={db,calendar:f.calendar,history:f.h,thermal,source,support,wall_now_ms:500,valid_until_ms:10000,grant_current:true};
 return {f,input,changeBoundary:()=>{changedBoundary=true;},setProduct:(v:string)=>{p=v;}};
}
test('reader composes same-day independently admitted preharvest facts with no scheduling or dispatch',async()=>{
 const {input}=await rawReaderFixture(),result=await read(input);
 if(result.status!=='READY')throw Error(result.reason);
 assert.equal(result.input.kernel.instrument_ref,'meter');
 assert.equal(result.input.kernel.instrument_support_sha256,input.support.content_sha256);
 assert.equal(result.input.kernel.samples[0].moisture_pct_wet_basis,34);
 assert.equal(result.input.kernel.samples[0].absolute_uncertainty_pct,.3);
 assert.equal(result.input.phenology.black_layer_present,true);
 assert.equal(result.input.weather.forecast.start,day+'T13:00:00.000Z');
 assert.equal(result.input.equipment.window.end,day+'T16:00:00.000Z');
 assert.equal(result.input.kernel.valid_until,'2030-08-02T00:00:00.000Z');
 assert.equal(result.action_authority,false);assert.equal(result.physical_execution,false);
 assert.deepEqual(result,await read(input));
});
test('reader rejects revoked, expired, changed boundary/product, tampered observations, invalid independent support or rights',async()=>{
 const {input,f,changeBoundary,setProduct}=await rawReaderFixture();
 const chk=async(v:any,reason?:string)=>{const r=await read(v);assert.equal(r.status,'HOLD');if(r.status==='HOLD'&&reason)assert.equal(r.reason,reason);assert.equal(r.physical_execution,false);};
 await chk({...input,grant_current:false},'HARVEST_RAW_SCOPE_OR_CALENDAR_NOT_CURRENT');
 await chk({...input,source:revise(input.source,{rights_approved:false})},'HARVEST_RAW_SOURCE_ADMISSION_REQUIRED');
 await chk({...input,support:revise(input.support,{valid_until_ms:500})},'HARVEST_RAW_REPRESENTATIVE_ADMISSION_REQUIRED');
 await chk({...input,support:revise(input.support,{kernel:{...input.support.kernel,representative:false}})},'HARVEST_RAW_REPRESENTATIVE_ADMISSION_REQUIRED');
 await chk({...input,support:revise(input.support,{kernel:{...input.support.kernel,device_id:'combine'}})},'HARVEST_RAW_DEVICE_SUPPORT_MISMATCH');
 await chk({...input,wall_now_ms:2000},'HARVEST_RAW_OBSERVATION_STALE_OR_UNADMITTED');
 const k=f.all.find(r=>r.record_json.payload.metric===M.moisture[0]);k.record_json.payload.value=9;await chk(input,'HARVEST_RAW_METRIC_VALUE_UNVERIFIED');k.record_json.payload.value=34;
 f.bindings.find(b=>b.device_id==='meter').field_id='foreign';await chk(input,'HARVEST_RAW_REVALIDATION_FAILED');f.bindings.find(b=>b.device_id==='meter').field_id='field';
 setProduct('SILAGE_MAIZE');await chk(input,'HARVEST_RAW_BOUNDARY_OR_PRODUCT_CHANGED');setProduct('GRAIN_MAIZE');changeBoundary();await chk(input,'HARVEST_RAW_BOUNDARY_OR_PRODUCT_CHANGED');
});
