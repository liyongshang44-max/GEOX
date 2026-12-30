import test from 'node:test';
import assert from 'node:assert/strict';
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import {projectManagerAutonomousSeasonPlanV1,type EngineeringWorkQualificationV1} from '../domain/program/manager_autonomous_season_plan_v1.js';
import {createManagerAutonomousReferenceLoopV1,projectManagerGenericHarvestReferenceV1,type AutonomousReferenceCheckpointV1} from './manager_autonomous_reference_loop_v1.js';
test('typed harvest reference derives only current exact source; independent combined water decision is preserved',async()=>{
 const scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'pr'},program='pf',now=1000,until=100000,flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false} as const;
 const admission={approval_ref:'harvest-permit',world_ref:'harvest-world',max_total_kg:200,irrigation_also_admitted:false};
 const body={scope,program_fact_id:program,candidate_id:'TEST_ONLY_HARVEST_WORK',kind:'HARVEST_SIMULATION',quantity:200,quantity_unit:'KG_HARVEST_CAPACITY',source_ref:'independent-reference',source_version:'v1',review_ref:'review',evidence_sha256:'a'.repeat(64),approved_at_ms:now,valid_until_ms:until,window:{start_ms:now,end_ms:until},qualification:'ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC',model_qualification:'MODEL_HARVEST_WINDOW',real_method_qualification:false,source_event_ref:'actual-harvest-raw',model_work_approval_ref:admission.approval_ref,harvest_window_sha256:'b'.repeat(64),harvest_state_sha256:'c'.repeat(64),harvest_world_ref:admission.world_ref,...flags} as const;
 const q={...body,contract_sha256:digest(body)} as EngineeringWorkQualificationV1;
 const base={status:'CURRENT_REFERENCE_PREVIEW',input_sha256:'d'.repeat(64),decision_time:new Date(now).toISOString(),test_only:true,action_authority:false,production_eligible:false,persisted:false,candidates:[]};
 const resources={scope,program_fact_id:program,source_ref:'resource-source',observed_at_ms:now,valid_until_ms:until,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows:[{candidate_id:q.candidate_id,resource_ref:'resource',quantity_unit:'KG_HARVEST_CAPACITY',available_quantity:200,duration_ms:10000,windows:[{start_ms:now,end_ms:until}]}]} as const;
 const plan=projectManagerAutonomousSeasonPlanV1({scope,program_fact_id:program,crop_code:'CORN',planned_area_ha:1,season_start:'2026-01-01',season_end:'2026-12-31',preview:base,resources:structuredClone(resources) as any,engineering_qualifications:[q],now_ms:now});
 assert.equal(projectManagerGenericHarvestReferenceV1(scope,program,plan,admission,now,until).source_event_ref,q.source_event_ref);
 for(const a of [{...admission,approval_ref:'wrong'},{...admission,world_ref:'foreign'},{...admission,max_total_kg:199}])assert.equal(projectManagerGenericHarvestReferenceV1(scope,program,plan,a,now,until).state,'WAIT');
 assert.equal(projectManagerGenericHarvestReferenceV1(scope,program,plan,admission,now+11000,until).state,'WAIT');
 assert.throws(()=>projectManagerGenericHarvestReferenceV1({...scope,field_id:'other'},program,plan,admission,now,until),/AUTONOMOUS_SCOPE_INVALID/);
 const bad=structuredClone(plan);bad.lines[0].engineering_qualification!.source_event_ref='tampered-event';assert.equal(projectManagerGenericHarvestReferenceV1(scope,program,bad,admission,now,until).state,'WAIT');
 // Combined same event keeps the original water review reason so the existing
 // partition/independent multi-kind conflict gate remains untouched.
 let cp:AutonomousReferenceCheckpointV1|null=null;
 const loop=createManagerAutonomousReferenceLoopV1({scope,approval_ref:'trial',valid_until_ms:until,interval_ms:5000,generic_harvest_reference:{...admission,irrigation_also_admitted:true},test_only:true,production_hold:true},{clock:()=>now,grantCurrent:async()=>true,readSnapshot:async()=>({scope,program_fact_id:program,program_status:'DRAFT',test_only:true,action_authority:false,production_plan:{program_fact_id:program,season_id:scope.season_id,sources:{current_science_preview:{...base,candidates:[{candidate_id:'IRRIGATION_REVIEW',action_authority:false,measure:{kind:'IRRIGATION',gross_depth_mm:null}}]}}}}),projectSeasonPlan:async()=>plan,readCheckpoint:async()=>cp,persist:async(_n,x)=>{cp=x;}});
 const result=await loop.tick('actual-water-event');assert(result);assert.equal(result.reason,'IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED');assert.equal(result.source_event_ref,'actual-water-event');assert.deepEqual(result.candidate_ids,['IRRIGATION_REVIEW']);
});

