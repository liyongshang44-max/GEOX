// Disposable private runner only. Applies actual product migration; no live client config.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { runProductManagerMigrationV1 } from '../../../apps/server/src/infra/product_manager_migration_v1.ts';

export async function provisionActualManagerDb(){
 assert.equal(process.env.GITHUB_ACTIONS,'true');
 assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
 assert.equal(process.env.GITHUB_EVENT_NAME,'pull_request');
 assert.equal(process.env.P6_TEST_ONLY,'1');
 assert.equal(process.env.GITHUB_REPOSITORY,'liyongshang44-max/farm-decision-workspace');
 const url=new URL(process.env.GEOX_TEST_PRODUCT_BOOTSTRAP_URL);
 assert.equal(url.origin,'null');
 assert.equal(url.protocol,'postgresql:');assert.equal(url.hostname,'127.0.0.1');
 assert.equal(url.port,'15435');assert.equal(url.pathname,'/landos');assert.equal(url.username,'postgres');
 assert.ok(url.password&& !url.search && !url.hash);
 const root=resolve(process.cwd()), admin=new Pool({connectionString:url.href,max:1});
 const runtime=Object.assign(new URL(url),{username:'geox_runtime_v1',password:randomBytes(24).toString('hex')});
 const migrator=Object.assign(new URL(url),{username:'geox_product_migrator_v1',password:randomBytes(24).toString('hex')});
 try{
  const {rows:[safe]}=await admin.query(`SELECT current_database()='landos' AS db,
    NOT EXISTS(SELECT 1 FROM pg_namespace WHERE nspname='geox_manager_v1') AS uninitialized,
    to_regclass('public.facts') IS NULL AND to_regclass('public.field_index_v1') IS NULL AS empty_tables,
    NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN
      ('geox_runtime_v1','geox_product_migrator_v1','geox_product_migration_owner_v1')) AS empty_roles`);
  assert.deepEqual(safe,{db:true,uninitialized:true,empty_tables:true,empty_roles:true});
  const native=readFileSync(resolve(root,'docker/postgres/init/001_schema.sql'),'utf8');
  for(const table of ['facts','field_index_v1']){
   const stmt=native.match(new RegExp('CREATE TABLE IF NOT EXISTS '+table+' \\([\\s\\S]*?\\n\\);'));
   assert.ok(stmt,'NATIVE_INIT_TABLE_MISSING');await admin.query(stmt[0]);
  }
  await admin.query(`CREATE ROLE geox_runtime_v1 LOGIN PASSWORD '${runtime.password}' NOSUPERUSER NOCREATEDB NOCREATEROLE;
    CREATE ROLE geox_product_migrator_v1 LOGIN NOINHERIT PASSWORD '${migrator.password}' NOSUPERUSER NOCREATEDB NOCREATEROLE;
    GRANT SELECT ON public.field_index_v1 TO geox_runtime_v1;`);
  await admin.query(readFileSync(resolve(root,'apps/server/db/migrations/product/provision_manager_schema_v1.sql'),'utf8'));
  const migration=await runProductManagerMigrationV1({migrationDatabaseUrl:migrator.href,subjectCommit:'7898bcf7cee8b19d5e14231cec250bfba1b19e3e',repositoryRoot:root});
  assert.equal(migration.status,'PASS');assert.equal(migration.action,'APPLIED');
  return {runtimeDatabaseUrl:runtime.href,migration};
 }finally{await admin.end();}
}
