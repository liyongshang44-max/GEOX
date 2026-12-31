import {test} from 'node:test';
import assert from 'node:assert/strict';
import {projectManagerAutonomousSeasonPlanV1,type AutonomousSimulatedResourceSnapshotV1} from './manager_autonomous_season_plan_v1.js';
const now=Date.parse('2027-04-01T08:00:00Z'),scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'original'};
const measure=(candidate_id:string,measure:Record<string,unknown>)=>({candidate_id,measure:{area_ha:10,condition:'TEST_ONLY reference',...measure},action_authority:false});
const rows=[measure('SOWING_REFERENCE',{kind:'SOWING',seed_rate_seeds_per_ha:80000,depth_cm:3.5}),measure('N_BASE_REFERENCE',{kind:'BASE_FERTILIZATION',product_label:'N',product_rate_kg_per_ha:100}),measure('P_BASE_REFERENCE',{kind:'BASE_FERTILIZATION',product_label:'P',product_rate_kg_per_ha:20}),measure('IRRIGATION_REVIEW',{kind:'IRRIGATION',gross_depth_mm:null})];
const win={start_ms:now+3600000,end_ms:now+7200000};
const preview={status:'CURRENT_REFERENCE_PREVIEW',persisted:false,test_only:true,production_eligible:false,action_authority:false,input_sha256:'b'.repeat(64),decision_time:new Date(now).toISOString(),candidates:rows,sowing_window_reference:{status:'REFERENCE_CANDIDATE',sowing_readiness:'CONDITIONAL_WINDOW_AVAILABLE',test_only:true,production_eligible:false,action_authority:false,program_fact_id:'original-fact',season_id:'s',scope,candidate_windows:[{start:new Date(win.start_ms).toISOString(),end:new Date(win.end_ms).toISOString(),condition_fact_id:'test-sowing-window',status:'CONDITIONAL_REFERENCE_WINDOW'}]}};
const res:AutonomousSimulatedResourceSnapshotV1={scope,program_fact_id:'original-fact',source_ref:'sim-resource-1',observed_at_ms:now,valid_until_ms:now+86400000,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows:[
 {candidate_id:'SOWING_REFERENCE',resource_ref:'seed',quantity_unit:'SEEDS',available_quantity:800000,duration_ms:600000,windows:[win]},
 {candidate_id:'N_BASE_REFERENCE',resource_ref:'n',quantity_unit:'KG_PRODUCT',available_quantity:100,duration_ms:null,windows:[]},
 {candidate_id:'P_BASE_REFERENCE',resource_ref:'p',quantity_unit:'KG_PRODUCT',available_quantity:200,duration_ms:null,windows:[]},
]};
const input={scope,program_fact_id:'original-fact',crop_code:'CORN',planned_area_ha:10,season_start:'2027-04-01',season_end:'2027-10-31',preview,resources:res,now_ms:now};
test('automatic original-plan measure arrangement: scientific need first, separate resource constraints and unknown dosage',()=>{
 const a=projectManagerAutonomousSeasonPlanV1(input),line=(id:string)=>a.lines.find(x=>x.candidate_id===id)!;
 assert.equal(a.lines.length,4);assert.equal(line('SOWING_REFERENCE').status,'CONDITIONAL_SCHEDULE_REFERENCE');assert.deepEqual(line('SOWING_REFERENCE').proposed_window,{start_ms:win.start_ms,end_ms:win.start_ms+600000});
 assert.equal(line('N_BASE_REFERENCE').required_quantity,1000);assert.equal(line('N_BASE_REFERENCE').shortfall_quantity,900);assert.equal(line('N_BASE_REFERENCE').status,'HOLD_SHORTFALL');
 assert.equal(line('P_BASE_REFERENCE').status,'AWAIT_SCIENCE_WINDOW');assert.equal(line('IRRIGATION_REVIEW').status,'AWAIT_QUANTITY');assert.equal(line('IRRIGATION_REVIEW').required_quantity,null);
 assert.equal(a.action_authority,false);assert.equal(a.optimization_status,'NO_COMPARABLE_SCIENTIFIC_YIELD_COST_OUTCOMES');
 const same=projectManagerAutonomousSeasonPlanV1({...input,now_ms:now+1000,resources:{...res,source_ref:'new-ref-same-evidence'}},a);
 assert.equal(same.revision,a.revision);assert.deepEqual(same.changes,[]);
 const restored=projectManagerAutonomousSeasonPlanV1({...input,resources:{...res,rows:res.rows.map(x=>x.candidate_id==='N_BASE_REFERENCE'?{...x,available_quantity:1200}:x)}},same);
 assert.equal(restored.revision,2);assert.deepEqual(restored.changes,[{candidate_id:'N_BASE_REFERENCE',kind:'UPDATED'}]);assert.equal(restored.lines.find(x=>x.candidate_id==='N_BASE_REFERENCE')?.status,'AWAIT_SCIENCE_WINDOW');
});
test('wrong scope and source expiry remain unknown; same shared synthetic stock is never counted twice',()=>{
 const foreign=projectManagerAutonomousSeasonPlanV1({...input,resources:{...res,scope:{...scope,field_id:'foreign'}}});
 assert.equal(foreign.resource_status,'RESOURCE_UNKNOWN');assert.equal(foreign.lines.find(x=>x.candidate_id==='SOWING_REFERENCE')?.status,'AWAIT_RESOURCE');
 const shared=projectManagerAutonomousSeasonPlanV1({...input,resources:{...res,rows:res.rows.map(x=>x.resource_ref==='n'||x.resource_ref==='p'?{...x,resource_ref:'shared',available_quantity:1100}:x)}});
 assert.equal(shared.lines.filter(x=>x.status==='HOLD_SHARED_RESOURCE_CONFLICT').length,2);
 const stale=projectManagerAutonomousSeasonPlanV1({...input,resources:{...res,valid_until_ms:now}});
 assert.equal(stale.resource_status,'RESOURCE_UNKNOWN');
 const invalid=projectManagerAutonomousSeasonPlanV1({...input,preview:{...preview,action_authority:true}});
 assert.equal(invalid.status,'SCIENCE_NOT_CURRENT');assert.deepEqual(invalid.lines,[]);
});
test('base nitrogen reference uses only existing scoped AT_SOWING timing and same valid sowing/device window',()=>{
 const nutrient_timing_reference={status:'REFERENCE_N_BUDGET',timing:'AT_SOWING_BROADCAST_REFERENCE',candidate_id:'N_BASE_REFERENCE',program_fact_id:'original-fact',season_id:'s',scope,test_only:true,production_eligible:false,action_authority:false,decision_cutoff:new Date(now).toISOString()};
 const resources={...res,rows:res.rows.map(x=>x.candidate_id==='N_BASE_REFERENCE'?{...x,available_quantity:1200,duration_ms:600000,windows:[win]}:x)};
 const check=(patch:Record<string,unknown>)=>projectManagerAutonomousSeasonPlanV1({...input,resources,preview:{...preview,nutrient_timing_reference,...patch}}).lines.find(x=>x.candidate_id==='N_BASE_REFERENCE')!;
 assert.equal(check({}).status,'CONDITIONAL_SCHEDULE_REFERENCE');
 assert.deepEqual(check({}).proposed_window,{start_ms:win.start_ms,end_ms:win.start_ms+600000});
 assert.equal(check({nutrient_timing_reference:null}).status,'AWAIT_SCIENCE_WINDOW');
 assert.equal(check({nutrient_timing_reference:{...nutrient_timing_reference,scope:{...scope,field_id:'foreign'}}}).status,'AWAIT_SCIENCE_WINDOW');
 assert.equal(check({sowing_window_reference:{...preview.sowing_window_reference,candidate_windows:[]}}).status,'AWAIT_SCIENCE_WINDOW');
 assert.equal(check({nutrient_timing_reference:{...nutrient_timing_reference,timing:'BEFORE_V6_CONDITIONAL_REVIEW'}}).status,'AWAIT_SCIENCE_WINDOW');
});

