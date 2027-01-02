import test from 'node:test';
import assert from 'node:assert/strict';import {digest} from '../../src/domain/field/soil_csv_p2_v1.ts';
import {expiredUnclaimedMandatoryCoupledV1 as expired,expiredPendingMandatoryCoupledObservationV1 as pendingExpired,sanitizedFullSeasonDiagnosticsV1 as sanitized,observedFullSeasonProgressSummaryV1 as summary,observedCoupledReprepareProgressV1 as coupledProgress,observedCoupledPreclaimProgressV1 as preclaimProgress,observedCheckpointReferenceSummaryV1 as checkpointReference,assertObservedFullAModeledOperatingV1 as assertOperating,observedCoupledReceiptHoldDiagnosticsV1 as receiptHolds,observedPendingSowingRunCountsV1 as pendingRunCounts,observedSowingVerifyRejectDiagnosticsV1 as verifyRejects,originalAdjacentIrrigationHourV1 as originalAdjacentHour} from './manager_registered_a_full_model_observer_v1.mjs';
test('immutable paired source window expiry only stops incompletely settled original scope, never updates the work authority',()=>{
 const source={schema:'geox.local-owner-manitoba-coupled-sowing-model-sources.v1',status:'ACTIVE',test_only:true,production_hold:true,physical_execution:false,action_authority:false,workspace_approval_ref:'owner',model_work_approval_ref:'joint',valid_until_ms:200,synchronized_model:{window:{start_ms:100,end_ms:180}},current_field:{window:{start_ms:90,end_ms:190}}};
 const owner={approval_ref:'owner',modeled_work:{generic_joint_side_band_p_approval_ref:'joint'}},c={WORK_CLAIM:1,WORK_RECEIPT:1,CHECKPOINT:10};
 assert(expired(source,owner,c,180));assert(!expired(source,owner,c,179));assert(!expired(source,owner,{...c,WORK_CLAIM:2},180));assert(!expired(source,owner,{...c,WORK_RECEIPT:0},180));assert(!expired({...source,action_authority:true},owner,c,180));assert(!expired({...source,workspace_approval_ref:'foreign'},owner,c,180));assert(!expired({...source,valid_until_ms:100},owner,c,180));
});

test('native plan timing substages are typed diagnostics; no arbitrary fields or cross-marker timing',()=>{
 const marker='LOCAL_AUTONOMOUS_NATIVE_PLAN_TIMING',x={engineering_ms:1,exhaustion_ms:1,resource_ms:19099,remaining_ms:47512,candidate_count:2,test_only:true,post_resource_grant_settled_ms:10,n_qualification_gate_ms:5,n_qualification_attempted:false,coupled_release_ms:47000,coupled_release_attempted:true,retained_checkpoint_ms:400,retained_checkpoint_attempted:true,final_projection_ms:30,work_observer_ms:67};
 const line=(m,v)=>m+' '+JSON.stringify(v),r=sanitized([line(marker,{...x,private:'secret'}),line(marker,{...x,retained_checkpoint_ms:-1,n_qualification_gate_ms:'wrong',n_qualification_attempted:'no'}),line('LOCAL_AUTONOMOUS_SCHEDULER_READ_TIMING',x)].join('\n'));
 assert.deepEqual(r.entries[0],{marker,...x});assert(!('retained_checkpoint_ms' in r.entries[1]));assert(!('n_qualification_gate_ms' in r.entries[1]));assert(!('n_qualification_attempted' in r.entries[1]));assert(!('coupled_release_ms' in r.entries[2]));assert(!('work_observer_ms' in r.entries[2]));
 });
test('coupled release diagnostic retains exact reason budget and window but never arbitrary source bytes',()=>{
 const result=sanitized('LOCAL_COUPLED_SOWING_RELEASE_HOLD '+JSON.stringify({reason:'COUPLED_CURRENT_COMMON_WINDOW_OR_SOURCE_NOT_CURRENT',category:'MANITOBA_CURRENT_NUTRIENT_PROOF_REQUIRED',checked_at_ms:100,minimum_execution_budget_ms:80,reference_window:{start_ms:20,end_ms:160},private:'not permitted'}));
 assert.equal(result.observed_entries,1);assert.deepEqual(result.entries[0],{marker:'LOCAL_COUPLED_SOWING_RELEASE_HOLD',reason:'COUPLED_CURRENT_COMMON_WINDOW_OR_SOURCE_NOT_CURRENT',category:'MANITOBA_CURRENT_NUTRIENT_PROOF_REQUIRED',checked_at_ms:100,minimum_execution_budget_ms:80,reference_window:{start_ms:20,end_ms:160}});
});

