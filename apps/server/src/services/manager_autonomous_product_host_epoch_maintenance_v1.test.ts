import test from 'node:test';
import assert from 'node:assert/strict';
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import {createProductHostEpochV1,createProductHostEpochMaintenanceV1,createProductFieldWriteTurnV1} from './manager_autonomous_product_host_epoch_v1.js';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
test('existing finite host epoch is maintained independently during a long provider read; revocation and expired fences cannot be renewed',{skip:!pg},async t=>{
 const {PGlite}=await import(pg!),db=new PGlite();t.after(()=>db.close());
 await db.exec("CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz,source text,record_json jsonb);CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text);INSERT INTO public.field_index_v1 VALUES ('t','p','g','f')");
 const query=async(sql:string,args?:any[])=>{const r=await db.query(sql,args);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
 const pool={connect:async()=>({query,release(){}})} as any,scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'program',program_fact_id:'version'},actor_id='manager',approval_ref='trial',until=120000;
 const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false} as const;
 const consent={scope,actor_id,owner_ref:'owner',approval_ref,created_at_ms:1000,valid_until_ms:until,...flags};
 const put=async(event:'CONSENT'|'TERMINAL')=>{const body={consent,event,reason:event==='TERMINAL'?'AUTHORITY_REVOKED':null};await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',['fop_product_trial_'+digest([scope,approval_ref,event]),'fop/autonomous/product-consent/test-only/v1',JSON.stringify({type:'fop_autonomous_product_consent_test_only_v1',payload:{...scope,approval_ref,event,body,body_sha256:digest(body)}})]);};
 await put('CONSENT');let now=1000,live=true,lost=0;
 const cfg={pool,scope,actor_id,approval_ref,valid_until_ms:until,lease_duration_ms:30000,clock:()=>now,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true} as const;
 const epoch=createProductHostEpochV1(cfg);assert(await epoch.claim());
 const competing=createProductHostEpochV1(cfg);
 const maintenance=createProductHostEpochMaintenanceV1({interval_ms:5000,renewCurrent:async()=>live&&!!await epoch.renew(),onLost(){live=false;lost++;}});t.after(()=>maintenance.stop());
 // A provider check spanning more than the original 30s lease can stay
 // authoritative only because the original live epoch is renewed at
 // intermediate actual bounded checks (controlled wall clock fixture).
 now=12000;assert(await maintenance.pulse());now=18000;assert(await maintenance.pulse());now=24000;assert(await maintenance.pulse());now=34000;assert(await maintenance.pulse());now=43000;assert(await maintenance.pulse());
 const kept=await epoch.readLatest();assert(kept);assert(kept.lease_until_ms>now);assert(kept.lease_until_ms<=now+30000);assert.equal(kept.valid_until_ms,until);await epoch.assertCurrent({query} as any);assert.equal(await competing.claim(),null);
 // A durable stop in the middle of the long check invalidates the next
 // heartbeat; no lease/consent write or takeover is manufactured.
 await put('TERMINAL');now=46000;assert.equal(await maintenance.pulse(),false);assert.equal(lost,1);assert.equal(live,false);
 await assert.rejects(epoch.assertCurrent({query} as any),/PRODUCT_DURABLE_CONSENT_NOT_CURRENT/);assert.equal(await maintenance.pulse(),false);
 assert.deepEqual(await epoch.readLatest(),kept);await maintenance.stop();
});
test('maintenance waits for in-flight original renewal on close and never restarts after loss',async()=>{
 let release!:()=>void;const pending=new Promise<void>(r=>{release=r;});let calls=0,lost=0;
 const m=createProductHostEpochMaintenanceV1({interval_ms:5000,renewCurrent:async()=>{calls++;await pending;return true;},onLost(){lost++;}});
 const p=m.pulse(),same=m.pulse();assert.equal(p,same);let stopped=false;const s=m.stop().then(()=>{stopped=true;});await Promise.resolve();assert.equal(stopped,false);
 release();assert.equal(await p,false);await s;assert.equal(stopped,true);assert.equal(await m.pulse(),false);assert.equal(calls,1);assert.equal(lost,0);
 const failed=createProductHostEpochMaintenanceV1({interval_ms:5000,renewCurrent:async()=>{throw Error('DB unavailable');},onLost(){lost++;}});assert.equal(await failed.pulse(),false);assert.equal(await failed.pulse(),false);assert.equal(lost,1);
});

