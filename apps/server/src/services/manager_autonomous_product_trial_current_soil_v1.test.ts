import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import type {PoolClient} from 'pg';
import {verifyManagerAutonomousCurrentSoilAdmissionV1 as verify,readPreparedHarvestReferenceScopeCurrentV1 as harvestScope,readReturnedEngineeringReferenceScopeCurrentV1 as returnedScope} from './manager_autonomous_product_trial_v1.js';
import {admitSimulatedScenarioObservationV1 as admit,simulatedScenarioCalendarDigestV1 as hash,type SimulatedScenarioCalendarV1} from './manager_simulated_scenario_calendar_v1.js';
const scope={tenant_id:'tenant',project_id:'project',group_id:'group',field_id:'field',season_id:'season',program_id:'program'},f={test_only:true,production_hold:true,physical_execution:false,action_authority:false} as const;
const c:SimulatedScenarioCalendarV1={...f,scope,program_fact_id:'fact',crop_code:'CORN',scenario_ref:'test',start_day:'2030-01-01',end_day:'2030-12-31',bindings:[{device_id:'independent-root-probe',source:'sim',max_age_ms:500,modeled_day_metric:'day',calendar_sha256_metric:'calendar',observations:[{metric:'soil_moisture',unit:'%VWC'}]}]};
const device=c.bindings[0].device_id,day='2030-06-01',t=200;
function fixture(){
 const raw=(metric:string,unit:string,value:number|string)=>{
  const id=createHash('sha256').update([scope.tenant_id,device,metric,t].join('|')).digest('hex');
  return {fact_id:'raw_'+id,source:'sim',record_json:{type:'raw_telemetry_v1',schema_version:1,entity:{tenant_id:scope.tenant_id,device_id:device},occurred_at:new Date(t).toISOString(),payload:{telemetry_id:id,source:'sim',metric,unit,value,ts_ms:t,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG'}}};
 };
 const r=raw('soil_moisture','%VWC',23),rows=[r,raw('day','ISO_DATE',day),raw('calendar','sha256',hash(c))];
 const a=admit({calendar:c,expected_calendar_sha256:hash(c),window:{...f,scope,program_fact_id:c.program_fact_id,approval_ref:'approval',not_before_ms:10,valid_until_ms:2000},wall_now_ms:250,grant_current:true,as_of_modeled_day:day,prior:null,
  event:{source_event_ref:r.fact_id,primary_raw_fact_id:r.fact_id,device_id:device,modeled_day:day,wall_observed_at_ms:t,binding:{tenant_id:scope.tenant_id,field_id:scope.field_id,device_id:device,bound_at_ms:10},rows,kind:'OBSERVATION'}});
 assert.equal(a.status,'ADMITTED');if(a.status!=='ADMITTED')throw Error('admission');
 const state={binding:[{tenant_id:scope.tenant_id,field_id:scope.field_id,device_id:device,bound_ts_ms:10}],rows:[r]};
 const db={async query(sql:string){return {rows:sql.includes('device_binding_index_v1')?state.binding:state.rows};}} as unknown as Pick<PoolClient,'query'>;
 return {db,state,r,a:a.admission};
}
test('same cached soil admission loses model eligibility immediately on rebind or withdrawal',async()=>{
 const {db,state,a}=fixture();assert(await verify(db,c,a,250));
 state.binding[0].bound_ts_ms=251;assert.equal(await verify(db,c,a,252),false);
 state.binding=[];assert.equal(await verify(db,c,a,253),false);
});
test('source custody, value mutation and expiry all fail closed without consulting a new observation',async()=>{
 const {db,r,a}=fixture();assert(await verify(db,c,a,250));r.record_json.payload.source='foreign';assert.equal(await verify(db,c,a,251),false);
 r.record_json.payload.source='sim';r.record_json.payload.value=24;assert.equal(await verify(db,c,a,252),false);
 r.record_json.payload.value=23;assert(await verify(db,c,a,253));assert.equal(await verify(db,c,a,700),false);
});

test('absent combined harvest worker short-circuits unrelated consent and settled origin reads, but available worker preserves every independent gate',async()=>{
 const calls:string[]=[];let prepared=false,consent=true,origin:unknown={retained:true};
 const run=(mixed=true)=>harvestScope(()=>{calls.push('prepared');return !mixed||prepared;},async()=>{calls.push('consent');return consent;},mixed?async()=>{calls.push('origin');return origin;}:undefined);
 assert.equal(await run(),false);assert.deepEqual(calls,['prepared']);
 calls.length=0;prepared=true;consent=false;assert.equal(await run(),false);assert.deepEqual(calls,['prepared','consent']);
 calls.length=0;consent=true;origin=null;assert.equal(await run(),false);assert.deepEqual(calls,['prepared','consent','origin']);
 calls.length=0;origin={retained:true};assert.equal(await run(),true);assert.deepEqual(calls,['prepared','consent','origin']);
 calls.length=0;prepared=false;assert.equal(await run(),false);assert.deepEqual(calls,['prepared']);
 // Original non-mixed engineering path still checks consent without any
 // required harvest worker or native settled sowing origin.
 calls.length=0;assert.equal(await run(false),true);assert.deepEqual(calls,['prepared','consent']);
 // The exhaustion path has no initial origin read, but still checks consent
 // whenever the independently current worker is present.
 calls.length=0;assert.equal(await harvestScope(()=>false,async()=>{calls.push('consent');return true;}),false);assert.equal(calls.length,0);
 calls.length=0;assert.equal(await harvestScope(()=>true,async()=>{calls.push('consent');return false;}),false);assert.deepEqual(calls,['consent']);
});

test('empty engineering provider preserves consent lifecycle check but omits only the final origin read',async()=>{
 const calls:string[]=[];let consent=true,origin:unknown={retained:true};
 const run=(rows:unknown,mixed=true)=>returnedScope(rows,async()=>{calls.push('consent');return consent;},mixed?async()=>{calls.push('origin');return origin;}:undefined);
 assert.equal(await run([]),false);assert.deepEqual(calls,['consent']);
 calls.length=0;consent=false;assert.equal(await run([]),false);assert.deepEqual(calls,['consent']);
 calls.length=0;consent=true;assert.equal(await run([{candidate_id:'HARVEST'}]),true);assert.deepEqual(calls,['consent','origin']);
 calls.length=0;origin=null;assert.equal(await run([{candidate_id:'HARVEST'}]),false);assert.deepEqual(calls,['consent','origin']);
 calls.length=0;assert.equal(await run(undefined),false);assert.deepEqual(calls,['consent','origin']);
 calls.length=0;assert.equal(await run([{}],false),true);assert.deepEqual(calls,['consent']);
});