test('coupled reprepare logs only typed exact comparison or actual reason and effective prepared deadline',()=>{const r=sanitized('LOCAL_COUPLED_WORK_REPREPARE '+JSON.stringify({reason:'MODELED_SOWING_EXECUTION_BUDGET_NOT_CURRENT',category:'PREPARATION_HOLD',checkpoint_revision:94,checked_at_ms:100,elapsed_ms:45,remaining_ms:80,minimum_execution_budget_ms:100,private:'private'}));assert.deepEqual(r.entries,[{marker:'LOCAL_COUPLED_WORK_REPREPARE',reason:'MODELED_SOWING_EXECUTION_BUDGET_NOT_CURRENT',category:'PREPARATION_HOLD',checkpoint_revision:94,checked_at_ms:100,elapsed_ms:45,remaining_ms:80,minimum_execution_budget_ms:100}]);});

test('live independent progress is count-only, omits identities and does not invent authorization',()=>{
 const p={at_ms:100,checkpoint_revision:94,counts:{CHECKPOINT:94,WORK_CLAIM:2,WORK_RECEIPT:1,CLAIM:0,HARVEST_MODEL_CLAIM:-1,PRIVATE_KEY:123},source_event_ref:'private-source',reason:'PRIVATE_RAW_REASON',plan_lines:[{candidate_id:'SECRET'}],terminal_reason:null};
 assert.deepEqual(summary(p,null),{test_only:true,production_hold:true,physical_execution:false,observed_at_ms:100,checkpoint_revision:94,counts:{CHECKPOINT:94,WORK_CLAIM:2,WORK_RECEIPT:1,CLAIM:0,RECEIPT:0,HARVEST_MODEL_CLAIM:null,HARVEST_MODEL_EFFECT:0,HARVEST_OBSERVATION:0},durable_authorization_count:null,terminal_observed:false,checkpoint_reference:{reference_only:true,independent_qualification_or_work_outcome_proof:false,state:null,reason:null,plan_lines_observed:true,all_line_names_supported:false,independent_joint_p_qualification_observed:null,candidates:[]}});
 const end=summary({...p,terminal_reason:'MODEL_SEASON_COMPLETION_REFERENCE'},{durable_authorization_count:1,consent_fact_refs:['private']});
 assert.equal(end.durable_authorization_count,1);assert.equal(end.terminal_observed,true);assert(!JSON.stringify(end).includes('private'));
 assert.equal(summary({},null).counts.WORK_CLAIM,null);
});


test('new coupled typed diagnostics report current durable counts only, never prove claims or outcome',()=>{
 const seen=new Set(),base={reason:'MODELED_SOWING_EXECUTION_BUDGET_NOT_CURRENT',category:'PREPARATION_HOLD',checkpoint_revision:74,checked_at_ms:100,remaining_ms:668555,minimum_execution_budget_ms:677769,elapsed_ms:123,test_only:true,action_authority:false,private_scope:'private-scope',receipt_id:'private-id'};
 const progress={at_ms:101,counts:{CHECKPOINT:74,WORK_CLAIM:2,WORK_RECEIPT:1},source_event_ref:'private-source'};
 const log=x=>sanitized('LOCAL_COUPLED_WORK_REPREPARE '+JSON.stringify(x));
 const [observed]=coupledProgress(log(base),progress,seen);
 assert.deepEqual(observed,{test_only:true,production_hold:true,physical_execution:false,diagnostic_only:true,independent_claim_or_outcome_proof:false,reason:base.reason,category:base.category,checkpoint_revision:74,checked_at_ms:100,remaining_ms:668555,minimum_execution_budget_ms:677769,elapsed_ms:123,durable_counts_observed_at_ms:101,durable_counts:{CHECKPOINT:74,WORK_CLAIM:2,WORK_RECEIPT:1,CLAIM:0,RECEIPT:0,HARVEST_MODEL_CLAIM:0,HARVEST_MODEL_EFFECT:0,HARVEST_OBSERVATION:0}});
 assert(!JSON.stringify(observed).includes('private'));
 assert.deepEqual(coupledProgress(log(base),progress,seen),[]);
 assert.equal(coupledProgress(log({...base,reason:'EXACT_PREPARED_CURRENT',category:'CURRENT'}),progress,seen).length,1);
 assert.equal(coupledProgress(log({...base,reason:'EXACT_PREPARED_FIELD_CHANGED',category:'RESOURCE_SOURCE'}),progress,seen).length,1);
 for(const changed of [{reason:'PRIVATE_ID'},{category:'PRIVATE_ID'},{elapsed_ms:undefined},{remaining_ms:-1},{minimum_execution_budget_ms:0},{checkpoint_revision:'74'},{checked_at_ms:102},{action_authority:true},{test_only:false}]){
  assert.deepEqual(coupledProgress(log({...base,...changed}),progress,new Set()),[]);
 }
 assert.deepEqual(coupledProgress(log(base),{at_ms:101,counts:{CHECKPOINT:74,WORK_CLAIM:-1}},new Set()),[]);
 assert.deepEqual(coupledProgress(log(base),{at_ms:101},new Set()),[]);
 const prepare_timing={initial_guard_ms:2,resource_ms:19,seed_native_ms:7,sowing_provider_ms:42,retained_proof_ms:1,p_native_ms:8,final_pair_ms:5,final_budget_grant_ms:1,last_stage:'final_budget_grant_ms',private:'not-a-fact'};
 const timed=coupledProgress(log({...base,prepare_timing}),progress,new Set())[0];const {private:ignored,...safe}=prepare_timing;assert.deepEqual(timed.prepare_timing,safe);assert(!JSON.stringify(timed).includes('not-a-fact'));
 for(const bad of [{...prepare_timing,sowing_provider_ms:-1},{...prepare_timing,last_stage:'unknown'},{...prepare_timing,resource_ms:undefined},{...prepare_timing,final_projection_ms:1}])assert.equal(coupledProgress(log({...base,prepare_timing:bad}),progress,new Set())[0].prepare_timing,undefined);
});

