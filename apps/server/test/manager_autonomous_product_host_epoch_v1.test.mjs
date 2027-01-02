import {test} from 'node:test';
import assert from 'node:assert/strict';
import {digest} from '../src/domain/field/soil_csv_p2_v1.ts';
import {createProductHostEpochV1} from '../src/services/manager_autonomous_product_host_epoch_v1.ts';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
test('one original finite grant, host epoch fenced across lease loss and revocation', {skip:!pg},async t=>{
 const {PGlite}=await import(pg),db=new PGlite();t.after(()=>db.close());
 await db.exec("CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL); CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text); INSERT INTO public.field_index_v1 VALUES ('t','p','g','f');");
 const query=async(sql,values)=>{const r=await db.query(sql,values);return {...r,rowCount:r.rows.length||r.affectedRows||0};},pool={connect:async()=>({query,release(){}})};
 const scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'pr',program_fact_id:'prf'},approval='approval-a',actor='owner',valid_until_ms=18000;
 let clock=1000;const c={scope,actor_id:actor,approval_ref:approval,owner_ref:'owner-policy',created_at_ms:clock,valid_until_ms,interval_ms:1000,max_model_water_m3:10,max_model_operations:2,test_only:true,production_hold:true,physical_execution:false};
 const put=async(event,reason)=>{const body={consent:c,event,reason},fact_id='fop_product_trial_'+digest([scope,approval,event]);await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',[fact_id,'fop/autonomous/product-consent/test-only/v1',JSON.stringify({type:'fop_autonomous_product_consent_test_only_v1',payload:{...scope,approval_ref:approval,event,body,body_sha256:digest(body)}})]);};
 const make=()=>createProductHostEpochV1({pool,scope,approval_ref:approval,actor_id:actor,valid_until_ms,lease_duration_ms:4000,clock:()=>clock,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true});
 const a=make(),b=make();await assert.rejects(a.claim(),/PRODUCT_DURABLE_CONSENT_NOT_CURRENT/);await put('CONSENT',null);
 const first=await a.claim();assert.equal(first.ordinal,1);assert.equal(first.lease_until_ms,5000);assert.equal(await b.claim(),null);await a.assertCurrent({query});
 clock=4000;assert.equal(await a.renew(),true);assert.equal((await a.readLatest()).lease_until_ms,8000);assert.equal(await b.claim(),null);
 clock=8000;await assert.rejects(a.assertCurrent({query}),/PRODUCT_HOST_EPOCH_NOT_CURRENT/);const second=await b.claim();assert.equal(second.ordinal,3);assert.equal(second.approval_ref,first.approval_ref);assert.equal(second.valid_until_ms,first.valid_until_ms);assert.notEqual(second.host_epoch_id,first.host_epoch_id);assert.equal(await a.renew(),false);await b.assertCurrent({query});
 await put('TERMINAL','AUTHORITY_REVOKED');await assert.rejects(b.renew(),/PRODUCT_DURABLE_CONSENT_NOT_CURRENT/);await assert.rejects(make().claim(),/PRODUCT_DURABLE_CONSENT_NOT_CURRENT/);const rows=await query("SELECT count(*)::int n FROM public.facts WHERE source='fop/autonomous/product-consent/test-only/v1' AND record_json#>>'{payload,event}'='CONSENT'");assert.equal(rows.rows[0].n,1);
});

