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

import {digest} from '../domain/field/soil_csv_p2_v1.js';
import {projectManagerModeledSowingThermalV1,type SimulatedSowingThermalInputV1} from './manager_simulated_sowing_thermal_v1.js';
import {CROP_THERMAL_METHOD_V1} from '../../../../packages/crop-skills/src/index.js';
const bind={scope,program_fact_id:program,crop_code:'CORN',cultivar_id:'TEST_ONLY-maize',test_only:true,source_lane:'SIMULATED_DEV_ONLY',formal_eligible:false,physical_execution:false} as const;
const sid=(n:number)=>new Date(now+n*86400000).toISOString();
const signed=<T extends object>(record:T)=>({...record,content_sha256:digest(record)});
function history(n:number){return signed({...bind,source_ref:'test-retained-virtual-weather',semantics:'VIRTUAL_FIELD_COMPLETE_LOCAL_DAY_EXTREMA_F' as const,local_time_zone:'UTC',available_at:sid(n),days:Array.from({length:n},(_,i)=>({local_date:sid(i).slice(0,10),min_temp_f:60,max_temp_f:76,available_at:sid(i+1),raw_fact_ref:'virtual-extrema-'+i,raw_fact_sha256:digest([sid(i),60,76])}))});}
const policy=signed({...bind,source_ref:'test-retained-virtual-cultivar-policy',semantics:'VIRTUAL_CULTIVAR_THERMAL_POLICY_NOT_FIELD_QUALIFICATION' as const,method_id:CROP_THERMAL_METHOD_V1 as typeof CROP_THERMAL_METHOD_V1,available_at:sid(0),policy:{maturity_gdu:1600,conservative_r5_reference_min_remaining_gdu:400}});
async function makeInput(n:number,kind:'SOWING'|'BASE_FERTILIZATION'='SOWING'):Promise<SimulatedSowingThermalInputV1>{
 const f=fixture(kind),p=await prepareManagerSimulatedMeasureV1(f.input,f.ports);if(p.status!=='PREPARED')throw Error(p.reason);
 f.setNow(now+1000);f.rows.push(raw('receipt_token','sha256',p.prepared.input_sha256,now+1000),raw('receipt_quantity',f.rawUnit,f.quantity,now+1000));
 const v=await verifyManagerSimulatedMeasureReceiptV1(p.prepared,f.input.consent,f.ports);if(v.status!=='SIMULATED_OBSERVED')throw Error(v.reason);
 return {scope,program_fact_id:program,crop_code:'CORN',thermal_method_id:CROP_THERMAL_METHOD_V1 as typeof CROP_THERMAL_METHOD_V1,cultivar_id:'TEST_ONLY-maize',season_start:'2027-04-01',season_end:'2027-10-01',
 receipt:v.receipt,calendar:{semantics:'SIMULATED_LOGICAL_CALENDAR_NOT_WALL_CLOCK',local_time_zone:'UTC',logical_as_of:sid(n),modeled_sowing_day:'2027-04-01',sowing_admission_sha256:'a'.repeat(64)},history:history(n),policy,test_only:true,production_hold:true,physical_execution:false};
}