test('opted-in full-A observer requires independent exact storage sales, original price/hash and no actual operating authority',()=>{
 const flags={test_only:true,physical_execution:false,action_authority:false},scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'pr',program_fact_id:'pf'},consent={scope,actor_id:'manager',approval_ref:'consent'},signed=x=>({...x,content_sha256:digest(x)}),day='2027-09-25',source_hash='a'.repeat(64),completion_hash='b'.repeat(64);
 const c={buyer_source_ref:'buyer-doc',price_minor_per_kg:125,currency:'USD',sale_start_day:day,sale_end_day:'2027-10-01',costs:[{kind:'COST',source_ref:'dryer-doc',line_ref:'1',item:'flat model service',occurred_on:day,amount_minor:2500,currency:'USD'}]},originalOperating={approval_ref:'independent-buyer',contract:c};
 const batches=[{batch_ref:'b1',dry_mass_kg:30,stored_at_ms:100,route_source_refs:['t1','d1','s1']},{batch_ref:'b2',dry_mass_kg:15,stored_at_ms:200,route_source_refs:['t2','d2','s2']}],completion={content_sha256:completion_hash,world_ref:'model-world',observed_at_ms:250,valid_until_ms:1000,batches},closureFact={record_json:{payload:completion}};
 const rows=batches.map(b=>({fact_id:b.route_source_refs[2],source:'test-only/independent-harvest-route-observation/v1',occurred_at:new Date(b.stored_at_ms).toISOString(),record_json:{type:'modeled_harvest_route_observation_v1',payload:signed({...flags,scope,consent_ref:consent.approval_ref,world_ref:completion.world_ref,source_original_sha256:source_hash,kind:'STORAGE_RECEIVED',batch_ref:b.batch_ref,mass_kg:b.dry_mass_kg,after_state:{stored_dry_kg:b.dry_mass_kg}})}}));
 const sales=batches.map((b,i)=>({kind:'SALE',source_ref:c.buyer_source_ref,line_ref:String(i+1),item:'model dry grain',occurred_on:day,quantity:b.dry_mass_kg,unit:'kg',amount_minor:b.dry_mass_kg*c.price_minor_per_kg,currency:c.currency})),voucher=signed({...flags,scope,actor_id:consent.actor_id,consent_ref:consent.approval_ref,world_ref:completion.world_ref,approval_ref:originalOperating.approval_ref,model_completion_sha256:completion_hash,buyer_source_document_sha256:'c'.repeat(64),source_original_sha256:source_hash,source_admission_sha256:'d'.repeat(64),observed_at_ms:300,valid_until_ms:1000,semantics:'INDEPENDENT_MODELED_OPERATING_VOUCHER_NOT_ACTUAL',records:{program_id:scope.program_id,program_fact_id:scope.program_fact_id,lines:[...c.costs,...sales]},sale_allocations:sales.map((s,i)=>({source_ref:s.source_ref,line_ref:s.line_ref,batch_ref:batches[i].batch_ref,quantity_kg:s.quantity}))});
 const voucherRow={fact_id:'voucher',source:'test-only/independent-season-operating-voucher/v1',occurred_at:new Date(voucher.observed_at_ms).toISOString(),record_json:{type:'modeled_season_operating_voucher_v1',payload:voucher}},op={...flags,scope,status:'MODEL_OPERATING_REFERENCE',semantics:'MODELED_RECORDED_LINES_ONLY_NOT_ACTUAL_NOT_NET_PROFIT',completion_sha256:completion_hash,voucher_fact_id:voucherRow.fact_id,voucher_sha256:voucher.content_sha256,modeled_stored_dry_kg:45,modeled_sold_dry_kg:45,modeled_remaining_unsold_kg:0,years:[{year:'2027',totals:[{currency:'USD',modeled_cost_minor:2500,modeled_sales_minor:5625,modeled_difference_minor:3125}]}],actual_cost:null,actual_revenue:null,current_season_close_authority:false};
 const args={originalOperating,closure:{modeled_operating_reference:op},closureFact,independentRows:[...rows,voucherRow],consent,stored:45};assert.equal(assertOperating(args).actual_business_complete,false);
 assert.throws(()=>assertOperating({...args,independentRows:[...args.independentRows,{...voucherRow,fact_id:'duplicate'}]}));
 assert.throws(()=>assertOperating({...args,independentRows:args.independentRows.filter(r=>r.fact_id!=='s1')}));
 assert.throws(()=>assertOperating({...args,originalOperating:{...originalOperating,contract:{...c,price_minor_per_kg:1}}}));
 assert.throws(()=>assertOperating({...args,closure:{modeled_operating_reference:{...op,current_season_close_authority:true}}}));
 const {content_sha256,...vb}=structuredClone(voucher);vb.records.lines.find(x=>x.kind==='SALE').quantity++;const replaced=signed(vb);
 assert.throws(()=>assertOperating({...args,closure:{modeled_operating_reference:{...op,voucher_sha256:replaced.content_sha256}},independentRows:[...rows,{...voucherRow,record_json:{...voucherRow.record_json,payload:replaced}}]}));
});

