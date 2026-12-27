import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import {admitSimulatedScenarioObservationV1 as admit,simulatedScenarioCalendarDigestV1 as cd,validateSimulatedScenarioHistoryIntegrityV1 as valid,type SimulatedScenarioCalendarV1,type SimulatedScenarioEventV1,type AdmitSimulatedScenarioInputV1} from './manager_simulated_scenario_calendar_v1.js';
import type {ObservedSimulatedMeasureReceiptV1} from './manager_simulated_measure_receipt_v1.js';
const scope={tenant_id:'tenant',project_id:'project',group_id:'group',field_id:'field',season_id:'season',program_id:'program'},f={test_only:true,production_hold:true,physical_execution:false,action_authority:false} as const;
const c:SimulatedScenarioCalendarV1={...f,scope,program_fact_id:'program-fact',crop_code:'CORN',scenario_ref:'calendar-test',start_day:'2030-03-01',end_day:'2030-10-31',bindings:[{device_id:'soil',source:'sim',max_age_ms:1000,modeled_day_metric:'modeled_day',calendar_sha256_metric:'calendar_sha256',observations:[{metric:'water',unit:'pct'}]},{device_id:'seeder',source:'sim',max_age_ms:1000,modeled_day_metric:'modeled_day',calendar_sha256_metric:'calendar_sha256',observations:[{metric:'token',unit:'sha256'},{metric:'amount',unit:'seed'}]}]};
const hash=cd(c),window={...f,scope,program_fact_id:c.program_fact_id,approval_ref:'approval',not_before_ms:100,valid_until_ms:10000};
function row(device:string,metric:string,unit:string,value:boolean|string|number,t:number){
 const d=createHash('sha256').update([scope.tenant_id,device,metric,t].join('|')).digest('hex');
 return {fact_id:'raw_'+d,source:'sim',record_json:{type:'raw_telemetry_v1',schema_version:1,entity:{tenant_id:scope.tenant_id,device_id:device},occurred_at:new Date(t).toISOString(),payload:{telemetry_id:d,source:'sim',metric,unit,value,ts_ms:t,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG'}}};
}
function ev(t:number,d:string,device='soil',obs=[row(device,'water','pct',20,t)]):SimulatedScenarioEventV1{return {source_event_ref:obs[0].fact_id,primary_raw_fact_id:obs[0].fact_id,device_id:device,modeled_day:d,wall_observed_at_ms:t,binding:{tenant_id:scope.tenant_id,field_id:scope.field_id,device_id:device,bound_at_ms:100},rows:[...obs,row(device,'modeled_day','ISO_DATE',d,t),row(device,'calendar_sha256','sha256',hash,t)],kind:'OBSERVATION'};}
const input=(event:SimulatedScenarioEventV1,prior:AdmitSimulatedScenarioInputV1['prior']=null,extra:Partial<AdmitSimulatedScenarioInputV1>={}):AdmitSimulatedScenarioInputV1=>({calendar:c,expected_calendar_sha256:hash,window,wall_now_ms:900,grant_current:true,as_of_modeled_day:'2030-05-01',prior,event,...extra});
test('calendar day distinct from wall clock, monotonic same day and canonical replay, stale or expired grant hold',()=>{
 const a=admit(input(ev(200,'2030-03-01')));assert.equal(a.status,'ADMITTED');if(a.status!=='ADMITTED')return;
 assert.equal(a.admission.modeled_day,'2030-03-01');assert.equal(a.admission.wall_observed_at_ms,200);
 const b=admit(input(ev(300,'2030-03-01'),a.history));assert.equal(b.status,'ADMITTED');if(b.status!=='ADMITTED')return;
 const d=admit(input(ev(400,'2030-03-02'),b.history));assert.equal(d.status,'ADMITTED');if(d.status!=='ADMITTED')return;
 const r=admit(input(ev(200,'2030-03-01'),JSON.parse(JSON.stringify(d.history)),{wall_now_ms:4000}));assert.equal(r.status,'REPLAY');if(r.status==='REPLAY'){assert.deepEqual(r.admission,a.admission);assert.deepEqual(r.history,d.history);}
 for(const i of [input(ev(500,'2030-03-01'),d.history),input(ev(350,'2030-03-02'),d.history),input(ev(500,'2030-06-01'),d.history),input(ev(901,'2030-03-03'),d.history),input(ev(700,'2030-03-03'),d.history,{wall_now_ms:1700}),input(ev(500,'2030-03-03'),d.history,{wall_now_ms:10000}),input(ev(500,'2030-03-03'),d.history,{grant_current:false})])assert.equal(admit(i).status,'HOLD');
 assert.equal(admit(input(ev(200,'2030-03-01'),d.history,{as_of_modeled_day:'2030-03-01'})).status,'HOLD');
 assert.equal(valid(c,d.history),true);assert.equal(valid(c,{...d.history,history_sha256:'0'.repeat(64)}),false);
});
test('metadata, foreign scope, duplicate and changed raw claim held',()=>{
 const e=ev(200,'2030-03-01'),a=admit(input(e));assert.equal(a.status,'ADMITTED');if(a.status!=='ADMITTED')return;
 const bads=[{...e,binding:{...e.binding,field_id:'other'}},{...e,rows:e.rows.slice(0,-1)},{...e,rows:[...e.rows,e.rows[0]]},{...e,modeled_day:'2030-03-02'},{...e,rows:e.rows.map((r,i)=>i===0?{...r,record_json:{...r.record_json as any,payload:{...(r.record_json as any).payload,is_simulated:false}}}:r)}];
 for(const b of bads)assert.equal(admit(input(b)).status,'HOLD');
 assert.equal(admit(input(e,null,{expected_calendar_sha256:'0'.repeat(64)})).status,'HOLD');
 assert.equal(admit(input(ev(200,'2030-03-01','soil',[row('soil','water','pct',99,200)]),a.history)).status,'HOLD');
});
test('same-program verified sowing receipt must carry exact raw pair and same prior modeled day; one sowing',()=>{
 const start=ev(200,'2030-03-01');start.source_event_ref='obs_'+createHash('sha256').update([scope.tenant_id,scope.field_id,start.device_id,'water',start.wall_observed_at_ms,start.primary_raw_fact_id].join('|')).digest('hex');const a=admit(input(start));assert.equal(a.status,'ADMITTED');if(a.status!=='ADMITTED')return;
 const raw=(d:string)=>'raw_'+d.repeat(64)+':'+d.repeat(64);
 const p={...f,scope,program_fact_id:c.program_fact_id,candidate_id:'SOWING_REFERENCE',kind:'SOWING' as const,quantity:100,quantity_unit:'SEEDS' as const,source_event_ref:start.source_event_ref,approval_ref:window.approval_ref,grant_ref:'grant',science_sha256:'a'.repeat(64),plan_semantic_sha256:'b'.repeat(64),resource_ref:'seed',resource_source_ref:'snapshot',capability_fact_ref:raw('c'),price_fact_ref:raw('d'),device_id:'seeder',device_bound_at_ms:100,currency:'EUR' as const,unit_price:.5,modeled_cost:50,consent_sha256:'e'.repeat(64),binding_sha256:'f'.repeat(64),prepared_at_ms:220,valid_until_ms:600,science_window_ref:'window',proposed_window:{start_ms:200,end_ms:600},scientific_timing_established:true as const,actual_cost:null,actual_quantity:null};
 const receipt_id='sim-measure-'+digest([Object.values(scope),p.program_fact_id,p.candidate_id,p.approval_ref,p.grant_ref]),input_sha256=digest(p),t=300;
 const obs=[row('seeder','token','sha256',input_sha256,t),row('seeder','amount','seed',100,t)];
 const receipt:ObservedSimulatedMeasureReceiptV1={...f,receipt_id,input_sha256,prepared:{...p,receipt_id,input_sha256},simulated_observed_quantity:100,quantity_unit:'SEEDS',simulated_observed_at_ms:t,simulated_receipt_refs:obs.map(r=>r.fact_id+':'+digest([r.record_json.payload.value,r.record_json.payload.unit,t])),modeled_cost:50,currency:'EUR',actual_cost:null,actual_consumption:false,native_receipt:false,formal_eligible:false};
 const e={...ev(t,'2030-03-01','seeder',obs),kind:'SOWING_RECEIPT' as const};
 assert.equal(admit(input(e,a.history)).status,'HOLD');
 assert.equal(admit(input({...e,modeled_day:'2030-03-02'},a.history,{sowing_receipt:receipt})).status,'HOLD');
 assert.equal(admit(input(e,null,{sowing_receipt:receipt})).status,'HOLD');
 const b=admit(input(e,a.history,{sowing_receipt:receipt}));assert.equal(b.status,'ADMITTED');if(b.status!=='ADMITTED')return;
 assert.equal(b.admission.actual_sowing_day,null);assert.equal(b.admission.sowing_receipt_id,receipt_id);
 assert.equal(admit(input(e,b.history,{sowing_receipt:receipt})).status,'REPLAY');
 assert.equal(admit(input({...e,source_event_ref:obs[1].fact_id,primary_raw_fact_id:obs[1].fact_id},b.history,{sowing_receipt:receipt})).status,'HOLD');
});

for(const unit of ['percent','%VWC'])test('monitor projection only exposes retained hash-bound simulated environmental readings: '+unit,async()=>{
 const {projectSimulatedEnvironmentalObservationsV1:project,simulatedEnvironmentalAdmissionsV1:select}=await import('./manager_simulated_scenario_calendar_v1.js');
 const cal={...c,bindings:[{...c.bindings[0],observations:[{metric:'soil_moisture',unit},{metric:'soil_temperature',unit:'celsius'}]}]};
 const h=cd(cal),r=row('soil','soil_moisture',unit,21,200),temp=row('soil','soil_temperature','celsius',15,200);
 const e=ev(200,'2030-03-01','soil',[r,temp]);e.rows=e.rows.map(x=>x.fact_id===e.rows.at(-1)?.fact_id?row('soil','calendar_sha256','sha256',h,200):x);
 const a=admit(input(e,null,{calendar:cal,expected_calendar_sha256:h}));assert.equal(a.status,'ADMITTED');if(a.status!=='ADMITTED')return;
 assert.equal(select(cal,a.history).length,1);
 const result=project(cal,a.history,e.rows);assert.equal(result.observations.length,2);assert.equal(result.source_lane,'SIMULATED_DEV_ONLY');assert.equal(result.action_authority,false);
 assert.equal(result.observations.find(x=>x.metric==='soil_moisture')?.value,21);assert.equal(result.observations.find(x=>x.metric==='soil_moisture')?.unit,unit);
 const altered={...r,record_json:{...r.record_json,payload:{...r.record_json.payload,value:99}}};
 assert.equal(project(cal,a.history,[altered]).observations.length,0);
 assert.equal(project(cal,{...a.history,history_sha256:'0'.repeat(64)},e.rows).observations.length,0);
 const real={...r,record_json:{...r.record_json,payload:{...r.record_json.payload,is_simulated:false}}};
 assert.equal(project(cal,a.history,[real]).observations.length,0);
});
