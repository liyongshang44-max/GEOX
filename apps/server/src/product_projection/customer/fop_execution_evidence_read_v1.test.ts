import test from 'node:test';
import assert from 'node:assert/strict';
import {projectFopExecutionEvidenceReadV1} from './fop_execution_evidence_read_v1.js';
import type {FopReadSourcesV0,FopFactV0} from './irrigation_outcome_case_v1.js';
const s={tenant_id:'tenant-a',project_id:'project-a',group_id:'group-a',field_id:'field-a'},ref={kind:'CASE' as const,id:'case-a',version:2,content_hash:'sha256:'+'a'.repeat(64)},at='2026-12-04T12:00:00Z';
const fact=(fact_id:string,type:string,payload:Record<string,unknown>):FopFactV0=>({fact_id,type,payload:{...s,...payload}});
function input():FopReadSourcesV0{return {scope:s,case_record:{scope:s,ref,current:true,decision:'APPROVE'},link_candidates:[{scope:s,case_ref:ref,server_verified:true,source_authority_ref:'native-plan:plan-fact',approval_request_fact_id:'req',approval_decision_fact_id:'decision',operation_plan_fact_id:'plan-fact',operation_plan_id:'plan',task_fact_id:'task-fact'}],facts:[fact('req','approval_request_v1',{request_id:'r'}),fact('decision','approval_decision_v1',{request_id:'r',decision:'APPROVE'}),fact('plan-fact','operation_plan_v1',{operation_plan_id:'plan',approval_request_id:'r',approval_decision_fact_id:'decision',business_case_source:{case_ref:ref}}),fact('task-fact','ao_act_task_v0',{operation_plan_id:'plan',act_task_id:'task'})],observations:[],costs:[]};}
const queue={...s,queue_id:'queue',act_task_id:'task',command_id:'task',task_fact_id:'task-fact',outbox_fact_id:'outbox',publish_fact_id:'publish',ack_fact_id:'ack',receipt_fact_id:null,state:'ACKED',dispatch_started:true,lease_until_ts:Date.parse(at)-1000};
const facts=[fact('outbox','ao_act_dispatch_outbox_v1',{act_task_id:'task',task_fact_id:'task-fact',command_id:'task',dispatch_fact_id:'intent'}),fact('intent','ao_act_task_dispatched_v1',{act_task_id:'task'}),fact('publish','ao_act_downlink_published_v1',{act_task_id:'task',outbox_fact_id:'outbox'}),fact('ack','ao_act_device_ack_received_v1',{act_task_id:'task'})];
const lookup=async(id:string)=>facts.find(f=>f.fact_id===id)??null;
test('distinct immutable intent/publish/ACK; expired lease without receipt is UNKNOWN',async()=>{const r=await projectFopExecutionEvidenceReadV1(input(),queue,lookup,at);assert.equal(r.dispatch_intent_ref,'intent');assert.equal(r.outbox_ref,'outbox');assert.equal(r.publish_ref,'publish');assert.equal(r.ack_ref,'ack');assert.equal(r.execution_state,'UNKNOWN');assert.equal(r.lease_expired,true);assert.equal(r.acceptance_ref,null);assert.equal(r.action_authority,false);});
test('no queue does not imply non-execution',async()=>{const r=await projectFopExecutionEvidenceReadV1(input(),null,lookup,at);assert.equal(r.execution_state,'UNKNOWN');});
test('reject wrong task, scope, outbox and unverified queue receipt',async()=>{for(const q of [{...queue,act_task_id:'other'},{...queue,tenant_id:'other'},{...queue,outbox_fact_id:'other'},{...queue,receipt_fact_id:'other'}])await assert.rejects(projectFopExecutionEvidenceReadV1(input(),q,lookup,at));await assert.rejects(projectFopExecutionEvidenceReadV1(input(),queue,async id=>id==='publish'?fact(id,'ao_act_downlink_published_v1',{act_task_id:'task',outbox_fact_id:'other'}):lookup(id),at));});
test('reject stale case provenance and private TEST_ONLY source',async()=>{const a=input();a.facts[2].payload.business_case_source={case_ref:{...ref,version:1}};await assert.rejects(projectFopExecutionEvidenceReadV1(a,queue,lookup,at));const b=input();b.facts[2].payload.source='FOP_P16_BUSINESS_DECISION_TEST_ONLY';await assert.rejects(projectFopExecutionEvidenceReadV1(b,queue,lookup,at));});
test('only existing verified receipt and acceptance may be displayed',async()=>{const a=input();Object.assign(a.link_candidates[0],{receipt_fact_id:'receipt',as_executed_fact_id:'as',acceptance_fact_id:'acceptance'});a.facts.push(fact('receipt','ao_act_receipt_v0',{act_task_id:'task',source_lane:'FORMAL_OPERATION'}),fact('as','as_executed_record_v1',{task_id:'task',receipt_id:'receipt',as_executed_id:'as-id'}),fact('acceptance','acceptance_result_v1',{task_id:'task',operation_plan_id:'plan',receipt_id:'receipt',as_executed_id:'as-id',verdict:'PASS',source_lane:'FORMAL_OPERATION'}));const r=await projectFopExecutionEvidenceReadV1(a,{...queue,receipt_fact_id:'receipt',state:'SUCCEEDED'},lookup,at);assert.equal(r.receipt_ref,'receipt');assert.equal(r.acceptance_ref,'acceptance');assert.equal(r.execution_state,'RECEIPT_RECORDED');});

test('an intact receipt with a failed meter does not establish exact withdrawal, flow, cost, or physical acceptance',async()=>{
 const a=input();
 a.link_candidates[0].receipt_fact_id='partial-meter-receipt';
 // Synthetic analog: applied depth, a withdrawal lower bound, and unknown flow have different semantics.
 a.facts.push(fact('partial-meter-receipt','ao_act_receipt_v0',{
  act_task_id:'task',source_lane:'FORMAL_OPERATION',
  measurements:{applied_depth:{value:17,unit:'mm'},withdrawal:{value:125,unit:'m3',qualifier:'LOWER_BOUND'},average_flow:null,meter_status:'INCOMPLETE'}
 }));
 const r=await projectFopExecutionEvidenceReadV1(a,{...queue,receipt_fact_id:'partial-meter-receipt',state:'SUCCEEDED'},lookup,at);
 assert.equal(r.execution_state,'RECEIPT_RECORDED');
 assert.equal(r.receipt_ref,'partial-meter-receipt');
 assert.equal(r.acceptance_ref,null);
 assert.equal(r.acceptance_verdict,'UNKNOWN');
 assert.equal(r.reconciliation_status,'NOT_ESTABLISHED');
 assert.deepEqual(Object.keys(r).sort(),[
  'acceptance_ref','acceptance_verdict','ack_ref','action_authority','as_executed_ref','case_ref',
  'dispatch_intent_ref','dispatch_started','execution_state','lease_expired','lease_until_utc',
  'outbox_ref','plan_fact_ref','plan_ref','publish_ref','queue_state','receipt_ref','reconciliation_status','task_ref'
 ].sort(),'the manager readback is a receipt chain, not a quantity, cost, or outcome projection');
});