test('heartbeat reports only original checkpoint reference fields, including the coupled release marker, never P qualification or outcome',()=>{
 const progress={at_ms:200,checkpoint_revision:79,state:'REVIEW_REQUIRED',reason:'IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED',source_event_ref:'PRIVATE_SOURCE',counts:{CHECKPOINT:79,WORK_CLAIM:1,WORK_RECEIPT:1},plan_lines:[
  {candidate_id:'N_BASE_REFERENCE',status:'NO_WORK_NEEDED',reason:'ZERO_REFERENCE_QUANTITY_NO_WORK',modeled_spring_band_n_present:false,private_id:'PRIVATE_N'},
  {candidate_id:'P_BASE_REFERENCE',status:'AWAIT_SCIENCE_WINDOW',reason:'COUPLED_OPERATION_CAPABILITY_NOT_ESTABLISHED',modeled_spring_band_n_present:true,qualification:{private:'PRIVATE_P'}},
  {candidate_id:'SOWING_REFERENCE',status:'CONDITIONAL_SCHEDULE_REFERENCE',reason:'CURRENT_OBSERVED_COUPLED_SOWING_REFERENCE_NOT_EXECUTION',current_coupled_sowing_release_present:true,future_sowing_forecast_only_present:false,scope:{private:'PRIVATE_SCOPE'}}
 ]};
 const out=summary(progress,null).checkpoint_reference;
 assert.deepEqual(out,{reference_only:true,independent_qualification_or_work_outcome_proof:false,state:progress.state,reason:progress.reason,plan_lines_observed:true,all_line_names_supported:true,independent_joint_p_qualification_observed:null,candidates:[
  {candidate_id:'N_BASE_REFERENCE',status:'NO_WORK_NEEDED',reason:'ZERO_REFERENCE_QUANTITY_NO_WORK',modeled_spring_band_n_present:false,current_coupled_sowing_release_present:null,future_sowing_forecast_only_present:null},
  {candidate_id:'P_BASE_REFERENCE',status:'AWAIT_SCIENCE_WINDOW',reason:'COUPLED_OPERATION_CAPABILITY_NOT_ESTABLISHED',modeled_spring_band_n_present:null,current_coupled_sowing_release_present:null,future_sowing_forecast_only_present:null},
  {candidate_id:'SOWING_REFERENCE',status:'CONDITIONAL_SCHEDULE_REFERENCE',reason:'CURRENT_OBSERVED_COUPLED_SOWING_REFERENCE_NOT_EXECUTION',modeled_spring_band_n_present:null,current_coupled_sowing_release_present:true,future_sowing_forecast_only_present:false}
 ]});
 assert(!JSON.stringify(out).includes('PRIVATE'));
 const bad=checkpointReference({...progress,state:'PRIVATE_STATE',reason:'PRIVATE_REASON',plan_lines:[
  {candidate_id:'PRIVATE_CANDIDATE',status:'NO_WORK_NEEDED',reason:'PRIVATE_REASON'},
  {candidate_id:'SOWING_REFERENCE',status:'PRIVATE_STATUS',reason:'PRIVATE_REASON',current_coupled_sowing_release_present:{private:'PRIVATE'},future_sowing_forecast_only_present:'false'}
 ]});
 assert.equal(bad.state,null);assert.equal(bad.reason,null);assert.equal(bad.all_line_names_supported,false);
 assert.deepEqual(bad.candidates,[{candidate_id:'SOWING_REFERENCE',status:null,reason:null,modeled_spring_band_n_present:null,current_coupled_sowing_release_present:null,future_sowing_forecast_only_present:null}]);
 assert(!JSON.stringify(bad).includes('PRIVATE'));assert.equal(checkpointReference({...progress,plan_lines:[progress.plan_lines[0],progress.plan_lines[0]]}).candidates.length,0);
 assert.equal(checkpointReference({...progress,checkpoint_revision:null}),null);assert.equal(checkpointReference({...progress,plan_lines:null}).plan_lines_observed,false);
});

