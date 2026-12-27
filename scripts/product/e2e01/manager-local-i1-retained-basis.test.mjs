import assert from 'node:assert/strict';
import test from 'node:test';
import {prepareManagerLocalI1RetainedBasisV1,verifyManagerLocalI1ReaderPoolV1} from './manager-local-i1-retained-basis.mjs';
const scope={tenant_id:'TEST_ONLY-tenant',project_id:'project',group_id:'group',field_id:'field',season_id:'season',program_id:'program',program_fact_id:'fact'};
const consent={scope,actor_id:'fdw_subject',owner_ref:'TEST_ONLY-owner',approval_ref:'TEST_ONLY-consent',valid_until_ms:Date.now()+60000,max_model_operations:1,max_model_water_m3:100,test_only:true,production_hold:true,physical_execution:false};
function setup(pool){
 let reads=0,credentialReads=0;
 const cfg={pool,profile:{subject:'subject',scope:{tenant_id:'TEST_ONLY-tenant',project_id:'project',group_id:'group'},field_id:'field'},readPolicy:()=>null,consent,current:()=>true,
  authority:{scope,approval_ref:consent.approval_ref,valid_until_ms:consent.valid_until_ms,assertCurrent(){},async grantCurrent(){return true;}},
  async getCredential(){credentialReads++;return 'service';},source:{mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false,action_authority:false,
   readAdmissions(){reads++;return [];},readContext(){reads++;return null;},assertCurrentAdmission(){reads++;return false;}},
  mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false};
 return {cfg,counts:()=>[reads,credentialReads]};
}
test('reference-only consent, missing source or mismatched service cannot open even a reader pool',async()=>{
 let connects=0;const {cfg,counts}=setup({async connect(){connects++;throw Error('UNEXPECTED_CONNECT');}});
 for(const changed of [{consent:{...consent,reference_only:true,max_model_operations:0,max_model_water_m3:0}},{source:undefined},{authority:{...cfg.authority,scope:{...scope,program_fact_id:'other'}}},{physical_execution:true}]){
  const r=await prepareManagerLocalI1RetainedBasisV1({...cfg,...changed});assert.equal(r.status,'HOLD');assert.equal(r.readerConfig,null);
 }
 assert.equal(connects,0);assert.deepEqual(counts(),[0,0]);
});
test('read pool checking held for writer membership or table writes, regardless of same reported DB; rollback',async()=>{
 const base={db:'geox_pv02_i1_test',role:'test_read',session_role:'test_read',read_only:true,safe:true,i1_writer_member:false,public_create:false,can_read:true,can_write:false};
 for(const invalid of [{i1_writer_member:true},{can_write:true},{role:'geox_runtime_v1',session_role:'geox_runtime_v1'},{safe:false}]){
  let rollback=0,released=0;
  const c={async query(sql){if(sql.startsWith('SELECT'))return {rows:[{...base,...invalid}]};if(sql==='ROLLBACK')rollback++;return {rows:[]};},release(){released++;}};
  const r=await verifyManagerLocalI1ReaderPoolV1({async connect(){return c;}});assert.equal(r.reason,'LOCAL_I1_INDEPENDENT_READ_ONLY_ROLE_REQUIRED');assert.equal(r.readerConfig,null);assert.equal(rollback,1);assert.equal(released,1);
 }
});
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
test('actual PGlite independent SQL reader cannot pass dedicated native PostgreSQL I1 gate', {skip:!pg},async t=>{
 const {PGlite}=await import(pg),db=new PGlite();t.after(()=>db.close());
 await db.exec(`CREATE ROLE geox_runtime_v1 LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
   CREATE ROLE geox_test_reader LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
   REVOKE CREATE ON SCHEMA public FROM PUBLIC;
   CREATE TABLE public.facts(fact_id text PRIMARY KEY);
   CREATE TABLE public.twin_fact_visibility_epoch_v1(visibility_epoch_id text PRIMARY KEY);
   CREATE TABLE public.twin_fact_visibility_index_v1(fact_id text PRIMARY KEY);
   GRANT SELECT ON public.facts,public.twin_fact_visibility_epoch_v1,public.twin_fact_visibility_index_v1 TO geox_test_reader;
   SET SESSION AUTHORIZATION geox_test_reader;`);
 const query=async(sql,args)=>{const r=await db.query(sql,args);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
 const pool={connect:async()=>({query,release(){}})};
 const actual=(await query('SELECT current_database() db,current_user::text role')).rows[0];assert.notEqual(actual.db,'geox_pv02_i1_test');assert.equal(actual.role,'geox_test_reader');
 const {cfg,counts}=setup(pool),r=await prepareManagerLocalI1RetainedBasisV1(cfg);assert.equal(r.reason,'LOCAL_I1_DEDICATED_DATABASE_REQUIRED');assert.equal(r.readerConfig,null);assert.deepEqual(counts(),[0,0]);
 assert.equal((await query('SELECT count(*)::int n FROM facts')).rows[0].n,0);
});
