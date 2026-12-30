import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {prepareManagerLocalSimulatedAssetV1,type LocalSimulatedAssetConfigV1,type FieldSimulatedIrrigationPolicyV1,type SingleFacilitySupportV1} from './manager_local_simulated_asset_v1.js';
import {runAutonomousVirtualIrrigationV1,type AutonomousVirtualIrrigationReceiptV1} from './manager_autonomous_virtual_irrigation_v1.js';
import {SIMULATED_RESOURCE_READ_CAPABILITY_V1} from './manager_simulated_device_resource_reader_v1.js';
import {createManagerLocalSingleFacilitySupportV1} from '../../../../scripts/product/e2e01/manager-local-simulated-devices.mjs';
import {projectManagerAutonomousSeasonPlanV1} from '../domain/program/manager_autonomous_season_plan_v1.js';
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import type {AutonomousReferenceCheckpointV1} from './manager_autonomous_reference_loop_v1.js';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
test('one authorized current native facility and original Plan resource bounds enable only one modeled receipt; stale proof, scope, policy and resources denied',{skip:!pg},async()=>{
 const {PGlite}=await import(pg!),db=new PGlite();
 try {
  // Unit/adapter integration: explicit synthetic records in disposable PG,
  // not an actual manager registration or science qualification. D19
  // exact registration/connection/resource reader is exercised unchanged.
  await db.exec(`CREATE TABLE facts(fact_id text PRIMARY KEY,occurred_at timestamptz,source text,record_json jsonb);
  CREATE TABLE device_index_v1(tenant_id text,device_id text,device_mode text,last_credential_id text,last_credential_status text);
  CREATE TABLE device_credential_index_v1(tenant_id text,device_id text,credential_id text,status text,issued_ts_ms bigint,revoked_ts_ms bigint);
  CREATE TABLE device_binding_index_v1(tenant_id text,device_id text,field_id text,bound_ts_ms bigint);`);
  const now=Date.now(),until=now+600000,scope={tenant_id:'test-tenant',project_id:'test-project',group_id:'test-group',field_id:'test-field',season_id:'test-season',program_id:'current-saved-program'},program_fact_id='actual-program-version',actor_id='test-owner',owner_ref='TEST_ONLY-owner-admission',device_id='TEST_ONLY-test-water',approval_ref='consent-approval',source='device_simulator_v1';
  let clock=now,connection=true,resource=true,service=true,active=true,policyActive=true,event='test-soil-observation',area=1,upper=2,ready=1,rawCount=0,tank=500,efficiencyActive=true,bindingActive=true,resourceWindowEnd=until;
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
  const raw=async()=>{await emit('tank_volume','m3',tank);await emit('pump_flow','m3/h',1000);await emit('pump_ready','bool',ready);};
  const consent={scope:{...scope,program_fact_id},actor_id,owner_ref,approval_ref,created_at_ms:now-500,valid_until_ms:until,interval_ms:1000,max_model_water_m3:100,max_model_operations:1,test_only:true as const,production_hold:true as const,physical_execution:false as const};
  const policy:FieldSimulatedIrrigationPolicyV1={purpose:'FIELD_SIMULATED_IRRIGATION_TEST_ONLY',status:'ACTIVE',scope,actor_id,owner_ref,grant_ref:'model-grant',valid_until_ms:until,device_id,resource_ref:resourceRef,binding_ref:binding_id,valve_id:'test-valve',facility_ref:'test-facility',max_area_m2:20000,max_depth_mm:4,efficiency:.8,water_price_currency:'EUR',water_price_per_m3:.23,price_ref:'test-price',test_only:true,production_hold:true,physical_execution:false,action_authority:false};
  const initialCheckpoint:AutonomousReferenceCheckpointV1={scope,program_fact_id,approval_ref,revision:1,source_event_ref:event,state:'REVIEW_REQUIRED',reason:'IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED',checked_at_ms:now,next_check_at_ms:now+1000,candidate_ids:['IRRIGATION_REVIEW'],test_only:true,production_hold:true,physical_execution:false,action_authority:false};
  const facilityScope={tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id,season_id:scope.season_id,zone_id:'zone'};
  const p={fact_id:program_fact_id,source:'manager/field-program/v1',payload:{...scope}};
  const owner={mode:'TEST_ONLY',status:'ACTIVE',reference_only:false,isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,approval_ref:owner_ref,expires_at:new Date(until).toISOString(),modeled_work:{purpose:'LIMITED_SIMULATED_IRRIGATION_TEST_ONLY',max_model_operations:1,max_model_water_m3:100,source:{zone_id:'zone'},devices:{purpose:'FIELD_SIMULATED_DEVICES_TEST_ONLY',status:'ACTIVE',approval_ref:'TEST_ONLY-connection',installation_approval_ref:'TEST_ONLY-install',resource_approval_ref:'TEST_ONLY-resource',work_approval_ref:'TEST_ONLY-model-grant',soil_probe_id:'TEST_ONLY-probe',reservoir_id:device_id,reservoir_capacity_m3:500,initial_water_m3:500,pump_flow_m3_h:1000,pump_ready:true,facility_ref:policy.facility_ref,valve_id:policy.valve_id,max_area_m2:policy.max_area_m2,max_depth_mm:policy.max_depth_mm,efficiency:policy.efficiency,water_price_currency:'EUR',water_price_per_m3:.23,price_ref:'TEST_ONLY-price',max_age_ms:600000,efficiency_approval_ref:'TEST_ONLY-efficiency',efficiency_source_ref:'TEST_ONLY-synthetic-efficiency-source',efficiency_issued_at:new Date(now-500).toISOString(),efficiency_valid_until:new Date(until).toISOString()}}};
  const facilityRequest=()=>({scope:facilityScope,program:p,logical_time:new Date(now-1000).toISOString(),decision_cutoff:new Date(clock).toISOString()});
  let a:ReturnType<typeof prepareManagerLocalSimulatedAssetV1>;
  const req={scope,program_fact_id,candidate_ids:['IRRIGATION_REVIEW']};
  const proof=createManagerLocalSingleFacilitySupportV1({consent,readAdmission:()=>efficiencyActive?owner:null,current:()=>active&&service&&connection&&resource,resource_ref:resourceRef,clock:()=>clock,
   async readBinding(id:any){if(!bindingActive||id!==device_id)return null;const r=(await db.query('SELECT record_json FROM facts WHERE fact_id=$1',[binding_id])).rows[0];return r?{device_id,template_code:'flow_meter',binding_fact_id:binding_id,native_binding_sha256:digest(r)}:null;},
   readResources:(request:any)=>a.planning.readSimulatedResources(request)});
  let effects=0,soilEffects=0,resourceIds=[device_id];
  const cfg:LocalSimulatedAssetConfigV1={pool:{query:((sql:string,values:any[])=>db.query(sql,values)) as any},consent,current:()=>active,serviceCurrent:()=>service,
   readConnectionGrant:()=>connection?{...scope,actor_id,status:'ACTIVE',mode:'TEST_ONLY',approval_ref:connectionApproval,valid_until:new Date(until).toISOString(),device_ids:[device_id]}:null,
   readResourceAdmission:()=>resource?{actor_id,admission:{scope,program_fact_id,source,valid_until_ms:until,roles:{WATER_RESERVOIR:{resource_ref:resourceRef,max_age_ms:600000,windows:[{start_ms:now,end_ms:resourceWindowEnd}]}},readCurrentDeviceIds:()=>resourceIds}}:null,
   readPolicy:()=>policyActive?policy:null,
   readCurrentSingleFacilitySupport:()=>proof.readCurrentSingleFacilitySupport() as Promise<SingleFacilitySupportV1|null>,
   async readSnapshot(){const support=await proof.readSingleFacilitySupport(facilityRequest());
    const bound=support?{semantics:'SINGLE_FACILITY_MODEL_GROSS_REFILL_UPPER_BOUND_NOT_PRESCRIPTION',scope:facilityScope,program_fact_id,support_ref:support.fact_id,support_sha256:support.content_sha256,approval_ref:support.approval_ref,facility_ref:support.facility_ref,device_binding_ref:support.device_binding_ref,device_binding_sha256:support.device_binding_sha256,efficiency:support.efficiency,window_start:new Date(now+3600000).toISOString(),review_before:new Date(now+25*3600000).toISOString(),valid_until:support.valid_until,net_upper_bound_mm:upper*.8,gross_upper_bound_mm:upper,gross_upper_bound_m3:upper*area*10,area_ha:area,test_only:true,production_hold:true,physical_execution:false,action_authority:false,plan_daily_limit_mm:3}:null;
    return {scope,program_fact_id,program_status:'DRAFT',test_only:true,action_authority:false,production_plan:{program_fact_id,season_id:scope.season_id,context:{planned_area_ha:area,crop_code:'CORN',season_start:'2026-01-01',season_end:'2027-12-31'},sources:{current_science_preview:{status:'CURRENT_REFERENCE_PREVIEW',test_only:true,production_eligible:false,action_authority:false,persisted:false,input_sha256:digest(bound),decision_time:new Date(clock).toISOString(),candidates:[{candidate_id:'IRRIGATION_REVIEW',action_authority:false,measure:{kind:'IRRIGATION',area_ha:area,gross_depth_mm:null,condition:'TEST_ONLY reference'},seed_requirement_seeds:undefined}],irrigation_single_facility_refill_bound:bound,irrigation_method_comparison:null}}}};
   },
   latestObservationRef:()=>event,clock:()=>clock,
   async applyResourceEffect(r){assert.equal(r.physical_execution,false);effects++;tank-=r.cost.modeled_water_m3;clock++;await raw();proof.invalidate();return true;},
   async applyWaterEffect(){soilEffects++;return 'test-next-observation';}
  };
  a=prepareManagerLocalSimulatedAssetV1(cfg);
  let checkpoint=initialCheckpoint;
  assert.equal(await a.ports.resolveVirtualInputs(checkpoint),null); // no raw observation
  await raw();
  const makeCheckpoint=async()=>{const snap=await cfg.readSnapshot(),preview=snap.production_plan.sources.current_science_preview;const plan=projectManagerAutonomousSeasonPlanV1({scope,program_fact_id,crop_code:'CORN',planned_area_ha:area,season_start:'2026-01-01',season_end:'2027-12-31',preview,resources:await a.planning.readSimulatedResources(req),now_ms:clock});return {...initialCheckpoint,source_event_ref:event,plan_review:plan};};
  checkpoint=await makeCheckpoint();const goodSupport=await proof.readSingleFacilitySupport(facilityRequest());assert(goodSupport);assert.equal(proof.assertSingleFacilitySupportCurrent(goodSupport,facilityRequest()),true);assert.equal(proof.assertSingleFacilitySupportCurrent({...goodSupport,efficiency:.9},facilityRequest()),false);
  assert.equal(await proof.readSingleFacilitySupport({...facilityRequest(),scope:{...facilityScope,zone_id:'wrong-zone'}}),null);assert.equal(proof.assertSingleFacilitySupportCurrent(goodSupport,facilityRequest()),false);
  checkpoint=await makeCheckpoint();
  assert.equal((await a.planning.readSimulatedResources({scope,program_fact_id,candidate_ids:['IRRIGATION_REVIEW']}))?.actual_quantity,null);
  area=3;assert.equal(await a.ports.resolveVirtualInputs(checkpoint),null);area=1;
  event='changed-source';assert.equal(await a.ports.resolveVirtualInputs(checkpoint),null);event=initialCheckpoint.source_event_ref!;
  connection=false;assert.equal(await a.ports.resolveVirtualInputs(checkpoint),null);connection=true;
  resource=false;assert.equal(await a.ports.resolveVirtualInputs(checkpoint),null);resource=true;
  resourceIds=[device_id,'other'];assert.equal(await a.ports.resolveVirtualInputs(checkpoint),null);resourceIds=[device_id];
  policyActive=false;assert.equal(await a.ports.resolveVirtualInputs(checkpoint),null);policyActive=true;
  clock++;ready=0;await raw();assert.equal(await a.ports.resolveVirtualInputs(checkpoint),null);
  clock++;ready=1;await raw();checkpoint=await makeCheckpoint();
  efficiencyActive=false;assert.equal(await a.ports.resolveVirtualInputs(checkpoint),null);efficiencyActive=true;
  bindingActive=false;assert.equal(await a.ports.resolveVirtualInputs(checkpoint),null);bindingActive=true;
  // Capacity-limited short horizon, as in the real wall-clock host.
  // Advance clock by the time spent in asynchronous authority/DB reads;
  // the former one-second margin could not survive this recheck.
  resourceWindowEnd=clock+60000;checkpoint=await makeCheckpoint();
  const short=await a.ports.resolveVirtualInputs(checkpoint);assert(short);
  assert(short.grant.allowed_gross_depth_mm<1);
  clock+=2500;assert.equal(await a.ports.virtual.grantCurrent(short.grant),true);
  clock+=31000;assert.equal(await a.ports.virtual.grantCurrent(short.grant),false);
  // D27 actual combined-season timing regression at the existing native
  // resource adapter. Distinct current proof callbacks are UNIT fixtures,
  // not a retained scientific/physical effect. Advance the injected wall
  // clock in each mandatory prior-work/source check, including postclaim.
  let effectCurrent=true,proofReads=0,sciencePinCurrent=true,pinReads=0,nativeSnapshotReads=0,expectedSciencePin='';
  const t0=clock,logical=new Date(t0-1000).toISOString(),seasonConsent={...consent,
   season_work_approval_ref:'TEST_ONLY-season',preseason_work_approval_ref:'TEST_ONLY-preseason',
   scenario_calendar:{test_only:true} as any};
  const combined=prepareManagerLocalSimulatedAssetV1({...cfg,consent:seasonConsent,
   async readSnapshot(){nativeSnapshotReads++;const snapshot=await cfg.readSnapshot();expectedSciencePin=(snapshot.production_plan.sources.current_science_preview as any).input_sha256;return snapshot;},
   assertCurrentSeasonSciencePin(pin){pinReads++;return sciencePinCurrent&&pin.program_fact_id===program_fact_id&&pin.source_event_ref===event&&pin.source_science_sha256===expectedSciencePin;},
   readCurrentSeasonResources:a.planning.readSimulatedResources,
   readCycleProof:()=>({logical_time:logical,source_event_ref:event,source_ref:'cycle-source',
    state_record_ref:'state-record',state_record_hash:sha('state'),forecast_record_ref:'forecast-record',forecast_record_hash:sha('forecast'),previous_effect_receipt_id:null}),
   readSowingTransitionProof:()=>({sowing_receipt_id:'sim-measure-test-prior-sow',sowing_effect_ref:'retained-sowing-effect',sowing_effect_sha256:sha('retained-sowing-effect'),sowing_effect_retained_at_ms:t0-2000}),
   assertSeasonWorkEffectsCurrent:()=>{proofReads++;clock+=5000;return effectCurrent;}
  });
  resourceWindowEnd=clock+100000;checkpoint=await makeCheckpoint();
  const combinedSelected=await combined.ports.resolveVirtualInputs(checkpoint);assert(combinedSelected);
  const modeledDuration=Math.ceil(combinedSelected.grant.allowed_gross_depth_mm*combinedSelected.grant.area_m2/combinedSelected.grant.flow_lpm*60*1000);
  assert(modeledDuration<=Math.floor((combinedSelected.grant.valid_until_ms-clock)/4)+1);
  clock+=5000;assert.equal(await combined.ports.virtual.grantCurrent(combinedSelected.grant,{phase:'BEFORE_CLAIM'}),true);
  clock+=10000;assert.equal(await combined.ports.virtual.grantCurrent(combinedSelected.grant,{phase:'AFTER_CLAIM'}),true);
  // The exact original pure model has a start/end <= grant deadline.
  // Final check happens after sufficient latency that another prospective
  // operation would NOT fit. The real source/owner/resource pin is still
  // current, so it verifies that original model instead of a second run.
  const modelStart=clock,modelEnd=modelStart+modeledDuration,context={phase:'BEFORE_FINISH' as const,modeled_start_ms:modelStart,modeled_end_ms:modelEnd};
  assert(modelEnd<=combinedSelected.grant.valid_until_ms);
  clock=combinedSelected.grant.valid_until_ms-modeledDuration+100;
  assert(clock>modelStart);
  assert.equal(await combined.ports.virtual.grantCurrent(combinedSelected.grant,context),true);
  assert.equal(proofReads,4);assert.equal(pinReads,4);assert.equal(nativeSnapshotReads,1); // exact once each guard; no preview recomputation
  sciencePinCurrent=false;assert.equal(await combined.ports.virtual.grantCurrent(combinedSelected.grant,context),false);sciencePinCurrent=true;
  assert.equal(await combined.ports.virtual.grantCurrent(combinedSelected.grant),false); // another prospective operation cannot fit
  effectCurrent=false;assert.equal(await combined.ports.virtual.grantCurrent(combinedSelected.grant,context),false);effectCurrent=true;
  assert.equal(await combined.ports.virtual.grantCurrent(combinedSelected.grant,{...context,modeled_end_ms:modelEnd+1}),false);
  clock=combinedSelected.grant.valid_until_ms;
  assert.equal(await combined.ports.virtual.grantCurrent(combinedSelected.grant,context),false);
  combined.close();
  // No native preview-pin optimization: run the original full snapshot,
  // source, policy and resource checks on each phase. Only the already
  // modeled operation's exact start/end is used at BEFORE_FINISH.
  let fallbackReads=0;
  const fallbackStart=clock, fallbackLogical=new Date(fallbackStart-1000).toISOString();
  const fallback=prepareManagerLocalSimulatedAssetV1({...cfg,consent:seasonConsent,
   async readSnapshot(){fallbackReads++;return cfg.readSnapshot();},
   readCurrentSeasonResources:a.planning.readSimulatedResources,
   readCycleProof:()=>({logical_time:fallbackLogical,source_event_ref:event,source_ref:'cycle-source-fallback',
    state_record_ref:'state-record',state_record_hash:sha('state'),forecast_record_ref:'forecast-record',forecast_record_hash:sha('forecast'),previous_effect_receipt_id:null}),
   readSowingTransitionProof:()=>({sowing_receipt_id:'sim-measure-test-prior-sow',sowing_effect_ref:'retained-sowing-effect',sowing_effect_sha256:sha('retained-sowing-effect'),sowing_effect_retained_at_ms:fallbackStart-2000}),
   assertSeasonWorkEffectsCurrent:()=>{clock+=1000;return effectCurrent;}
  });
  resourceWindowEnd=clock+60000;checkpoint=await makeCheckpoint();
  const full=await fallback.ports.resolveVirtualInputs(checkpoint);assert(full);
  assert.equal(await fallback.ports.virtual.grantCurrent(full.grant,{phase:'BEFORE_CLAIM'}),true);
  assert.equal(await fallback.ports.virtual.grantCurrent(full.grant,{phase:'AFTER_CLAIM'}),true);
  const fullDuration=Math.ceil(full.grant.allowed_gross_depth_mm*full.grant.area_m2/full.grant.flow_lpm*60*1000),fullStart=clock,fullEnd=fullStart+fullDuration;
  const exactFinal={phase:'BEFORE_FINISH' as const,modeled_start_ms:fullStart,modeled_end_ms:fullEnd};
  assert(fullEnd<=full.grant.valid_until_ms);
  clock=full.grant.valid_until_ms-fullDuration+200;
  assert(clock>fullStart);
  assert.equal(await fallback.ports.virtual.grantCurrent(full.grant,exactFinal),true);
  assert.equal(fallbackReads,4);
  assert.equal(await fallback.ports.virtual.grantCurrent(full.grant),false);
  assert.equal(await fallback.ports.virtual.grantCurrent(full.grant,{...exactFinal,modeled_end_ms:fullEnd+1}),false);
  const oldEvent=event;event='different-synthetic-source';
  assert.equal(await fallback.ports.virtual.grantCurrent(full.grant,exactFinal),false);event=oldEvent;
  upper=1;assert.equal(await fallback.ports.virtual.grantCurrent(full.grant,exactFinal),false);upper=2;
  connection=false;assert.equal(await fallback.ports.virtual.grantCurrent(full.grant,exactFinal),false);connection=true;
  effectCurrent=false;assert.equal(await fallback.ports.virtual.grantCurrent(full.grant,exactFinal),false);effectCurrent=true;
  clock=full.grant.valid_until_ms;assert.equal(await fallback.ports.virtual.grantCurrent(full.grant,exactFinal),false);
  fallback.close();
  // Generic (no fixture scenario/adjacent-cycle contract) selects the same
  // current native bound and accepts a lowered FOP amount. Its final check
  // verifies an already evaluated model, not another prospective delivery.
  const genericLogical=Math.floor(clock/3600000)*3600000;
  const genericConsent={...consent,created_at_ms:genericLogical-1000,max_model_operations:3,
   generic_model_approval_ref:'TEST_ONLY-generic',generic_model_allowed_kinds:['IRRIGATION'] as const,generic_model_max_cost:20,generic_model_currency:'EUR' as const};
  let reservoirConfirmed=false,soilConfirmed=false,expectedGenericReceipt:AutonomousVirtualIrrigationReceiptV1|null=null;
  const genericAsset=prepareManagerLocalSimulatedAssetV1({...cfg,consent:genericConsent,
   readCycleProof:()=>({logical_time:new Date(genericLogical).toISOString(),source_event_ref:event,source_ref:'generic-native-ref',
    state_record_ref:'generic-state',state_record_hash:sha('generic-state'),forecast_record_ref:'generic-forecast',forecast_record_hash:sha('generic-forecast'),previous_effect_receipt_id:null}),
   confirmResourceEffect:async r=>reservoirConfirmed&&digest(r)===digest(expectedGenericReceipt),
   confirmWaterEffect:async r=>soilConfirmed&&digest(r)===digest(expectedGenericReceipt)
  });
  resourceWindowEnd=clock+70000;checkpoint=await makeCheckpoint();
  const genericInputs=await genericAsset.ports.resolveVirtualInputs(checkpoint);assert(genericInputs);
  assert.equal(genericInputs.bound.generic_model_approval_ref,genericConsent.generic_model_approval_ref);
  assert.equal(genericInputs.bound.sowing_transition_proof,undefined);
  const lowered={...genericInputs.grant,allowed_gross_depth_mm:Math.floor(genericInputs.grant.allowed_gross_depth_mm*500)/1000};
  assert(lowered.allowed_gross_depth_mm>0&&lowered.allowed_gross_depth_mm<genericInputs.grant.allowed_gross_depth_mm);
  const genericResult=await runAutonomousVirtualIrrigationV1(checkpoint,genericInputs.bound,lowered,{...genericAsset.ports.virtual,async claim(){return {status:'CLAIMED'};},async finish(r){expectedGenericReceipt=r;}});
  assert.equal(genericResult.status,'SIMULATED');assert(expectedGenericReceipt);
  const confirm=genericAsset.ports.confirmModeledReceiptEffect!;assert.equal(await confirm(expectedGenericReceipt),false);
  reservoirConfirmed=true;assert.equal(await confirm(expectedGenericReceipt),false);soilConfirmed=true;
  assert.equal(await confirm(expectedGenericReceipt),true);
  service=false;assert.equal(await confirm(expectedGenericReceipt),false);service=true;
  const gd=Math.ceil(lowered.allowed_gross_depth_mm*lowered.area_m2/lowered.flow_lpm*60*1000),gs=clock,ge=gs+gd;
  clock=genericInputs.grant.valid_until_ms-gd+100;
  assert.equal(await genericAsset.ports.virtual.grantCurrent(lowered,{phase:'BEFORE_FINISH',modeled_start_ms:gs,modeled_end_ms:ge}),true);
  assert.equal(await genericAsset.ports.virtual.grantCurrent(lowered,{phase:'BEFORE_CLAIM'}),false);
  const oldGenericEvent=event;event='different-generic-source';
  assert.equal(await genericAsset.ports.virtual.grantCurrent(lowered,{phase:'BEFORE_FINISH',modeled_start_ms:gs,modeled_end_ms:ge}),false);event=oldGenericEvent;
  genericAsset.close();
  resourceWindowEnd=until;
  checkpoint=await makeCheckpoint();
  const selected=await a.ports.resolveVirtualInputs(checkpoint);assert(selected);
  assert.equal(selected.grant.allowed_gross_depth_mm,2);assert.equal(selected.grant.area_m2,10000);
  assert.equal(await a.ports.virtual.grantCurrent({...selected.grant,area_m2:20000}),false);
  upper=1;assert.equal(await a.ports.virtual.grantCurrent(selected.grant),false);upper=2;
  checkpoint=await makeCheckpoint();
  const second=await a.ports.resolveVirtualInputs(checkpoint);assert(second);
  clock++;assert.equal(await a.ports.virtual.grantCurrent(second.grant),true); // current capacity naturally shrinks with wall time, same raw source
  let receipt:AutonomousVirtualIrrigationReceiptV1|null=null,claims=0;
  const result=await runAutonomousVirtualIrrigationV1(checkpoint,second.bound,second.grant,{...a.ports.virtual,async claim(){claims++;return {status:'CLAIMED'};},async finish(r){receipt=r;}});
  assert.equal(result.status,'SIMULATED');assert(receipt);assert.equal(claims,1);
  assert.equal(result.receipt.cost.modeled_water_m3,20);assert.equal(result.receipt.cost.actual_cost,null);assert.equal(result.receipt.actual_consumption,false);
  assert.equal(await a.ports.applyModeledReceipt({...result.receipt,receipt_id:'fake-receipt'}),null);assert.equal(effects,0);
  assert.equal(await a.ports.applyModeledReceipt(result.receipt),'test-next-observation');
  assert.equal(await a.ports.applyModeledReceipt(result.receipt),'test-next-observation');assert.equal(effects,1);assert.equal(soilEffects,1);assert.equal(tank,480);const t=(await db.query("SELECT record_json FROM facts WHERE record_json#>>'{payload,metric}'='tank_volume' ORDER BY occurred_at DESC LIMIT 1")).rows[0] as any;assert.equal(t.record_json.payload.value,480);
  service=false;assert.equal(await a.ports.applyModeledReceipt(result.receipt),null);assert.equal(await a.ports.resolveVirtualInputs(checkpoint),null);
  a.close();
  console.log('PASS_D24_SINGLE_FACILITY_ASSET_PORT',JSON.stringify({raw_count:rawCount,modeled_m3:20,plan_area_ha:1,modeled_depth_mm:2,facility_support:true,second_facility:false,tank_after_m3:tank,claims,effects,soilEffects,actual_cost:null,actual_quantity:null,physical_execution:false,receipt_replay_idempotent:true,wrong_source_denied:true,independent_connection_resource_service_policy_denied:true}));
 }finally{await db.close();}
});