test('preclaim diagnostic preserves nullable measurements and unknown native state, never inferred outcome or secret fields',()=>{
 const raw={phase:'NATIVE_CLAIM',reason:'NATIVE_CLAIM_UNKNOWN',checkpoint_revision:79,checked_at_ms:100,elapsed_ms:null,remaining_ms:null,minimum_execution_budget_ms:null,claim_state:'UNKNOWN',test_only:true,action_authority:false,secret:'PRIVATE_VALUE'};
 const line=o=>'LOCAL_COUPLED_WORK_PRECLAIM '+JSON.stringify(o);
 const dx=sanitized([line(raw),line({...raw,claim_state:'NO_NEW_CLAIM'}),line({...raw,reason:'PRIVATE_UPPERCASE'}),line({...raw,test_only:false})].join('\n'));
 assert.equal(dx.entries.length,1);assert.equal(dx.entries[0].claim_state,'UNKNOWN');assert.equal(dx.entries[0].elapsed_ms,null);assert(!JSON.stringify(dx).includes('PRIVATE'));
 const p={at_ms:101,checkpoint_revision:79,counts:{CHECKPOINT:79,WORK_CLAIM:1,WORK_RECEIPT:1}},seen=new Set();
 const live=preclaimProgress(dx,p,seen);assert.equal(live.length,1);assert.equal(live[0].claim_state,'UNKNOWN');assert.equal(live[0].independent_claim_or_outcome_proof,false);assert.equal(live[0].durable_counts.WORK_CLAIM,1);assert.deepEqual(preclaimProgress(dx,p,seen),[]);assert.deepEqual(preclaimProgress(dx,{...p,at_ms:99},new Set()),[]);
});

test('original coupled receipt stderr preserves only typed failures and actual elapsed timings',()=>{
 const hold='LOCAL_MODELED_WORK_RECEIPT_HOLD SOWING_REFERENCE PREPARED_INPUT_OR_CONSENT_CHANGED {\n  emit_elapsed_ms: 1882,\n  verify_elapsed_ms: 79,\n  remaining_ms: 0,\n  claim_pending: true\n}';
 const journal='LOCAL_MODELED_WORK_RECEIPT_JOURNAL_HOLD SOWING_REFERENCE PRODUCT_GENERIC_SOWING_WINDOW_EXPIRED { finish_elapsed_ms: 40, remaining_ms: 2, claim_pending: true }';
 const result=receiptHolds([hold,journal].join('\n'));
 assert.equal(result.length,2);assert.deepEqual(result[0],{marker:'LOCAL_MODELED_WORK_RECEIPT_HOLD',candidate_id:'SOWING_REFERENCE',reason:'PREPARED_INPUT_OR_CONSENT_CHANGED',emit_elapsed_ms:1882,verify_elapsed_ms:79,remaining_ms:0,claim_pending:true,diagnostic_only:true,independent_claim_or_outcome_proof:false});
 assert.equal(result[1].finish_elapsed_ms,40);
 for(const invalid of [hold.replace('SOWING_REFERENCE','PRIVATE_CANDIDATE'),hold.replace('PREPARED_INPUT_OR_CONSENT_CHANGED','PRIVATE_SECRET'),hold.replace('1882','-2'),hold.replace('claim_pending: true','claim_pending: false'),hold.replace('remaining_ms: 0','private: 123, remaining_ms: 0')])assert.deepEqual(receiptHolds(invalid),[]);
});
test('pending source presence observation uses exact plan and counts only; read faults or malformed rows remain unknown',async()=>{
 const program={fact_id:'plan',payload:{tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'pr'}},progress={counts:{WORK_CLAIM:2,WORK_RECEIPT:1}};
 let calls=0;const db={query:async(sql,args)=>{calls++;assert(sql.includes("COALESCE(record_json#>>'{payload,scope,program_fact_id}',record_json#>>'{payload,program_fact_id}')=$9"));assert.deepEqual(args.slice(2),['t','p','g','f','s','pr','plan']);return {rows:[{type:'modeled_sowing_run_started_v1',n:1}]}}};
 const v=await pendingRunCounts(db,program,progress);assert.equal(v.start_fence_count,1);assert.equal(v.run_proof_count,0);assert.equal(v.independent_work_outcome_proof,false);assert.equal(v.source_presence_only,true);assert(!JSON.stringify(v).includes('plan'));
 assert.equal(await pendingRunCounts(db,program,{counts:{WORK_CLAIM:2,WORK_RECEIPT:2}}),null);assert.equal(calls,1);
 assert.equal(await pendingRunCounts({query:async()=>{throw Error('UNAVAILABLE')}},program,progress),null);
 for(const rows of [[{type:'private',n:1}],[{type:'modeled_sowing_run_started_v1',n:-1}],[{type:'modeled_sowing_run_started_v1',n:1},{type:'modeled_sowing_run_started_v1',n:1}]])assert.equal(await pendingRunCounts({query:async()=>({rows})},program,progress),null);
 const no=await pendingRunCounts({query:async()=>({rows:[]})},program,progress);assert.equal(no.start_fence_count,0);assert.equal(no.run_proof_count,0);
});


