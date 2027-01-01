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

// Actual dedicated TEST_ONLY database/time and independently admitted modeled
// season shape. This tests only the first source-selection guard: no source,
// observation, settlement, stage, or native pair is fabricated or inserted.
test('actual closed wall hour outside a separately modeled PLANNED period reaches only its independent retained-source reader',{skip:!process.env.GEOX_I1_REAL_CONNECTION_FILE},async t=>{
 const {openManagerLocalIsolatedI1DatabaseV1}=await import('../../../scripts/product/e2e01/manager-local-isolated-i1-database.mjs');
 const db=await openManagerLocalIsolatedI1DatabaseV1({connectionFile:process.env.GEOX_I1_REAL_CONNECTION_FILE});t.after(()=>db.close());
 const wall=(await db.writerPool.query('SELECT clock_timestamp() AS now')).rows[0].now.getTime(),h=Math.floor(wall/3600000)*3600000,iso=x=>new Date(x).toISOString(),started=h-60000,until=wall+600000;
 const scope={tenant_id:'TEST_ONLY-date-tenant',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'program',program_fact_id:'date-program-fact',zone_id:'zone'};
 const {program_id,program_fact_id,...base}=scope,year=new Date(h).getUTCFullYear()+1,start_date=year+'-05-01',end_date=year+'-10-31';
 const geometry={type:'Polygon',coordinates:[[[1,1],[2,1],[2,2],[1,1]]]};
 // The declared season and program are an isolated fixture, not real
 // source work or sample evidence. No precommit timestamp is fabricated.
 await db.pool.query("INSERT INTO public.field_index_v1(tenant_id,project_id,group_id,field_id,status,created_ts_ms,updated_ts_ms) VALUES($1,$2,$3,$4,'ACTIVE',$5,$5)",[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id,started]);
 await db.pool.query('INSERT INTO public.field_polygon_v1(tenant_id,field_id,polygon_geojson_json,updated_ts_ms) VALUES($1,$2,$3::jsonb,$4)',[scope.tenant_id,scope.field_id,JSON.stringify(geometry),started]);
 await db.pool.query("INSERT INTO public.field_season_index_v1(tenant_id,field_id,season_id,name,crop,start_date,end_date,status,created_ts_ms,updated_ts_ms) VALUES($1,$2,$3,'TEST_ONLY modeled date','CORN',$4,$5,'PLANNED',$6,$6)",[scope.tenant_id,scope.field_id,scope.season_id,start_date,end_date,started]);
 await db.pool.query('INSERT INTO public.facts VALUES($1,$2,$3,$4::jsonb)',[program_fact_id,iso(started-1),'manager/field-program/v1',JSON.stringify({type:'field_program_v1',payload:{...scope,crop_code:'CORN',status:'DRAFT'}})]);
 let sourceReads=0,stageReads=0,live=true;
 const config={writerPool:db.writerPool,scope,approval_ref:'date-consent',started_at_ms:started,valid_until_ms:until,mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,current:()=>live,
  sourceAdmission:{scope:base,program_fact_id,approval_ref:'root-owner',valid_until_ms:until,test_only:true,production_hold:true,physical_execution:false,source_lane:'SIMULATED_DEV_ONLY',readCurrentSupport:()=>{throw Error('no evidence can reach support');}},readCurrentClosedHour:(s,H)=>{assert.deepEqual(s,scope);assert.equal(H,iso(h));sourceReads++;return null;}};
 const settled=createManagerI1ClosedHourNativeSourceV1({...config,generic_model_approval_ref:'water-owner',generic_settled_source_approval_ref:'thermal-owner',readCurrentGenericSettledSource:()=>{stageReads++;return null;}});
 const legacy=createManagerI1ClosedHourNativeSourceV1(config);
 assert.equal((await legacy(iso(h))).reason,'MCFT_I1_FIELD_BOUNDARY_OR_SEASON_NOT_CURRENT');assert.equal(sourceReads,0);
 assert.equal((await settled(iso(h-3600000))).reason,'MCFT_I1_ACTUAL_CLOSED_HOUR_REQUIRED');assert.equal(sourceReads,0);
 const missingScope={...scope,program_fact_id:'foreign-program-fact'};
 const wrongProgram=createManagerI1ClosedHourNativeSourceV1({...config,scope:missingScope,sourceAdmission:{...config.sourceAdmission,program_fact_id:missingScope.program_fact_id},generic_model_approval_ref:'water-owner',generic_settled_source_approval_ref:'thermal-owner',readCurrentGenericSettledSource:()=>{throw Error('wrong current program must not read science');}});
 assert.equal((await wrongProgram(iso(h))).reason,'MCFT_I1_PROGRAM_NOT_CURRENT');assert.equal(sourceReads,0);
 const r=await settled(iso(h));assert.equal(r.reason,'MCFT_I1_RETAINED_EXACT_SOURCE_UNAVAILABLE');assert.equal(r.exact_pair,null);
 console.log('MCFT_MODELED_PERIOD_WALL_H_GUARD',{actual_wall_day:iso(h).slice(0,10),start_date,end_date,sourceReads,stageReads,exact_pair:null,test_only:true});
 assert.equal(sourceReads,1,'settled lane must reach its original independent source even when actual H is outside the modeled season');
 assert.equal(stageReads,0);
 live=false;assert.equal((await settled(iso(h))).reason,'MCFT_I1_SOURCE_OR_ENV_UNAVAILABLE');assert.equal(sourceReads,1);
 assert.equal((await db.readerPool.query("SELECT count(*)::int n FROM public.facts WHERE record_json->>'type' IN ('mcft_customer_native_state_fact_v1','mcft_customer_native_forecast_fact_v1')")).rows[0].n,0);
});