test('mixed capability set requires independent permits; no harvest qualification preserves other original event',async()=>{
 const {validGenericCapabilitySetPolicyV1}=await import('../domain/program/manager_autonomous_native_checkpoint_store_v1.js');
 const h={generic_harvest_approval_ref:'harvest',generic_harvest_observation_approval_ref:'observe',generic_harvest_world_ref:'world',generic_harvest_max_operations:2,generic_harvest_max_total_kg:100,generic_harvest_cost_semantics:'UNKNOWN_TEST_ONLY_NO_FINANCIAL_AUTHORITY' as const};
 const p={generic_capability_set_approval_ref:'set',generic_capability_kinds:['HARVEST','SOWING'] as const,generic_sowing_approval_ref:'sow',...h};
 assert(validGenericCapabilitySetPolicyV1(p));
 assert(!validGenericCapabilitySetPolicyV1({...p,generic_harvest_observation_approval_ref:'sow'}));
 assert(!validGenericCapabilitySetPolicyV1({...p,generic_capability_kinds:['SOWING']}));
 assert(!validGenericCapabilitySetPolicyV1({...p,generic_harvest_approval_ref:undefined}));
 const water={generic_model_approval_ref:'water',generic_model_allowed_kinds:['IRRIGATION'] as const,generic_model_max_cost:10,generic_model_currency:'EUR' as const};
 assert(!validGenericCapabilitySetPolicyV1({...p,...water,generic_capability_kinds:['SOWING','HARVEST','IRRIGATION']}));
 assert(validGenericCapabilitySetPolicyV1({...p,...water,generic_capability_kinds:['IRRIGATION','HARVEST','SOWING'],generic_model_combination_approval_ref:'partition',generic_model_combination_resource_policy:'SERIAL_EXACT_CURRENT_RESOURCE_PARTITION_TEST_ONLY'}));
 const scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'pr'},program='pf',now=1000,until=100000;
 let cp:AutonomousReferenceCheckpointV1|null=null;
 const loop=createManagerAutonomousReferenceLoopV1({scope,approval_ref:'trial',valid_until_ms:until,interval_ms:5000,generic_harvest_reference:{approval_ref:'harvest',world_ref:'world',max_total_kg:100,irrigation_also_admitted:false,other_work_also_admitted:true},test_only:true,production_hold:true},{clock:()=>now,grantCurrent:async()=>true,readSnapshot:async()=>({scope,program_fact_id:program,program_status:'DRAFT',test_only:true,action_authority:false,production_plan:{program_fact_id:program,season_id:scope.season_id,sources:{current_science_preview:{status:'CURRENT_REFERENCE_PREVIEW',input_sha256:'d'.repeat(64),decision_time:new Date(now).toISOString(),test_only:true,action_authority:false,production_eligible:false,persisted:false,candidates:[]}}}}),projectSeasonPlan:async()=>null,readCheckpoint:async()=>cp,persist:async(_n,x)=>{cp=x;}});
 const result=await loop.tick('actual-pre-sowing-source');assert(result);assert.equal(result.source_event_ref,'actual-pre-sowing-source');assert.notEqual(result.reason,'HARVEST_MODEL_REFERENCE_NOT_CURRENT_RECHECK');
});