test('expired exact pending coupled work ends only the disposable acceptance observation; never interprets or resends unknown work',()=>{
 const source={schema:'geox.local-owner-manitoba-coupled-sowing-model-sources.v1',status:'ACTIVE',test_only:true,production_hold:true,physical_execution:false,action_authority:false,workspace_approval_ref:'owner',model_work_approval_ref:'joint',valid_until_ms:300000,synchronized_model:{window:{start_ms:100000,end_ms:270000}},current_field:{window:{start_ms:90000,end_ms:280000}}};
 const owner={approval_ref:'owner',modeled_work:{generic_joint_side_band_p_approval_ref:'joint'}},scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'pr',program_fact_id:'pf'},program={fact_id:'pf',payload:scope},counts={WORK_CLAIM:2,WORK_RECEIPT:1,CHECKPOINT:102};
 const sign=(candidate_id,extra={})=>{const body={candidate_id,scope,program_fact_id:'pf',approval_ref:'a',prepared_at_ms:110000,valid_until_ms:170000,test_only:true,production_hold:true,physical_execution:false,action_authority:false,...extra};return {...body,receipt_id:'receipt-'+candidate_id,input_sha256:digest(body)}};
 const n=sign('N_BASE_REFERENCE'),s=sign('SOWING_REFERENCE',{model_sowing_proof:{},joint_side_band_p:{qualification:{model_joint_side_band_p_approval_ref:'joint'}}});
 const row=(kind,w,time)=>{const event=kind==='WORK_CLAIM'?{kind,prepared:w}:{kind,receipt:{prepared:w,receipt_id:w.receipt_id,input_sha256:w.input_sha256}};const body={scope,approval_ref:'a',event,test_only:true,physical_execution:false,action_authority:false};return {source:'fop/autonomous/product-model/test-only/v1',occurred_at:new Date(time).toISOString(),fact_id:'fop_product_model_'+digest([Object.values(scope),'a',kind,w.receipt_id]),record_json:{type:'fop_autonomous_product_model_test_only_v1',payload:{...scope,approval_ref:'a',kind,body,body_sha256:digest(body)}}}};
 const rows=[row('WORK_CLAIM',n,120000),row('WORK_RECEIPT',n,130000),row('WORK_CLAIM',s,140000)];
 assert.equal(pendingExpired(source,owner,program,counts,rows,169999),null);
 const first=pendingExpired(source,owner,program,counts,rows,170000);
 assert(first);assert.equal(first.test_incomplete,false);assert.equal(first.independent_pending_work_outcome_unknown,true);assert.equal(first.prepared_valid_until_ms,170000);
 assert.equal(pendingExpired(source,owner,program,counts,rows,229999,first).test_incomplete,false);
 const second=pendingExpired(source,owner,program,counts,rows,230000,first);assert(second.test_incomplete);assert(second.independent_pending_work_outcome_unknown);assert(second.observed_at_ms<second.window_end_ms);
 assert.equal(pendingExpired(source,owner,program,{...counts,WORK_RECEIPT:2},[...rows,row('WORK_RECEIPT',s,175000)],240000,first),null);
 assert.equal(pendingExpired(source,owner,{...program,fact_id:'foreign'},counts,rows,240000,first),null);
 assert.equal(pendingExpired(source,{...owner,approval_ref:'wrong'},program,counts,rows,240000,first),null);
 assert.equal(pendingExpired(source,owner,program,counts,[...rows,rows[2]],240000,first),null);
 assert.equal(pendingExpired(source,owner,program,counts,null,240000,first),null);
 const tamper=structuredClone(rows);tamper[2].record_json.payload.body.event.prepared.valid_until_ms=100000;assert.equal(pendingExpired(source,owner,program,counts,tamper,240000,first),null);
 for(const bounds of [{prepared_at_ms:99999},{prepared_at_ms:141000},{valid_until_ms:270001}]){const w=sign('SOWING_REFERENCE',{model_sowing_proof:{},joint_side_band_p:{qualification:{model_joint_side_band_p_approval_ref:'joint'}},...bounds});assert.equal(pendingExpired(source,owner,program,counts,[...rows.slice(0,2),row('WORK_CLAIM',w,140000)],300000,first),null);}
 const changed=[...rows.slice(0,2),row('WORK_CLAIM',sign('SOWING_REFERENCE',{model_sowing_proof:{},joint_side_band_p:{qualification:{model_joint_side_band_p_approval_ref:'joint'}},other:'different'}),140000)];
 assert.equal(pendingExpired(source,owner,program,counts,changed,240000,first).test_incomplete,false);
});


test('sowing verify rejection exports only bounded typed diagnostics, never scope or retry proof',()=>{
 const base={stage:'RUN_PROVIDER',run_read_elapsed_ms:42,remaining_ms:0,claim_pending:true,test_only:true,private:'secret'};
 const line=q=>'LOCAL_MODELED_SOWING_VERIFY_REJECTED '+JSON.stringify(q);
 assert.deepEqual(verifyRejects(line(base)),[{stage:'RUN_PROVIDER',run_read_elapsed_ms:42,remaining_ms:0,claim_pending:true,test_only:true,diagnostic_only:true,independent_claim_or_outcome_proof:false}]);
 for(const changes of [{stage:'UNKNOWN_PRIVATE'},{test_only:false},{claim_pending:false},{remaining_ms:-1},{run_read_elapsed_ms:NaN}])assert.deepEqual(verifyRejects(line({...base,...changes})),[]);
 assert.deepEqual(verifyRejects('LOCAL_MODELED_SOWING_VERIFY_REJECTED malformed'),[]);
});


