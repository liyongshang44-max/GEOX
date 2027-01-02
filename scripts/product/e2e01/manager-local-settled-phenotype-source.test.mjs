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
test('retained phenotype claim, proof and two support records read two ordered exact native snapshots; raw read remains between them',{skip:!pg},async tt=>{
 const {PGlite}=await import(pg),db=new PGlite(),{readSettledPhenotypeRetainedBundleV1:bundle}=await import('./manager-local-settled-phenotype-source.mjs');tt.after(()=>db.close());
 await db.exec('CREATE TABLE facts(fact_id text PRIMARY KEY,occurred_at timestamptz,source text,record_json jsonb)');
 const ref='test:post-sow-phenotype-original',t=Date.now()-1000,proof='test-only/independent-post-settlement-phenotype/v1',support='test-only/independent-post-settlement-phenotype-support/v1';
 const descriptors=[[ref+'-claim',proof,'modeled_post_settlement_phenotype_claim_v1'],[ref,proof,'modeled_post_settlement_phenotype_v1'],[ref+'-representative',support,'modeled_phenotype_representative_support_v1'],[ref+'-stability',support,'modeled_phenotype_stability_support_v1']];
 const values=descriptors.map(([key])=>sealed({actual_retained_at_ms:t,source_ref:key,scope,test_only:true,action_authority:false}));
 for(let i=0;i<descriptors.length;i++){const [key,source,type]=descriptors[i];await db.query('INSERT INTO facts VALUES($1,$2,$3,$4::jsonb)',[key,new Date(t).toISOString(),source,JSON.stringify({type,payload:values[i]})]);}
 let queries=0;const reader={query(sql,args){queries++;assert.match(sql.trim(),/^SELECT /i);return db.query(sql,args);}};
 for(let sample=0;sample<3;sample++){
  const start=performance.now(),before=queries,old=[];for(const [key,source,type] of descriptors){const rows=(await reader.query('SELECT occurred_at,source,record_json FROM public.facts WHERE fact_id=$1',[key])).rows,r=rows[0],p=r.record_json.payload;const {content_sha256,...body}=p;assert.equal(r.source,source);assert.equal(r.record_json.type,type);assert.equal(digest(body),content_sha256);assert.equal(new Date(r.occurred_at).getTime(),p.actual_retained_at_ms);old.push(p);}
  const mid=performance.now(),q=queries;assert.deepEqual([...(await bundle({db:reader,ref,phase:'claim'})),...(await bundle({db:reader,ref,phase:'support'}))],old);assert.equal(queries-q,2);assert.equal(q-before,4);
  console.log('D124_RETAINED_PHENOTYPE_READ_BUNDLE',JSON.stringify({sample,old_queries:4,new_queries:2,old_ms:mid-start,new_ms:performance.now()-mid}));
 }
 for(const [sql,args] of [["UPDATE facts SET source='foreign' WHERE fact_id=$1",[ref]],["UPDATE facts SET occurred_at=occurred_at+interval '1 second' WHERE fact_id=$1",[ref]],["UPDATE facts SET record_json=jsonb_set(record_json,'{type}','\"foreign\"') WHERE fact_id=$1",[ref]],["UPDATE facts SET record_json=jsonb_set(record_json,'{payload,source_ref}','\"changed\"') WHERE fact_id=$1",[ref]]]){
  await db.exec('BEGIN');await db.query(sql,args);assert.equal((await bundle({db:reader,ref,phase:'claim'}))[1],null);await db.exec('ROLLBACK');
 }
 await db.exec('BEGIN');const future=Date.now()+60000,p=sealed({...Object.fromEntries(Object.entries(values[1]).filter(([k])=>k!=='content_sha256')),actual_retained_at_ms:future});await db.query('UPDATE facts SET occurred_at=$1,record_json=$2::jsonb WHERE fact_id=$3',[new Date(future).toISOString(),JSON.stringify({type:descriptors[1][2],payload:p}),ref]);assert.equal((await bundle({db:reader,ref,phase:'claim'}))[1],null);await db.exec('ROLLBACK');
 await db.exec('BEGIN');await db.query('DELETE FROM facts WHERE fact_id=$1',[ref+'-stability']);assert.equal((await bundle({db:reader,ref,phase:'support'}))[1],undefined);await db.exec('ROLLBACK');
 assert.equal(await bundle({db:{async query(sql,args){const r=await reader.query(sql,args);return {...r,rows:[...r.rows,r.rows[0]]};}},ref,phase:'claim'}),null);
 assert.deepEqual(await bundle({db:reader,ref:'foreign',phase:'claim'}),[undefined,undefined]);
 assert.deepEqual(await bundle({db:reader,ref,phase:'claim'}),values.slice(0,2));
 await db.exec('BEGIN');await db.query("UPDATE facts SET record_json=jsonb_set(record_json,'{payload,source_ref}','\"changed after claim\"') WHERE fact_id=$1",[ref+'-stability']);assert.equal((await bundle({db:reader,ref,phase:'support'}))[1],null);await db.exec('ROLLBACK');
 assert.equal((await db.query('SELECT count(*)::int n FROM facts')).rows[0].n,4);
});

