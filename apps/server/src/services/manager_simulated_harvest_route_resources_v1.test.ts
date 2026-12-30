import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import {prepareSimulatedHarvestDeviceEffectV1 as prepare,projectCommittedHarvestDeviceRawV1 as rawMetrics,type SimulatedHarvestDeviceEffectV1} from './manager_simulated_harvest_device_effect_v1.js';
import {readManagerSimulatedHarvestObservationV1,type SimulatedHarvestObservationV1} from './manager_simulated_harvest_observation_v1.js';
import {readManagerModeledHarvestRouteResourceV1,modeledHarvestRouteFactIdV1,type ModeledHarvestRouteObservationV1,type ModeledHarvestBatchCustodyV1} from './manager_simulated_harvest_route_resources_v1.js';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
test('current independently retained two-batch route custody reads original effect and grain observations; reservations not completion or actual inventory',{skip:!pg},async()=>{
 const {PGlite}=await import(pg!),db=new PGlite();
 try{
  await db.exec('CREATE TABLE facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);CREATE TABLE device_binding_index_v1(tenant_id text,field_id text,device_id text,bound_ts_ms bigint);');
  const query=(sql:string,args:any[])=>db.query(sql,args),conn={query};
  const scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'plan'},program_fact_id='p1',sc={...scope,program_fact_id},consent='TEST-consent',world='TEST-world',approval='TEST-independent-route',source_original_sha256='e'.repeat(64),flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false} as const;
  const signed=<T extends object>(b:T)=>({...b,content_sha256:digest(b)});
  const base=Date.now()-60000,until=base+120000,deviceRole={combine:'HARVEST_EQUIPMENT',truck:'HARVEST_TRANSPORT',receiving:'HARVEST_RECEPTION',dryer:'HARVEST_DRYING',storage:'HARVEST_STORAGE'};
  let now=base+1000,active=true;
  for(const [d,r] of Object.entries(deviceRole)){
   await query('INSERT INTO device_binding_index_v1 VALUES($1,$2,$3,$4)',[scope.tenant_id,scope.field_id,d,base]);
   // Independently retained read-only binding proof fixture; original native
   // registration and batch/revocation proof is covered by D46 native test.
   const body={device_id:d,role:r,template_code:'simulated_review_source',field_bound_ts_ms:base,admitted_since_ms:base,native_binding_sha256:digest([scope,d,r,base])};
   await query('INSERT INTO facts VALUES($1,$2,$3,$4::jsonb)',[d,new Date(base).toISOString(),'TEST_ONLY-independent-binding-fixture',JSON.stringify({payload:body})]);
  }
  const readDeviceBindings=async(ids:string[],tx:any)=>{
   const r=(await tx.query('SELECT f.record_json FROM facts f JOIN device_binding_index_v1 b ON b.device_id=f.fact_id WHERE f.source=$1 AND f.fact_id=ANY($2::text[]) AND b.tenant_id=$3 AND b.field_id=$4',['TEST_ONLY-independent-binding-fixture',ids,scope.tenant_id,scope.field_id])).rows;
   return ids.map(id=>r.find((x:any)=>x.record_json.payload.device_id===id)?.record_json.payload).filter(Boolean);
  };
  const wbody={...flags,scope,program_fact_id,status:'TEST_ONLY_CONDITIONAL_HARVEST_WINDOW',qualification:'TEST_ONLY_BOUNDED_TECHNICAL_OPERATION_MODEL',scientific_qualification:'NOT_ESTABLISHED',harvest_schedule_established:false,equipment_device_id:'combine',transport_device_id:'truck',wet_receiving_device_id:'receiving',dryer_device_id:'dryer',dry_storage_device_id:'storage',wall_as_of_ms:base,valid_until_ms:until,logical_window:{start:'2030-08-01T12:00:00.000Z',end:'2030-08-01T16:00:00.000Z'},moisture_upper_bound_pct:29,wet_route_capacity_kg:100,transport_capacity_kg:100,wet_receiving_capacity_kg:100,dryer_capacity_kg:100,dry_storage_capacity_kg:100};
  const w:any={...wbody,result_sha256:digest(wbody)};
  let state:any=signed({...flags,scope,program_fact_id,world_ref:world,world_initial_source_sha256:'c'.repeat(64),device_id:'combine',transport_id:'truck',wet_receiving_id:'receiving',dryer_id:'dryer',dry_storage_id:'storage',semantics:'INDEPENDENT_VIRTUAL_RECOVERABLE_STANDING_GRAIN_STOCK_NOT_YIELD_FORECAST',revision:0,observed_at_ms:now,valid_until_ms:until,recoverable_standing_wet_kg:100,simulated_grain_moisture_pct:25,simulated_moisture_uncertainty_pct:.5,combine_throughput_kg_per_hour:36000,combine_ready:true,transport_free_kg:100,transport_loaded_kg:0,wet_receiving_unreserved_kg:100,dryer_unreserved_kg:100,dry_storage_unreserved_kg:100,downstream_reserved_kg:0});
  const effects:SimulatedHarvestDeviceEffectV1[]=[],observations:SimulatedHarvestObservationV1[]=[];
  const retainJournal=async(kind:string,suffix:string,event:object)=>{
   const body={scope:sc,approval_ref:consent,event,test_only:true,physical_execution:false,action_authority:false},p={...sc,approval_ref:consent,kind,body,body_sha256:digest(body)},key='fop_product_model_'+digest([Object.values(sc),consent,kind,suffix]);
   await query('INSERT INTO facts VALUES($1,$2,$3,$4::jsonb)',[key,new Date(now).toISOString(),'fop/autonomous/product-model/test-only/v1',JSON.stringify({type:'fop_autonomous_product_model_test_only_v1',payload:p})]);return key;
  };
  // Original pure bounded model device and original raw observation reader
  // produce exact effect/receipt bytes; this test retains journal-shaped
  // independent fixture records in disposable SQL, not new authority.
  for(const duration of [7000,3000]){
   const claim:any=signed({...flags,scope,program_fact_id,approval_ref:consent,claim_ref:'claim-'+state.revision,world_ref:world,device_id:'combine',window_sha256:w.result_sha256,before_state_sha256:state.content_sha256,max_transfer_kg:state.recoverable_standing_wet_kg,started_at_ms:now,latest_finish_ms:until});
   const run:any=signed({...flags,scope,program_fact_id,claim_sha256:claim.content_sha256,device_id:'combine',device_run_ref:'run-'+state.revision,started_at_ms:now,completed_at_ms:now+duration,logical_completed_at:'2030-08-01T14:00:00.000Z'});
   const result=prepare({state,claim,window:w,run},{grantCurrent:()=>active,windowCurrent:()=>true,claimCurrent:()=>true,stateCurrent:()=>true,runCurrent:()=>true,readCommittedEffect:()=>null});
   assert.equal(result.status,'SIMULATED_HARVEST_EFFECT_PREPARED');if(result.status!=='SIMULATED_HARVEST_EFFECT_PREPARED')throw Error('effect');
   const e=result.effect;effects.push(e);state=e.after_state;now=run.completed_at_ms+1;
   await retainJournal('HARVEST_MODEL_EFFECT',e.claim_ref,{kind:'HARVEST_MODEL_EFFECT',effect:e,run});
   const raw=rawMetrics(e,{grantCurrent:()=>active,readCommittedEffect:()=>e,assertAfterStateCurrent:()=>true});assert.equal(raw.status,'SIMULATED_HARVEST_RAW_READY');if(raw.status!=='SIMULATED_HARVEST_RAW_READY')throw Error('raw');
   for(const m of raw.metrics){const token=createHash('sha256').update([scope.tenant_id,e.device_id,m.metric,e.observed_at_ms].join('|')).digest('hex'),r={type:'raw_telemetry_v1',schema_version:1,occurred_at:new Date(e.observed_at_ms).toISOString(),entity:{tenant_id:scope.tenant_id,device_id:e.device_id},payload:{...m,ts_ms:e.observed_at_ms,telemetry_id:token,source:'device_simulator_v1',source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG'}};
    await query('INSERT INTO facts VALUES($1,$2,$3,$4::jsonb)',['raw_'+token,r.occurred_at,'device_simulator_v1',JSON.stringify(r)]);}
   const o=await readManagerSimulatedHarvestObservationV1({scope,program_fact_id,crop_code:'CORN',batch_ref:e.batch_ref},{db:conn,clock:()=>now,grantCurrent:async()=>active,bindings:[{scope,program_fact_id,crop_code:'CORN',device_id:'combine',source:'device_simulator_v1',max_age_ms:60000,mass_metric:'grain_mass',moisture_metric:'grain_moisture',batch_token_metric:'batch_token'}]});
   if(o.status!=='SIMULATED_OBSERVED')throw Error(o.reason);assert.equal(o.status,'SIMULATED_OBSERVED');observations.push(o.receipt);now++;
   await retainJournal('HARVEST_OBSERVATION',o.receipt.receipt_id,{kind:'HARVEST_OBSERVATION',receipt:o.receipt,effect_sha256:e.content_sha256,model_claim_ref:e.claim_ref});now++;
  }
  assert.deepEqual(effects.map(e=>e.simulated_grain_mass_kg),[70,30]);assert.equal(state.downstream_reserved_kg,100);
  const durations_ms={TRANSPORT_RECEIVED:1000,DRYING_FINISHED:2000,STORAGE_RECEIVED:1000},config={scope:sc,consent_ref:consent,actor_id:'manager',world_ref:world,approval_ref:approval,source_original_sha256,effects,observations,valid_until_ms:until,durations_ms,clock:()=>now,grantCurrent:()=>active,readDeviceBindings};
  const read=()=>readManagerModeledHarvestRouteResourceV1(conn,config);
  const waiting=await read();assert(waiting);assert.equal(waiting.complete,false);assert.equal(waiting.total_custody.transport_wet_kg,100);assert.equal(waiting.batches.length,0);assert.equal(waiting.canonical_reserved_wet_kg,100);
  const routeRows:ModeledHarvestRouteObservationV1[]=[];
  for(const [i,e] of effects.entries()){
   const q=e.simulated_grain_mass_kg,dry=Math.floor(q*.75/.85),water=q-dry;
   let before:ModeledHarvestBatchCustodyV1={transport_wet_kg:q,wet_receiving_wet_kg:0,dryer_dry_pending_kg:0,stored_dry_kg:0,water_removed_kg:0,reservation_wet_kg:q},prior:string|null=null,hash:string|null=null;
   for(const kind of ['TRANSPORT_RECEIVED','DRYING_FINISHED','STORAGE_RECEIVED'] as const){
    const device_id=kind==='TRANSPORT_RECEIVED'?'truck':kind==='DRYING_FINISHED'?'dryer':'storage',device_started_at_ms=now+1,minimum_device_duration_ms=durations_ms[kind];now=device_started_at_ms+minimum_device_duration_ms;
    const after=kind==='TRANSPORT_RECEIVED'?{...before,transport_wet_kg:0,wet_receiving_wet_kg:q}:kind==='DRYING_FINISHED'?{...before,wet_receiving_wet_kg:0,dryer_dry_pending_kg:dry,water_removed_kg:water}:{...before,dryer_dry_pending_kg:0,stored_dry_kg:dry,reservation_wet_kg:0};
    const p:ModeledHarvestRouteObservationV1=signed({...flags,scope:sc,consent_ref:consent,approval_ref:approval,world_ref:world,batch_ref:e.batch_ref,receipt_id:observations[i].receipt_id,effect_sha256:e.content_sha256,kind,device_id,native_binding_sha256:digest([scope,device_id,deviceRole[device_id],base]),source_original_sha256,observed_at_ms:now,quantity_unit:'kg',mass_kg:kind==='TRANSPORT_RECEIVED'?q:dry,input_mass_kg:kind==='STORAGE_RECEIVED'?dry:q,water_removed_kg:kind==='DRYING_FINISHED'?water:null,device_started_at_ms,minimum_device_duration_ms,previous_stage_ref:prior,previous_stage_sha256:hash,before_state:before,after_state:after});
    const key=modeledHarvestRouteFactIdV1(p);await query('INSERT INTO facts VALUES($1,$2,$3,$4::jsonb)',[key,new Date(now).toISOString(),'test-only/independent-harvest-route-observation/v1',JSON.stringify({type:'modeled_harvest_route_observation_v1',payload:p})]);routeRows.push(p);
    prior=key;hash=p.content_sha256;before=after;
    const current=await read();assert(current);assert.equal(current.complete,i===1&&kind==='STORAGE_RECEIVED');
   }
  }
  const done=await read();assert(done?.complete);assert.equal(done.batches.length,2);assert.equal(done.total_custody.stored_dry_kg,87);assert.equal(done.total_custody.water_removed_kg,13);assert.equal(done.total_custody.reservation_wet_kg,0);assert.equal(done.canonical_reserved_wet_kg,100);assert.equal(done.actual_harvest_kg,null);assert.equal(done.actual_cost,null);assert.deepEqual(await read(),done);
  active=false;assert.equal(await read(),null);active=true;
  const first=routeRows[0],firstId=modeledHarvestRouteFactIdV1(first),save=async(p:ModeledHarvestRouteObservationV1)=>query('UPDATE facts SET record_json=$2::jsonb WHERE fact_id=$1',[firstId,JSON.stringify({type:'modeled_harvest_route_observation_v1',payload:p})]);
  for(const change of [{quantity_unit:'m3'},{scope:{...sc,field_id:'foreign'}},{mass_kg:first.mass_kg+1},{native_binding_sha256:'f'.repeat(64)},{device_started_at_ms:first.observed_at_ms},{previous_stage_ref:'fake'}]){
   const {content_sha256,...body}=first;await save(signed({...body,...change}) as ModeledHarvestRouteObservationV1);assert.equal(await read(),null);
  }
  await save(first);
  await query("INSERT INTO facts SELECT 'duplicate',occurred_at,source,record_json FROM facts WHERE fact_id=$1",[firstId]);assert.equal(await read(),null);await query("DELETE FROM facts WHERE fact_id='duplicate'",[]);
  await query("UPDATE device_binding_index_v1 SET field_id='foreign' WHERE device_id='truck'",[]);assert.equal(await read(),null);await query("UPDATE device_binding_index_v1 SET field_id=$1 WHERE device_id='truck'",[scope.field_id]);
  await query('DELETE FROM facts WHERE fact_id=$1',[firstId]);assert.equal(await read(),null);
  console.log('PASS_D48_INDEPENDENT_ROUTE_CUSTODY',{wet_kg:100,dry_kg:87,water_removed_kg:13,reserved_original_kg:100,modeled_completed_batches:2,actual_harvest:null,actual_financial:null,wrong_unit_scope_time_hash_duplicate_revoke_held:true});
 }finally{await db.close();}
});