import {projectManagerSimulatedHarvestTechnicalReviewV1,projectManagerSimulatedHarvestDecisionHoldV1,NL_GRAIN_MAIZE_TECHNICAL_HARVEST_SOURCE_V1,NL_GRAIN_MAIZE_TECHNICAL_HARVEST_SOURCE_SHA256_V1,type SimulatedHarvestTechnicalReviewInputV1} from './manager_simulated_harvest_reference_v1.js';
const sourceCommon={...bind,product_type:'GRAIN_MAIZE',region:'NL',boundary_sha256:'c'.repeat(64)} as const;
function reviewInputs(thermal:SimulatedSowingThermalInputV1):SimulatedHarvestTechnicalReviewInputV1{
 const asOf=thermal.calendar.logical_as_of,day=asOf.slice(0,10),future=(m:number)=>new Date(Date.parse(asOf)+m*60000).toISOString();
 const wall=thermal.receipt.simulated_observed_at_ms+5000;
 const lc={...sourceCommon,logical_day:day,observed_at:asOf,available_at:asOf,valid_until:future(120)} as const;
 return {scope,program_fact_id:program,crop_code:'CORN',product_type:'GRAIN_MAIZE',region:'NL',cultivar_id:'TEST_ONLY-maize',boundary_sha256:'c'.repeat(64),
  wall_as_of_ms:wall,logical_day:day,test_only:true,production_hold:true,noncommercial_use:true,physical_execution:false,thermal,
  source:signed({...sourceCommon,source_ref:'test-harvest-reference-admitted',semantics:'NONCOMMERCIAL_ISOLATED_REFERENCE_ADMISSION' as const,source_manifest_sha256:NL_GRAIN_MAIZE_TECHNICAL_HARVEST_SOURCE_SHA256_V1,source_rights:'NONCOMMERCIAL_ONLY' as const,noncommercial_use:true as const,rights_approved:true as const,rights_evidence_ref:'test-rights-admission',rights_evidence_sha256:'d'.repeat(64),approved_at_ms:wall-500,valid_until_ms:wall+3600000}),
  kernel:signed({...lc,source_ref:'virtual-preharvest-kernel-sample',semantics:'REPRESENTATIVE_PREHARVEST_KERNEL_WET_BASIS_MOISTURE' as const,direct_measurement:true as const,representative:true as const,postharvest:false as const,instrument_ref:'sim-virtual-kernel-meter',instrument_support_sha256:'e'.repeat(64),
    samples:[{sample_id:'kernel-sample-A',raw_fact_ref:'virtual-meter-fact-A',raw_fact_sha256:digest([33.6,0.1,asOf]),moisture_pct_wet_basis:33.6,absolute_uncertainty_pct:0.1,observed_at:asOf},{sample_id:'kernel-sample-B',raw_fact_ref:'virtual-meter-fact-B',raw_fact_sha256:digest([34.2,0.1,asOf]),moisture_pct_wet_basis:34.2,absolute_uncertainty_pct:0.1,observed_at:asOf}]}),
  phenology:signed({...lc,source_ref:'virtual-preharvest-black-layer-inspection',semantics:'REPRESENTATIVE_PREHARVEST_KERNEL_BLACK_LAYER_INSPECTION' as const,direct_observation:true as const,representative:true as const,postharvest:false as const,sample_ref:'sim-phenology-sample',sample_sha256:'f'.repeat(64),black_layer_present:true as const}),
  access:signed({...lc,source_ref:'virtual-independent-field-access',semantics:'INDEPENDENT_VIRTUAL_FIELD_HARVEST_ACCESS_INSPECTION' as const,trafficable:true as const}),
  weather:signed({...lc,source_ref:'virtual-independent-forecast',semantics:'INDEPENDENT_VIRTUAL_HARVEST_WEATHER_WINDOW' as const,harvest_access_supported:true as const,forecast:{start:future(30),end:future(100)}}),
  equipment:signed({...lc,source_ref:'virtual-combine-window',semantics:'INDEPENDENT_VIRTUAL_COMBINE_AVAILABILITY_WINDOW' as const,equipment:'COMBINE_WITH_CORN_HEADER' as const,equipment_ref:'test-combine',available:true as const,window:{start:future(40),end:future(110)}})};
}
function revise<T extends {content_sha256:string}>(record:T,change:object){const {content_sha256,...body}=record;return signed({...body,...change});}
test('strict source-pinned mechanical reference plus independent maturity, preharvest samples and common operating reference interval; no schedule',async()=>{
 const i=reviewInputs(await makeInput(91)),r=projectManagerSimulatedHarvestTechnicalReviewV1(i);
 if(r.status!=='TECHNICAL_HARVEST_REVIEW')throw Error(r.reason);
 assert.equal(r.source_manifest_sha256,digest(NL_GRAIN_MAIZE_TECHNICAL_HARVEST_SOURCE_V1));assert.equal(r.source.source_content_sha256,null);
 assert.equal(r.mechanical_moisture_reference,'MECHANICAL_MOISTURE_REFERENCE_MET');assert(r.moisture_upper_bound_pct<35);assert.equal(r.modeled_stage,'R6_OR_LATER_MODEL_ESTIMATE');
 assert.deepEqual(r.technical_review_interval,{start:i.equipment.window.start,end:i.weather.forecast.end});
 assert.equal(r.harvest_schedule_established,false);assert.equal(r.actual_harvest_established,false);assert.equal(r.actual_maturity_established,false);assert.equal(r.optimal_harvest_timing_established,false);assert.equal(r.action_authority,false);assert.equal(r.commercial_rights_established,false);
 assert.deepEqual(projectManagerSimulatedHarvestTechnicalReviewV1(i),r);
 const early=projectManagerSimulatedHarvestTechnicalReviewV1(reviewInputs(await makeInput(80)));
 assert.equal(early.status,'HOLD');assert.equal(early.mechanical_moisture_reference,'MECHANICAL_MOISTURE_REFERENCE_MET');assert.equal(early.reason,'SIMULATED_MATURITY_MODEL_NOT_RESOLVED');
});
test('wrong crop/product/rights, exact 35 boundary, postharvest, stale, missing/cross-scope facts and access/weather/equipment all HOLD',async()=>{
 const i=reviewInputs(await makeInput(91));
 const chk=(a:any,reason?:string)=>{const r=projectManagerSimulatedHarvestTechnicalReviewV1(a);assert.equal(r.status,'HOLD');if(reason)assert.equal(r.reason,reason);assert.equal(r.harvest_schedule_established,false);assert.equal(r.action_authority,false);};
 chk({...i,crop_code:'SOYBEAN'});chk({...i,product_type:'SILAGE_MAIZE'});chk({...i,region:'BE'});chk({...i,noncommercial_use:false});chk({...i,test_only:false});chk({...i,physical_execution:true});
 chk({...i,source:revise(i.source,{rights_approved:false})});chk({...i,source:revise(i.source,{source_rights:'COMMERCIAL_ALLOWED'})});chk({...i,source:revise(i.source,{source_manifest_sha256:'0'.repeat(64)})});
 chk({...i,wall_as_of_ms:i.source.valid_until_ms});
 for(const [v,u] of [[35,0],[34.9,0.1],[35.1,0]])chk({...i,kernel:revise(i.kernel,{samples:[{...i.kernel.samples[0],moisture_pct_wet_basis:v,absolute_uncertainty_pct:u}]})},'KERNEL_MOISTURE_REFERENCE_NOT_MET');
 chk({...i,kernel:{...i.kernel,representative:false}});chk({...i,kernel:revise(i.kernel,{postharvest:true})});chk({...i,kernel:revise(i.kernel,{scope:{...scope,field_id:'foreign'}})});chk({...i,kernel:revise(i.kernel,{valid_until:i.thermal.calendar.logical_as_of})});chk({...i,kernel:revise(i.kernel,{logical_day:'2027-01-01'})});
 chk({...i,phenology:null});chk({...i,phenology:revise(i.phenology,{black_layer_present:false})});chk({...i,access:null});chk({...i,access:revise(i.access,{trafficable:false})});
 chk({...i,weather:null});chk({...i,weather:revise(i.weather,{harvest_access_supported:false})});chk({...i,equipment:null});chk({...i,equipment:revise(i.equipment,{available:false})});chk({...i,equipment:revise(i.equipment,{source_ref:i.weather.source_ref})});
 chk({...i,equipment:revise(i.equipment,{window:{start:i.weather.forecast.end,end:i.equipment.window.end}})},'NO_COMMON_TECHNICAL_REVIEW_INTERVAL');
});