test('old nitrogen/harvest technical references and noncurrent or conflicting engineering qualification cannot schedule engineering work',()=>{
 const top=measure('N_TOP_REFERENCE',{kind:'TOP_DRESSING',product_label:'N',product_rate_kg_per_ha:10});
 const oldPreview={...preview,candidates:[top],nutrient_timing_reference:{status:'REFERENCE_N_BUDGET',timing:'BEFORE_V6_CONDITIONAL_REVIEW'},harvest_technical_reference:{status:'REFERENCE_ESTABLISHED',harvest_schedule_established:false,technical_review_interval:win,action_authority:false}};
 const resources={...res,rows:[{candidate_id:'N_TOP_REFERENCE',resource_ref:'stock',quantity_unit:'KG_PRODUCT' as const,available_quantity:1000,duration_ms:600000,windows:[win]}]};
 const a=projectManagerAutonomousSeasonPlanV1({...input,preview:oldPreview,resources});
 assert.equal(a.lines.length,1);assert.equal(a.lines[0].status,'AWAIT_SCIENCE_WINDOW');
 assert.equal(a.lines[0].engineering_qualification,undefined);
});

test('opt-in independently qualified modeled N top uses current resource once, never old reference or already settled base allocation',async()=>{
 const {digest}=await import('../field/soil_csv_p2_v1.js');
 const {validModeledNTopQualificationV1}=await import('./manager_autonomous_season_plan_v1.js');
 const {validProductSeasonNTopWorkLimitsV1,validProductPreseasonWorkLimitsV1}=await import('./manager_autonomous_native_checkpoint_store_v1.js');
 const body={scope,program_fact_id:'original-fact',candidate_id:'TEST_ONLY_N_TOP_WORK' as const,kind:'TOP_DRESSING_SIMULATION' as const,quantity:100,quantity_unit:'KG_PRODUCT' as const,source_ref:'model-n-top',source_version:'v1',review_ref:'review',evidence_sha256:'a'.repeat(64),approved_at_ms:now-1000,valid_until_ms:now+180000,window:{start_ms:now,end_ms:now+180000},qualification:'ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC' as const,model_qualification:'MODEL_N_TOP_WINDOW' as const,real_method_qualification:false as const,source_event_ref:'stage',review_sha256:'b'.repeat(64),calendar_sha256:'c'.repeat(64),phenotype_proof_sha256:'d'.repeat(64),source_pdf_sha256:'e'.repeat(64),modeled_day:'2027-04-01',model_work_approval_ref:'owner-top',test_only:true as const,production_hold:true as const,physical_execution:false as const,action_authority:false as const};
 const q={...body,contract_sha256:digest(body)};
 assert(validModeledNTopQualificationV1(q));
 const row={resource_ref:'shared-n',quantity_unit:'KG_PRODUCT' as const,available_quantity:120,duration_ms:60000,windows:[body.window]};
 const resources={...res,rows:[{...row,candidate_id:'N_BASE_REFERENCE'},{...row,candidate_id:'N_TOP_REFERENCE'},{...row,candidate_id:'TEST_ONLY_N_TOP_WORK',simulated_throughput_kg_h:10000}]};
 const scenario={...input,preview:{...preview,candidates:[rows[1],measure('N_TOP_REFERENCE',{kind:'TOP_DRESSING',product_label:'N',product_rate_kg_per_ha:10})]},resources,engineering_qualifications:[q]};
 const top=(x:typeof scenario,settled?:string[])=>projectManagerAutonomousSeasonPlanV1({...x,settled_candidate_ids:settled}).lines.find(r=>r.candidate_id==='TEST_ONLY_N_TOP_WORK');
 assert.equal(top(scenario)?.status,'HOLD_SHARED_RESOURCE_CONFLICT');
 assert.equal(top(scenario,['N_BASE_REFERENCE'])?.status,'CONDITIONAL_SCHEDULE_REFERENCE');
 assert.equal(top({...scenario,resources:{...resources,rows:resources.rows.map(r=>({...r,available_quantity:50}))}},['N_BASE_REFERENCE'])?.status,'HOLD_SHORTFALL');
 assert.equal(top({...scenario,resources:{...resources,rows:resources.rows.map(r=>r.candidate_id==='TEST_ONLY_N_TOP_WORK'?{...r,simulated_throughput_kg_h:100}:r)}},['N_BASE_REFERENCE'])?.reason,'MODELED_N_TOP_THROUGHPUT_NOT_ESTABLISHED');
 assert.equal(top({...scenario,engineering_qualifications:[q,q]},['N_BASE_REFERENCE']),undefined);
 assert.equal(top({...scenario,now_ms:body.valid_until_ms},['N_BASE_REFERENCE']),undefined);
 const limit={candidate_id:'TEST_ONLY_N_TOP_WORK',kind:'TOP_DRESSING_SIMULATION',quantity_unit:'KG_PRODUCT',max_quantity:100,currency:'EUR',max_cost:100,engineering_source_ref:'model-n-top'};
 const base={candidate_id:'N_BASE_REFERENCE',kind:'BASE_FERTILIZATION',quantity_unit:'KG_PRODUCT',max_quantity:100,currency:'EUR',max_cost:100};
 const sow={candidate_id:'SOWING_REFERENCE',kind:'SOWING',quantity_unit:'SEEDS',max_quantity:100,currency:'EUR',max_cost:100};
 assert(validProductSeasonNTopWorkLimitsV1([base,sow,limit]));
 assert(!validProductPreseasonWorkLimitsV1([base,sow,limit]));
 assert(!validProductSeasonNTopWorkLimitsV1([base,sow,{...limit,candidate_id:'TEST_ONLY_HARVEST_WORK',kind:'HARVEST_SIMULATION',quantity_unit:'KG_HARVEST_CAPACITY'}]));
});

