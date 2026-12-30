import assert from 'node:assert/strict';
import test from 'node:test';
import {createManagerI1ClosedHourNativeSourceV1} from '../src/services/manager_i1_closed_hour_native_source_v1.ts';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
test('actual isolated PGlite geox_runtime role cannot impersonate dedicated I1 PostgreSQL DB; no source read or write', {skip:!pg}, async t=>{
 const {PGlite}=await import(pg),db=new PGlite();t.after(()=>db.close());
 const old=process.env.MCFT_I1_TEST_ONLY;process.env.MCFT_I1_TEST_ONLY='1';
 t.after(()=>{if(old===undefined)delete process.env.MCFT_I1_TEST_ONLY;else process.env.MCFT_I1_TEST_ONLY=old;});
 await db.exec(`CREATE ROLE geox_runtime_v1 LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;REVOKE CREATE ON SCHEMA public FROM PUBLIC;
 CREATE TABLE facts(fact_id text PRIMARY KEY,occurred_at timestamptz,source text,record_json jsonb);
 GRANT SELECT,INSERT ON facts TO geox_runtime_v1;SET SESSION AUTHORIZATION geox_runtime_v1;`);
 const query=async(sql,args)=>{const r=await db.query(sql,args);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
 const identity=(await query("SELECT current_database() db,current_user::text AS role,session_user::text AS session,rolsuper FROM pg_roles WHERE rolname=current_user")).rows[0];
 assert.equal(identity.role,'geox_runtime_v1');assert.equal(identity.session,'geox_runtime_v1');assert.equal(identity.rolsuper,false);assert.notEqual(identity.db,'geox_pv02_i1_test');
 const scope={tenant_id:'TEST_ONLY-tenant',project_id:'p',group_id:'g',field_id:'field',season_id:'season',zone_id:'zone',program_id:'program',program_fact_id:'program-fact'};
 const {program_id,program_fact_id,...base}=scope,until=Date.now()+600000;let sourceReads=0,live=true;
 const config={writerPool:{query,connect:async()=>({query,release(){}})},scope,approval_ref:'TEST_ONLY-plan-owner',started_at_ms:Date.now()-3600001,valid_until_ms:until,mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,current:()=>live,
 sourceAdmission:{scope:base,program_fact_id,approval_ref:'TEST_ONLY-independent-source',valid_until_ms:until,test_only:true,production_hold:true,physical_execution:false,source_lane:'SIMULATED_DEV_ONLY',readCurrentSupport:()=>{sourceReads++;return null;}},readCurrentClosedHour:()=>{sourceReads++;return null;}};
 const publish=createManagerI1ClosedHourNativeSourceV1(config);
 assert.throws(()=>createManagerI1ClosedHourNativeSourceV1({...config,physical_execution:true}),/MCFT_I1_CLOSED_HOUR_ISOLATED_ADMISSION_REQUIRED/);
 const r=await publish(new Date(Math.floor(Date.now()/3600000)*3600000).toISOString());
 assert.equal(r.reason,'MCFT_I1_DEDICATED_WRITER_REQUIRED');assert.equal(r.exact_pair,null);assert.equal(r.action_authority,false);
 live=false;assert.equal((await publish(new Date().toISOString())).reason,'MCFT_I1_SOURCE_OR_ENV_UNAVAILABLE');
 assert.equal(sourceReads,0);assert.equal((await query('SELECT count(*)::int n FROM facts')).rows[0].n,0);
});