test('adjacent target uses original exact independently approved schedule, not work times or marker',()=>{
 const start=Date.parse('2026-12-30T01:57:00.000Z'),h=Math.ceil((start+105*60000)/3600000)*3600000,until=start+4*3600000,flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false},owner={approval_ref:'owner',expires_at:new Date(until).toISOString(),modeled_work:{generic_model_approval_ref:'water',generic_sowing_approval_ref:'sow'}},scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f'},program={fact_id:'plan',payload:{...scope,revision:{edited_by:'actor'}}};
 const model={publication_schedule:{semantics:'INDEPENDENT_PREDECLARED_MODELED_DAY_PUBLICATION_NOT_WORK_TRIGGERED',resume_at_ms:h+600000}},refs={rootzone:'root'},zone_id='zone',seal=x=>({...x,content_sha256:digest(x)}),t={...flags,schema:'geox.independent-full-A-model-setup.v1',owner_ref:'owner',owner_policy_sha256:digest(owner.modeled_work),valid_until_ms:until,actual_start:start,independent_setup_approved_at_ms:start,environment_model:model,environment_source_refs:refs,zone_id},e={...flags,schema:'geox.independent-A-settled-environment-fixture-owner.v1',status:'ACTIVE',mode:'TEST_ONLY',owner_ref:'owner',valid_until_ms:until,approved_at_ms:start,actor_id:'actor',scope,policy_refs:owner.modeled_work,model,source_refs:refs,zone_id};
 const args={template:seal(t),environment:seal(e),owner,program};assert.equal(originalAdjacentHour(args),h);
 assert.equal(originalAdjacentHour({...args,template:{...args.template,actual_start:start+3600000}}),null);assert.equal(originalAdjacentHour({...args,environment:seal({...e,scope:{...scope,field_id:'foreign'}})}),null);assert.equal(originalAdjacentHour({...args,environment:seal({...e,owner_ref:'foreign'})}),null);
 const shifted={...model,publication_schedule:{...model.publication_schedule,resume_at_ms:h+3600000+600000}};assert.equal(originalAdjacentHour({...args,template:seal({...t,environment_model:shifted}),environment:seal({...e,model:shifted})}),null);
});

test('source and notification timing are typed observations only and strip all identities',()=>{
 const source={index:1,actual_observed_at_ms:1000,actual_retained_at:new Date(1001).toISOString(),program_fact_id:'PRIVATE',source_event_ref:'PRIVATE',test_only:true,action_authority:false};
 const notification={checked_at_ms:1002,elapsed_ms:500,seed_ms:100,band_ms:200,p_ms:200,source_event_present:true,current:true,source_changed:true,eligible_notification:false,seed_resource_present:true,band_resource_present:false,p_resource_present:false,test_only:true,action_authority:false,diagnostic_only:true,independent_claim_or_outcome_proof:false,private:'PRIVATE'};
 const l=(marker,x)=>marker+' '+JSON.stringify(x);
 const r=sanitized([l('REGIONAL_COUPLED_CURRENT_SOURCE_RETAINED',source),l('LOCAL_SOWING_NOTIFICATION_TIMING',notification),l('REGIONAL_COUPLED_CURRENT_SOURCE_RETAINED',{...source,index:2}),l('LOCAL_SOWING_NOTIFICATION_TIMING',{...notification,action_authority:true})].join('\n'));
 assert.equal(r.observed_entries,0);assert(!JSON.stringify(r).includes('PRIVATE'));assert.equal(r.retained_source_timing.observed_entries,1);assert.equal(r.retained_source_timing.entries[0].actual_retained_at_ms,1001);assert.equal(r.notification_timing.observed_entries,1);assert.equal(r.notification_timing.entries[0].source_changed,true);assert.equal(r.notification_timing.entries[0].independent_claim_or_outcome_proof,false);
 const many=sanitized([...Array(700).fill(l('LOCAL_SOWING_NOTIFICATION_TIMING',notification)),l('LOCAL_AUTONOMOUS_NATIVE_PLAN_TIMING',{test_only:true,remaining_ms:7,n_qualification_gate_ms:0}),l('REGIONAL_COUPLED_CURRENT_SOURCE_RETAINED',source)].join('\n'));assert.equal(many.observed_entries,1);assert.equal(many.entries[0].n_qualification_gate_ms,0);assert.equal(many.notification_timing.observed_entries,700);assert.equal(many.notification_timing.entries.length,300);assert.equal(many.retained_source_timing.entries.length,1);
});