test('coupled current observed release uses retained arrangement and exact paired resources; old forecast alone is not current',async()=>{
 const {digest}=await import('../field/soil_csv_p2_v1.js');
 const resources={...res,rows:res.rows.map(x=>x.candidate_id==='P_BASE_REFERENCE'?{...x,duration_ms:600000,windows:[win]}:x)};
 const prior=projectManagerAutonomousSeasonPlanV1({...input,resources});
 const at=win.start_ms+1000,p=prior.lines.find(x=>x.candidate_id==='P_BASE_REFERENCE')!,s=prior.lines.find(x=>x.candidate_id==='SOWING_REFERENCE')!;
 const depBody={candidate_id:'P_BASE_REFERENCE',anchor_candidate_id:'SOWING_REFERENCE',relation:'SAME_OPERATION',timing:'AT_SOWING_SIDE_BANDED_REFERENCE',placement:'SIDE_BAND_REFERENCE_ONLY',scope,program_fact_id:input.program_fact_id,source_science_sha256:preview.input_sha256,source_result_sha256:'d'.repeat(64),aggregate_result_sha256:'e'.repeat(64),measure_sha256:digest(p.measure),decision_cutoff:new Date(at).toISOString(),semantics:'SCIENCE_WORK_DEPENDENCY_REFERENCE_NOT_EXECUTION',test_only:true,action_authority:false,physical_execution:false};
 const current={...input,now_ms:at,resources,preview:{...preview,decision_time:new Date(at).toISOString(),sowing_window_reference:{...preview.sowing_window_reference,sowing_readiness:'WAIT_OR_CHECK',candidate_windows:[]},work_dependency_references:[{...depBody,content_sha256:digest(depBody)}]}};
 const body={scope:{...scope,program_fact_id:input.program_fact_id},program_fact_id:input.program_fact_id,prior_plan_semantic_sha256:prior.semantic_sha256,resource_source_ref:resources.source_ref,sowing_candidate_id:'SOWING_REFERENCE',p_candidate_id:'P_BASE_REFERENCE',sowing_quantity_unit:'SEEDS',p_quantity_unit:'KG_PRODUCT',sowing_quantity:s.required_quantity,p_quantity:p.required_quantity,sowing_measure:s.measure,p_measure:p.measure,p_source_result_sha256:depBody.source_result_sha256,seed_resource_ref:'seed',p_resource_ref:'p',source_event_ref:'current-source',minimum_joint_execution_budget_ms:300000,minimum_joint_device_run_ms:200000,window:s.proposed_window,valid_until_ms:win.end_ms,semantics:'INDEPENDENT_CURRENT_COUPLED_MODEL_REFERENCE_NOT_WORK_OR_REAL_QUALIFICATION',other_prerequisites:'NO_UNRESOLVED_REQUIRED_PRE_SOWING_CONDITIONS_EXCEPT_EXACT_CURRENT_COUPLED_SIDE_BAND_P',test_only:true,production_hold:true,physical_execution:false,action_authority:false,real_method_qualification:false,scientific_qualification:'NOT_ESTABLISHED'};
 const release={prior_checkpoint_revision:11,prior_checkpoint_sha256:'a'.repeat(64),prior_plan:prior,current_evaluator_result_sha256:'c'.repeat(64),reference:{...body,reference_sha256:digest(body)}};
 const line=(x:any)=>projectManagerAutonomousSeasonPlanV1(x,prior).lines.find(v=>v.candidate_id==='SOWING_REFERENCE')!;
 assert.equal(line(current).status,'AWAIT_SCIENCE_WINDOW');
 assert.equal(line({...current,current_coupled_sowing_release:release}).reason,'CURRENT_OBSERVED_COUPLED_SOWING_REFERENCE_NOT_EXECUTION');
 assert.equal(line({...current,current_coupled_sowing_release:{...release,reference:{...release.reference,p_quantity:1}}}).status,'AWAIT_SCIENCE_WINDOW');
 assert.equal(line({...current,now_ms:win.start_ms+400000,current_coupled_sowing_release:release}).status,'AWAIT_SCIENCE_WINDOW');
 // Real plan projection then real checkpoint loop: reproduces D108 CP92
 // where a queued older temperature event was paired with the new observed
 // coupled plan. The source used for dispatch must be the retained reference.
 const {createManagerAutonomousReferenceLoopV1}=await import('../../services/manager_autonomous_reference_loop_v1.js');
 const noWater={...current,preview:{...current.preview,candidates:current.preview.candidates.filter(c=>c.candidate_id!=='IRRIGATION_REVIEW')}};
 let wall=at,permit=true,cp:any=null,selected:any={...noWater,current_coupled_sowing_release:release};
 const loop=createManagerAutonomousReferenceLoopV1({scope,approval_ref:'exact-consent',valid_until_ms:win.end_ms,interval_ms:1000,test_only:true,production_hold:true},{
  clock:()=>wall,grantCurrent:async()=>permit,readCheckpoint:async()=>cp,persist:async(rev,next)=>{assert.equal(rev,cp?.revision??0);cp=next;},
  readSnapshot:async()=>({scope,program_fact_id:input.program_fact_id,program_status:'ACTIVE',production_plan:{program_fact_id:input.program_fact_id,season_id:scope.season_id,sources:{current_science_preview:selected.preview}},test_only:true,action_authority:false}),
  projectSeasonPlan:async()=>projectManagerAutonomousSeasonPlanV1({...selected,now_ms:wall},prior)
 });
 const first=await loop.tick('older-temperature');assert.equal(first?.source_event_ref,body.source_event_ref);assert.equal(first?.plan_review?.lines.find(l=>l.candidate_id==='SOWING_REFERENCE')?.current_coupled_sowing_release?.source_event_ref,first?.source_event_ref);assert.equal(first?.action_authority,false);
 wall+=1000;selected={...current,current_coupled_sowing_release:release};const water=await loop.tick('water-trigger');assert.equal(water?.source_event_ref,'water-trigger');assert.equal(water?.reason,'IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED');
 wall+=1000;selected=noWater;const absent=await loop.tick('separate-current-trigger');assert.equal(absent?.source_event_ref,'separate-current-trigger');assert.equal(absent?.plan_review?.lines.find(l=>l.candidate_id==='SOWING_REFERENCE')?.status,'AWAIT_SCIENCE_WINDOW');
 wall+=1000;selected={...current,current_coupled_sowing_release:release};permit=false;const stopped=await loop.tick('revoked-trigger');assert.equal(stopped?.state,'STOPPED');assert.equal(stopped?.source_event_ref,'revoked-trigger');assert.equal(stopped?.plan_review,null);

});

