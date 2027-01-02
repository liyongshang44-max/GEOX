// Actual disposable SQL source reads + original Plan/qualification contract.
// No real worker, farm, executed work, inventory reservation or actual cost.
import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {digest} from '../src/domain/field/soil_csv_p2_v1.ts';
import {projectManagerAutonomousSeasonPlanV1} from '../src/domain/program/manager_autonomous_season_plan_v1.ts';
import {validManualWorkQualificationV1} from '../src/domain/program/manager_autonomous_reference_draft_writer_v1.ts';
import {createManagerManualWorkResourceAdapterV1} from '../src/services/manager_manual_work_resources_v1.ts';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
test('independently retained current material and human/ordinary machinery capacity -> original same-Plan human request qualification; uncertainty fails closed',{skip:!pg},async t=>{
 const {PGlite}=await import(pathToFileURL(pg).href),db=new PGlite();t.after(()=>db.close());
 await db.exec('CREATE TABLE facts(fact_id text PRIMARY KEY,occurred_at timestamptz,source text,record_json jsonb)');
 let now=Date.now(),until=now+120000;
 const s6={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'season',program_id:'program'},scope={...s6,program_fact_id:'p1'},owner='manager',flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false};
 const p={...flags,purpose:'AUTONOMOUS_MANUAL_WORK_REQUEST_TEST_ONLY',status:'ACTIVE',scope,owner_actor_id:owner,service_subject:'TEST_ONLY-service',service_issuer:'TEST_ONLY-issuer',approval_ref:'TEST_ONLY-manual-permit',grant_source_ref:{issuer:'TEST_ONLY-issuer',id:'manual-permit',version:'v1'},valid_until_ms:until,allowed_work:[{kind:'BASE_FERTILIZATION',quantity_unit:'KG_PRODUCT',max_quantity:100},{kind:'SOWING',quantity_unit:'SEEDS',max_quantity:100000}]};
 let permit=p;
 const win={start_ms:now-5000,end_ms:until},source=(ref)=>({...flags,scope,owner_actor_id:owner,status:'ACTIVE',approval_ref:ref+'-permit',source_ref:ref,source_version:'v1',observed_at_ms:now-1000,valid_until_ms:until});
 const matBody={...source('TEST_ONLY-independent-stock-source'),semantics:'INDEPENDENT_CURRENT_MODELED_MATERIAL_AVAILABILITY_NOT_DECLARATION',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,rows:[{candidate_id:'N_BASE_REFERENCE',resource_ref:'fertilizer-stock',availability_ref:'stock-source-observation',quantity_unit:'KG_PRODUCT',available_quantity:20,windows:[win]},{candidate_id:'SOWING_REFERENCE',resource_ref:'seed-stock',availability_ref:'seed-source-observation',quantity_unit:'SEEDS',available_quantity:100000,windows:[win]}]};
 const humanBody={...source('TEST_ONLY-independent-crew-source'),semantics:'INDEPENDENT_CURRENT_MODELED_HUMAN_AVAILABILITY_NOT_ASSIGNMENT',source_lane:'SIMULATED_DEV_ONLY',rows:[
 {kind:'BASE_FERTILIZATION',quantity_unit:'KG_PRODUCT',human_capability_ref:'crew-fertilization-capability',team_ref:'crew-A',worker_count:2,throughput_quantity_per_hour:2400,duration_ms:30000,mechanism:'HUMAN_WITH_ORDINARY_EQUIPMENT',equipment:[{equipment_ref:'ordinary-trailer',capability_ref:'model-trailer-application',availability_ref:'trailer-ready-observation',status:'READY_FOR_MODEL_MANUAL_USE'}],windows:[win],commitments:[]},
 {kind:'SOWING',quantity_unit:'SEEDS',human_capability_ref:'crew-planting-capability',team_ref:'crew-A',worker_count:2,throughput_quantity_per_hour:12000000,duration_ms:30000,mechanism:'HUMAN_WITH_ORDINARY_EQUIPMENT',equipment:[{equipment_ref:'ordinary-drill',capability_ref:'model-drill-operation',availability_ref:'drill-ready-observation',status:'READY_FOR_MODEL_MANUAL_USE'}],windows:[win],commitments:[]}
 ]};
 const store=async(id,body)=>{const rec={...structuredClone(body),content_sha256:digest(body)};await db.query('INSERT INTO facts VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(fact_id) DO UPDATE SET record_json=EXCLUDED.record_json',[id,new Date(now).toISOString(),'TEST_ONLY-independent-source-fixture',JSON.stringify(rec)]);return rec;};
 // Test provider's synchronous source authority is independently
 // invalidatable, and each async read checks retained actual SQL bytes.
 let material=await store('material',matBody),human=await store('human',humanBody),science=null;
 let materialLive=true,humanLive=true,scienceLive=true;
 const load=async id=>(await db.query('SELECT record_json FROM facts WHERE fact_id=$1 AND source=$2',[id,'TEST_ONLY-independent-source-fixture'])).rows[0]?.record_json??null;
 const adapter=createManagerManualWorkResourceAdapterV1({mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,clock:()=>now,readCurrentPermit:()=>permit,
  material:{read:()=>load('material'),assertCurrent:v=>materialLive&&digest(v)===digest(material)},
  human:{read:()=>load('human'),assertCurrent:v=>humanLive&&digest(v)===digest(human)},
  science:{read:()=>load('science'),assertCurrent:v=>scienceLive&&science!==null&&digest(v)===digest(science)}});
 const base={candidate_id:'N_BASE_REFERENCE',source_result_sha256:'c'.repeat(64),action_authority:false,measure:{kind:'BASE_FERTILIZATION',area_ha:1,condition:'TEST_ONLY original reference',product_label:'TEST N',product_rate_kg_per_ha:10}};
 const sow={candidate_id:'SOWING_REFERENCE',source_result_sha256:'d'.repeat(64),action_authority:false,measure:{kind:'SOWING',area_ha:1,condition:'TEST_ONLY original reference',seed_rate_seeds_per_ha:80000,depth_cm:3.5}};
 const day=new Date(now).toISOString().slice(0,10),season_start=new Date(now-86400000).toISOString().slice(0,10),season_end=new Date(now+86400000).toISOString().slice(0,10);
 const preview={status:'CURRENT_REFERENCE_PREVIEW',persisted:false,test_only:true,production_eligible:false,action_authority:false,input_sha256:'b'.repeat(64),decision_time:new Date(now-1000).toISOString(),candidates:[base],
  sowing_window_reference:{status:'REFERENCE_CANDIDATE',sowing_readiness:'CONDITIONAL_WINDOW_AVAILABLE',test_only:true,production_eligible:false,action_authority:false,program_fact_id:'p1',season_id:'season',scope:s6,candidate_windows:[{start:new Date(win.start_ms).toISOString(),end:new Date(win.end_ms).toISOString(),condition_fact_id:'test-sowing-window',status:'CONDITIONAL_REFERENCE_WINDOW'}]},
  nutrient_timing_reference:{status:'REFERENCE_N_BUDGET',timing:'AT_SOWING_BROADCAST_REFERENCE',candidate_id:'N_BASE_REFERENCE',program_fact_id:'p1',season_id:'season',scope:s6,test_only:true,production_eligible:false,action_authority:false,decision_cutoff:new Date(now-1000).toISOString()}};
 const plan=async pv=>{const request={scope:s6,program_fact_id:'p1',candidate_ids:pv.candidates.map(x=>x.candidate_id)},resources=await adapter.planning.readSimulatedResources(request);return projectManagerAutonomousSeasonPlanV1({scope:s6,program_fact_id:'p1',crop_code:'CORN',planned_area_ha:1,season_start,season_end,preview:pv,resources,now_ms:now});};
 const qualify=async(pl,pv=preview)=>adapter.readCurrentQualifications(scope,pl,base.candidate_id,pv);
 const supplyScience=async(pl)=>{science=await store('science',{...source('TEST_ONLY-independent-science-source'),semantics:'INDEPENDENT_TEST_ONLY_SCIENTIFIC_REFERENCE_PROOF',real_method_qualification:false,candidate_id:base.candidate_id,plan_semantic_sha256:pl.semantic_sha256,source_science_sha256:pl.source_science_sha256,source_candidate_result_sha256:base.source_result_sha256,source_evidence_sha256:digest('retained independent test science source'),measure_sha256:digest(base.measure)});};
 let pl=await plan(preview);assert.equal(pl.lines[0].status,'CONDITIONAL_SCHEDULE_REFERENCE');assert.equal(pl.lines[0].required_quantity,10);
 assert.equal((await qualify(pl)).length,0); // independent science proof absent
 await supplyScience(pl);
 const [q]=await qualify(pl);assert(q);assert(validManualWorkQualificationV1(q,pl,base.candidate_id,p,now));
 assert.equal(q.quantity,10);assert.equal(q.human_capability_ref,'crew-fertilization-capability');assert.equal(q.real_method_qualification,false);
 assert.deepEqual(await qualify(pl),[q]); // exact unchanged Plan/authority/evidence re-read
 const origin={...flags,principal_kind:'SERVICE_ACCOUNT',service_subject:p.service_subject,service_issuer:p.service_issuer,delegation_ref:p.grant_source_ref,approval_ref:p.approval_ref,program_fact_id:'p1',basis_fact_id:'basis',candidate_id:q.candidate_id,plan_revision:pl.revision,plan_semantic_sha256:pl.semantic_sha256,source_science_sha256:pl.source_science_sha256,resource_source_ref:pl.resource_source_ref,reference_status:'CONDITIONAL_SCHEDULE_REFERENCE',conditional_window:pl.lines[0].proposed_window,supersedes_work_id:null,manual_request:{semantics:'SYSTEM_REQUEST_FOR_HUMAN_EXECUTION_TEST_ONLY',qualification_ref:q.qualification_ref,qualification_sha256:q.qualification_sha256,human_capability_ref:q.human_capability_ref,source_ref:q.source_ref,requested_quantity:q.quantity,quantity_unit:q.quantity_unit,valid_until_ms:q.valid_until_ms,test_only:true,physical_execution:false,action_authority:false,real_method_qualification:false}};
 const a={...s6,actor_id:owner,valid_until_ms:until,action:'READ_FIELD_PROGRAM'},program={fact_id:'p1',payload:{...s6,status:'DRAFT'}};
 const review=()=>adapter.manualWorkRequestCurrent(a,program,'work',origin);
 assert.equal(review(),true);humanLive=false;assert.equal(review(),false);assert.equal((await qualify(pl)).length,0);humanLive=true;
 assert.equal(adapter.manualWorkRequestCurrent({...a,field_id:'foreign'},program,'work',origin),false);
 assert.equal(adapter.manualWorkRequestCurrent(a,{...program,fact_id:'other'},'work',origin),false);
 permit=null;assert.equal(review(),false);assert.equal((await qualify(pl)).length,0);permit=p;
 // Actual modeled source stock changes: exact old Plan/qualification no
 // longer current, independent current shortfall then recovered new Plan.
 material=await store('material',{...matBody,source_version:'v2',rows:matBody.rows.map(z=>z.candidate_id===base.candidate_id?{...z,available_quantity:5}:z)});
 assert.equal(review(),false);assert.equal((await qualify(pl)).length,0);assert.equal((await plan(preview)).lines[0].status,'HOLD_SHORTFALL');
 material=await store('material',{...matBody,source_version:'v3'});
 pl=await plan(preview);await supplyScience(pl);assert.equal((await qualify(pl)).length,1);
 // Human capacity insufficient within independent available work slot.
 human=await store('human',{...humanBody,source_version:'v2',rows:humanBody.rows.map(x=>x.kind==='BASE_FERTILIZATION'?{...x,throughput_quantity_per_hour:100}:x)});
 pl=await plan(preview);assert.equal(pl.lines[0].status,'HOLD_SHORTFALL');
 assert.equal(pl.lines[0].resource_available_quantity,100*30000/3600000);
 await supplyScience(pl);assert.equal((await qualify(pl)).length,0);
 // The known fertilization shortfall must not stop the independent feasible
 // sowing line even though both refer to a crew with an overlapping window.
 const independentPreview={...preview,candidates:[base,sow]},independentPlan=await plan(independentPreview);
 assert.equal(independentPlan.lines.find(x=>x.candidate_id===base.candidate_id).status,'HOLD_SHORTFALL');
 assert.equal(independentPlan.lines.find(x=>x.candidate_id===sow.candidate_id).status,'CONDITIONAL_SCHEDULE_REFERENCE');
 science=await store('science',{...source('TEST_ONLY-independent-sowing-science'),semantics:'INDEPENDENT_TEST_ONLY_SCIENTIFIC_REFERENCE_PROOF',real_method_qualification:false,candidate_id:sow.candidate_id,plan_semantic_sha256:independentPlan.semantic_sha256,source_science_sha256:independentPlan.source_science_sha256,source_candidate_result_sha256:sow.source_result_sha256,source_evidence_sha256:digest('independent sowing proof'),measure_sha256:digest(sow.measure)});
 assert.equal((await adapter.readCurrentQualifications(scope,independentPlan,sow.candidate_id,independentPreview)).length,1);
 // Actual current commitment occupies the entire independent window.
 human=await store('human',{...humanBody,source_version:'v3',rows:humanBody.rows.map(x=>x.kind==='BASE_FERTILIZATION'?{...x,commitments:[win]}:x)});
 assert.equal((await plan(preview)).lines[0].status,'AWAIT_RESOURCE');
 // Independently retained alternatives: select the only current available
 // crew, not the occupied one. Ambiguity and duplicate identities remain HOLD.
 const originalCrew=humanBody.rows.find(x=>x.kind==='BASE_FERTILIZATION'),alternate={...originalCrew,team_ref:'crew-B',human_capability_ref:'crew-B-fertilization-capability',equipment:originalCrew.equipment.map(e=>({...e,equipment_ref:'alternate-trailer',availability_ref:'alternate-ready'}))};
 human=await store('human',{...humanBody,source_version:'crew-choice',rows:[...humanBody.rows.map(x=>x.kind==='BASE_FERTILIZATION'?{...x,commitments:[win]}:x),alternate]});
 const choicePlan=await plan(preview);await supplyScience(choicePlan);
 const [choice]=await qualify(choicePlan);assert(choice);assert.equal(choice.human_capability_ref,alternate.human_capability_ref);
 human=await store('human',{...humanBody,source_version:'crew-ambiguous',rows:[...humanBody.rows,alternate]});
 assert.equal((await plan(preview)).lines[0].status,'AWAIT_RESOURCE');
 human=await store('human',{...humanBody,source_version:'crew-duplicate',rows:[...humanBody.rows,{...alternate,team_ref:originalCrew.team_ref,commitments:[win]}]});
 assert.equal((await plan(preview)).lines[0].status,'AWAIT_RESOURCE');
 human=await store('human',{...humanBody,source_version:'crew-equipment-conflict',rows:[...humanBody.rows.map(x=>x.kind==='BASE_FERTILIZATION'?{...x,commitments:[win]}:x),{...alternate,equipment:originalCrew.equipment}]});
 assert.equal((await plan(preview)).lines[0].status,'AWAIT_RESOURCE');
 // Fractional worker capacity cannot manufacture a fractional seed or
 // positive work when the current independent slot fits fewer than required.
 human=await store('human',{...humanBody,source_version:'seed-capacity',rows:humanBody.rows.map(x=>x.kind==='SOWING'?{...x,throughput_quantity_per_hour:6000001}:x)});
 const sowCapacity=await plan({...preview,candidates:[sow]});
 assert.equal(sowCapacity.lines[0].resource_available_quantity,50000);
 assert.equal(sowCapacity.lines[0].status,'HOLD_SHORTFALL');
 human=await store('human',{...humanBody,source_version:'v4'});
 const multi={...preview,candidates:[base,sow]},overlap=await plan(multi);assert(overlap.lines.every(x=>x.status==='CONDITIONAL_SCHEDULE_REFERENCE'));await supplyScience(overlap);
 assert.equal((await qualify(overlap,multi)).length,0); // same human team, overlapping proposed slots
 // A manager declaration and wrong unit cannot become an independent read.
 material=await store('material',{...matBody,semantics:'MANAGER_DECLARATION'});assert.equal((await plan(preview)).resource_status,'RESOURCE_UNKNOWN');
 material=await store('material',{...matBody,rows:matBody.rows.map(x=>({...x,quantity_unit:'kg'}))});assert.equal((await plan(preview)).resource_status,'RESOURCE_UNKNOWN');
 material=await store('material',{...matBody,scope:{...scope,field_id:'foreign'}});assert.equal((await plan(preview)).resource_status,'RESOURCE_UNKNOWN');
 material=await store('material',matBody);pl=await plan(preview);await supplyScience(pl);scienceLive=false;assert.equal((await qualify(pl)).length,0);scienceLive=true;
 // Retain the original forecast slot, then require independent measured
 // seedbed/seed-quality proof and enough real remaining crew capacity.
 const start=now+2000,plannedWindow={start_ms:start,end_ms:start+30000};
 const pv={...preview,candidates:[sow],sowing_window_reference:{...preview.sowing_window_reference,candidate_windows:[{start:new Date(start).toISOString(),end:new Date(until).toISOString(),condition_fact_id:'test-sowing-window',status:'CONDITIONAL_REFERENCE_WINDOW'}]}};
 const prior=await plan(pv),slot=prior.lines[0].proposed_window;assert.deepEqual(slot,plannedWindow);
 const rb={...flags,scope,candidate_id:sow.candidate_id,kind:'SOWING',quantity:80000,quantity_unit:'SEEDS',measure:sow.measure,original_arrangement_window:slot,original_plan_semantic_sha256:prior.semantic_sha256,original_science_sha256:digest("original retained science result, not input"),original_candidate_result_sha256:sow.source_result_sha256,current_science_result_sha256:digest('current original science'),current_source_ref:'current-seedbed-sample',current_source_sha256:digest('observed seedbed'),seed_quality_source_ref:'current-seed-quality',seed_quality_source_sha256:digest('observed seed lot'),valid_until_ms:slot.end_ms,real_method_qualification:false,scientific_qualification:'NOT_ESTABLISHED'};
 const ref={...rb,reference_sha256:digest(rb)},release={...pv,status:'RETAINED_ARRANGEMENT_WITH_CURRENT_OBSERVED_REFERENCE_TEST_ONLY',persisted:true,original_science_result_sha256:rb.original_science_sha256,current_sowing_reference:ref};
 const releaseQ=()=>adapter.readCurrentQualifications(scope,prior,sow.candidate_id,release);
 assert.equal((await releaseQ()).length,0); // forecast is not released
 now=start+1000;
 const sb={...source('TEST_ONLY-independent-current-sowing-science'),semantics:'INDEPENDENT_TEST_ONLY_SCIENTIFIC_REFERENCE_PROOF',real_method_qualification:false,candidate_id:sow.candidate_id,plan_semantic_sha256:prior.semantic_sha256,source_science_sha256:prior.source_science_sha256,source_candidate_result_sha256:sow.source_result_sha256,source_evidence_sha256:ref.current_source_sha256,measure_sha256:digest(sow.measure)};
 science=await store('science',sb);assert.equal((await releaseQ()).length,0); // no independent ref binding
 science=await store('science',{...sb,current_sowing_reference_sha256:ref.reference_sha256});
 assert.equal((await adapter.readCurrentQualifications(scope,prior,sow.candidate_id,{...release,original_science_result_sha256:undefined})).length,0);
 assert.equal((await adapter.readCurrentQualifications(scope,prior,sow.candidate_id,{...release,original_science_result_sha256:prior.source_science_sha256})).length,0);
 const [released]=await releaseQ();assert(released);assert.equal(released.current_sowing_reference_sha256,ref.reference_sha256);assert.deepEqual(released.window,slot);assert.equal(released.valid_until_ms,slot.end_ms);
 const releaseOrigin={...origin,candidate_id:released.candidate_id,plan_revision:prior.revision,plan_semantic_sha256:prior.semantic_sha256,source_science_sha256:prior.source_science_sha256,resource_source_ref:prior.resource_source_ref,conditional_window:slot,manual_request:{...origin.manual_request,qualification_ref:released.qualification_ref,qualification_sha256:released.qualification_sha256,human_capability_ref:released.human_capability_ref,source_ref:released.source_ref,requested_quantity:released.quantity,quantity_unit:released.quantity_unit,valid_until_ms:released.valid_until_ms,release:{semantics:'CURRENT_OBSERVED_TEST_ONLY',released_at_ms:now,reference_sha256:ref.reference_sha256,current_source_ref:ref.current_source_ref,current_source_sha256:ref.current_source_sha256,current_science_result_sha256:ref.current_science_result_sha256,seed_quality_source_ref:ref.seed_quality_source_ref,seed_quality_source_sha256:ref.seed_quality_source_sha256}}};
 assert(adapter.manualWorkRequestCurrent(a,program,'new-work',releaseOrigin));
 assert(!adapter.manualWorkRequestCurrent(a,program,'new-work',{...releaseOrigin,manual_request:{...releaseOrigin.manual_request,release:undefined}}));
 assert(!adapter.manualWorkRequestCurrent(a,program,'new-work',{...releaseOrigin,manual_request:{...releaseOrigin.manual_request,release:{...releaseOrigin.manual_request.release,seed_quality_source_sha256:'0'.repeat(64)}}}));

 assert.equal((await adapter.readCurrentQualifications(scope,prior,sow.candidate_id,{...release,current_sowing_reference:{...ref,quantity:90000}})).length,0);
 scienceLive=false;assert.equal((await releaseQ()).length,0);scienceLive=true;
 // 80000 seeds at 12M/h requires 24000ms; 23999ms is not sufficient.
 now=slot.end_ms-23999;assert.equal((await releaseQ()).length,0);
 now=until;assert.equal((await qualify(pl)).length,0);assert.equal(review(),false);
 assert.equal(Number((await db.query('SELECT count(*) n FROM facts')).rows[0].n),3); // only fixture source records, adapter wrote no facts
 adapter.close();
 console.log('PASS_D39_MANUAL_RESOURCE_QUALIFICATION_TEST_ONLY',{same_native_plan:true,quantity_from_original_science:10,independent_stock:20,independent_human_and_ordinary_machine:true,wrong_scope_unit_commitment_capacity_withdrawal_held:true,unknown_science_held:true,actual_worker_assignment:false,actual_execution:false,actual_consumption:false,adapter_writes:0});
});
