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
test('verified modeled sowing anchors simulated GDU and R5/R6 progression without actual stage authority',async()=>{
 const input=await makeInput(80),r=projectManagerModeledSowingThermalV1(input);
 if(r.status!=='SIMULATED_THERMAL_MODEL_REFERENCE')throw Error(r.reason);
 assert.equal(r.modeled_sowing_date,'2027-04-01');assert.equal(r.stage.resolved_biological_stage,'R5_DENT_OR_LATER_PRE_R6_MODEL_ESTIMATE');
 assert.equal(r.bounds.lower_gdu,1422);assert.equal(r.bounds.upper_gdu,1440);assert.equal(r.stage_authority,null);assert.equal(r.actual_sowing_established,false);assert.equal(r.observed_phenology,false);assert.equal(r.physical_execution,false);assert.equal(r.harvest_schedule_established,false);
 const matureInput={...input,calendar:{...input.calendar,logical_as_of:sid(91)},history:history(91)},m=projectManagerModeledSowingThermalV1(matureInput);
 if(m.status!=='SIMULATED_THERMAL_MODEL_REFERENCE')throw Error(m.reason);
 assert.equal(m.stage.resolved_biological_stage,'R6_OR_LATER_MODEL_ESTIMATE');assert.equal(m.actual_sowing_established,false);assert.equal(m.harvest_schedule_established,false);
 const overlapInput={...input,calendar:{...input.calendar,logical_as_of:sid(89)},history:history(89)},o=projectManagerModeledSowingThermalV1(overlapInput);
 if(o.status!=='SIMULATED_THERMAL_MODEL_REFERENCE')throw Error(o.reason);
 assert.equal(o.stage.resolved_biological_stage,null);assert.equal(o.stage.candidate_biological_stages.length,2);
 assert.deepEqual(projectManagerModeledSowingThermalV1(matureInput),m);
});
test('fails closed on foreign, tampered or non-sowing receipt, future/missing/tied dates, foreign source and policy, actual/non-isolated claims',async()=>{
 const i=await makeInput(80),chk=(x:any)=>assert.equal(projectManagerModeledSowingThermalV1(x).status,'HOLD');
 chk({...i,scope:{...scope,field_id:'other'}});chk({...i,receipt:{...i.receipt,simulated_observed_at_ms:now+86400000}});chk(await makeInput(80,'BASE_FERTILIZATION'));
 chk({...i,test_only:false});chk({...i,physical_execution:true});chk({...i,calendar:{...i.calendar,logical_as_of:sid(0)}});chk({...i,calendar:{...i.calendar,logical_as_of:sid(200)}});
 const {content_sha256:_h,...h}=i.history,{content_sha256:_p,...p}=i.policy;
 chk({...i,history:{...i.history,days:i.history.days.slice(1)}});chk({...i,history:signed({...h,days:h.days.slice(1)})});
 chk({...i,history:signed({...h,days:[...h.days.slice(0,-1),{...h.days.at(-1)!,local_date:sid(80).slice(0,10)}]})});
 chk({...i,history:signed({...h,days:[...h.days.slice(0,-1),{...h.days.at(-1)!,available_at:sid(79)}]})});
 chk({...i,history:signed({...h,days:[...h.days.slice(0,-1),{...h.days.at(-1)!,local_date:h.days[0].local_date}]})});
 chk({...i,history:signed({...h,scope:{...scope,field_id:'other'}})});
 chk({...i,policy:signed({...p,cultivar_id:'other'})});chk({...i,policy:signed({...p,available_at:sid(81)})});
});

test('simulated sowing day comes from the verified calendar admission, never wall-clock receipt date',async()=>{
 const i=await makeInput(80);
 const shift=(s:string)=>s.replace('2027-','2040-');
 const {content_sha256:_h,...h}=i.history,{content_sha256:_p,...p}=i.policy;
 const shifted={...i,season_start:shift(i.season_start),season_end:shift(i.season_end),calendar:{...i.calendar,modeled_sowing_day:shift(i.calendar.modeled_sowing_day),logical_as_of:shift(i.calendar.logical_as_of)},history:signed({...h,available_at:shift(h.available_at),days:h.days.map(d=>({...d,local_date:shift(d.local_date),available_at:shift(d.available_at)}))}),policy:signed({...p,available_at:shift(p.available_at)})};
 const r=projectManagerModeledSowingThermalV1(shifted);if(r.status!=='SIMULATED_THERMAL_MODEL_REFERENCE')throw Error(r.reason);assert.equal(r.modeled_sowing_date,'2040-04-01');assert.equal(r.modeled_sowing_receipt.simulated_observed_at_ms,i.receipt.simulated_observed_at_ms);assert.equal(r.stage.resolved_biological_stage,'R5_DENT_OR_LATER_PRE_R6_MODEL_ESTIMATE');
});
