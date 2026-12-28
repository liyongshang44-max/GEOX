import test from 'node:test';
import assert from 'node:assert/strict';
import {nextIndependentActualClosedHourV1 as next,prepareManagerLocalI1ClosedHourSimulationV1 as prepare} from './manager-local-i1-closed-hour-simulation.mjs';
import {createManagerI1ClosedHourNativeSourceV1 as create} from '../../../apps/server/src/services/manager_i1_closed_hour_native_source_v1.ts';
const H=Date.parse('2026-12-28T03:00:00.000Z'),hour=3600000;
test('generic actual upcoming hour may skip elapsed or missed hours; no past or fake boundary',()=>{
 assert.equal(next(H-1,H),null);assert.equal(next(H,H),H+hour);
 assert.equal(next(H+hour-300000,H),H+hour);
 assert.equal(next(H+4*hour+1000,H),H+5*hour);
 assert.equal(next(H+4*hour,H+1),null);
});
const scope={tenant_id:'test-t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',zone_id:'z',program_id:'plan',program_fact_id:'current-plan-fact'},
{program_id,program_fact_id,...base}=scope,until=Date.now()+hour;
const sourceAdmission={scope:base,program_fact_id,approval_ref:'source-owner',valid_until_ms:until,test_only:true,production_hold:true,physical_execution:false,source_lane:'SIMULATED_DEV_ONLY',readCurrentSupport:()=>null};
const cfg={writerPool:{},scope,approval_ref:'plan-owner',started_at_ms:Date.now()-100,valid_until_ms:until,mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,current:()=>false,sourceAdmission,readCurrentClosedHour:()=>null};
test('explicit independent generic grant distinct from source and plan; unchanged legacy gate',async()=>{
 assert.throws(()=>create({...cfg,generic_model_approval_ref:'source-owner'}),/GENERIC_SOURCE_ADMISSION_REQUIRED/);
 assert.throws(()=>create({...cfg,generic_model_approval_ref:'plan-owner'}),/GENERIC_SOURCE_ADMISSION_REQUIRED/);
 assert.equal((await create({...cfg,generic_model_approval_ref:'generic-owner'})(new Date(H).toISOString())).reason,'MCFT_I1_SOURCE_OR_ENV_UNAVAILABLE');
 assert.equal((await create(cfg)(new Date(H).toISOString())).reason,'MCFT_I1_SOURCE_OR_ENV_UNAVAILABLE');
});
const world={scope,approval_ref:'source-owner',installation_ref:'test-installation',device_id:'probe',mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false,valid_until_ms:until,root_zone_depth_mm:1000,area_ha:1,hourly_et0_mm:0.25,hourly_rainfall_mm:0,initial_vwc_percent:25,field_capacity_fraction:.3,wilting_point_fraction:.1,saturation_fraction:.5};
const params={...cfg,readerPool:{},sourceCurrent:()=>false,readStageKc:()=>null,readDeviceBinding:()=>null,calendarSource:{annotateRaw(){},flush(){},readCalendarState(){}}};
test('generic provider rejects fixed cycle controls or same owner refs; revoked source cannot return native proof',async()=>{
 for(const extra of [{generic_model_approval_ref:'plan-owner'},{generic_model_approval_ref:'generic-owner',cycle_limit:2},{generic_model_approval_ref:'generic-owner',multi_cycle_approval_ref:'legacy'}])assert.throws(()=>prepare({...params,worldAdmission:{...world,...extra}}),/GENERIC_SOURCE_ADMISSION_REQUIRED/);
 const source=prepare({...params,worldAdmission:{...world,generic_model_approval_ref:'generic-owner'}});
 assert.equal((await source.refresh()).reason,'MCFT_I1_SOURCE_REVOKED');assert.equal(source.readCurrentLogicalHour(),null);assert.equal(await source.readCycleProof('raw'),null);assert.equal(await source.confirmWaterEffect({receipt_id:'missing'}),false);source.close();
});
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
test('actual non-dedicated database generic writer stays denied without source reads', {skip:!pg},async t=>{
 const {PGlite}=await import(pg),db=new PGlite();t.after(()=>db.close());
 const old=process.env.MCFT_I1_TEST_ONLY;process.env.MCFT_I1_TEST_ONLY='1';
 t.after(()=>{if(old===undefined)delete process.env.MCFT_I1_TEST_ONLY;else process.env.MCFT_I1_TEST_ONLY=old;});
 await db.exec("CREATE ROLE geox_runtime_v1 LOGIN NOSUPERUSER; REVOKE CREATE ON SCHEMA public FROM PUBLIC; CREATE TABLE facts(fact_id text); GRANT SELECT,INSERT ON facts TO geox_runtime_v1; SET SESSION AUTHORIZATION geox_runtime_v1");
 const now=Date.now(),reads={count:0},query=(sql,args)=>db.query(sql,args);
 const publish=create({...cfg,writerPool:{query},generic_model_approval_ref:'generic-owner',current:()=>true,started_at_ms:now-hour-1,readCurrentClosedHour:()=>{reads.count++;return null;}});
 const r=await publish(new Date(Math.floor(now/hour)*hour).toISOString());
 assert.equal(r.reason,'MCFT_I1_DEDICATED_WRITER_REQUIRED');assert.equal(reads.count,0);assert.equal((await query('SELECT count(*)::int n FROM facts')).rows[0].n,0);
});
