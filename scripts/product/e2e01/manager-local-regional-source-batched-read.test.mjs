import test from 'node:test';import assert from 'node:assert/strict';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {readManagerLocalRegionalSourceRecordsV1} from './manager-local-manitoba-sowing-reference.mjs';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
test('actual original scoped regional fact batch revalidates every immutable ref/custody and rejects missing, duplicate, changed scope/hash/time', {skip:!pg},async t=>{
 const {PGlite}=await import(pg),db=new PGlite();t.after(()=>db.close());await db.exec('CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz,source text,record_json jsonb)');
 const scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'p1',program_fact_id:'pf'},admissionHash=digest('independent'),source='test-only/independent-regional-sowing-reference/v1',type='simulated_regional_sowing_source_fact_v1',now=new Date().toISOString();
 const make=(fact_id,s=scope,admission_sha256=admissionHash)=>{const b={fact_id,scope:s,admission_sha256,actual_retained_at:now,kind:'MB_NUTRIENT_RAW_TEST_ONLY',value:1};return {...b,content_sha256:digest(b)};};
 const write=async(p,at=now)=>db.query('INSERT INTO public.facts VALUES($1,$2,$3,$4::jsonb)',[p.fact_id,at,source,JSON.stringify({type,payload:p})]);
 const a=make('a'),b=make('b');await write(a);await write(b);await write(make('foreign',{...scope,field_id:'other'}));await write(make('other-admission',scope,digest('other')));await write({...make('tampered'),value:2});await write(make('late'),new Date(Date.parse(now)+1000).toISOString());
 let queries=0;const tx={query:async(...args)=>{queries++;return db.query(...args);}};
 const good=await readManagerLocalRegionalSourceRecordsV1(tx,scope,admissionHash,['b','a']);assert.equal(queries,1);assert.deepEqual(good.get('a'),a);assert.deepEqual(good.get('b'),b);
 for(const ids of [['a','missing'],['a','a'],['a','foreign'],['a','other-admission'],['a','tampered'],['a','late']])assert.equal(await readManagerLocalRegionalSourceRecordsV1(tx,scope,admissionHash,ids),null);
});
