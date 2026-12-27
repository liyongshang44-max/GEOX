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