test('qualification timings preserve typed bounded gates only, separate from current native plan diagnostics',()=>{
 const marker='LOCAL_AUTONOMOUS_ENGINEERING_QUALIFICATION_TIMING',line=x=>marker+' '+JSON.stringify(x);
 const v={elapsed_ms:110332,pre_consent_ms:19,pre_origin_ms:86000,provider_ms:24000,post_consent_ms:20,post_origin_ms:null,provider_row_count:0,test_only:true,diagnostic_only:true,action_authority:false,independent_work_outcome_proof:false};
 const early={...v,elapsed_ms:1001,pre_consent_ms:1001,pre_origin_ms:null,provider_ms:null,post_consent_ms:null,provider_row_count:null};
 const invalid=[{...v,elapsed_ms:86400001},{...v,pre_origin_ms:'PRIVATE_SECRET'},{...v,post_origin_ms:undefined},{...v,pre_consent_ms:-1},{...v,provider_ms:0.5},{...v,provider_row_count:33},{...v,action_authority:true},{...v,diagnostic_only:false},{...v,independent_work_outcome_proof:true},{...v,test_only:false}];
 const r=sanitized([line({...v,identity:'PRIVATE_ID',reason:'PRIVATE_UPPERCASE',candidates:[{candidate_id:'PRIVATE_CANDIDATE'}]}),line(early),...invalid.map(line),'LOCAL_AUTONOMOUS_NATIVE_PLAN_TIMING '+JSON.stringify({engineering_ms:110332,candidate_count:0,test_only:true})].join('\n'));
 assert.equal(r.observed_entries,1);assert.equal(r.engineering_qualification_timing.observed_entries,2);
 assert.deepEqual(r.engineering_qualification_timing.entries,[{marker,...v},{marker,...early}]);assert(!JSON.stringify(r).includes('PRIVATE'));
 const extra=sanitized([line({...v,immaturity_ms:123,scope:'PRIVATE'}),line({...v,immaturity_ms:'PRIVATE'}),line({...v,immaturity_ms:-1})].join('\n'));
 assert.deepEqual(extra.engineering_qualification_timing.entries,[{marker,...v,immaturity_ms:123}]);
 const bound=sanitized([...Array(700).fill(line(v)), 'LOCAL_AUTONOMOUS_NATIVE_PLAN_TIMING '+JSON.stringify({engineering_ms:110332,candidate_count:0,test_only:true})].join('\n'));
 assert.equal(bound.observed_entries,1);assert.equal(bound.engineering_qualification_timing.observed_entries,700);assert.equal(bound.engineering_qualification_timing.entries.length,300);
});

test('science wake marker is strictly boolean and carries no observation or version',()=>{
 const mark=value=>'LOCAL_AUTONOMOUS_CURRENT_WORK_REFERENCES '+JSON.stringify({
  checkpoint_revision:218,science_ready_wake:value,source_event_ref:'private',version:'private',
  test_only:true,action_authority:false,physical_execution:false});
 const out=sanitized([mark(true),mark(false),mark('private')].join('\n'));
 assert.deepEqual(out.entries.map(x=>x.science_ready_wake),[true,false,undefined]);
 assert(!JSON.stringify(out).includes('private'));
});

test('first authority denial diagnostics preserve only exact enum and remaining finite consent time',()=>{
 const marker='LOCAL_AUTONOMOUS_HOST_CURRENT_DENIED',v={phase:'READ_ONLY_CURRENT',reason:'PRODUCT_HOST_EPOCH_NOT_CURRENT',checked_at_ms:5000,remaining_ms:123000,test_only:true,action_authority:false,physical_execution:false};
 const line=x=>marker+' '+JSON.stringify(x);const r=sanitized([line({...v,secret:'not included'}),line({...v,reason:'UNRECOGNIZED_PRIVATE'}),line({...v,action_authority:true}),line({...v,remaining_ms:-1})].join('\n'));
 assert.deepEqual(r.entries,[{marker,...v,diagnostic_only:true,independent_claim_or_outcome_proof:false}]);
});

test('host renewal denial records only the bounded branch, not scope, owner, or error text',()=>{
 const codes=['HOST_OWNER_NOT_CURRENT_BEFORE_READ','HOST_OWNER_NOT_CURRENT_AFTER_READ','HOST_EPOCH_MISSING','HOST_EPOCH_REPLACED','HOST_CLOCK_INVALID','HOST_CLOCK_BEFORE_RENEWAL','HOST_LEASE_ELAPSED','HOST_LOCAL_STATE_CHANGED_AFTER_RENEWAL'];
 const log=[...codes,'PRIVATE_ERROR'].map(reason=>'LOCAL_AUTONOMOUS_HOST_CURRENT_DENIED '+JSON.stringify({phase:'HOST_RENEWAL',reason,checked_at_ms:40000,remaining_ms:123000,host:'PRIVATE_ID',test_only:true,physical_execution:false,action_authority:false})).join('\n');
 const result=sanitized(log);
 assert.deepEqual(result.entries.map(x=>x.reason),codes);
 assert(!JSON.stringify(result).includes('PRIVATE'));
});
