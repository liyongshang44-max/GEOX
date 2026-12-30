import test from 'node:test';
import assert from 'node:assert/strict';
import {digest,sha256} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {selectIndependentModeledPhenotypeObservationV1 as select,readSettledPhenotypeRawEvidenceV1 as readRaw,settledPhenotypeRawMetricsV1 as metrics,prepareManagerLocalSettledPhenotypeSourceV1 as prepare} from './manager-local-settled-phenotype-source.mjs';
const now=Date.now(),settled=now-100000,t=settled+1000,scope={tenant_id:'T',project_id:'P',group_id:'G',field_id:'F',season_id:'season',program_id:'program',program_fact_id:'program-fact'};
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false,source_lane:'SIMULATED_DEV_ONLY'};
const raw={model_logical_day:'2035-05-01',sample_count:8,silks_visible_outside_husk_count:3,tassels_fully_emerged_count:5,dent_count:0,black_layer_count:0,senescent_leaf_count:2,row_leaf_intermingling_observed:false,near_complete_soil_shading_observed:false,green_canopy_active:true,harvest_or_termination_observed:false,representative_model_support:false,model_stability_duration_ms:72*3600000};
const world={scope,zone_id:'zone',approval_ref:'phenotype-owner',mode:'TEST_ONLY',...flags,source_semantics:'INDEPENDENT_MODELED_DIRECT_FIELD_OBSERVATIONS_NOT_REAL_PHENOLOGY',phenotype_device_id:'phenotype-device',approved_at_ms:settled-1000,valid_until_ms:now+60000,max_age_ms:90000,observations:[raw]};
const sealed=x=>({...x,content_sha256:digest(x)}),snap=sealed({logical_as_of:'2035-05-01T12:00:00.000Z'});
test('raw provider preserves adverse/ambiguous inputs and exact independent logical day; no stage or expected suitable value',()=>{
 assert.deepEqual(select(world,snap),raw);
 assert.equal(select({...world,observations:[raw,raw]},snap),null);
 assert.equal(select({...world,observations:[{...raw,stage:'R1'}]},snap),null);
 assert.equal(select(world,sealed({...snap,logical_as_of:'2035-05-02T12:00:00.000Z'})),null);
 assert.equal(select(world,{...snap,logical_as_of:'2035-05-02T12:00:00.000Z'}),null);
 assert.equal(select({...world,observations:[{...raw,silks_visible_outside_husk_count:9}]},snap),null);
});
test('independent current phenotype owner, role and original method required; revoked grant cannot read or emit',async()=>{
 let calls=0;const consent={scope,approval_ref:'consent',owner_ref:'owner',generic_capability_set_approval_ref:'capability',generic_sowing_approval_ref:'sow',generic_model_approval_ref:'water',valid_until_ms:now+60000,test_only:true,production_hold:true,physical_execution:false};
 const p={scope,consent,writerPool:{},readerPool:{},current:()=>false,sourceCurrent:()=>false,settledThermalSource:{readCurrentSettledThermalHistory:()=>{calls++;return null;},assertCurrentSettledThermalHistory:()=>false},readDeviceBinding:()=>{calls++;return null;},readCurrentPhenologyCropIdentity:()=>null,readPhenologyMethodAdmission:()=>null,assertPhenologyMethodAdmissionCurrent:()=>false,worldAdmission:world};
 assert.throws(()=>prepare({...p,worldAdmission:{...world,approval_ref:'water'}}),/INDEPENDENT_SOURCE_ADMISSION_REQUIRED/);
 assert.throws(()=>prepare({...p,worldAdmission:{...world,stage:'R1'}}),/INDEPENDENT_SOURCE_ADMISSION_REQUIRED/);
 const s=prepare(p);assert.equal(await s.refresh(),null);assert.equal(await s.readCurrentPhenotype(),null);assert.equal(calls,0);s.close();
});
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
test('actual disposable PG raw custody exact independent scope/binding/time and raw data, missing/tampered/future fail; no writes through observer', {skip:!pg},async tt=>{
 const {PGlite}=await import(pg),db=new PGlite();tt.after(()=>db.close());await db.exec('CREATE TABLE facts(fact_id text PRIMARY KEY,occurred_at timestamptz,source text,record_json jsonb)');
 const device=world.phenotype_device_id,context=digest(['independent admitted source',scope]),binding={field_bound_ts_ms:settled-1000,admitted_since_ms:settled-900},all=[...metrics.map(([m,u])=>[m,u,raw[m]]),['modeled_source_day','ISO_DATE',raw.model_logical_day],['modeled_source_context_sha256','sha256',context]],ids=all.map(([m])=>'raw_'+sha256([scope.tenant_id,device,m,t].join('|')));
 for(let i=0;i<all.length;i++){const [metric,unit,value]=all[i],id=ids[i],source='device_simulator_v1';await db.query('INSERT INTO facts VALUES($1,$2,$3,$4::jsonb)',[id,new Date(t).toISOString(),source,JSON.stringify({type:'raw_telemetry_v1',schema_version:1,occurred_at:new Date(t).toISOString(),entity:{tenant_id:scope.tenant_id,device_id:device},payload:{telemetry_id:id.slice(4),metric,unit,value,ts_ms:t,source,dev_source:'DEVICE_SIMULATOR_V1',source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG'}})]);}
 const input={db:{query(sql,args){assert.match(sql.trim(),/^SELECT /i);return db.query(sql,args);}},scope,device,observation:raw,context_sha256:context,settled_at_ms:settled,model_day_retained_at_ms:settled+500,binding,claim:{context_sha256:context,actual_observed_at_ms:t,raw_fact_ids:ids},wall_now_ms:now};
 await db.exec('BEGIN READ ONLY');const r=await readRaw(input);assert.equal(r.length,12);assert.deepEqual(r.map(x=>x.ref),ids);
 for(const bad of [{wall_now_ms:t-1},{settled_at_ms:t},{model_day_retained_at_ms:t},{binding:{...binding,admitted_since_ms:t+1}},{observation:{...raw,silks_visible_outside_husk_count:8}},{scope:{...scope,tenant_id:'OTHER'}}])assert.equal(await readRaw({...input,...bad}),null);
 assert.equal((await db.query('SELECT count(*)::int n FROM facts')).rows[0].n,12);await db.exec('ROLLBACK');
 await db.query('DELETE FROM facts WHERE fact_id=$1',[ids[1]]);await db.exec('BEGIN READ ONLY');assert.equal(await readRaw(input),null);await db.exec('ROLLBACK');
});
