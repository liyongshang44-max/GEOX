// Executed only as a disposable TEST_ONLY child of the browser acceptance.
// All inputs are the parent's synthetic PGlite directory and explicit policy.
// No network listener, provider request, real customer data, or device control.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,openSync,closeSync,fsyncSync,renameSync,realpathSync,existsSync,mkdirSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {nativeScienceJourneyFixture} from './manager_native_science_journey_fixture.mjs';
import {createNativeAutonomousReaderFixture} from './manager_autonomous_native_authority_fixture.mjs';
import {startManagerAutonomousNativeHostV1} from '../src/services/manager_autonomous_native_host_v1.ts';
import {ingestTelemetryV1} from '../src/services/telemetry_ingest_service_v1.ts';

const file=realpathSync(process.argv[2]),root=dirname(file),stage=process.argv[3];
assert(['first','resume'].includes(stage));assert.equal(file,join(root,'TEST_ONLY-native-process-input.json'));
const from=(name,other=null)=>{const p=join(root,name);return existsSync(p)?JSON.parse(readFileSync(p,'utf8')):other;};
const save=(name,value)=>{
 const path=join(root,name),temp=path+'.tmp-'+process.pid;
 const fd=openSync(temp,'wx',0o600);
 try{writeFileSync(fd,JSON.stringify(value,null,2));fsyncSync(fd);}finally{closeSync(fd);}
 renameSync(temp,path);const d=openSync(root,'r');try{fsyncSync(d);}finally{closeSync(d);}
};
const input=JSON.parse(readFileSync(file,'utf8'));
assert(input.test_only===true&&input.production_hold===true&&input.actual_customer_acceptance===false&&input.scope.field_id===input.profile.field_id);
assert.equal(input.dbPath,join(root,'TEST_ONLY-native-process-db'));assert.equal(realpathSync(input.dbPath),input.dbPath);
assert(input.delegation.valid_until_ms>Date.now()&&input.delegation.valid_until_ms-Date.now()<3600000);
const {PGlite}=await import(pathToFileURL(process.env.GEOX_TEST_SOWING_PGLITE_MODULE).href);
const db=new PGlite(input.dbPath);
const query=async(sql,values)=>{const r=await db.query(sql,values);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
let queue=Promise.resolve();
const pool={query,connect:async()=>{const prior=queue;let release;queue=new Promise(ok=>{release=ok;});await prior;return {query,release};}};
const {scope,p,profile,subject,expires,delegation}=input;
const owner=from('TEST_ONLY-native-process-policy.json',input.owner);
const native=nativeScienceJourneyFixture({A:scope.field_id,profile,subject,expires,query,includePK:true,restoredTestState:from('TEST_ONLY-native-process-sources.json',input.nativeState)});
let unavailable=false,notify=null,host=null,hostError=null,initialEvent=null,available=stage==='first'?1000:7000;
const sources={...native.sources,async select(...args){if(unavailable)throw Error('TEST_ONLY-source-disconnected');return native.sources.select(...args);}};
const service=createNativeAutonomousReaderFixture({pool,scope,programFactId:p.fact_id,delegation,readOwner:()=>owner,sources,profile});
const waitFor=async predicate=>{const until=Date.now()+12000;while(!predicate()&&!hostError&&Date.now()<until)await new Promise(r=>setTimeout(r,15));assert.equal(hostError,null);assert(predicate(),'AUTONOMOUS_NATIVE_PROCESS_TIMEOUT');};
const checkpoints=()=>from('TEST_ONLY-native-process-checkpoints.json',{history:[],current:null});
const receipts=()=>from('TEST_ONLY-native-process-receipt.json');
const outcomes=()=>from('TEST_ONLY-native-process-outcomes.json',[]);
const sourceEvents=()=>from('TEST_ONLY-native-process-observations.json',[]);
const count=async()=>Number((await query("SELECT count(*)::int n FROM public.facts WHERE source LIKE 'manager/field-program/%'")).rows[0].n);
assert.equal(await count(),input.baseFactCount);
let lastTs=sourceEvents().at(-1)?.observed_at_ms??0;
const observation=async(n,soilPct)=>{
 assert(await service.grantCurrent());
 const ts=Math.max(Date.now(),lastTs+1);lastTs=ts;
 const ctx={source:'autonomous-isolated-native-simulator',...profile.scope,field_id:scope.field_id,quality_flags:['OK','SIMULATED_DEV_ONLY'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'};
 const station=await ingestTelemetryV1(pool,{tenant_id:scope.tenant_id,device_id:'TEST_ONLY-weather-station',metric:'air_temperature',value:24,unit:'celsius',ts_ms:ts},ctx);
 const soil=await ingestTelemetryV1(pool,{tenant_id:scope.tenant_id,device_id:'TEST_ONLY-rootzone-scenario-probe',metric:'soil_moisture',value:soilPct,unit:'percent',ts_ms:ts},ctx);
 const observed=(await query('SELECT record_json FROM public.facts WHERE fact_id=$1',[soil.observation.fact_id])).rows[0].record_json;
 assert.equal(observed.payload.source_lane,'SIMULATED_DEV_ONLY');assert.equal(observed.payload.formal_eligible,false);assert.equal(observed.entity.field_id,scope.field_id);
 const depletion=Math.round((30-soilPct)*10);await native.activate(p,n,depletion);
 save('TEST_ONLY-native-process-sources.json',native.exportTestState());
 save('TEST_ONLY-native-process-observations.json',[...sourceEvents(),{station:station.observation.fact_id,soil:soil.observation.fact_id,observed_at_ms:ts,synthetic_depletion_mm:depletion,test_only:true,formal_eligible:false}]);
 return soil.observation.fact_id;
};
// Virtual projected duration is separately approved synthetic scenario time.
// The live service delegation still expires within three minutes and guards every read/application.
assert(Number.isSafeInteger(input.virtualScenarioValidUntil)&&input.virtualScenarioValidUntil>Date.now()&&input.virtualScenarioValidUntil-Date.now()<24*3600000);
const seasonPlanning=process.env.GEOX_TEST_AUTONOMOUS_SEASON_PLAN==='1';
const planning=seasonPlanning?{mode:'TEST_ONLY',async readSimulatedResources({scope:requested,program_fact_id,candidate_ids}){
 assert.deepEqual(requested,scope);assert.equal(program_fact_id,p.fact_id);
 const now=Date.now(),stocks={
  N_BASE_REFERENCE:{resource_ref:'TEST_ONLY-virtual-N-stock',available_quantity:available<7000?100:10000,quantity_unit:'KG_PRODUCT'},
  N_TOP_REFERENCE:{resource_ref:'TEST_ONLY-virtual-N-stock',available_quantity:available<7000?100:10000,quantity_unit:'KG_PRODUCT'},
  P_BASE_REFERENCE:{resource_ref:'TEST_ONLY-virtual-P-stock',available_quantity:10000,quantity_unit:'KG_PRODUCT'},
  IRRIGATION_REVIEW:{resource_ref:'TEST_ONLY-virtual-reservoir',available_quantity:available,quantity_unit:'M3_GROSS'}
 };
 return {scope:requested,program_fact_id,source_ref:'TEST_ONLY-stock-reading-'+now,observed_at_ms:now,valid_until_ms:now+60000,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,
  rows:candidate_ids.filter(id=>Object.hasOwn(stocks,id)).map(id=>({candidate_id:id,...stocks[id],duration_ms:null,windows:[]}))};
}}:undefined;
const modelGrant={scope,approval_ref:delegation.approval_ref,grant_ref:'TEST_ONLY-virtual-farm-irrigation-policy',valid_until_ms:input.virtualScenarioValidUntil,
 evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',physical_execution:false,production_hold:true,allowed_gross_depth_mm:30,area_m2:200000,flow_lpm:12500,efficiency:.8,
 available_water_m3:7000,water_price_currency:'EUR',water_price_per_m3:.23,resource_ref:'TEST_ONLY-reservoir-availability',price_ref:'TEST_ONLY-price-voucher',binding_ref:'virtual-pump-binding',device_id:'virtual-pump',valve_id:'virtual-valve'};
let appliedCount=from('TEST_ONLY-native-process-effect.json')?1:0;
try{
 if(stage==='first'){
  assert.equal(checkpoints().current,null);assert.equal(receipts(),null);assert.equal(sourceEvents().length,0);
  await db.exec(readFileSync(new URL('../db/migrations/2026_06_06_c8_formal_e2e_telemetry_projection_v1.sql',import.meta.url),'utf8'));
  await db.exec('CREATE TABLE IF NOT EXISTS device_status_index_v1(tenant_id text,device_id text,last_telemetry_ts_ms bigint,last_heartbeat_ts_ms bigint,battery_percent int,rssi_dbm int,fw_ver text,updated_ts_ms bigint,PRIMARY KEY(tenant_id,device_id))');
  initialEvent=await observation(2,25);
 }else{
  assert(checkpoints().current?.state==='REVIEW_REQUIRED'&&receipts()?.status==='RECORDED');
  assert.equal(from('TEST_ONLY-native-process-effect.json'),null);
  assert.notEqual(from('TEST_ONLY-native-process-first-ready.json').credential_ref,service.credentialRef);
 }
 host=await startManagerAutonomousNativeHostV1({mode:'TEST_ONLY',production_hold:true,reader:{...service.readerConfig,...(planning?{planning}: {})},approval_ref:delegation.approval_ref,valid_until_ms:delegation.valid_until_ms,interval_ms:1000,
  ports:{
   clock:Date.now,
   checkpoint:{
    async readCheckpoint(){return checkpoints().current;},
    async persist(expected,next){const last=checkpoints();assert.equal(last.current?.revision??0,expected);save('TEST_ONLY-native-process-checkpoints.json',{history:[...last.history,next],current:next});}
   },
   virtual:{
    clock:Date.now,grantCurrent:async g=>g.grant_ref===modelGrant.grant_ref&&await service.grantCurrent(),
    async claim(id){const existing=receipts();if(existing)return existing.receipt_id===id&&existing.status==='RECORDED'?{status:'RECORDED',receipt:existing.receipt}:{status:'UNKNOWN'};
     save('TEST_ONLY-native-process-receipt.json',{status:'CLAIMED',receipt_id:id});return {status:'CLAIMED'};},
    async finish(receipt){const existing=receipts();assert.equal(existing?.status,'CLAIMED');assert.equal(existing?.receipt_id,receipt.receipt_id);save('TEST_ONLY-native-process-receipt.json',{status:'RECORDED',receipt_id:receipt.receipt_id,receipt,model_runs:1});}
   },
   async resolveVirtualInputs(decision){
    const fresh=await service.readSnapshot(),pv=fresh.production_plan.sources.current_science_preview,m=pv.irrigation_method_comparison;
    assert.equal(fresh.program_fact_id,decision.program_fact_id);
    const selected=m.options.find(x=>x.facility_ref==='test-facility'&&x.gross_upper_bound_mm===87.5);assert(selected);assert.equal(m.plan_daily_limit_mm,85);
    return {bound:{program_fact_id:decision.program_fact_id,candidate_id:'IRRIGATION_REVIEW',action_authority:false,test_only:true,gross_upper_bound_mm:selected.gross_upper_bound_mm,plan_daily_limit_mm:m.plan_daily_limit_mm,facility_ref:selected.facility_ref},grant:{...modelGrant,available_water_m3:available}};
   },
   async applyModeledReceipt(receipt){
    // FIRST intentionally stops short of application; the parent actually
    // terminates this process. RESUME must consume the persisted receipt once.
    if(stage==='first')return null;
    const previous=from('TEST_ONLY-native-process-effect.json');
    if(previous){assert.equal(previous.receipt_id,receipt.receipt_id);return previous.observation_ref;}
    assert.equal(receipts().receipt_id,receipt.receipt_id);
    const effective=receipt.simulation.effective_target_l/modelGrant.area_m2,after=70-effective;
    assert.equal(after,46);const ref=await observation(4,30-after/10);
    appliedCount++;save('TEST_ONLY-native-process-effect.json',{receipt_id:receipt.receipt_id,observation_ref:ref,before_mm:70,modeled_effective_mm:effective,after_mm:after,simulated:true,actual_field_effect:null});
    return ref;
   },
   subscribe(fn){assert.equal(notify,null);notify=fn;if(initialEvent)notify(initialEvent);return ()=>{notify=null;};},
   onOutcome(result){save('TEST_ONLY-native-process-outcomes.json',[...outcomes(),{status:result.status,reason:result.reason??null,receipt_id:result.receipt?.receipt_id??null}]);},
   onError(e){hostError=e;}
  }
 });
 if(stage==='first'){
  await waitFor(()=>checkpoints().history.filter(x=>x.state==='WAIT').length>=2);
  notify(await observation(3,23));await waitFor(()=>outcomes().some(x=>x.reason==='SIMULATED_WATER_SHORTFALL'));assert.equal(receipts(),null);
  available=7000;notify('TEST_ONLY-virtual-reservoir-updated');await waitFor(()=>receipts()?.status==='RECORDED'&&outcomes().some(x=>x.status==='SIMULATED'));await host.settled();
  const receipt=receipts().receipt;assert.equal(receipt.cost.modeled_total,1380);assert.equal(receipt.cost.actual_cost,null);
  save('TEST_ONLY-native-process-first-ready.json',{pid:process.pid,credential_ref:service.credentialRef,receipt_id:receipt.receipt_id,model_runs:1,actual_customer_acceptance:false,production_hold:true,test_only:true});
  // Intentionally stay alive until actual external interruption; no graceful
  // close/reopen function can stand in for this process-boundary test.
  await host.closed;
  throw Error('EXPECTED_PROCESS_INTERRUPTION_NOT_OBSERVED');
 }
 await waitFor(()=>checkpoints().current?.state==='WAIT'&&from('TEST_ONLY-native-process-effect.json')!==null);await host.settled();
 assert(outcomes().some(x=>x.status==='REPLAY'));assert.equal(receipts().model_runs,1);assert.equal(appliedCount,1);
 unavailable=true;notify('synthetic-disconnected');await waitFor(()=>checkpoints().current?.reason==='SOURCE_OR_CONNECTION_UNAVAILABLE');
 unavailable=false;const next=await observation(5,25.4);notify(next);await waitFor(()=>checkpoints().current?.source_event_ref===next&&checkpoints().current?.state==='WAIT');
 owner.autonomous_service_grant.status='REVOKED';owner.revision++;save('TEST_ONLY-native-process-policy.json',owner);
 notify('synthetic-revoked');const terminal=await host.closed;await host.settled();assert.equal(terminal.reason,'AUTHORITY_REVOKED');assert.equal(checkpoints().current.state,'STOPPED');
 const after=await count();assert.equal(after,input.baseFactCount);assert.equal(sourceEvents().length,4);assert.equal(receipts().model_runs,1);assert.equal(appliedCount,1);assert.equal(notify,null);
 const planHistory=checkpoints().history.filter(x=>x.plan_review).map(x=>x.plan_review);
 if(seasonPlanning){
  assert(planHistory.some(x=>x.lines.length>=2),'MULTIPLE_REFERENCE_CANDIDATES_REQUIRED');
  assert(planHistory.some(x=>x.lines.some(l=>l.candidate_id==='N_BASE_REFERENCE'&&l.status==='HOLD_SHORTFALL')));
  assert(planHistory.some(x=>x.changes.some(c=>c.candidate_id==='N_BASE_REFERENCE'&&c.kind==='UPDATED')));
  assert(planHistory.some(x=>x.lines.some(l=>l.candidate_id==='IRRIGATION_REVIEW'&&l.status==='AWAIT_QUANTITY')));
  assert(planHistory.some(x=>x.changes.some(c=>c.candidate_id==='IRRIGATION_REVIEW'&&c.kind==='REMOVED')));
  assert(planHistory.some((x,i)=>i>0&&x.revision===planHistory[i-1].revision&&x.changes.length===0));
  assert(planHistory.every(x=>x.program_fact_id===p.fact_id&&x.action_authority===false&&x.physical_execution===false&&x.test_only===true));
  assert.equal(checkpoints().current.plan_review,null,'REVOKED_PLAN_VIEW_MUST_BE_CLEARED');assert.equal(checkpoints().current.last_plan_review,null,'REVOKED_PRIOR_PLAN_MUST_BE_CLEARED');
  assert(planHistory.every((x,i)=>i===0||x.revision>=planHistory[i-1].revision),'PLAN_REVISION_RESET_AFTER_SOURCE_OUTAGE');
  assert.equal(planHistory.at(-1).revision,planHistory.at(-2).revision,'UNCHANGED_RECOVERY_MUST_NOT_REVISE_PLAN');
  console.log('PASS_AUTONOMOUS_MULTI_MEASURE_REFERENCE_REVISION_WITH_RESOURCE_CHANGE_TEST_ONLY');
 }
 save('TEST_ONLY-native-process-final.json',{test_only:true,...(seasonPlanning?{autonomous_season_plan:planHistory}:{}),physical_execution:false,production_hold:true,actual_customer_acceptance:false,manager_browser_closed:true,manager_session_logged_out:true,actual_process_restart:true,first_pid:from('TEST_ONLY-native-process-first-ready.json').pid,resumed_pid:process.pid,service_credential_changed:true,native_internal_read:true,formal_service_identity_fixture:true,
 interactive_operations_after_setup:0,history:checkpoints().history,sourceEvents:sourceEvents(),receipt:receipts().receipt,model_runs:1,modeled_effect_applications:1,effect:from('TEST_ONLY-native-process-effect.json'),baseFactCount:input.baseFactCount,afterFactCount:after,native_BLine_receipt:false,actual_operating_fact_written:false,terminal});
 console.log('PASS_NATIVE_AUTONOMOUS_PROCESS_CRASH_RECOVERY_AND_NEXT_OBSERVATION_TEST_ONLY');
}finally{await host?.stop();await service.close();await db.close();}