test('expired host with unresolved model claim does not boot-recover or issue a second consent', {skip:!pg},async t=>{
 const {createManagerAutonomousProductTrialV1}=await import('../src/services/manager_autonomous_product_trial_v1.ts'),{createIsolatedAutonomousProductJournalV1}=await import('../src/domain/program/manager_autonomous_native_checkpoint_store_v1.ts');
 const {PGlite}=await import(pg),db=new PGlite();t.after(()=>db.close());
 await db.exec("CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL); CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text); INSERT INTO public.field_index_v1 VALUES ('t','p','g','f');");
 const query=async(sql,values)=>{const r=await db.query(sql,values);return {...r,rowCount:r.rows.length||r.affectedRows||0};},pool={connect:async()=>({query,release(){}})};
 const scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'pr',program_fact_id:'prf'},approval='approval-b',actor='owner',valid_until_ms=100000;
 let wall=1000,prepared=0;const c={scope,actor_id:actor,approval_ref:approval,owner_ref:'owner-policy',created_at_ms:wall,valid_until_ms,interval_ms:1000,max_model_water_m3:10,max_model_operations:2,test_only:true,production_hold:true,physical_execution:false};
 const body={consent:c,event:'CONSENT',reason:null};await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',['fop_product_trial_'+digest([scope,approval,'CONSENT']),'fop/autonomous/product-consent/test-only/v1',JSON.stringify({type:'fop_autonomous_product_consent_test_only_v1',payload:{...scope,approval_ref:approval,event:'CONSENT',body,body_sha256:digest(body)}})]);
 const options={pool,scope,approval_ref:approval,actor_id:actor,valid_until_ms,clock:()=>wall,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true};
 const epoch=createProductHostEpochV1({...options,lease_duration_ms:3000});assert(await epoch.claim());
 const journal=createIsolatedAutonomousProductJournalV1({...options,max_model_water_m3:10,max_model_operations:2,require_product_consent_journal:true,host_epoch:epoch,grantCurrent:()=>true});
 await journal.checkpoint.persist(0,{scope,approval_ref:approval,revision:1,source_event_ref:'obs-1',program_fact_id:'prf',state:'REVIEW_REQUIRED',reason:'IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED',checked_at_ms:wall,next_check_at_ms:wall+1000,candidate_ids:['IRRIGATION_REVIEW'],test_only:true,production_hold:true,physical_execution:false,action_authority:false});
 assert.equal((await journal.claim('unresolved-claim',{source_event_ref:'obs-1',water_m3:1})).status,'CLAIMED');wall=5000;
 const resolve=(s,a)=>({...c,scope:s,actor_id:a,valid_until_ms:wall>=valid_until_ms?wall+99000:valid_until_ms,max_runtime_ms:99000,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY'});
 const trial=createManagerAutonomousProductTrialV1(pool,{...options,resolve,prepare:async()=>{throw Error('NO_NEW_CONSENT');},recovery:{list:()=>[{scope,actor_id:actor}],prepare:async()=>{prepared++;throw Error('UNKNOWN_CLAIM_MUST_HOLD');}}},()=>wall);
 await trial.recoverConfigured();assert.equal(prepared,0);const p={fact_id:'prf',payload:{...scope,status:'DRAFT'}},a={...scope,actor_id:actor,action:'READ_FIELD_PROGRAM'};const state=await trial.read(a,p);assert.equal(state.state,'HOLD');assert.equal(state.reason,'TRIAL_RECOVERY_RECONCILIATION_REQUIRED');assert.equal((await epoch.readLatest()).ordinal,1);
 // Even after the previous authorization expires, a new explicit start must
 // not erase an unresolved earlier claim or silently issue another consent.
 await db.exec("CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,status text,start_date date,end_date date);INSERT INTO public.field_season_index_v1 VALUES('t','f','s','PLANNED','2025-01-01','2035-12-31');");
 const program={fact_id:'prf',occurred_at:new Date(1000).toISOString(),source:'manager/field-program/v1',payload:{...scope,crop_code:'CORN',status:'DRAFT',created_ts:1000,updated_ts:1000,goal_profile:{yield_priority:'medium',quality_priority:'medium',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'}}};
 await query('INSERT INTO public.facts VALUES($1,$2::timestamptz,$3,$4::jsonb)',[program.fact_id,program.occurred_at,program.source,JSON.stringify({type:'field_program_v1',payload:program.payload})]);wall=valid_until_ms+1;
 await assert.rejects(trial.start({...a,action:'WRITE_FIELD_PROGRAM'},program,()=>{}),/TRIAL_PREVIOUS_RECEIPT_UNRESOLVED/);
 const count=await query("SELECT count(*)::int n FROM public.facts WHERE source='fop/autonomous/product-consent/test-only/v1' AND record_json#>>'{payload,event}'='CONSENT'");assert.equal(count.rows[0].n,1);await trial.close();
});

test('a corrupt retained consent on one field cannot suppress recovery of another independent admitted field',{skip:!pg},async t=>{
 const {createManagerAutonomousProductTrialV1}=await import('../src/services/manager_autonomous_product_trial_v1.ts'),{createIsolatedAutonomousProductJournalV1}=await import('../src/domain/program/manager_autonomous_native_checkpoint_store_v1.ts');
 const {PGlite}=await import(pg),db=new PGlite();t.after(()=>db.close());
 await db.exec("CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL); CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text); INSERT INTO public.field_index_v1 VALUES ('t','p','g','bad'),('t','p','g','good');");
 const query=async(sql,values)=>{const r=await db.query(sql,values);return {...r,rowCount:r.rows.length||r.affectedRows||0};},pool={connect:async()=>({query,release(){}})};
 const actor='owner',valid_until_ms=100000,base={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false};
 const scope=field_id=>({tenant_id:'t',project_id:'p',group_id:'g',field_id,season_id:'s-'+field_id,program_id:'pr-'+field_id,program_fact_id:'prf-'+field_id});
 let wall=1000;const a=scope('bad'),b=scope('good'),make=(s)=>({scope:s,actor_id:actor,approval_ref:'approval-'+s.field_id,owner_ref:'owner-policy',created_at_ms:wall,valid_until_ms,interval_ms:1000,max_model_water_m3:10,max_model_operations:2,test_only:true,production_hold:true,physical_execution:false});
 const bad=make(a),good=make(b);
 for(const c of [bad,good]){
  const body={consent:c,event:'CONSENT',reason:null},fact_id='fop_product_trial_'+digest([c.scope,c.approval_ref,'CONSENT']);
  await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',[fact_id,'fop/autonomous/product-consent/test-only/v1',JSON.stringify({type:'fop_autonomous_product_consent_test_only_v1',payload:{...c.scope,approval_ref:c.approval_ref,event:'CONSENT',body,body_sha256:c===bad?'0'.repeat(64):digest(body)}})]);
 }
 const options={...base,pool,scope:b,approval_ref:good.approval_ref,actor_id:actor,valid_until_ms,clock:()=>wall},epoch=createProductHostEpochV1({...options,lease_duration_ms:3000});assert(await epoch.claim());
 const j=createIsolatedAutonomousProductJournalV1({...options,max_model_water_m3:10,max_model_operations:2,require_product_consent_journal:true,host_epoch:epoch,grantCurrent:()=>true});
 const cp={scope:b,approval_ref:good.approval_ref,revision:1,source_event_ref:'obs-good',program_fact_id:b.program_fact_id,state:'WAIT',reason:'BELOW_REFERENCE_THRESHOLD_RECHECK',checked_at_ms:wall,next_check_at_ms:wall+1000,candidate_ids:[],test_only:true,production_hold:true,physical_execution:false,action_authority:false};
 await j.checkpoint.persist(0,cp);wall=5000;
 const prepared=[],trial=createManagerAutonomousProductTrialV1(pool,{...base,resolve(s,actor_id){const c=s.field_id==='bad'?bad:s.field_id==='good'?good:null;return c&&actor_id===actor?{...c,...base,max_runtime_ms:99000}:null;},prepare:async()=>{throw Error('NO_NEW_CONSENT');},recovery:{list:()=>[{scope:a,actor_id:actor},{scope:b,actor_id:actor}],prepare:async(c,_current,retained)=>{prepared.push({field:c.scope.field_id,approval:c.approval_ref,checkpoint:retained.checkpoint});throw Error('INDEPENDENT_FIXTURE_PROVIDER_UNAVAILABLE');}}},()=>wall);
 try{
  // The corruption must remain visible to the caller/route, but the healthy
  // original scope still gets its own fenced recovery attempt.
  await assert.rejects(trial.recoverConfigured(),/PRODUCT_TRIAL_JOURNAL_INVALID/);
  assert.deepEqual(prepared,[{field:'good',approval:good.approval_ref,checkpoint:cp}]);
  const newest=await epoch.readLatest();assert.equal(newest.approval_ref,good.approval_ref);assert.equal(newest.ordinal,2);assert.notEqual(newest.host_epoch_id,epoch.host_epoch_id);
  const rows=(await query("SELECT record_json#>>'{payload,field_id}' field_id, record_json#>>'{payload,event}' event FROM public.facts WHERE source='fop/autonomous/product-consent/test-only/v1' ORDER BY 1,2")).rows;
  assert.deepEqual(rows,[{field_id:'bad',event:'CONSENT'},{field_id:'good',event:'CONSENT'},{field_id:'good',event:'TERMINAL'}]);
  const claims=(await query("SELECT count(*)::int n FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json#>>'{payload,kind}' IN ('CLAIM','WORK_CLAIM','HARVEST_MODEL_CLAIM')")).rows[0].n;assert.equal(claims,0);
 }finally{await trial.close();}
});

// An ordinary long read can return the previous epoch rows after the
// independent same-host renewal has already committed. Reprove the exact
// original consent and current epoch in a new read-only transaction once.
// No clock/lease/approval is changed, and a real expired or replaced host
// or terminal consent never becomes current.
test('mixed host stale read after committed same-host renewal does not terminate valid original consent', {skip:!pg&&!process.env.GEOX_I1_REAL_CONNECTION_FILE},async t=>{
 const {readMixedProductHostConsentCurrentV1}=await import('../src/services/manager_autonomous_product_trial_v1.ts');
 const {assertDurableProductConsentV1}=await import('../src/services/manager_autonomous_product_host_epoch_v1.ts');
 let pool,query;
 const connection=process.env.GEOX_I1_REAL_CONNECTION_FILE;
 if(connection){
  const {openManagerLocalIsolatedI1DatabaseV1}=await import('../../../scripts/product/e2e01/manager-local-isolated-i1-database.mjs');
  const i=await openManagerLocalIsolatedI1DatabaseV1({connectionFile:connection});t.after(()=>i.close());pool=i.pool;query=(...a)=>pool.query(...a);
 }else{
  const {PGlite}=await import(pg),db=new PGlite();t.after(()=>db.close());
  await db.exec('CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text);');
  query=async(sql,values)=>{const r=await db.query(sql,values);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
  pool={connect:async()=>({query,release(){}})};
 }
 const outcomes={};
 for(const mode of ['old','renewed','expired','replaced','terminal','owner_revoked','other_failure']){
  const scope={tenant_id:'TEST_ONLY-stale-lease',project_id:'p',group_id:'g',field_id:'field-'+mode,season_id:'s',program_id:'pr',program_fact_id:'prf'},approval_ref='approval-'+mode,actor_id='owner',valid_until_ms=120000;
  let now=1000,local=true,checks=0,first=true;
  await query('INSERT INTO public.field_index_v1(tenant_id,project_id,group_id,field_id) VALUES($1,$2,$3,$4)',[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id]);
  const consent={scope,actor_id,approval_ref,owner_ref:'owner-policy',created_at_ms:now,valid_until_ms,interval_ms:5000,max_model_operations:0,max_model_water_m3:0,test_only:true,production_hold:true,physical_execution:false};
  const put=async(event,reason)=>{const body={consent,event,reason};await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',['fop_product_trial_'+digest([scope,approval_ref,event]),'fop/autonomous/product-consent/test-only/v1',JSON.stringify({type:'fop_autonomous_product_consent_test_only_v1',payload:{...scope,approval_ref,event,body,body_sha256:digest(body)}})]);};
  await put('CONSENT',null);
  const opts={pool,scope,approval_ref,actor_id,valid_until_ms,lease_duration_ms:30000,clock:()=>now,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true};
  const epoch=createProductHostEpochV1(opts),other=createProductHostEpochV1(opts);assert(await epoch.claim());now=18000;
  // For native PG the check uses the same real read-only transaction as
  // the controller, with a separate original renewal transaction. PGlite
  // has one DB turn; its test exercises the same stale-result boundary
  // without trying to nest SQL BEGIN in a one-connection engine.
  const check=async()=>{
   checks++;if(mode==='other_failure')throw Error('PRODUCT_DURABLE_CONSENT_NOT_CURRENT');
   const client=await pool.connect();
   try{
    if(connection)await client.query('BEGIN READ ONLY');
    const slow={query:async(sql,args)=>{
     const result=await client.query(sql,args);
     if(first&&sql.includes("ORDER BY (record_json#>>'{payload,body,ordinal}')")){
      first=false;
      if(['old','renewed','terminal','owner_revoked'].includes(mode))assert(await epoch.renew());
      now=32000;
      if(mode==='replaced')assert(await other.claim());
      if(mode==='terminal')await put('TERMINAL','AUTHORITY_REVOKED');
      if(mode==='owner_revoked')local=false;
     }
     return result;
    }};
    const exact=async()=>{const c=await assertDurableProductConsentV1(slow,{scope,approval_ref,actor_id,valid_until_ms,now_ms:now});assert.deepEqual(c,consent);};
    await exact();await epoch.assertCurrent(slow);await exact();await epoch.assertCurrent(slow);
    if(connection)await client.query('COMMIT');return local;
   }catch(e){if(connection)await client.query('ROLLBACK').catch(()=>{});throw e;}finally{client.release();}
  };
  if(mode==='old'){await assert.rejects(check(),/PRODUCT_HOST_EPOCH_NOT_CURRENT/);assert.equal(checks,1);outcomes[mode]='FALSE_OLD_READ';}
  else {
   const ok=await readMixedProductHostConsentCurrentV1(check,()=>local);
   assert.equal(ok,mode==='renewed',mode);assert.equal(checks,['other_failure','owner_revoked'].includes(mode)?1:2,mode);outcomes[mode]=ok?'CURRENT':'HOLD';
  }
  const count=(await query("SELECT count(*)::int n FROM public.facts WHERE source='fop/autonomous/product-host-epoch/test-only/v1' AND record_json#>>'{payload,approval_ref}'=$1",[approval_ref])).rows[0].n;
  assert.equal(count,['old','renewed','terminal','owner_revoked','replaced'].includes(mode)?2:1,'read retries must never renew or write');
 }
 console.log('PASS_MIXED_EPOCH_STALE_READ_RECHECK',JSON.stringify({native_pg:!!connection,outcomes,original_lease_ms:30000,read_recheck_writes:0,test_only:true}));
});

for(const real of process.env.GEOX_I1_REAL_CONNECTION_FILE?[false,true]:[false])test('renewal verifies the exact original epoch once under its field lock and cannot revive a lease expiring during the same turn '+(real?'native PostgreSQL':'PGlite'),{skip:!real&&!pg},async t=>{
 const scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'pr',program_fact_id:'prf'},approval='renewal-a',actor='owner',valid_until_ms=18000;
 let db,pool;
 if(real){
  const {openManagerLocalIsolatedI1DatabaseV1}=await import('../../../scripts/product/e2e01/manager-local-isolated-i1-database.mjs');
  const infrastructure=await openManagerLocalIsolatedI1DatabaseV1({connectionFile:process.env.GEOX_I1_REAL_CONNECTION_FILE});t.after(()=>infrastructure.close());db=infrastructure.pool;
  await db.query("INSERT INTO public.field_index_v1(tenant_id,project_id,group_id,field_id,status,created_ts_ms,updated_ts_ms) VALUES ('t','p','g','f','ACTIVE',1000,1000)");
 }else{
  const {PGlite}=await import(pg);db=new PGlite();t.after(()=>db.close());
  await db.exec("CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL); CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text); INSERT INTO public.field_index_v1 VALUES ('t','p','g','f');");
 }
 let wall=1000,epochReads=0,expireAppendAt=null;
 const instrument=client=>async(sql,values)=>{if(sql.includes("ORDER BY (record_json#>>'{payload,body,ordinal}')"))epochReads++;const r=await client.query(sql,values);if(expireAppendAt!==null&&sql.includes('INSERT INTO public.facts')&&values?.[1]==='fop/autonomous/product-host-epoch/test-only/v1')wall=expireAppendAt;return {...r,rowCount:r.rowCount??(r.rows.length||r.affectedRows||0)};};
 const query=instrument(db);
 pool={connect:async()=>{const client=real?await db.connect():db;return {query:instrument(client),release(){if(real)client.release();}};}};
 const consent={scope,actor_id:actor,approval_ref:approval,owner_ref:'owner-policy',created_at_ms:wall,valid_until_ms,interval_ms:1000,max_model_water_m3:10,max_model_operations:2,test_only:true,production_hold:true,physical_execution:false};
 const body={consent,event:'CONSENT',reason:null};
 await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',['fop_product_trial_'+digest([scope,approval,'CONSENT']),'fop/autonomous/product-consent/test-only/v1',JSON.stringify({type:'fop_autonomous_product_consent_test_only_v1',payload:{...scope,approval_ref:approval,event:'CONSENT',body,body_sha256:digest(body)}})]);
 const cfg={pool,scope,approval_ref:approval,actor_id:actor,valid_until_ms,lease_duration_ms:4000,clock:()=>wall,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true};
 const a=createProductHostEpochV1(cfg),b=createProductHostEpochV1(cfg);
 const first=await a.claim();assert.equal(first.lease_until_ms,5000);
 wall=4000;epochReads=0;assert.equal(await a.renew(),true);const reads=epochReads;
 const renewed=await a.readLatest();assert.equal(renewed.lease_until_ms,8000);assert.equal(renewed.ordinal,2);
 wall=7900;let checks=0;assert.equal(await a.renew(()=>{if(++checks===2)wall=8000;return true;}),false,'same-host consent must not revive a lease that expired during renewal');
 const after=await a.readLatest();assert.equal(after.ordinal,2);assert.equal(after.lease_until_ms,8000);
 assert.equal((await b.claim()).ordinal,3);assert.equal(await a.renew(),false);
 wall=11900;expireAppendAt=12000;await assert.rejects(b.renew(),/PRODUCT_HOST_EPOCH_EXPIRED_DURING_RENEWAL/);expireAppendAt=null;
 assert.equal((await b.readLatest()).ordinal,3);assert.equal((await b.readLatest()).lease_until_ms,12000);
 assert.equal(reads,1,'one independently validated latest epoch read under the original field lock');
});

test('native PostgreSQL wall-clock renewal survives an independent source read longer than the original 30-second lease and stops on revoke',{skip:!process.env.GEOX_I1_REAL_CONNECTION_FILE,timeout:55000},async t=>{
 const {openManagerLocalIsolatedI1DatabaseV1}=await import('../../../scripts/product/e2e01/manager-local-isolated-i1-database.mjs');
 const {createProductHostEpochMaintenanceV1}=await import('../src/services/manager_autonomous_product_host_epoch_v1.ts');
 const infrastructure=await openManagerLocalIsolatedI1DatabaseV1({connectionFile:process.env.GEOX_I1_REAL_CONNECTION_FILE});t.after(()=>infrastructure.close());
 const pool=infrastructure.pool,scope={tenant_id:'heartbeat-t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'pr',program_fact_id:'prf'},approval='heartbeat-a',actor='owner',created=Date.now(),until=created+120000;
 await pool.query("INSERT INTO public.field_index_v1(tenant_id,project_id,group_id,field_id,status,created_ts_ms,updated_ts_ms) VALUES ($1,$2,$3,$4,'ACTIVE',$5,$5)",[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id,created]);
 const consent={scope,actor_id:actor,approval_ref:approval,owner_ref:'owner-policy',created_at_ms:created,valid_until_ms:until,interval_ms:5000,max_model_water_m3:10,max_model_operations:2,test_only:true,production_hold:true,physical_execution:false};
 const put=async(db,event,reason)=>{const body={consent,event,reason};return db.query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',['fop_product_trial_'+digest([scope,approval,event]),'fop/autonomous/product-consent/test-only/v1',JSON.stringify({type:'fop_autonomous_product_consent_test_only_v1',payload:{...scope,approval_ref:approval,event,body,body_sha256:digest(body)}})]);};
 await put(pool,'CONSENT',null);
 const cfg={pool,scope,approval_ref:approval,actor_id:actor,valid_until_ms:until,lease_duration_ms:30000,clock:Date.now,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true};
 const host=createProductHostEpochV1(cfg),other=createProductHostEpochV1(cfg),initial=await host.claim();assert(initial);
 let lost=0;const maintenance=createProductHostEpochMaintenanceV1({interval_ms:5000,renewCurrent:()=>host.renew(),onLost(){lost++;}});t.after(()=>maintenance.stop());maintenance.start();
 // Separate original read-only principal. This intentionally delays an
 // isolated provider call; no farm observation, weather or operation is fabricated.
 const before=Date.now(),source=await infrastructure.readerPool.connect();
 try{await source.query('BEGIN READ ONLY');await source.query('SELECT pg_sleep(32)');await source.query('COMMIT');}finally{source.release();}
 const elapsed=Date.now()-before;assert(elapsed>=30000);assert.equal(lost,0);
 const latest=await host.readLatest();assert(latest.ordinal>initial.ordinal);assert.equal(latest.host_epoch_id,initial.host_epoch_id);assert.equal(latest.valid_until_ms,until);assert(latest.lease_until_ms>Date.now());
 assert.equal(await other.claim(),null);await host.assertCurrent(pool);
 const lock=await pool.connect();try{await lock.query('BEGIN');await lock.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 FOR UPDATE',[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id]);await put(lock,'TERMINAL','AUTHORITY_REVOKED');await lock.query('COMMIT');}catch(e){await lock.query('ROLLBACK');throw e;}finally{lock.release();}
 assert.equal(await maintenance.pulse(),false);assert.equal(lost,1);await assert.rejects(other.claim(),/PRODUCT_DURABLE_CONSENT_NOT_CURRENT/);
 console.log('PASS_NATIVE_REAL_WALL_LEASE_DURING_INDEPENDENT_READ',JSON.stringify({elapsed_ms:elapsed,original_lease_ms:30000,renewals:latest.ordinal-initial.ordinal,same_original_consent:true,competitor_denied:true,revocation_stops:true,test_only:true,actual_operation:false}));
});

// The post-sowing producer reads the work journal under REPEATABLE READ.
// A renewal committed by the original independent host while that read is
// in progress is not visible in its old snapshot. Do not mistake a current
// same-host epoch for a revoked grant; never accept an actually expired,
// replaced or terminated authority. No simulated field fact is manufactured.
test('native read-only work journal remains usable across original same-host lease renewal', {skip:!process.env.GEOX_I1_REAL_CONNECTION_FILE},async t=>{
 const {openManagerLocalIsolatedI1DatabaseV1}=await import('../../../scripts/product/e2e01/manager-local-isolated-i1-database.mjs');
 const {createIsolatedAutonomousProductJournalV1}=await import('../src/domain/program/manager_autonomous_native_checkpoint_store_v1.ts');
 const infrastructure=await openManagerLocalIsolatedI1DatabaseV1({connectionFile:process.env.GEOX_I1_REAL_CONNECTION_FILE});t.after(()=>infrastructure.close());
 const pool=infrastructure.pool,results={};
 for(const mode of ['renewed','renewed_new_checkpoint','expired','replaced','terminal','revoked']){
  const base=Date.now(),until=base+120000,scope={tenant_id:'TEST_ONLY-native-post-sow-read',project_id:'p',group_id:'g',field_id:'f-'+mode,season_id:'s',program_id:'pr',program_fact_id:'prf'},approval='approval-'+mode,actor='owner';
  let wall=base,live=true,hook=null;
  const flags={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true};
  await pool.query("INSERT INTO public.field_index_v1(tenant_id,project_id,group_id,field_id,status,created_ts_ms,updated_ts_ms) VALUES ($1,$2,$3,$4,'ACTIVE',$5,$5)",[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id,base]);
  const consent={scope,actor_id:actor,approval_ref:approval,owner_ref:'owner-policy',created_at_ms:base,valid_until_ms:until,interval_ms:1000,max_model_water_m3:10,max_model_operations:2,test_only:true,production_hold:true,physical_execution:false};
  const put=async(db,event,reason)=>{const body={consent,event,reason};await db.query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',['fop_product_trial_'+digest([scope,approval,event]),'fop/autonomous/product-consent/test-only/v1',JSON.stringify({type:'fop_autonomous_product_consent_test_only_v1',payload:{...scope,approval_ref:approval,event,body,body_sha256:digest(body)}})]);};
  await put(pool,'CONSENT',null);
  const cfg={pool,scope,approval_ref:approval,actor_id:actor,valid_until_ms:until,lease_duration_ms:30000,clock:()=>wall,...flags},host=createProductHostEpochV1(cfg),other=createProductHostEpochV1(cfg);assert(await host.claim());
  const instrumented={connect:async()=>{const db=await pool.connect();return {release:()=>db.release(),query:async(sql,values)=>{const r=await db.query(sql,values);if(hook&&sql.includes("record_json#>>'{payload,kind}'='CHECKPOINT'")&&sql.includes('ORDER BY')){const h=hook;hook=null;await h();}return r;}};}};
  const journal=createIsolatedAutonomousProductJournalV1({...cfg,pool:instrumented,max_model_water_m3:10,max_model_operations:2,require_product_consent_journal:true,host_epoch:host,grantCurrent:()=>live});
  const checkpoint={scope,approval_ref:approval,revision:1,source_event_ref:'obs-1',program_fact_id:'prf',state:'REVIEW_REQUIRED',reason:'IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED',checked_at_ms:wall,next_check_at_ms:wall+1000,candidate_ids:['IRRIGATION_REVIEW'],test_only:true,production_hold:true,physical_execution:false,action_authority:false};
  await journal.checkpoint.persist(0,checkpoint);
  wall=base+18000;
  hook=async()=>{
   if(mode==='renewed'||mode==='renewed_new_checkpoint'||mode==='terminal'||mode==='revoked')assert(await host.renew());
   if(mode==='renewed_new_checkpoint'){const writer=createIsolatedAutonomousProductJournalV1({...cfg,max_model_water_m3:10,max_model_operations:2,require_product_consent_journal:true,host_epoch:host,grantCurrent:()=>live});await writer.checkpoint.persist(1,{...checkpoint,revision:2,checked_at_ms:wall,next_check_at_ms:wall+1000,source_event_ref:'obs-2'});}
   wall=base+32000;
   if(mode==='replaced')assert(await other.claim());
   if(mode==='revoked')live=false;
   if(mode==='terminal'){const db=await pool.connect();try{await db.query('BEGIN');await db.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 FOR UPDATE',[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id]);await put(db,'TERMINAL','AUTHORITY_REVOKED');await db.query('COMMIT');}catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}}
  };
  const result=await journal.readWorkReceiptState({scope,actor_id:actor});
  assert.equal(!!result,mode==='renewed'||mode==='renewed_new_checkpoint',mode);
  if(result){if(mode==='renewed_new_checkpoint'){assert.equal(result.checkpoint.revision,2);assert.equal(result.checkpoint.source_event_ref,'obs-2');}else assert.deepEqual(result.checkpoint,checkpoint);assert.deepEqual(result.work_receipts,[]);}
  const rows=(await pool.query("SELECT count(*)::int n FROM public.facts WHERE source='fop/autonomous/product-host-epoch/test-only/v1' AND record_json#>>'{payload,approval_ref}'=$1",[approval])).rows[0].n;
  assert.equal(rows,mode==='expired'?1:2,'read must not renew or acquire an epoch');
  results[mode]=result?'CURRENT':'HOLD';
 }
 console.log('PASS_NATIVE_WORK_RECEIPT_SNAPSHOT_LEASE',JSON.stringify({results,original_lease_ms:30000,read_writes:0,test_only:true}));
});

// Actual real wall-clock reproduction: original field/consent and normal
// read-only work journal, with an independent 32s DB read (longer than its
// 30s epoch). Original heartbeat still owns renewals, no accelerated clock.
test('native actual wall work journal read crosses original finite epoch without stopping same host', {skip:!process.env.GEOX_I1_REAL_CONNECTION_FILE,timeout:90000},async t=>{
 const {openManagerLocalIsolatedI1DatabaseV1}=await import('../../../scripts/product/e2e01/manager-local-isolated-i1-database.mjs');
 const {createProductHostEpochMaintenanceV1}=await import('../src/services/manager_autonomous_product_host_epoch_v1.ts');
 const {createIsolatedAutonomousProductJournalV1}=await import('../src/domain/program/manager_autonomous_native_checkpoint_store_v1.ts');
 const infrastructure=await openManagerLocalIsolatedI1DatabaseV1({connectionFile:process.env.GEOX_I1_REAL_CONNECTION_FILE});t.after(()=>infrastructure.close());
 const pool=infrastructure.pool,now=Date.now(),until=now+120000,scope={tenant_id:'TEST_ONLY-actual-wall-journal',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'pr',program_fact_id:'prf'},approval='actual-wall-grant',actor='owner';
 await pool.query("INSERT INTO public.field_index_v1(tenant_id,project_id,group_id,field_id,status,created_ts_ms,updated_ts_ms) VALUES ($1,$2,$3,$4,'ACTIVE',$5,$5)",[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id,now]);
 const consent={scope,actor_id:actor,approval_ref:approval,owner_ref:'owner-policy',created_at_ms:now,valid_until_ms:until,interval_ms:1000,max_model_water_m3:10,max_model_operations:2,test_only:true,production_hold:true,physical_execution:false};
 const body={consent,event:'CONSENT',reason:null};
 await pool.query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',['fop_product_trial_'+digest([scope,approval,'CONSENT']),'fop/autonomous/product-consent/test-only/v1',JSON.stringify({type:'fop_autonomous_product_consent_test_only_v1',payload:{...scope,approval_ref:approval,event:'CONSENT',body,body_sha256:digest(body)}})]);
 const cfg={pool,scope,approval_ref:approval,actor_id:actor,valid_until_ms:until,lease_duration_ms:30000,clock:Date.now,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true};
 const host=createProductHostEpochV1(cfg),initial=await host.claim();assert(initial);
 let delay=false,readPasses=0,lost=0;
 const instrumented={connect:async()=>{const db=await pool.connect();return {release:()=>db.release(),query:async(sql,values)=>{const r=await db.query(sql,values);if(sql.includes("record_json#>>'{payload,kind}'='CHECKPOINT'")&&sql.includes('ORDER BY')){readPasses++;if(delay){delay=false;await db.query('SELECT pg_sleep(32)');}}return r;}};}};
 const journal=createIsolatedAutonomousProductJournalV1({...cfg,pool:instrumented,max_model_water_m3:10,max_model_operations:2,require_product_consent_journal:true,host_epoch:host,grantCurrent:()=>lost===0});
 const checkpoint={scope,approval_ref:approval,revision:1,source_event_ref:'obs-1',program_fact_id:'prf',state:'REVIEW_REQUIRED',reason:'IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED',checked_at_ms:Date.now(),next_check_at_ms:Date.now()+1000,candidate_ids:['IRRIGATION_REVIEW'],test_only:true,production_hold:true,physical_execution:false,action_authority:false};
 await journal.checkpoint.persist(0,checkpoint);
 const maint=createProductHostEpochMaintenanceV1({interval_ms:5000,renewCurrent:()=>host.renew(),onLost(){lost++;}});t.after(()=>maint.stop());maint.start();
 const start=Date.now(),before=readPasses;delay=true;
 const result=await journal.readWorkReceiptState({scope,actor_id:actor}),elapsed=Date.now()-start;
 assert(elapsed>=32000);assert.equal(lost,0);assert(result);assert.deepEqual(result.checkpoint,checkpoint);assert.equal(readPasses-before,2,'fresh complete historical read only after the old final epoch was stale');
 const latest=await host.readLatest();assert(latest.ordinal>initial.ordinal);assert.equal(latest.host_epoch_id,initial.host_epoch_id);assert.equal(latest.valid_until_ms,until);assert(latest.lease_until_ms>Date.now());
 await maint.stop();await host.assertCurrent(pool);
 console.log('PASS_NATIVE_ACTUAL_WALL_WORK_RECEIPT_READ',JSON.stringify({elapsed_ms:elapsed,original_lease_ms:30000,original_host_renewals:latest.ordinal-initial.ordinal,read_passes:readPasses-before,still_current:true,test_only:true}));
});