test('same live consent field write excludes its own renewal; bounded lease and local revoke remain exact',{skip:!pg},async t=>{
 const {PGlite}=await import(pg!),db=new PGlite();t.after(()=>db.close());
 await db.exec("CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz,source text,record_json jsonb);CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text);INSERT INTO public.field_index_v1 VALUES ('t','p','g','f')");
 const query=async(sql:string,args?:any[])=>{const r=await db.query(sql,args);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
 const pool={connect:async()=>({query,release(){}})} as any,scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'program',program_fact_id:'version'},actor_id='manager',approval_ref='trial',until=120000,flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false} as const;
 const consent={scope,actor_id,owner_ref:'owner',approval_ref,created_at_ms:1000,valid_until_ms:until,...flags},body={consent,event:'CONSENT',reason:null};
 await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',['fop_product_trial_'+digest([scope,approval_ref,'CONSENT']),'fop/autonomous/product-consent/test-only/v1',JSON.stringify({type:'fop_autonomous_product_consent_test_only_v1',payload:{...scope,approval_ref,event:'CONSENT',body,body_sha256:digest(body)}})]);
 let now=1000,ownerCurrent=true;const turn=createProductFieldWriteTurnV1(),cfg={pool,scope,actor_id,approval_ref,valid_until_ms:until,lease_duration_ms:30000,clock:()=>now,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true} as const;
 const epoch=createProductHostEpochV1({...cfg,fieldWriteTurn:turn});assert(await epoch.claim());const initial=await epoch.readLatest();assert(initial);
 let enter!:()=>void,release!:()=>void;const entered=new Promise<void>(ok=>{enter=ok;}),gate=new Promise<void>(ok=>{release=ok;});
 now=18000;
 const fieldWrite=turn.run(async()=>{
  await query('BEGIN');try{await query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 FOR UPDATE', ['t','p','g','f']);
   await assert.rejects(epoch.renew(()=>ownerCurrent),/PRODUCT_FIELD_WRITE_TURN_REENTRANT/);enter();await gate;await epoch.assertCurrent({query} as any);await query('COMMIT');
  }catch(e){await query('ROLLBACK');throw e;}
 });
 await entered;let renewed=false;const heartbeat=epoch.renew(()=>ownerCurrent).then(x=>{renewed=true;return x;});
 await new Promise(ok=>setTimeout(ok,25));assert.equal(renewed,false);
 now=24000;release();await fieldWrite;assert(await heartbeat);
 const after=await epoch.readLatest();assert(after);assert.equal(after.ordinal,initial.ordinal+1);assert.equal(after.lease_until_ms,now+30000);assert.equal(after.valid_until_ms,until);
 // Other local scope queues remain independent. Other durable hosts still
 // face exact original DB lease / CAS.
 assert.equal(await createProductHostEpochV1(cfg).claim(),null);
 let open!:()=>void;const blocked=new Promise<void>(ok=>{open=ok;});const hold=turn.run(()=>blocked);
 now=43000;const revoked=epoch.renew(()=>ownerCurrent);ownerCurrent=false;open();await hold;assert.equal(await revoked,false);assert.deepEqual(await epoch.readLatest(),after);
 ownerCurrent=true;now=after.lease_until_ms;assert.equal(await epoch.renew(()=>ownerCurrent),false);assert.deepEqual(await epoch.readLatest(),after);
});