test('technical harvest reference stays an explicit decision HOLD; missing/forged reference cannot establish a modeled effect or mass',async()=>{
 const i=reviewInputs(await makeInput(91)),r=projectManagerSimulatedHarvestTechnicalReviewV1(i);
 assert.equal(r.status,'TECHNICAL_HARVEST_REVIEW');
 const b=projectManagerSimulatedHarvestDecisionHoldV1({technical_reference:r});
 assert.equal(b.status,'HOLD');assert.equal(b.reason,'HARVEST_SCHEDULE_SCIENTIFIC_QUALIFICATION_NOT_ESTABLISHED');
 if(r.status!=='TECHNICAL_HARVEST_REVIEW')throw Error('REFERENCE_REQUIRED');
 assert.equal(b.technical_review_sha256,r.result_sha256);
 assert.equal(b.scientific_qualification,'NOT_ESTABLISHED');assert.equal(b.missing_qualifications.length,2);
 assert.equal(b.harvest_schedule_established,false);assert.equal(b.modeled_harvest_effect_established,false);
 assert.equal(b.modeled_harvest_mass_kg,null);assert.equal(b.actual_harvest_mass_kg,null);assert.equal(b.action_authority,false);assert.equal(b.physical_execution,false);
 const noSource=projectManagerSimulatedHarvestDecisionHoldV1({technical_reference:null,raw_hold_reason:'HARVEST_RAW_SOURCE_ADMISSION_REQUIRED'});
 assert.equal(noSource.reason,'HARVEST_RAW_SOURCE_ADMISSION_REQUIRED');assert.equal(noSource.technical_review_sha256,null);
 const earlier=projectManagerSimulatedHarvestTechnicalReviewV1(reviewInputs(await makeInput(80)));
 assert.equal(projectManagerSimulatedHarvestDecisionHoldV1({technical_reference:earlier}).reason,'SIMULATED_MATURITY_MODEL_NOT_RESOLVED');
 for(const forged of [{...r,result_sha256:'0'.repeat(64)},{...r,action_authority:true}]){
  const v=projectManagerSimulatedHarvestDecisionHoldV1({technical_reference:forged as typeof r});assert.equal(v.status,'HOLD');assert.equal(v.technical_review_sha256,null);assert.equal(v.modeled_harvest_mass_kg,null);
 }
});
