import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createIsolatedAutonomousProductJournalV1} from '../src/domain/program/manager_autonomous_native_checkpoint_store_v1.ts';
import {readManagerSimulatedHarvestObservationV1,validateSimulatedHarvestObservationIntegrityV1} from '../src/services/manager_simulated_harvest_observation_v1.ts';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
test('durable simulated harvest raw observation, batch replay/conflict, price unknown and cross-consent dedup on original Program',{skip:!pg},async t=>{
 const {PGlite}=await import(pg);const db=new PGlite();t.after(()=>db.close());
 await db.exec("CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL); CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text); INSERT INTO public.field_index_v1 VALUES ('t','p','g','f'); CREATE TABLE public.device_binding_index_v1(tenant_id text,device_id text,field_id text,bound_ts_ms bigint);");
 const query=async(sql,args)=>{const r=await db.query(sql,args);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
 const pool={connect:async()=>({query,release(){}})};
 const scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'pr',program_fact_id:'prf'},scope6={...scope};delete scope6.program_fact_id;
 const program='prf',crop='CORN',start=Date.parse('2027-10-01T10:00:00Z'),until=start+3600000;
 let clock=start,current=true;
 // Only immutable, valid raw simulator records are inserted into this isolated
 // fixture. No manager harvest declaration, native receipt, command or ledger.
 const bind=(device)=>query("INSERT INTO public.device_binding_index_v1 VALUES($1,$2,$3,$4)",['t',device,'f',start-1000]);
 await bind('combine');await bind('price-board');
 const raw=async(device,source,metric,unit,value)=>{
  const telemetry_id=createHash('sha256').update(['t',device,metric,clock].join('|')).digest('hex'),fact_id='raw_'+telemetry_id,occurred_at=new Date(clock).toISOString();
  const rec={type:'raw_telemetry_v1',schema_version:1,occurred_at,entity:{tenant_id:'t',device_id:device},payload:{telemetry_id,metric,unit,value,ts_ms:clock,source,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG'}};
  await query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb)',[fact_id,occurred_at,source,JSON.stringify(rec)]);
 };
 const binding={scope:scope6,program_fact_id:program,crop_code:crop,device_id:'combine',source:'sim-scale',max_age_ms:60000,mass_metric:'grain_mass',moisture_metric:'grain_moisture',batch_token_metric:'harvest_batch',price:{device_id:'price-board',source:'sim-price',metric:'grain_price',currency:'CNY',max_age_ms:1000}};
 const read=async()=>{
  const out=await readManagerSimulatedHarvestObservationV1({scope:scope6,program_fact_id:program,crop_code:crop},{db:{query},clock:()=>clock,bindings:[binding],grantCurrent:async()=>current});
  assert.equal(out.status,'SIMULATED_OBSERVED',JSON.stringify(out));assert.equal(validateSimulatedHarvestObservationIntegrityV1(out.receipt),true);return out.receipt;
 };
 const batch=async(ref,mass,moisture)=>{
  await raw('combine','sim-scale','harvest_batch','batch_ref',ref);
  await raw('combine','sim-scale','grain_mass','kg',mass);
  await raw('combine','sim-scale','grain_moisture','pct',moisture);
  return read();
 };
 const make=(approval,overrides={})=>createIsolatedAutonomousProductJournalV1({pool,scope,actor_id:'manager',approval_ref:approval,valid_until_ms:until,max_model_water_m3:0,max_model_operations:0,work_limits:[],harvest_observation_limit:2,harvest_crop_code:crop,grantCurrent:()=>current,clock:()=>clock,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,...overrides});
 const checkpoint=(approval)=>({scope:scope6,approval_ref:approval,revision:1,source_event_ref:'harvest-observe',program_fact_id:program,state:'WAIT',reason:'TEST_ONLY_WAIT',checked_at_ms:clock,next_check_at_ms:clock+1000,candidate_ids:[],test_only:true,production_hold:true,physical_execution:false,action_authority:false});
 const readJournal=async(j)=>j.readPort.read({scope,actor_id:'manager'});
 const harvestCount=async()=>Number((await query("SELECT count(*) AS count FROM public.facts WHERE record_json#>>'{payload,kind}'='HARVEST_OBSERVATION'",[])).rows[0].count);
 const j=make('first');await j.checkpoint.persist(0,checkpoint('first'));
 await raw('price-board','sim-price','grain_price','CNY/kg',2);
 const one=await batch('batch-1',5000,14);
 assert.equal(one.modeled_revenue.modeled_total,10000);assert.equal(one.actual_harvest_kg,null);assert.equal(one.actual_revenue,null);
 assert.equal((await j.recordHarvest(one)).status,'RECORDED');assert.equal(await harvestCount(),1);
 // Exact replay must return durable record but not append another event.
 assert.equal((await j.recordHarvest(await read())).status,'RECORDED');assert.equal(await harvestCount(),1);
 const restored=await readJournal(make('first'));assert.deepEqual(restored.harvest_observations,[one]);
 // Same harvest with independently expired optional price remains the same
 // batch, and the retained original valuation is not rewritten.
 clock+=1001;const unknownPriceReplay=await read();
 assert.equal(unknownPriceReplay.price_status,'PRICE_UNKNOWN');assert.equal(unknownPriceReplay.modeled_revenue,null);
 assert.equal(unknownPriceReplay.receipt_id,one.receipt_id);assert.equal(unknownPriceReplay.harvest_evidence_sha256,one.harvest_evidence_sha256);
 assert.equal((await j.recordHarvest(unknownPriceReplay)).status,'RECORDED');assert.equal(await harvestCount(),1);
 assert.deepEqual((await readJournal(make('first'))).harvest_observations,[one]);
 // Changed evidence on the same original Program+batch cannot create a second
 // receipt or silently replace the first record.
 clock+=100;const collision=await batch('batch-1',5001,14.2);
 assert.equal(collision.receipt_id,one.receipt_id);assert.notEqual(collision.harvest_evidence_sha256,one.harvest_evidence_sha256);
 assert.equal((await j.recordHarvest(collision)).status,'HOLD');assert.equal(await harvestCount(),1);
 // A second true batch survives unknown price (not a zero sale or income).
 clock+=1001;const two=await batch('batch-2',3000,17);
 assert.equal(two.price_status,'PRICE_UNKNOWN');assert.equal(two.modeled_revenue,null);assert.notEqual(two.receipt_id,one.receipt_id);
 assert.equal((await j.recordHarvest(two)).status,'RECORDED');assert.equal(await harvestCount(),2);
 const all=(await readJournal(make('first'))).harvest_observations;
 assert.deepEqual(new Map(all.map(r=>[r.batch_ref,r])),new Map([['batch-1',one],['batch-2',two]]));
 assert(all.every(r=>validateSimulatedHarvestObservationIntegrityV1(r)&&!r.native_receipt&&!r.physical_execution&&!r.action_authority&&!r.harvest_schedule_established&&!r.maturity_established&&r.actual_cost===null&&r.actual_harvest_kg===null&&r.actual_revenue===null));
 assert.equal((await j.readPort.read({scope,actor_id:'foreign-manager'})),null);
 // A third distinct batch exceeds the first consent's read-only observation cap.
 clock+=100;const three=await batch('batch-3',2000,16);
 assert.equal((await j.recordHarvest(three)).status,'HOLD');assert.equal(await harvestCount(),2);
 // Reconsent cannot re-record existing harvested batches on this same Program.
 const next=make('second');await next.checkpoint.persist(0,checkpoint('second'));
 const cross=await next.recordHarvest(two);assert.equal(cross.status,'HOLD');assert.equal(await harvestCount(),2);
 assert.deepEqual((await readJournal(next)).harvest_observations??[],[]);
 // Revoked grant may read retained records, never append new observation.
 current=false;assert.equal((await next.recordHarvest(three)).status,'HOLD');assert.equal(await harvestCount(),2);
 assert.equal((await readJournal(make('first'))).harvest_observations.length,2);
 const facts=(await query("SELECT DISTINCT record_json->>'type' AS type FROM public.facts",[])).rows.map(r=>r.type).sort();
 assert.deepEqual(facts,['fop_autonomous_product_model_test_only_v1','raw_telemetry_v1']);
});