test('original renewal only reports the first rejected predicate and never reacquires a lost lease',async()=>{
 const scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'program',program_fact_id:'version'};
 const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false} as const;
 const actor_id='manager',approval_ref='trial',until=120000;
 const consent={scope,actor_id,owner_ref:'owner',approval_ref,created_at_ms:1000,valid_until_ms:until,...flags};
 const body={consent,event:'CONSENT',reason:null};
 const original={fact_id:'fop_product_trial_'+digest([scope,approval_ref,'CONSENT']),source:'fop/autonomous/product-consent/test-only/v1',record_json:{type:'fop_autonomous_product_consent_test_only_v1',payload:{...scope,approval_ref,event:'CONSENT',body,body_sha256:digest(body)}}};
 let now=1000,writes=0,records:any[]=[];
 // Only the DB transport is replaced. The production guards, journal digest,
 // field turn, CAS selection and lease decision run unchanged.
 const query=async(sql:string,args:any[]=[])=>{
  if(sql.includes('FOR UPDATE'))return {rows:[{field_id:scope.field_id}]};
  if(sql.includes('fact_id=ANY'))return {rows:[original]};
  if(sql.includes('ordinal'))return {rows:structuredClone(records.slice(0,2))};
  if(sql.startsWith('INSERT INTO public.facts')){
   writes++;records.unshift({fact_id:args[0],source:args[1],record_json:JSON.parse(args[2])});return {rowCount:1,rows:[]};
  }
  if(!/^(BEGIN|SET LOCAL|COMMIT|ROLLBACK)/.test(sql))throw Error('unexpected query');
  return {rows:[]};
 };
 const pool={connect:async()=>({query,release(){}})} as any;
 const cfg={pool,scope,actor_id,approval_ref,valid_until_ms:until,lease_duration_ms:30000,clock:()=>now,fieldWriteTurn:createProductFieldWriteTurnV1(),mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true} as const;
 const host=createProductHostEpochV1(cfg),competitor=createProductHostEpochV1(cfg);
 const deny=async(why:string,owner=()=>true)=>{
  const reasons:string[]=[],before=writes;
  assert.equal(await host.renew(owner,(code:string)=>reasons.push(code)),false);
  assert.equal(writes,before);assert.deepEqual(reasons,[why]);
 };
 await deny('HOST_EPOCH_MISSING');assert(await host.claim());
 await deny('HOST_OWNER_NOT_CURRENT_BEFORE_READ',()=>false);
 let n=0;await deny('HOST_OWNER_NOT_CURRENT_AFTER_READ',()=>++n===1);
 now=17000;assert(await host.renew());assert.equal(writes,2);
 now=16000;await deny('HOST_CLOCK_BEFORE_RENEWAL');
 now=47000;await deny('HOST_LEASE_ELAPSED');
 assert(await competitor.claim());await deny('HOST_EPOCH_REPLACED');
 assert.equal(writes,3);
});

test('cooperative science phase shares the existing maintenance promise, never renews before due, and stops on loss',async()=>{
 let finish!:(current:boolean)=>void,calls=0,lost=0;
 const m=createProductHostEpochMaintenanceV1({interval_ms:5000,renewCurrent:async()=>{calls++;return new Promise<boolean>(r=>{finish=r;});},onLost(){lost++;}});
 m.start();
 try{
  assert.equal(await m.cooperate(),true);assert.equal(calls,0);
  const pulse=m.pulse();
  const a=m.cooperate(),b=m.cooperate();
  assert.equal(calls,1);finish(true);
  assert.deepEqual(await Promise.all([pulse,a,b]),[true,true,true]);
  assert.equal(await m.cooperate(),true);assert.equal(calls,1);
  const revoked=m.pulse(),waiting=m.cooperate();finish(false);
  assert.deepEqual(await Promise.all([revoked,waiting]),[false,false]);
  assert.equal(await m.cooperate(),false);assert.equal(calls,2);assert.equal(lost,1);
 }finally{await m.stop();}
});