test('logical modeled season dates do not replace actual forecast, expiry or resource checks',()=>{
 const wall=Date.parse('2026-12-28T20:40:00Z'),w={start_ms:wall+1800000,end_ms:wall+4500000};
 const model={semantics:'INDEPENDENT_LOGICAL_MODEL_SEASON_NOT_WALL_CLOCK_V1',modeled_day:'2027-05-10',model_calendar_sha256:'a'.repeat(64),season_start_date:'2027-05-01',season_end_date:'2027-10-31',test_only:true,production_hold:true,action_authority:false,physical_execution:false};
 const row={start:new Date(w.start_ms).toISOString(),end:new Date(w.end_ms).toISOString(),condition_fact_id:'independent-model-window',status:'CONDITIONAL_REFERENCE_WINDOW',evidence_kind:'ISOLATED_FIXTURE',model_calendar_reference:model};
 const p={...preview,decision_time:new Date(wall).toISOString(),sowing_window_reference:{...preview.sowing_window_reference,candidate_windows:[row]}};
 const resources={...res,observed_at_ms:wall,valid_until_ms:w.end_ms,rows:res.rows.map(r=>r.candidate_id==='SOWING_REFERENCE'?{...r,windows:[w]}:r)};
 const scenario={...input,now_ms:wall,season_start:model.season_start_date,season_end:model.season_end_date,preview:p,resources};
 const check=(x:any)=>projectManagerAutonomousSeasonPlanV1(x).lines.find(l=>l.candidate_id==='SOWING_REFERENCE')!;
 assert.equal(check(scenario).status,'CONDITIONAL_SCHEDULE_REFERENCE');
 assert.equal(check({...scenario,resources:{...resources,valid_until_ms:wall+900000}}).status,'HOLD_RESOURCE_WINDOW');
 const seed={...resources,source_ref:'native-seed-current',rows:resources.rows.filter(r=>r.candidate_id==='SOWING_REFERENCE')};
 const composite={...resources,valid_until_ms:w.start_ms+1000,native_sowing_resource_snapshot:seed};
 const future=check({...scenario,resources:composite});
 assert.equal(future.reason,'INDEPENDENT_FUTURE_SOWING_FORECAST_REFERENCE_ONLY_NOT_EXECUTION');
 assert.deepEqual(future.proposed_window,{start_ms:w.start_ms,end_ms:w.start_ms+600000});
 assert.equal(future.future_sowing_forecast_only?.native_resource_source_ref,seed.source_ref);
 assert.equal(future.action_authority,false);
 const drift={...seed,rows:seed.rows.map(r=>({...r,windows:[{start_ms:w.start_ms-100,end_ms:w.end_ms}]}))};
 const moved={...composite,rows:composite.rows.map(r=>r.candidate_id==='SOWING_REFERENCE'?drift.rows[0]:r),native_sowing_resource_snapshot:drift};
 const old=projectManagerAutonomousSeasonPlanV1({...scenario,resources:composite});
 const follow=projectManagerAutonomousSeasonPlanV1({...scenario,resources:moved,now_ms:wall+1000},old);
 assert.equal(follow.semantic_sha256,old.semantic_sha256);
 assert.notEqual(follow.lines.find(l=>l.candidate_id==='SOWING_REFERENCE')?.future_sowing_forecast_only?.native_resource_snapshot_sha256,future.future_sowing_forecast_only?.native_resource_snapshot_sha256);

 for(const invalid of [{...seed,scope:{...scope,field_id:'foreign'}},{...seed,valid_until_ms:w.start_ms},{...seed,rows:[{...seed.rows[0],available_quantity:1}]},{...seed,source_ref:resources.source_ref}])assert.equal(check({...scenario,resources:{...composite,native_sowing_resource_snapshot:invalid}}).status,'HOLD_RESOURCE_WINDOW');
 assert.equal(check({...scenario,now_ms:w.start_ms,resources:composite}).status,'HOLD_RESOURCE_WINDOW');

 for(const altered of [undefined,{...model,modeled_day:'2026-05-10'},{...model,model_calendar_sha256:'bad'},{...model,action_authority:true},{...model,season_start_date:'2027-04-01'}])assert.equal(check({...scenario,preview:{...p,sowing_window_reference:{...p.sowing_window_reference,candidate_windows:[{...row,model_calendar_reference:altered}]}}}).status,'AWAIT_SCIENCE_WINDOW');
 assert.equal(check({...scenario,now_ms:w.end_ms}).status,'AWAIT_RESOURCE');
});

