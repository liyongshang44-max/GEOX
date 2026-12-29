import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {prepareManagerLocalSimulatedAssetV1,type LocalSimulatedAssetConfigV1,type FieldSimulatedIrrigationPolicyV1} from './manager_local_simulated_asset_v1.js';
import {runAutonomousVirtualIrrigationV1,type AutonomousVirtualIrrigationReceiptV1} from './manager_autonomous_virtual_irrigation_v1.js';
import {SIMULATED_RESOURCE_READ_CAPABILITY_V1} from './manager_simulated_device_resource_reader_v1.js';
import {readManagerLocalSeasonWaterObservationRefV1} from '../../../../scripts/product/e2e01/manager-local-isolated-season-work.mjs';
import type {AutonomousReferenceCheckpointV1} from './manager_autonomous_reference_loop_v1.js';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
test('isolated native resource adapter resolves current plan bounds and emits only existing modeled receipt, denying unknown or revoked input',{skip:!pg},async()=>{
 const {PGlite}=await import(pg!),db=new PGlite();
 try {
  // Unit/adapter integration: explicit synthetic records in disposable PG,
  // not an actual manager registration or science qualification. D19
  // exact registration/connection/resource reader is exercised unchanged.
  await db.exec(`CREATE TABLE facts(fact_id text PRIMARY KEY,occurred_at timestamptz,source text,record_json jsonb);
  CREATE TABLE device_index_v1(tenant_id text,device_id text,device_mode text,last_credential_id text,last_credential_status text);
  CREATE TABLE device_credential_index_v1(tenant_id text,device_id text,credential_id text,status text,issued_ts_ms bigint,revoked_ts_ms bigint);
  CREATE TABLE device_binding_index_v1(tenant_id text,device_id text,field_id text,bound_ts_ms bigint);`);
  const now=Date.now(),until=now+600000,scope={tenant_id:'test-tenant',project_id:'test-project',group_id:'test-group',field_id:'test-field',season_id:'test-season',program_id:'current-saved-program'},program_fact_id='actual-program-version',actor_id='test-owner',owner_ref='owner-admission',device_id='test-water',approval_ref='consent-approval',source='device_simulator_v1';
  let clock=now,connection=true,resource=true,service=true,active=true,policyActive=true,event='test-soil-observation',area=1,upper=2,ready=1,rawCount=0;
  const connectionApproval='connection-approval',credential='test-credential',skill='water-resource-skill',resourceRef='test-reservoir';
  const binding_id='bind_'+sha(['device_bound_to_field_v1',scope.tenant_id,device_id,scope.field_id].join('|'));
  const entity={tenant_id:scope.tenant_id,device_id};
  const put=(fid:string,ts:number,src:string,record:any)=>db.query('INSERT INTO facts VALUES($1,$2,$3,$4::jsonb)',[fid,new Date(ts).toISOString(),src,JSON.stringify(record)]);
  const fact=(fid:string,type:string,src:string,payload:any,ts:number,e:any=entity)=>put(fid,ts,src,{type,entity:e,payload});
  await fact('test-registration','device_registered_v1','control',{device_mode:'simulator'},now-1000);
  await db.query('INSERT INTO device_index_v1 VALUES($1,$2,$3,$4,$5)',[scope.tenant_id,device_id,'simulator',credential,'ACTIVE']);
  await fact('test-credential-issue','device_credential_issued_v1','control',{credential_id:credential,status:'ACTIVE',issued_ts_ms:now-900},now-900);
  await db.query('INSERT INTO device_credential_index_v1 VALUES($1,$2,$3,$4,$5,NULL)',[scope.tenant_id,device_id,credential,'ACTIVE',now-900]);
  await fact(binding_id,'device_bound_to_field_v1','control',{bound_ts_ms:now-800,actor_id,approval_ref:connectionApproval,source_lane:'SIMULATED_DEV_ONLY',test_only:true,action_authority:false},now-800,{...entity,field_id:scope.field_id});
  await db.query('INSERT INTO device_binding_index_v1 VALUES($1,$2,$3,$4)',[scope.tenant_id,device_id,scope.field_id,now-800]);
  await fact('test-resource-definition','skill_definition_v1','api/skill_registry/v1',{...scope,skill_id:skill,version:'v1',category:'DEVICE',status:'ACTIVE',enabled:true,scope_type:'TENANT',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',capabilities:[SIMULATED_RESOURCE_READ_CAPABILITY_V1],binding_conditions:{simulated_resource_read_v1:{adapter:'DEVICE_SIMULATOR_V1',role:'WATER_RESERVOIR'}}},now-700);
  await fact('test-resource-binding','skill_binding_v1','api/skill_registry/v1',{...scope,skill_id:skill,version:'v1',category:'DEVICE',scope_type:'DEVICE',bind_target:device_id,status:'ACTIVE',rollout_mode:'DIRECT',trigger_stage:'before_recommendation'},now-600);
  const emit=async(metric:string,unit:string,value:number)=>{
   const telemetry_id=sha([scope.tenant_id,device_id,metric,clock].join('|'));rawCount++;
   await put('raw_'+telemetry_id,clock,source,{type:'raw_telemetry_v1',schema_version:1,occurred_at:new Date(clock).toISOString(),entity,payload:{telemetry_id,metric,unit,value,ts_ms:clock,source,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'}});
  };
  const raw=async()=>{await emit('tank_volume','m3',500);await emit('pump_flow','m3/h',1000);await emit('pump_ready','bool',ready);};
  const consent={scope:{...scope,program_fact_id},actor_id,owner_ref,approval_ref,created_at_ms:now-500,valid_until_ms:until,interval_ms:1000,max_model_water_m3:100,max_model_operations:2,test_only:true as const,production_hold:true as const,physical_execution:false as const};
  const policy:FieldSimulatedIrrigationPolicyV1={purpose:'FIELD_SIMULATED_IRRIGATION_TEST_ONLY',status:'ACTIVE',scope,actor_id,owner_ref,grant_ref:'model-grant',valid_until_ms:until,device_id,resource_ref:resourceRef,binding_ref:binding_id,valve_id:'test-valve',facility_ref:'test-facility',max_area_m2:20000,max_depth_mm:4,efficiency:.8,water_price_currency:'EUR',water_price_per_m3:.23,price_ref:'test-price',test_only:true,production_hold:true,physical_execution:false,action_authority:false};
  const checkpoint:AutonomousReferenceCheckpointV1={scope,program_fact_id,approval_ref,revision:1,source_event_ref:event,state:'REVIEW_REQUIRED',reason:'IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED',checked_at_ms:now,next_check_at_ms:now+1000,candidate_ids:['IRRIGATION_REVIEW'],test_only:true,production_hold:true,physical_execution:false,action_authority:false};
  let effects=0,soilEffects=0,resourceIds=[device_id];
  let topDay=false,topSource:string|null='independent-n-top-trigger';
  const rootSource={latestObservationRef:()=>event},calendarSource={readCurrentNTopTriggerRef:async()=>topSource};
  const seasonContext={rootSource,calendarSource,modeledNTop:true,nTopReviewDay:()=>topDay};
  const cfg:LocalSimulatedAssetConfigV1={pool:{query:((sql:string,values:any[])=>db.query(sql,values)) as any},consent,current:()=>active,serviceCurrent:()=>service,
   readConnectionGrant:()=>connection?{...scope,actor_id,status:'ACTIVE',mode:'TEST_ONLY',approval_ref:connectionApproval,valid_until:new Date(until).toISOString(),device_ids:[device_id]}:null,
   readResourceAdmission:()=>resource?{actor_id,admission:{scope,program_fact_id,source,valid_until_ms:until,roles:{WATER_RESERVOIR:{resource_ref:resourceRef,max_age_ms:600000,windows:[{start_ms:now,end_ms:until}]}},readCurrentDeviceIds:()=>resourceIds}}:null,
   readPolicy:()=>policyActive?policy:null,
   readSnapshot:async()=>({scope,program_fact_id,program_status:'DRAFT',test_only:true,action_authority:false,production_plan:{program_fact_id,season_id:scope.season_id,context:{planned_area_ha:area,crop_code:'CORN',season_start:'2026-01-01',season_end:'2027-12-31'},sources:{current_science_preview:{status:'CURRENT_REFERENCE_PREVIEW',test_only:true,production_eligible:false,action_authority:false,persisted:false,candidates:[{candidate_id:'IRRIGATION_REVIEW',action_authority:false,measure:{gross_depth_mm:null}}],irrigation_method_comparison:{plan_daily_limit_mm:3,options:[{facility_ref:'test-facility',efficiency:.8,gross_upper_bound_mm:upper}]}}}}}),
   latestObservationRef:()=>readManagerLocalSeasonWaterObservationRefV1(seasonContext),clock:()=>clock,
   async applyResourceEffect(r){assert.equal(r.physical_execution,false);effects++;clock++;await raw();return true;},
   async applyWaterEffect(){soilEffects++;return 'test-next-observation';}
  };
  const a=prepareManagerLocalSimulatedAssetV1(cfg);
  assert.equal(await a.ports.resolveVirtualInputs(checkpoint),null); // no raw observation
  await raw();
  assert.equal((await a.planning.readSimulatedResources({scope,program_fact_id,candidate_ids:['IRRIGATION_REVIEW']}))?.actual_quantity,null);
  area=3;assert.equal(await a.ports.resolveVirtualInputs(checkpoint),null);area=1;
  event='changed-source';assert.equal(await a.ports.resolveVirtualInputs(checkpoint),null);event=checkpoint.source_event_ref!;
  connection=false;assert.equal(await a.ports.resolveVirtualInputs(checkpoint),null);connection=true;
  resource=false;assert.equal(await a.ports.resolveVirtualInputs(checkpoint),null);resource=true;
  resourceIds=[device_id,'other'];assert.equal(await a.ports.resolveVirtualInputs(checkpoint),null);resourceIds=[device_id];
  policyActive=false;assert.equal(await a.ports.resolveVirtualInputs(checkpoint),null);policyActive=true;
  clock++;ready=0;await raw();assert.equal(await a.ports.resolveVirtualInputs(checkpoint),null);
  clock++;ready=1;await raw();
  // The normal isolated manager host must not give the water adapter a
  // different capability's current trigger when both are observed today.
  // Reproduce on the original adapter; no changes to the model calendar,
  // work limits, independent water inputs, or grant validation.
  topDay=true;
  assert(await a.ports.resolveVirtualInputs(checkpoint),'INDEPENDENT_CURRENT_WATER_MUST_SURVIVE_SEPARATE_N_TOP_REVIEW');
  topSource=null;
  assert(await a.ports.resolveVirtualInputs(checkpoint),'N_TOP_SOURCE_LOSS_MUST_NOT_REVOKE_INDEPENDENT_WATER');
  // Conversely, current N_TOP evidence cannot replace a lost water source.
  topSource=checkpoint.source_event_ref!;event='new-unrelated-water-source';
  assert.equal(await a.ports.resolveVirtualInputs(checkpoint),null,'N_TOP_TRIGGER_CANNOT_SUBSTITUTE_FOR_WATER_SOURCE');
  event=checkpoint.source_event_ref!;
  const selected=await a.ports.resolveVirtualInputs(checkpoint);assert(selected);
  assert.equal(selected.grant.allowed_gross_depth_mm,2);assert.equal(selected.grant.area_m2,10000);
  assert.equal(await a.ports.virtual.grantCurrent({...selected.grant,area_m2:20000}),false);
  upper=1;assert.equal(await a.ports.virtual.grantCurrent(selected.grant),false);upper=2;
  const second=await a.ports.resolveVirtualInputs(checkpoint);assert(second);
  assert.equal(await a.ports.virtual.grantCurrent(second.grant),true);
  let receipt:AutonomousVirtualIrrigationReceiptV1|null=null,claims=0;
  const result=await runAutonomousVirtualIrrigationV1(checkpoint,second.bound,second.grant,{...a.ports.virtual,async claim(){claims++;return {status:'CLAIMED'};},async finish(r){receipt=r;}});
  assert.equal(result.status,'SIMULATED');assert(receipt);assert.equal(claims,1);
  assert.equal(result.receipt.cost.modeled_water_m3,20);assert.equal(result.receipt.cost.actual_cost,null);assert.equal(result.receipt.actual_consumption,false);
  assert.equal(await a.ports.applyModeledReceipt({...result.receipt,receipt_id:'fake-receipt'}),null);assert.equal(effects,0);
  assert.equal(await a.ports.applyModeledReceipt(result.receipt),'test-next-observation');
  assert.equal(await a.ports.applyModeledReceipt(result.receipt),'test-next-observation');assert.equal(effects,1);assert.equal(soilEffects,1);
  service=false;assert.equal(await a.ports.applyModeledReceipt(result.receipt),null);assert.equal(await a.ports.resolveVirtualInputs(checkpoint),null);
  a.close();
  console.log('PASS_D21_LOCAL_SIMULATED_ASSET_PORT',JSON.stringify({raw_count:rawCount,modeled_m3:20,plan_area_ha:1,modeled_depth_mm:2,claims,effects,soilEffects,actual_cost:null,actual_quantity:null,physical_execution:false,receipt_replay_idempotent:true,wrong_source_denied:true,independent_connection_resource_service_policy_denied:true}));
 }finally{await db.close();}
});
