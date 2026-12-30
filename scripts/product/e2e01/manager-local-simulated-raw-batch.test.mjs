import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
import {readManagerLocalSimulatedRawV1 as single,readManagerLocalSimulatedRawBatchV1 as batch} from './manager-local-simulated-devices.mjs';
test('fresh native batch preserves exact raw validation and reduces SQL calls', {skip:!pg},async()=>{const {PGlite}=await import(pg);
 const db=new PGlite(),scope={tenant_id:'test-tenant'},device='TEST_ONLY-device',metrics=Array.from({length:15},(_,i)=>'metric_'+i),t=Date.now()-10000;
 const sha=s=>createHash('sha256').update(s).digest('hex');
 try {
  await db.exec('CREATE TABLE public.facts(fact_id text primary key,source text,record_json jsonb,occurred_at timestamptz)');
  const write=async(metric,at=t,change={},idSuffix='')=>{
   const id=sha([scope.tenant_id,device,metric,at].join('|')),date=new Date(at).toISOString(),rec={type:'raw_telemetry_v1',schema_version:1,entity:{tenant_id:scope.tenant_id,device_id:device},occurred_at:date,payload:{metric,source:'device_simulator_v1',source_lane:'SIMULATED_DEV_ONLY',dev_source:'DEVICE_SIMULATOR_V1',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',telemetry_id:id,ts_ms:at,unit:'kg',value:100,...change}};
   await db.query('INSERT INTO public.facts VALUES($1,$2,$3::jsonb,$4)', ['raw_'+id+idSuffix,'device_simulator_v1',JSON.stringify(rec),date]);
  };
  for(const m of metrics){await write(m,t-1000);await write(m);}
  let n=0;const pool={query:(...args)=>{n++;return db.query(...args)}};
  const before=performance.now();let old;for(let i=0;i<10;i++)old=await Promise.all(metrics.map(m=>single(pool,scope,device,m)));const singleMs=performance.now()-before;assert.equal(n,150);
  n=0;const start=performance.now();let next;for(let i=0;i<10;i++)next=await batch(pool,scope,device,metrics);const batchMs=performance.now()-start;assert.equal(n,10);assert.deepEqual(next,old);
  assert.deepEqual(await batch(pool,scope,device,[metrics[1],'missing'],false,t),[await single(pool,scope,device,metrics[1],false,t),{absent:true,max:0}]);
  assert.deepEqual(await batch(pool,scope,device,[metrics[1]],true),[null]); // two rows, unique rejects
  // Exact emitter pair at its actual completion time. Earlier/later
  // observations are not interchangeable. Preserve both unique modes.
  const pair=['receipt_token','receipt_quantity'];for(const m of pair){await write(m,t-1000);await write(m,t);await write(m,t+1);}
  for(const unique of [true,false]){n=0;const old=await Promise.all(pair.map(m=>single(pool,scope,device,m,unique,t)));assert.equal(n,2);n=0;const batched=await batch(pool,scope,device,pair,unique,t);assert.equal(n,1);assert.deepEqual(batched,old);assert(batched.every(x=>x.max===t));}
  await write(pair[0],t,{},'-duplicate');for(const unique of [true,false])assert.equal((await batch(pool,scope,device,pair,unique,t))[0],null);
  await db.query("DELETE FROM public.facts WHERE record_json#>>'{payload,metric}'=$1 AND occurred_at=$2::timestamptz",[pair[1],new Date(t).toISOString()]);for(const unique of [true,false])assert.deepEqual((await batch(pool,scope,device,pair,unique,t))[1],{absent:true,max:0});
  await write(pair[1],t,{formal_eligible:true});assert.equal((await batch(pool,scope,device,pair,true,t))[1],null);

  // New after prior batch: duplicate-timestamp corruption, latest malformed
  // evidence, changed stock and future row must all be reread, not cached.
  await write(metrics[0],t,{},'-duplicate');await write(metrics[1],t+1,{formal_eligible:true});await write(metrics[2],t+1,{value:149});await write(metrics[3],Date.now()+100000);
  const reread=await batch(pool,scope,device,metrics);
  assert.deepEqual(reread,await Promise.all(metrics.map(m=>single(pool,scope,device,m))));
  assert.equal(reread[0],null);assert.equal(reread[1],null);assert.equal(reread[2].value,149);assert.equal(reread[3],null);
  console.log('D104_RAW_BATCH_ACTUAL',{metrics:metrics.length,repeats:10,individual_queries:150,batch_queries:10,single_ms:Math.round(singleMs),batch_ms:Math.round(batchMs),mutation_detected:true});
 }finally{await db.close();}
});
