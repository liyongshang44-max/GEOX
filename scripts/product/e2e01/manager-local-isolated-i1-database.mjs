// Dedicated new loopback PostgreSQL only. No business facts, fields or plans
// are seeded. The normal local host receives only ordinary manager SQL role.
import {Pool} from 'pg';
import {readFile,lstat,writeFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const db='geox_pv02_i1_test', host='127.0.0.1',port=55480;
const roles={pool:'geox_i1_isolated_manager_v1',writerPool:'geox_runtime_v1',readerPool:'geox_i1_isolated_reader_v1',installationPool:'geox_i1_isolated_installation_v1'};
const newPool=(user,password)=>new Pool({host,port,database:db,user,password,max:8,application_name:'GEOX-D23-ISOLATED-'+user});
const ident=async pool=>(await pool.query("SELECT current_database() db,session_user::text role,current_user::text current_role,host(inet_server_addr()) ip,inet_server_port() port,version() version FROM pg_roles WHERE rolname=current_user")).rows[0];
const verify=async(pool,role)=>{const r=await ident(pool);assert.equal(r.db,db);assert.equal(r.role,role);assert.equal(r.current_role,role);assert.equal(r.ip,host);assert.equal(r.port,port);assert.match(r.version,/PostgreSQL 17\.12/);};
export async function bootstrapManagerLocalIsolatedI1DatabaseV1({adminPassword,connectionFile,root,referenceManual=false}){
 if(referenceManual)assert(process.env.NODE_ENV==='test'&&process.env.GEOX_RUNTIME_ENV==='test');
 const admin=newPool('agent',adminPassword);try{
 await verify(admin,'agent');assert.equal((await admin.query("SELECT to_regclass('public.facts') r")).rows[0].r,null);
 assert.equal((await admin.query("SELECT extversion FROM pg_extension WHERE extname='pgcrypto'")).rows[0].extversion,'1.3');
 const secrets=Object.fromEntries(Object.values(roles).map(r=>[r,randomBytes(24).toString('hex')]));
 await admin.query(Object.entries(secrets).map(([r,s])=>`CREATE ROLE ${r} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD '${s}';`).join('\n')+`
 CREATE ROLE geox_mcft_migration_owner_v1 NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
 REVOKE CREATE ON SCHEMA public FROM PUBLIC;
 CREATE SCHEMA geox_manager_v1;
 GRANT USAGE ON SCHEMA public,geox_manager_v1 TO geox_runtime_v1,geox_i1_isolated_manager_v1,geox_i1_isolated_reader_v1,geox_mcft_migration_owner_v1;
 CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);
 CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text,name text,field_name text,area_ha numeric,area_m2 numeric,geojson_json jsonb,status text,created_ts_ms bigint,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id));
 CREATE TABLE public.field_polygon_v1(tenant_id text,field_id text,polygon_geojson_json jsonb,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id));
 CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,name text,crop text,start_date date,end_date date,status text,created_ts_ms bigint,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id,season_id));
 CREATE TABLE public.device_index_v1(tenant_id text,device_id text,display_name text,device_mode text,created_ts_ms bigint,last_credential_id text,last_credential_status text,PRIMARY KEY(tenant_id,device_id));
 CREATE TABLE public.device_credential_index_v1(tenant_id text,device_id text,credential_id text,credential_hash text,status text,issued_ts_ms bigint,revoked_ts_ms bigint,PRIMARY KEY(tenant_id,device_id,credential_id));
 CREATE TABLE public.device_binding_index_v1(tenant_id text,field_id text,device_id text,bound_ts_ms bigint,PRIMARY KEY(tenant_id,device_id));
 CREATE TABLE public.device_capability(tenant_id text,device_id text,capabilities jsonb,updated_ts_ms bigint,PRIMARY KEY(tenant_id,device_id));
 CREATE TABLE public.device_status_index_v1(tenant_id text,device_id text,last_telemetry_ts_ms bigint,last_heartbeat_ts_ms bigint,battery_percent int,rssi_dbm int,fw_ver text,updated_ts_ms bigint,PRIMARY KEY(tenant_id,device_id));`);
 for(const migration of ['2026_06_06_c8_formal_e2e_telemetry_projection_v1.sql','product/2026_11_26_manager_persistence_v1.sql','2026_04_30_security_audit_event_v1.sql','2026_07_20_mcft_cap_07_fact_visibility_support.sql']){
  const sql=await readFile(resolve(root,'apps/server/db/migrations',migration),'utf8');
  await admin.query('BEGIN;'+sql+'COMMIT;');
 }
 // Reuse the existing compatibility DDL and exact relation/index assertions.
 // The projection is empty, with no Skill facts or rows synthesized.
 const {ensureRuntimeSkillRegistryCompatibilityV1}=await import(pathToFileURL(resolve(root,'apps/server/src/infra/runtime_skill_registry_compatibility_bootstrap_v1.ts')).href);
 await ensureRuntimeSkillRegistryCompatibilityV1(admin);
 await admin.query(`
 GRANT SELECT ON public.skill_registry_read_v1 TO geox_i1_isolated_installation_v1,geox_i1_isolated_manager_v1;
 GRANT SELECT,INSERT ON public.facts TO geox_i1_isolated_manager_v1,geox_i1_isolated_installation_v1;
 GRANT USAGE,CREATE ON SCHEMA public TO geox_i1_isolated_installation_v1;
 ALTER TABLE public.device_index_v1 OWNER TO geox_i1_isolated_installation_v1;
 ALTER TABLE public.device_capability OWNER TO geox_i1_isolated_installation_v1;
 ALTER TABLE public.device_credential_index_v1 OWNER TO geox_i1_isolated_installation_v1;
 ALTER TABLE public.device_binding_index_v1 OWNER TO geox_i1_isolated_installation_v1;
 ALTER TABLE public.device_status_index_v1 OWNER TO geox_i1_isolated_installation_v1;
 ALTER DEFAULT PRIVILEGES FOR ROLE geox_i1_isolated_installation_v1 IN SCHEMA public GRANT SELECT ON TABLES TO geox_i1_isolated_manager_v1,geox_i1_isolated_reader_v1,geox_runtime_v1;
 GRANT SELECT ON public.field_index_v1,public.field_polygon_v1,public.field_season_index_v1 TO geox_i1_isolated_installation_v1;
 GRANT SELECT,INSERT,UPDATE ON public.field_index_v1,public.field_polygon_v1,public.field_season_index_v1,public.device_binding_index_v1 TO geox_i1_isolated_manager_v1;
 GRANT SELECT ON public.device_index_v1,public.device_credential_index_v1,public.device_status_index_v1,public.telemetry_index_v1,public.device_observation_index_v1,public.twin_fact_visibility_epoch_v1,public.twin_fact_visibility_index_v1 TO geox_i1_isolated_manager_v1;
 -- Normal D18 CONNECT locks the existing registered device identity. PG
 -- requires UPDATE on one column for SELECT FOR UPDATE; RLS explicitly
 -- forbids modifying any row, even in this dedicated isolated database.
 GRANT UPDATE(device_id) ON public.device_index_v1 TO geox_i1_isolated_manager_v1;
 ALTER TABLE public.device_index_v1 ENABLE ROW LEVEL SECURITY;
 CREATE POLICY isolated_device_manager_read ON public.device_index_v1 FOR SELECT TO geox_i1_isolated_manager_v1 USING(true);
 CREATE POLICY isolated_device_manager_lock ON public.device_index_v1 FOR UPDATE TO geox_i1_isolated_manager_v1 USING(device_mode='simulator') WITH CHECK(false);
 CREATE POLICY isolated_device_reader ON public.device_index_v1 FOR SELECT TO geox_i1_isolated_reader_v1 USING(true);
 CREATE POLICY isolated_device_runtime ON public.device_index_v1 TO geox_runtime_v1 USING(true) WITH CHECK(true);
 GRANT SELECT,INSERT ON ALL TABLES IN SCHEMA geox_manager_v1 TO geox_i1_isolated_manager_v1;
 GRANT SELECT,INSERT ON public.security_audit_event_v1 TO geox_i1_isolated_manager_v1,geox_runtime_v1,geox_i1_isolated_installation_v1;
 GRANT SELECT ON public.device_capability TO geox_i1_isolated_manager_v1;
 GRANT SELECT,INSERT,UPDATE ON public.device_capability TO geox_runtime_v1;
 REVOKE INSERT ON geox_manager_v1.migration_ledger_v1 FROM geox_i1_isolated_manager_v1;
 GRANT SELECT,INSERT,UPDATE ON public.facts,public.device_index_v1,public.device_credential_index_v1,public.device_binding_index_v1,public.device_status_index_v1,public.telemetry_index_v1,public.device_observation_index_v1 TO geox_runtime_v1;
 GRANT SELECT ON public.field_index_v1,public.field_polygon_v1,public.field_season_index_v1 TO geox_runtime_v1;
 GRANT SELECT ON ALL TABLES IN SCHEMA public,geox_manager_v1 TO geox_i1_isolated_reader_v1;
 ALTER TABLE public.facts ENABLE ROW LEVEL SECURITY;
 CREATE POLICY isolated_manager_read ON public.facts FOR SELECT TO geox_i1_isolated_manager_v1 USING(true);
 CREATE POLICY isolated_manager_write ON public.facts FOR INSERT TO geox_i1_isolated_manager_v1 WITH CHECK(
 (source='control' AND record_json->>'type' IN ('field_created_v1','field_updated_v1','field_season_upserted_v1','device_bound_to_field_v1'))
 OR (source='manager/field-program/v1' AND record_json->>'type'='field_program_v1')
 OR (source='manager/field-program-intent/v1' AND record_json->>'type'='field_program_intent_only_v1'
     AND record_json->'payload' @> '{"status":"INTENT_ONLY","test_only":true,"action_authority":false,"production_eligible":false}'::jsonb
     AND record_json->'payload' ?& ARRAY['tenant_id','project_id','group_id','field_id','actor_id','program_id','request_id']
     AND NOT (record_json->'payload' ?| ARRAY['season_id','start_date','end_date','manager_reported_sowing','manager_reported_stage','execution_policy']))
 OR (source='manager/production-inputs/v1' AND record_json->>'type'='manager_production_inputs_v1')
 OR (source='manager/shared-resource-inputs/v1' AND record_json->>'type'='manager_shared_resource_inputs_v1')
 OR (source='fop/autonomous/product-consent/test-only/v1' AND record_json->>'type'='fop_autonomous_product_consent_test_only_v1')
 OR (source='fop/autonomous/product-host-epoch/test-only/v1' AND record_json->>'type'='fop_autonomous_product_host_epoch_test_only_v1')
 OR (source='fop/autonomous/native-checkpoint/test-only/v1' AND record_json->>'type'='fop_autonomous_native_checkpoint_test_only_v1')
 OR (source='fop/autonomous/product-model/test-only/v1' AND record_json->>'type'='fop_autonomous_product_model_test_only_v1')
 OR (source='manager/decision-time-basis/v1' AND record_json->>'type'='context_snapshot_v1')
 );
 CREATE POLICY isolated_installation_read ON public.facts FOR SELECT TO geox_i1_isolated_installation_v1 USING(true);
 CREATE POLICY isolated_installation_write ON public.facts FOR INSERT TO geox_i1_isolated_installation_v1 WITH CHECK(
 (source='control' AND record_json->>'type' IN ('device_registered_v1','device_credential_issued_v1','device_credential_revoked_v1'))
 OR (source='api/skill_registry/v1' AND record_json->>'type' IN ('skill_definition_v1','skill_binding_v1')));
 CREATE POLICY isolated_i1_runtime ON public.facts TO geox_runtime_v1 USING(true) WITH CHECK(true);
 CREATE POLICY isolated_reader ON public.facts FOR SELECT TO geox_i1_isolated_reader_v1 USING(true);`);
 if(referenceManual){
  // Existing isolated roles only. The manager may retain the original
  // reference note and read the exact linked task/receipt. The independent
  // source/control runtime owns writes, never the manager reference role.
  const {ensureHumanExecutorRuntime}=await import(pathToFileURL(resolve(root,'apps/server/src/routes/human_executors_v1.ts')).href);
  const {ensureAoActReceiptTaskGuardV1}=await import(pathToFileURL(resolve(root,'apps/server/src/routes/control_ao_act.ts')).href);
  const {ensureDerivedSensingStateProjectionV1}=await import(pathToFileURL(resolve(root,'apps/server/src/services/derived_sensing_state_service_v1.ts')).href);
  const {ensureFieldFertilityStateProjectionV1}=await import(pathToFileURL(resolve(root,'apps/server/src/projections/field_fertility_state_v1.ts')).href);
  await admin.query(await readFile(resolve(root,'apps/server/db/migrations/2026_06_21_operation_plan_index_v1.sql'),'utf8'));
  await ensureHumanExecutorRuntime(admin);
  await ensureDerivedSensingStateProjectionV1(admin);
  await ensureFieldFertilityStateProjectionV1(admin);
  await admin.query('CREATE SCHEMA geox_b3a_receipt_v1');
  await ensureAoActReceiptTaskGuardV1(admin);
  await admin.query(`
   CREATE POLICY isolated_manager_manual_reference_note ON public.facts FOR INSERT TO geox_i1_isolated_manager_v1 WITH CHECK(
    source='manager/field-program/production-measure/v1' AND record_json->>'type'='field_program_note_v1'
    AND record_json#>'{payload,work_draft}' @> '{"test_only":true,"action_authority":false,"production_eligible":false,"production_measure":{"kind":"SOWING"}}'::jsonb
    AND record_json#>'{payload,autonomous_creation,manual_request}' IS NOT NULL
    AND record_json#>>'{payload,created_by_principal_kind}'='SERVICE_ACCOUNT');
   GRANT SELECT ON public.work_assignment_index_v1,public.work_assignment_audit_v1 TO geox_i1_isolated_manager_v1;
   GRANT USAGE ON SCHEMA geox_b3a_receipt_v1 TO geox_i1_isolated_manager_v1,geox_runtime_v1;
   GRANT SELECT ON geox_b3a_receipt_v1.ao_act_receipt_task_guard_v1 TO geox_i1_isolated_manager_v1;
   GRANT SELECT,INSERT ON geox_b3a_receipt_v1.ao_act_receipt_task_guard_v1 TO geox_runtime_v1;
   GRANT SELECT,INSERT,UPDATE ON public.service_team_index_v1,public.human_executor_index_v1,public.work_assignment_index_v1,public.operation_handoff_v1,public.work_assignment_reassign_log_v1,public.work_assignment_audit_v1,public.operation_plan_index_v1,public.derived_sensing_state_index_v1,public.field_fertility_state_v1 TO geox_runtime_v1;
   GRANT SELECT ON ALL TABLES IN SCHEMA geox_manager_v1 TO geox_runtime_v1;
   GRANT UPDATE(field_id) ON public.field_index_v1 TO geox_runtime_v1;
   GRANT UPDATE(season_id) ON public.field_season_index_v1 TO geox_runtime_v1;
   ALTER TABLE public.field_index_v1 ENABLE ROW LEVEL SECURITY;
   ALTER TABLE public.field_season_index_v1 ENABLE ROW LEVEL SECURITY;
   CREATE POLICY isolated_manual_manager_field ON public.field_index_v1 TO geox_i1_isolated_manager_v1 USING(true) WITH CHECK(true);
   CREATE POLICY isolated_manual_manager_season ON public.field_season_index_v1 TO geox_i1_isolated_manager_v1 USING(true) WITH CHECK(true);
   CREATE POLICY isolated_manual_runtime_field_read ON public.field_index_v1 FOR SELECT TO geox_runtime_v1 USING(true);
   CREATE POLICY isolated_manual_runtime_field_lock ON public.field_index_v1 FOR UPDATE TO geox_runtime_v1 USING(true) WITH CHECK(false);
   CREATE POLICY isolated_manual_runtime_season_read ON public.field_season_index_v1 FOR SELECT TO geox_runtime_v1 USING(true);
   CREATE POLICY isolated_manual_runtime_season_lock ON public.field_season_index_v1 FOR UPDATE TO geox_runtime_v1 USING(true) WITH CHECK(false);
   CREATE POLICY isolated_manual_reader_field ON public.field_index_v1 FOR SELECT TO geox_i1_isolated_reader_v1,geox_i1_isolated_installation_v1 USING(true);
   CREATE POLICY isolated_manual_reader_season ON public.field_season_index_v1 FOR SELECT TO geox_i1_isolated_reader_v1,geox_i1_isolated_installation_v1 USING(true);
  `);
 }
 // Actual PG lock-only role preflight. Temporary synthetic row is never
 // committed and never enters facts; no customer field/device is created.
 const lock=await admin.connect();
 try{
  await lock.query('BEGIN');
  await lock.query("INSERT INTO public.device_index_v1(tenant_id,device_id,display_name,device_mode,created_ts_ms) VALUES('TEST_ONLY-preflight','TEST_ONLY-lock-row','TEST_ONLY transient lock','simulator',0)");
  await lock.query('SET LOCAL ROLE geox_i1_isolated_manager_v1');
  const q=await lock.query("SELECT device_id FROM public.device_index_v1 WHERE tenant_id='TEST_ONLY-preflight' AND device_id='TEST_ONLY-lock-row' FOR UPDATE");
  assert.equal(q.rows.length,1,'ISOLATED_MANAGER_DEVICE_LOCK_REQUIRED');
  await lock.query('SAVEPOINT denied_identity_change');
  await assert.rejects(()=>lock.query("UPDATE public.device_index_v1 SET device_id=device_id WHERE tenant_id='TEST_ONLY-preflight' AND device_id='TEST_ONLY-lock-row'"),e=>e.code==='42501');
  await lock.query('ROLLBACK TO SAVEPOINT denied_identity_change');
  // Ordinary pending intent is a distinct original fact type, never a
  // season or execution grant. Verify the dedicated TEST_ONLY role can
  // append this exact type, rejects unsafe variants, and rolls back proof.
  const intentPayload={tenant_id:'TEST_ONLY-preflight',project_id:'TEST_ONLY-preflight',group_id:'TEST_ONLY-preflight',field_id:'TEST_ONLY-preflight',actor_id:'TEST_ONLY-preflight',program_id:'TEST_ONLY-preflight',request_id:'TEST_ONLY-preflight',status:'INTENT_ONLY',test_only:true,action_authority:false,production_eligible:false};
  const intentInsert=(id,payload)=>lock.query("INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,clock_timestamp(),'manager/field-program-intent/v1',$2::jsonb)",[id,JSON.stringify({type:'field_program_intent_only_v1',payload})]);
  assert.equal((await intentInsert('TEST_ONLY-preflight-intent',intentPayload)).rowCount,1);
  for(const bad of [{action_authority:true},{test_only:false},{production_eligible:true},{season_id:'TEST_ONLY-forbidden'},{status:'DRAFT'}]){
   await lock.query('SAVEPOINT denied_intent');await assert.rejects(()=>intentInsert('TEST_ONLY-preflight-denied-intent',{...intentPayload,...bad}),e=>e.code==='42501');await lock.query('ROLLBACK TO SAVEPOINT denied_intent');await lock.query('RELEASE SAVEPOINT denied_intent');
  }
  await lock.query('ROLLBACK');
  assert.equal((await lock.query("SELECT count(*)::int n FROM public.facts WHERE fact_id LIKE 'TEST_ONLY-preflight%intent'")).rows[0].n,0);
  console.log('D91_MANAGER_INTENT_ONLY_RLS_PASS',JSON.stringify({exact_intent_insert:true,unsafe_variants_denied:5,temporary_facts_rolled_back:true}));
  assert.equal((await lock.query("SELECT count(*)::int n FROM public.device_index_v1 WHERE tenant_id='TEST_ONLY-preflight'")).rows[0].n,0);
  console.log('D23_MANAGER_DEVICE_ROW_LOCK_ONLY_PASS',JSON.stringify({lock:true,actual_update_denied:true,temporary_row_rolled_back:true,no_fact:true}));
 }finally{await lock.query('ROLLBACK').catch(()=>{});lock.release();}
 await writeFile(connectionFile,JSON.stringify({schema:'geox.manager.local-isolated-i1-connection.v1',database:db,host,port,secrets,...(referenceManual?{reference_manual:true}:{})}),{flag:'wx',mode:0o600});
 const p=await openManagerLocalIsolatedI1DatabaseV1({connectionFile,referenceManual});await p.close();
 console.log('D23_ISOLATED_PG_BOOTSTRAP_OK',JSON.stringify({database:db,host,port,empty_business_database:true,manager_protected_pair_insert_denied:true,reader_read_only:true}));
 }finally{await admin.end();}
}
export async function openManagerLocalIsolatedI1DatabaseV1({connectionFile,referenceManual=false}){
 const info=await lstat(connectionFile);assert(info.isFile()&&!info.isSymbolicLink()&&(info.mode&0o077)===0&&info.size<4096);
 const c=JSON.parse(await readFile(connectionFile,'utf8'));assert.equal(c.schema,'geox.manager.local-isolated-i1-connection.v1');assert.equal(c.database,db);assert.equal(c.host,host);assert.equal(c.port,port);assert.equal(c.reference_manual===true,referenceManual);
 if(referenceManual)assert(process.env.NODE_ENV==='test'&&process.env.GEOX_RUNTIME_ENV==='test');
 const p=Object.fromEntries(Object.entries(roles).map(([k,r])=>[k,newPool(r,c.secrets[r])]));
 const close=()=>Promise.all(Object.values(p).map(x=>x.end()));
 try{for(const [k,r] of Object.entries(roles))await verify(p[k],r);
 await assert.rejects(()=>p.pool.query("INSERT INTO public.facts VALUES('denied-native',clock_timestamp(),'system',$1::jsonb)",[JSON.stringify({type:'mcft_customer_native_state_fact_v1'})]),e=>e.code==='42501');
 assert.equal((await p.pool.query("SELECT count(*)::int n FROM public.facts WHERE fact_id='denied-native'")).rows[0].n,0);
 const acl=(await p.readerPool.query("SELECT rolsuper,has_schema_privilege(current_user,'public','CREATE') schema_create,has_table_privilege(current_user,'public.facts','INSERT') writing FROM pg_roles WHERE rolname=current_user")).rows[0];
 assert.deepEqual(acl,{rolsuper:false,schema_create:false,writing:false});
 if(referenceManual){
  const acl=(await p.pool.query("SELECT has_schema_privilege(current_user,'public','CREATE') can_create,has_table_privilege(current_user,'public.work_assignment_index_v1','SELECT') assignment_read,has_table_privilege(current_user,'public.work_assignment_index_v1','INSERT') assignment_insert,has_table_privilege(current_user,'public.work_assignment_index_v1','UPDATE') assignment_update,has_table_privilege(current_user,'geox_b3a_receipt_v1.ao_act_receipt_task_guard_v1','SELECT') receipt_read,has_table_privilege(current_user,'geox_b3a_receipt_v1.ao_act_receipt_task_guard_v1','INSERT') receipt_insert")).rows[0];
  assert.deepEqual(acl,{can_create:false,assignment_read:true,assignment_insert:false,assignment_update:false,receipt_read:true,receipt_insert:false});
 }
 return {...p,close};
 }catch(e){await close();throw e;}
}
