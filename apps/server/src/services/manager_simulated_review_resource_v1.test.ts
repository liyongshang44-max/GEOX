import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readCurrentSimulatedReviewCapabilityV1,readCurrentSimulatedStockCapabilityV1,createManagerSkillDiscoveredSimulatedDeviceResourceReaderV1,SIMULATED_RESOURCE_READ_CAPABILITY_V1,SIMULATED_REVIEW_SOURCE_READ_CAPABILITY_V1} from './manager_simulated_device_resource_reader_v1.js';
import {lockDeviceTemplateForRegistrationV1} from '../domain/device_templates/registered_device_template_v1.js';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE,scope={tenant_id:'tenant',project_id:'farm',group_id:'group',field_id:'field',season_id:'season',program_id:'plan'},program_fact_id='same-plan-fact';
const now=Date.parse('2027-04-01T00:00:00Z'),sha=(s:string)=>createHash('sha256').update(s).digest('hex');
test('actual retained review role is simulator-only, exact current DEVICE Skill, never stock or dispatch', {skip:!pg}, async()=>{
 const {PGlite}=await import(pg!),db=new PGlite();
 try{
  await db.exec('CREATE TABLE facts(fact_id text PRIMARY KEY,occurred_at timestamptz,source text,record_json jsonb)');
  const device='review-equipment',skill='review-skill';
  const fact=(id:string,type:string,source:string,payload:any,t=now-1000,entity?:any)=>db.query('INSERT INTO facts VALUES($1,$2,$3,$4::jsonb)',[id,new Date(t).toISOString(),source,JSON.stringify({type,payload,entity})]);
  await fact('registration','device_registered_v1','control',{device_mode:'simulator',device_template:'simulated_review_source'},now-1000,{tenant_id:scope.tenant_id,device_id:device});
  const def={...scope,skill_id:skill,version:'v1',category:'DEVICE',status:'ACTIVE',enabled:true,scope_type:'TENANT',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',capabilities:[SIMULATED_REVIEW_SOURCE_READ_CAPABILITY_V1],binding_conditions:{simulated_review_source_read_v1:{adapter:'DEVICE_SIMULATOR_V1',role:'HARVEST_EQUIPMENT'}}};
  const bind={...scope,skill_id:skill,version:'v1',category:'DEVICE',scope_type:'DEVICE',bind_target:device,status:'ACTIVE',rollout_mode:'DIRECT',trigger_stage:'before_recommendation'};
  await fact('definition','skill_definition_v1','api/skill_registry/v1',def);
  await fact('binding','skill_binding_v1','api/skill_registry/v1',bind,now-900);
  const dbx={query:(sql:string,args:any[])=>db.query(sql,args)},read=()=>readCurrentSimulatedReviewCapabilityV1(dbx,scope,device,now);
  assert.equal((await read())?.role,'HARVEST_EQUIPMENT');
  assert.deepEqual((await read())?.metrics.map(m=>[m.metric,m.unit]),[['harvest_combine_ready','bool'],['harvest_combine_start','ISO_INSTANT'],['harvest_combine_end','ISO_INSTANT']]);
  assert.equal((await read())?.skill_refs[0].definition_fact_id,'definition');
  assert.equal(await readCurrentSimulatedStockCapabilityV1(dbx,scope,device,now),null);
  const noDb={query(){throw Error('unexpected DB access');}} as any;
  await assert.rejects(()=>lockDeviceTemplateForRegistrationV1(noDb,scope,'simulated_review_source','real'),/SIMULATED_RESOURCE_TEMPLATE_TEST_ONLY/);
  assert.deepEqual((await lockDeviceTemplateForRegistrationV1(noDb,scope,'simulated_review_source','simulator')).observation_metrics,[]);
  await fact('disabled','skill_binding_v1','api/skill_registry/v1',{...bind,status:'DISABLED'},now-600);
  assert.equal(await read(),null);
  await fact('reactivated','skill_binding_v1','api/skill_registry/v1',bind,now-500);
  assert.equal((await read())?.role,'HARVEST_EQUIPMENT');
  await fact('foreign','skill_definition_v1','api/skill_registry/v1',{...def,binding_conditions:{simulated_review_source_read_v1:{adapter:'unknown',role:'HARVEST_EQUIPMENT'}}},now-400);
  assert.equal(await read(),null);
 }finally{await db.close();}
});
test('same current N_STOCK raw source feeds N_TOP shortage then replenished reference resource; no new stock or action', {skip:!pg},async()=>{
 const {PGlite}=await import(pg!),db=new PGlite();
 try{
  await db.exec(`CREATE TABLE facts(fact_id text PRIMARY KEY,occurred_at timestamptz,source text,record_json jsonb);CREATE TABLE device_index_v1(tenant_id text,device_id text,device_mode text,last_credential_id text,last_credential_status text);CREATE TABLE device_credential_index_v1(tenant_id text,device_id text,credential_id text,status text,issued_ts_ms bigint,revoked_ts_ms bigint);CREATE TABLE device_binding_index_v1(tenant_id text,device_id text,field_id text,bound_ts_ms bigint);`);
  const device='fertilizer',source='device_simulator_v1',skill='n-resource',actor='manager',approval='approved-device';
  const fact=(id:string,type:string,s:string,payload:any,t=now-1000,entity?:any)=>db.query('INSERT INTO facts VALUES($1,$2,$3,$4::jsonb)',[id,new Date(t).toISOString(),s,JSON.stringify({type,payload,entity})]);
  await fact('reg','device_registered_v1','control',{device_mode:'simulator',device_template:'simulated_fertilizer_applicator'},now-1000,{tenant_id:scope.tenant_id,device_id:device});
  await db.query('INSERT INTO device_index_v1 VALUES($1,$2,$3,$4,$5)',[scope.tenant_id,device,'simulator','credential','ACTIVE']);
  await db.query('INSERT INTO device_credential_index_v1 VALUES($1,$2,$3,$4,$5,NULL)',[scope.tenant_id,device,'credential','ACTIVE',now-900]);
  await fact('credential-fact','device_credential_issued_v1','control',{credential_id:'credential',status:'ACTIVE',issued_ts_ms:now-900},now-900,{tenant_id:scope.tenant_id,device_id:device});
  await db.query('INSERT INTO device_binding_index_v1 VALUES($1,$2,$3,$4)',[scope.tenant_id,device,scope.field_id,now-800]);
  await fact('bind_'+sha(['device_bound_to_field_v1',scope.tenant_id,device,scope.field_id].join('|')),'device_bound_to_field_v1','control',{bound_ts_ms:now-800,actor_id:actor,approval_ref:approval,source_lane:'SIMULATED_DEV_ONLY',test_only:true,action_authority:false},now-800,{tenant_id:scope.tenant_id,device_id:device,field_id:scope.field_id});
  await fact('def','skill_definition_v1','api/skill_registry/v1',{...scope,skill_id:skill,version:'v1',category:'DEVICE',status:'ACTIVE',enabled:true,scope_type:'TENANT',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',capabilities:[SIMULATED_RESOURCE_READ_CAPABILITY_V1],binding_conditions:{simulated_resource_read_v1:{role:'N_STOCK',adapter:'DEVICE_SIMULATOR_V1'}}});
  await fact('skill-bind','skill_binding_v1','api/skill_registry/v1',{...scope,skill_id:skill,version:'v1',category:'DEVICE',scope_type:'DEVICE',bind_target:device,status:'ACTIVE',rollout_mode:'DIRECT',trigger_stage:'before_recommendation'},now-700);
  let clock=now;
  const emit=(value:number)=>{const metric='stock_quantity',unit='kg',t=clock,id=sha([scope.tenant_id,device,metric,t].join('|'));return db.query('INSERT INTO facts VALUES($1,$2,$3,$4::jsonb)',['raw_'+id,new Date(t).toISOString(),source,JSON.stringify({type:'raw_telemetry_v1',schema_version:1,occurred_at:new Date(t).toISOString(),entity:{tenant_id:scope.tenant_id,device_id:device},payload:{telemetry_id:id,metric,unit,value,ts_ms:t,source,source_lane:'SIMULATED_DEV_ONLY',dev_source:'DEVICE_SIMULATOR_V1',is_simulated:true,evidence_level:'DEBUG',formal_eligible:false}})]);};
  const reader=createManagerSkillDiscoveredSimulatedDeviceResourceReaderV1({db:{query:(q,v)=>db.query(q,v)},admission:{scope,program_fact_id,source,valid_until_ms:now+60000,roles:{N_STOCK:{resource_ref:'one-stock',max_age_ms:60000,windows:[{start_ms:now,end_ms:now+60000}],duration_ms:10000}},connection_evidence:{actor_id:actor,approval_ref:approval},readCurrentDeviceIds:()=>[device]},now_ms:()=>clock});
  const req={scope,program_fact_id,candidate_ids:['N_TOP_REFERENCE']};
  await emit(12.5);const before=await reader(req);
  assert.equal(before?.rows[0].resource_ref,'one-stock');assert.equal(before?.rows[0].available_quantity,12.5);
  clock+=1000;await emit(1012.5);const after=await reader(req);
  assert.equal(after?.rows[0].resource_ref,'one-stock');assert.equal(after?.rows[0].available_quantity,1012.5);assert.notEqual(after?.source_ref,before?.source_ref);assert.equal(after?.actual_quantity,null);assert.equal(after?.action_authority,false);assert.equal(after?.physical_execution,false);
  assert.equal(after?.rows[0].duration_ms,10000);assert.equal(after?.rows[0].windows[0].start_ms,clock);
  // Credential revocation immediately removes the resource, not a stale stock.
  await db.query('UPDATE device_credential_index_v1 SET status=$1,revoked_ts_ms=$2',['REVOKED',clock]);
  assert.equal(await reader(req),null);
  console.log('PASS_D28_CURRENT_N_TOP_RESOURCE',{before_kg:12.5,after_kg:1012.5,same_resource:true,actual_quantity:null,action_authority:false});
 }finally{await db.close();}
});