test('an explicit current phenotype refresh overlapping a read-only missing observation still retains the original observation once',{skip:!pg},async tt=>{
 const {PGlite}=await import(pg),{readFile}=await import('node:fs/promises'),db=new PGlite();tt.after(()=>db.close());
 await db.exec('CREATE TABLE facts(fact_id text PRIMARY KEY,occurred_at timestamptz,source text,record_json jsonb); CREATE TABLE device_status_index_v1(tenant_id text,device_id text,last_telemetry_ts_ms bigint,last_heartbeat_ts_ms bigint,battery_percent int,rssi_dbm int,fw_ver text,updated_ts_ms bigint,PRIMARY KEY(tenant_id,device_id));');
 await db.exec(await readFile(new URL('../../../apps/server/db/migrations/2026_06_06_c8_formal_e2e_telemetry_projection_v1.sql',import.meta.url),'utf8'));
 // PGlite retains the actual native raw/normalized facts. The two role
 // catalog replies are local fixture inputs, not native PG role evidence.
 const real=async(sql,args)=>{const r=await db.query(sql,args);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
 const role=(name,writing)=>({db:'geox_pv02_i1_test',sr:name,cr:name,rolsuper:false,ddl:false,writing});
 const pool=(name,writing)=>({query(sql,args){if(sql.startsWith('SELECT current_database() db,'))return Promise.resolve({rows:[role(name,writing)]});if(!writing)assert.match(sql.trim(),/^SELECT /i);return real(sql,args);}});
 const providerWorld={...world,valid_until_ms:Date.now()+120000,observations:[{...raw,representative_model_support:true},{...raw,model_logical_day:'2035-05-03',representative_model_support:true,silks_visible_outside_husk_count:7}]},consent={scope,approval_ref:'consent',owner_ref:'owner',generic_capability_set_approval_ref:'capability',generic_sowing_approval_ref:'sow',generic_model_approval_ref:'water',valid_until_ms:Date.now()+120000,test_only:true,production_hold:true,physical_execution:false};
 let snapshot=sealed({logical_as_of:snap.logical_as_of,anchor:{scope,consent_ref:consent.approval_ref,source_approval_ref:'thermal-source'},sowing_effect_proof:{sowing_effect_ref:'sow-effect',sowing_effect_sha256:'b'.repeat(64),sowing_effect_retained_at_ms:settled},sowing_receipt:{prepared:{device_id:'seeder'}},days:[{weather_device_id:'ambient',actual_retained_at_ms:settled+500}],identity:{cultivar_id:'cultivar',crop_code:'CORN'},valid_until_ms:providerWorld.valid_until_ms});
 const identity={scope,program_fact_id:scope.program_fact_id,cultivar_id:'cultivar',crop_code:'CORN',product_type:'GRAIN_MAIZE',region:'CA-MB',seed_fact_id:'seed-fact',seed_label_sha256:'a'.repeat(64),maturity_system:'relative',maturity_value:'90'};
 const method={source_method_id:'MANITOBA_DIRECT_MODEL_R1_CANOPY_FROZEN_MID_KC_V1',approval_ref:'method-owner',mb_phenology_source_sha256:'d97f99709fa5db8c6b2b49f1420c9b8d57de4af9aed677576b61ba84edaa99e2',cap09_mapping_sha256:'ffda0cb23c0e0ec81b04288a269b219b2383048c2fad13397d44a526e6ab0b7b'};
 const binding={device_id:world.phenotype_device_id,template_code:'simulated_review_source',role:'IRRIGATION_PHENOLOGY',field_bound_ts_ms:settled-1000,admitted_since_ms:settled-900,registration_fact_id:'reg',binding_fact_id:'binding',skill_refs:['skill']};
 let enabled=true,gate=null;
 const source=prepare({scope,consent,worldAdmission:providerWorld,writerPool:pool('geox_runtime_v1',true),readerPool:pool('geox_i1_isolated_reader_v1',false),current:()=>enabled,sourceCurrent:(v,h)=>enabled&&digest(v)===h&&digest(v)===digest(providerWorld),settledThermalSource:{async readCurrentSettledThermalHistory(){if(gate){const g=gate;gate=null;g.entered();await g.wait;}return snapshot;},assertCurrentSettledThermalHistory:s=>enabled&&digest(s)===digest(snapshot)},readDeviceBinding:()=>binding,readCurrentPhenologyCropIdentity:()=>identity,readPhenologyMethodAdmission:()=>method,assertPhenologyMethodAdmissionCurrent:(m,i)=>enabled&&digest(m)===digest(method)&&digest(i)===digest(identity)});
 tt.after(()=>source.close());
 const count=async()=>Object.fromEntries((await real("SELECT record_json->>'type' t,count(*)::int n FROM facts GROUP BY 1 ORDER BY 1")).rows.map(x=>[x.t,x.n]));
 async function overlap(revoke=false){let entered,release;const arrived=new Promise(ok=>entered=ok),wait=new Promise(ok=>release=ok);gate={entered,wait};const read=source.readCurrentPhenotype();await arrived;const a=source.refresh(),b=source.refresh();if(revoke)enabled=false;release();return Promise.all([read,a,b]);}
 assert.deepEqual(await overlap(true),[null,null,null]);assert.deepEqual(await count(),{});enabled=true;
 const [read,a,b]=await overlap();assert.equal(read,null,'original missing read-only observation must not publish');assert(a,'explicit writer was lost while the read-only invocation was active');assert.deepEqual(a,b);
 assert.equal(a.model_logical_day,raw.model_logical_day);assert.equal(a.settled_source_snapshot_sha256,snapshot.content_sha256);assert.equal(a.representative_model_support,true);
 const retained=await count();assert.equal(retained.modeled_post_settlement_phenotype_claim_v1,1);assert.equal(retained.modeled_post_settlement_phenotype_v1,1);assert.equal(retained.modeled_phenotype_representative_support_v1,1);assert.equal(retained.modeled_phenotype_stability_support_v1,1);assert.equal(retained.raw_telemetry_v1,12);
 const [again,wa,wb]=await overlap();assert.deepEqual(again,a);assert.deepEqual(wa,a);assert.deepEqual(wb,a);assert.deepEqual(await count(),retained);assert.equal(source.assertPhenotypeCurrent(a,snapshot),true);
 // Independent calendar advances, with no approved observation on the
 // next day. Old observation is not current and neither reader nor writer
 // fabricates a record. A later independently supplied day resumes normally.
 const old=snapshot;
 const nextDay=day=>{const {content_sha256,...body}=old;return sealed({...body,logical_as_of:day+'T12:00:00.000Z',days:[...body.days,{weather_device_id:'ambient',actual_retained_at_ms:Date.now()-1}]});};
 snapshot=nextDay('2035-05-02');
 assert.equal(await source.refresh(),null);assert.equal(await source.readCurrentPhenotype(),null);
 assert.equal(source.assertPhenotypeCurrent(a,old),false);assert.deepEqual(await count(),retained);
 snapshot=nextDay('2035-05-03');
 assert.equal(await source.readCurrentPhenotype(),null,'read-only cannot invent new observation');
 await new Promise(r=>setTimeout(r,5));
 const restored=await source.refresh();assert(restored);
 assert.equal(restored.model_logical_day,'2035-05-03');assert.equal(restored.silks_visible_outside_husk_count,7);
 assert.equal(source.assertPhenotypeCurrent(restored,snapshot),true);assert.equal(source.assertPhenotypeCurrent(a,old),false);
 const after=await count();assert.equal(after.modeled_post_settlement_phenotype_v1,2);assert.equal(after.raw_telemetry_v1,24);
 assert.deepEqual(await source.readCurrentPhenotype(),restored);assert.deepEqual(await count(),after);
 enabled=false;assert.equal(await source.refresh(),null);assert.equal(source.assertPhenotypeCurrent(restored,snapshot),false);assert.deepEqual(await count(),after);

});
