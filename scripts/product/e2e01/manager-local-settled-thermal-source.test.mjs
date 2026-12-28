import assert from 'node:assert/strict';
import test from 'node:test';
import {digest,sha256} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {nextSettledModeledThermalDayV1 as next,readSettledModeledThermalDayV1 as readDay,prepareManagerLocalSettledThermalSourceV1 as prepare,projectManagerSettledModeledThermalReferenceV1 as project} from './manager-local-settled-thermal-source.mjs';
const now=Date.now(),settled=now-100000,interval=1000;
const scope={tenant_id:'T',project_id:'P',group_id:'G',field_id:'F',season_id:'S',program_id:'program',program_fact_id:'plan-fact'};
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false,source_lane:'SIMULATED_DEV_ONLY'};
const source_semantics='INDEPENDENT_POST_SETTLEMENT_MODELED_ENVIRONMENT_NOT_ACTUAL_WEATHER',weather_device_id='weather-device';
const world={scope,approval_ref:'independent-weather-owner',approved_at_ms:settled-1000,valid_until_ms:now+3600000,mode:'TEST_ONLY',...flags,source_semantics,weather_device_id,model_start_day:'2035-03-01',model_end_day:'2035-04-01',day_interval_ms:interval,max_age_ms:120000,daily_extrema:[{min_temp_f:60,max_temp_f:76},null,{min_temp_f:55,max_temp_f:75}]};
const base={world,settled_at_ms:settled,retained_count:0};
test('model time starts only after settled custody + independently elapsed day; missing observation never guessed',()=>{
 assert.equal(next({...base,wall_now_ms:settled-1}),null);
 assert.equal(next({...base,wall_now_ms:settled+999}),null);
 const one=next({...base,wall_now_ms:settled+interval});assert.deepEqual(one,{ordinal:1,logical_day:'2035-03-01',due_at_ms:settled+interval,min_temp_f:60,max_temp_f:76});
 assert.equal(next({...base,retained_count:1,wall_now_ms:settled+100*interval}),null);
 assert.equal(next({...base,wall_now_ms:settled+100*interval}).ordinal,1);
});
test('unknown or revoked independent provider cannot produce model history or select phase',async()=>{
 const consent={scope,owner_ref:'owner',approval_ref:'consent',generic_capability_set_approval_ref:'combined',generic_sowing_approval_ref:'sow',generic_model_approval_ref:'water',created_at_ms:settled-10000,valid_until_ms:now+300000,test_only:true,production_hold:true,physical_execution:false};
 let reads=0;const writerPool={query(){throw Error('not authorized');}},readerPool={query(){throw Error('not authorized');}};
 const params={scope,consent,writerPool,readerPool,current:()=>false,sourceCurrent:()=>false,readCurrentSowingReceipt:()=>{reads++;return null;},readModeledSowingEffectProof:()=>null,readDeviceBinding:()=>null,readCurrentThermalIdentity:()=>null,worldAdmission:world};
 const source=prepare(params);assert.equal(await source.refresh(),null);assert.equal(await source.readCurrentSettledThermalHistory(),null);assert.equal(reads,0);source.close();
 for(const w of [{...world,approval_ref:'combined'},{...world,stage:'R5'},{...world,physical_execution:true}])assert.throws(()=>prepare({...params,worldAdmission:w}),/INDEPENDENT_SOURCE_ADMISSION_REQUIRED/);
 assert.equal(project({snapshot:null,catalog:[],wall_as_of_ms:now,assertCurrent:()=>true}),null);
});
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
test('actual isolated PG readback requires same retained claim, result, exact raw pair, model day and source hash; no fabricated future custody', {skip:!pg},async tt=>{
 const {PGlite}=await import(pg),db=new PGlite();tt.after(()=>db.close());await db.exec('CREATE TABLE facts(fact_id text PRIMARY KEY,occurred_at timestamptz,source text,record_json jsonb)');
 const context_sha256=digest(['original settled source',scope]),binding={device_id:weather_device_id,field_bound_ts_ms:settled-1000,admitted_since_ms:settled-900,registration_fact_id:'registration',binding_fact_id:'binding',template_code:'ambient_node',skill_refs:['current-skill']};
 const t=settled+interval+10,retained=t+200,expected=next({...base,wall_now_ms:t});
 const metrics=[['daily_min_temp_f','degF',60],['daily_max_temp_f','degF',76],['modeled_source_day','ISO_DATE',expected.logical_day],['modeled_source_context_sha256','sha256',context_sha256]];
 const factIds=metrics.map(([m])=>'raw_'+sha256([scope.tenant_id,weather_device_id,m,t].join('|'))),f='test:post-sow-thermal-'+digest([context_sha256,1]).slice(0,48);
 const body={scope,source_context_sha256:context_sha256,source_approval_ref:world.approval_ref,weather_device_id,binding_sha256:digest(binding),...expected,actual_observed_at_ms:t,raw_fact_ids:factIds,source_semantics,...flags};
 const signed=x=>({...x,content_sha256:digest(x)}),res=signed({...body,actual_retained_at_ms:retained});
 const ins=(id,at,source,record)=>db.query('INSERT INTO facts VALUES($1,$2,$3,$4::jsonb)',[id,new Date(at).toISOString(),source,JSON.stringify(record)]);
 await ins(f+'-claim',t,'test-only/independent-post-settlement-thermal/v1',{type:'modeled_post_settlement_thermal_claim_v1',payload:signed(body)});
 await ins(f,retained,'test-only/independent-post-settlement-thermal/v1',{type:'modeled_post_settlement_thermal_day_v1',payload:res});
 for(let i=0;i<metrics.length;i++){const [metric,unit,value]=metrics[i],id=factIds[i],source='device_simulator_v1';await ins(id,t,source,{type:'raw_telemetry_v1',schema_version:1,occurred_at:new Date(t).toISOString(),entity:{tenant_id:scope.tenant_id,device_id:weather_device_id},payload:{telemetry_id:id.slice(4),metric,unit,value,ts_ms:t,source,dev_source:'DEVICE_SIMULATOR_V1',source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG'}});}
 const input={db:{query(sql,args){assert.match(sql.trim(),/^SELECT /i);return db.query(sql,args);}},scope,world,context_sha256,settled_at_ms:settled,ordinal:1,binding,wall_now_ms:now};
 await db.exec('BEGIN READ ONLY');
 assert.deepEqual(await readDay(input),{status:'RETAINED',record:res});
 assert.deepEqual(await readDay({...input,ordinal:2}),{status:'MISSING'});
 for(const bad of [{wall_now_ms:retained-1},{settled_at_ms:t},{scope:{...scope,field_id:'foreign'}},{binding:{...binding,binding_fact_id:'other'}}])assert.deepEqual(await readDay({...input,...bad}),{status:'HOLD'});
 assert.equal((await db.query('SELECT count(*)::int n FROM facts')).rows[0].n,6);await db.exec('ROLLBACK');
 await db.query('DELETE FROM facts WHERE fact_id=$1',[factIds[1]]);await db.exec('BEGIN READ ONLY');assert.deepEqual(await readDay(input),{status:'HOLD'});await db.exec('ROLLBACK');
 await db.query('DELETE FROM facts WHERE fact_id=$1',[f]);await db.exec('BEGIN READ ONLY');assert.deepEqual(await readDay(input),{status:'HOLD'});await db.exec('ROLLBACK');
});
test('explicit HARVEST-only chronology is read-only and still requires current original joint placement, date and transaction proof',async()=>{
 const consent={scope,owner_ref:'owner',approval_ref:'consent',generic_capability_set_approval_ref:'combined',generic_sowing_approval_ref:'sow',generic_harvest_approval_ref:'harvest',generic_harvest_observation_approval_ref:'harvest-observation',generic_joint_side_band_p_approval_ref:'p',created_at_ms:settled-10000,valid_until_ms:now+300000,test_only:true,production_hold:true,physical_execution:false};
 let reads=0;const db=()=>({query(){reads++;throw Error('not authorized');}});
 const params={scope,consent,writerPool:db(),readerPool:db(),current:()=>false,sourceCurrent:()=>false,readCurrentSowingReceipt:()=>null,readModeledSowingEffectProof:()=>null,readDeviceBinding:()=>null,readCurrentThermalIdentity:()=>null,readOriginalModeledSowingDay:()=>world.model_start_day,readModeledJointPEffectCurrent:()=>false,readCurrentTransactionContext:()=>{reads++;return null;},worldAdmission:world};
 assert.throws(()=>prepare({...params,readModeledJointPEffectCurrent:undefined}),/ORIGINAL_SETTLEMENT_REQUIRED/);
 assert.throws(()=>prepare({...params,readOriginalModeledSowingDay:undefined}),/ORIGINAL_SETTLEMENT_REQUIRED/);
 assert.throws(()=>prepare({...params,worldAdmission:{...world,approval_ref:'harvest'}}),/INDEPENDENT_SOURCE_ADMISSION_REQUIRED/);
 assert.throws(()=>prepare({...params,consent:{...consent,generic_harvest_approval_ref:undefined}}),/INDEPENDENT_SOURCE_ADMISSION_REQUIRED/);
 const x=prepare(params);assert.equal(await x.refresh(),null);assert.equal(await x.readCurrentSettledThermalHistory(db(),{}),null);assert.equal(reads,0);x.close();
});
test('independent absolute publication gap never advances on a work receipt or missing data',async()=>{
 const {settledModeledThermalDueAtV1:due}=await import('./manager-local-settled-thermal-source.mjs');
 const scheduled={...world,publication_schedule:{semantics:'INDEPENDENT_PREDECLARED_MODELED_DAY_PUBLICATION_NOT_WORK_TRIGGERED',pause_after_count:1,resume_at_ms:settled+60000},daily_extrema:[{min_temp_f:60,max_temp_f:76},{min_temp_f:62,max_temp_f:80},null]};
 assert.equal(due({world:scheduled,settled_at_ms:settled,ordinal:1}),settled+interval);
 assert.equal(due({world:scheduled,settled_at_ms:settled,ordinal:2}),settled+60000);
 assert.equal(next({world:scheduled,settled_at_ms:settled,retained_count:1,wall_now_ms:settled+59999}),null);
 assert.equal(next({world:scheduled,settled_at_ms:settled,retained_count:1,wall_now_ms:settled+60000}).ordinal,2);
 assert.equal(next({world:scheduled,settled_at_ms:settled,retained_count:2,wall_now_ms:now+100000}),null);
 assert.equal(due({world:scheduled,settled_at_ms:settled+80000,ordinal:2}),settled+82000,'late real settlement cannot backdate model source');
 assert.equal(due({world:{...scheduled,publication_schedule:{...scheduled.publication_schedule,work_receipt_id:'forbidden'}},settled_at_ms:settled,ordinal:2}),null);
});