test('verified prior generic preseason fulfillment is retained in the same plan even without a top-dress qualification',()=>{
 const resources={...res,rows:res.rows.map(r=>r.candidate_id==='N_BASE_REFERENCE'||r.candidate_id==='P_BASE_REFERENCE'?{...r,resource_ref:'shared-stock',available_quantity:1100}:r)};
 const old=projectManagerAutonomousSeasonPlanV1({...input,resources});
 assert.equal(old.lines.filter(l=>l.status==='HOLD_SHARED_RESOURCE_CONFLICT').length,2);
 // The input list comes only from the controller's same-consent verified
 // receipt/effect reader. It is historical completion, not a work grant.
 const next=projectManagerAutonomousSeasonPlanV1({...input,resources,settled_candidate_ids:['N_BASE_REFERENCE','N_BASE_REFERENCE','IRRIGATION_REVIEW','UNKNOWN']},old);
 assert.deepEqual(next.settled_candidate_ids,['N_BASE_REFERENCE']);
 assert.equal(next.revision,old.revision+1);
 assert.equal(next.lines.find(l=>l.candidate_id==='P_BASE_REFERENCE')?.status,'AWAIT_SCIENCE_WINDOW');
 assert.equal(next.lines.find(l=>l.candidate_id==='IRRIGATION_REVIEW')?.required_quantity,null);
 assert.equal(next.action_authority,false);
});
