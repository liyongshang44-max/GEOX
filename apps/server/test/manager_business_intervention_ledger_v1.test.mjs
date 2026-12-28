import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {createManagerBusinessInterventionLedgerV1} from './manager_business_intervention_ledger_v1.mjs';
const path='/api/v1/manager/fields/test-field/programs/test-program/autonomous-trial';
test('actual request/response observation counts positive background interventions and excludes deliberate probes; full necessary count stays unknown',async t=>{
 const app=Fastify();t.after(()=>app.close());
 const l=createManagerBusinessInterventionLedgerV1({scenario:'TEST_ONLY_MEASUREMENT_PROBE'});
 l.installServerObserver(app,{isManagerRequest:r=>r.headers.authorization==='test-manager'});
 app.post(path,async(req,reply)=>req.body?.invalid?reply.code(400).send({ok:false}):{ok:true});
 app.get(path,()=>({ok:true}));
 const request=(method,payload,authorization='test-manager')=>app.inject({method,url:path,headers:{authorization},...(payload?{payload}:{})});
 l.recordEnvironmentPrerequisite('TEST_OWNER_POLICY');
 await request('POST',{action:'START'});l.recordManagerInputAction('START_AUTHORIZATION');
 l.beginBackground({browser_closed:false,session_logged_out:false});
 await request('GET');
 await l.withTrigger('TEST_SECURITY_PROBE',()=>request('POST',{action:'START',invalid:true}));
 await request('POST',{action:'STOP'});l.recordManagerInputAction('STOP_AUTHORIZATION');
 l.recordTechnicalAction('ADVANCE_TEST_CLOCK');
 l.endBackground();
 const s=l.summarize({durable_authorization_count:1});
 assert.equal(s.summary.manager_actions_during_background,1);
 assert.equal(s.summary.observed_test_manager_business_inputs_during_background,1);
 assert.equal(s.summary.user_start_authorizations,1);
 assert.equal(s.summary.user_stop_authorizations,1);
 assert.equal(s.summary.deliberate_security_probe_attempts,1);
 assert.equal(s.summary.technical_test_actions,1);
 assert.equal(s.summary.authorization_count_reconciled,true);
 assert.equal(s.summary.full_business_required_human_interventions,null);
 assert.equal(s.summary.actual_business_complete,false);
 assert.equal(s.events.some(x=>JSON.stringify(x).includes('test-manager')),false);
 assert.equal(s.summary.background_measurement_status,'OBSERVED_SERVER_WINDOW_COMPLETE');
});
test('incomplete observer and unattributed requests do not fabricate zero; browser observer does not claim server coverage',async t=>{
 const unobserved=createManagerBusinessInterventionLedgerV1({scenario:'TEST_ONLY_NO_OBSERVER'});
 unobserved.beginBackground({browser_closed:true,session_logged_out:true});unobserved.endBackground();
 assert.equal(unobserved.summarize().summary.manager_actions_during_background,null);
 const app=Fastify();t.after(()=>app.close());const l=createManagerBusinessInterventionLedgerV1({scenario:'TEST_ONLY_UNKNOWN_ACTOR'});
 l.installServerObserver(app,{isManagerRequest:()=>false});app.post(path,(_q,r)=>r.code(403).send({ok:false}));
 l.beginBackground({browser_closed:true,session_logged_out:true});await app.inject({method:'POST',url:path,payload:{action:'START'}});l.endBackground();
 assert.equal(l.summarize().summary.manager_actions_during_background,null);
 assert.equal(l.summarize().summary.unattributed_mutation_attempts,1);
 const callbacks={};const b=createManagerBusinessInterventionLedgerV1({scenario:'TEST_ONLY_BROWSER_SCOPE'});
 b.attachBrowserContext({on:(event,fn)=>callbacks[event]=fn},{origin:'http://127.0.0.1:8000'});
 b.beginBackground({browser_closed:true,session_logged_out:true});b.endBackground();
 assert.equal(b.summarize().summary.manager_actions_during_background,null);
 assert.equal(b.summarize().summary.observed_browser_business_requests_during_background,0);
});

test('a collection request is one observed business authorization regardless of devices; failures and exact proposal repetition remain counted',async t=>{
 const app=Fastify();t.after(()=>app.close());const l=createManagerBusinessInterventionLedgerV1({scenario:'TEST_ONLY_DEVICE_COLLECTION_MEASUREMENT'});
 l.installServerObserver(app,{isManagerRequest:()=>true});
 const endpoint='/api/v1/manager/fields/field-private/resources/device-connections/batch';
 let count=0;app.post(endpoint,(_req,reply)=>++count===2?reply.code(503).send({ok:false}):{ok:true});
 const a='1'.repeat(64),b='2'.repeat(64);
 for(const [n,proposal_sha256] of [[6,a],[15,b],[15,b]]){
  l.recordManagerInputAction('DEVICE_CONNECTION_COLLECTION_CONFIRMATION',{detail:{device_count:n}});
  await app.inject({method:'POST',url:endpoint,payload:{proposal_sha256,device_ids:Array.from({length:n},(_,i)=>'private-device-'+i)}});
 }
 const s=l.summarize();
 assert.equal(s.summary.device_connection_collection_attempts,3);assert.equal(s.summary.device_connection_collection_http_success,2);assert.equal(s.summary.device_connection_collection_failed_or_unconfirmed,1);assert.equal(s.summary.device_connection_collection_repeated_exact_proposal_attempts,1);assert.equal(s.summary.observed_device_connection_collection_ui_inputs,3);
 assert.equal(s.summary.manager_business_request_attempts,3);assert.equal(s.summary.full_business_required_human_interventions,null);
 const rows=s.events.filter(x=>x.category==='HTTP_REQUEST'&&x.business);assert.deepEqual(rows.map(x=>x.collection_device_count),[6,15,15]);assert(rows.every(x=>x.route.endsWith('/device-connections/batch')));
 assert(!JSON.stringify(s.events).includes('private-device-'));assert(!JSON.stringify(s.events).includes(a));assert(!JSON.stringify(s.events).includes(b));
});


test('explicit observed model roles and field entries are separate, never a full necessary human count',()=>{
 const l=createManagerBusinessInterventionLedgerV1({scenario:'TEST_ONLY_ROLE_INTERVENTION_ACCOUNTING'});
 assert.equal(l.summarize().summary.role_intervention_observations,null);
 assert.equal(l.summarize().summary.observed_role_intervention_event_count,null);
 l.recordManagerInputAction('MANUAL_WORK_EXECUTION_DECLARATION');
 l.recordObservedHumanIntervention('WORK_ACCEPTED',{role:'FIELD_EXECUTOR',origin:'INDEPENDENT_MODELED_HUMAN_EVENT',purpose:'EXECUTION_ACCEPTANCE',outcome:'OBSERVED_COMPLETE',reason_class:'PHYSICAL_EXECUTION_REQUIRED'});
 l.recordObservedHumanIntervention('WORK_COMPLETED',{role:'FIELD_EXECUTOR',origin:'INDEPENDENT_MODELED_HUMAN_EVENT',purpose:'EXECUTION',outcome:'OBSERVED_COMPLETE',reason_class:'PHYSICAL_EXECUTION_REQUIRED'});
 l.recordObservedHumanIntervention('MANUAL_REPORT',{role:'FARM_MANAGER',origin:'TEST_BROWSER_ACTION',purpose:'RESULT_REPORT',outcome:'OBSERVED_COMPLETE',reason_class:'REPEATED_ENTRY_CANDIDATE',field_labels:['COMPLETION_TIME','EXECUTED_QUANTITY','EVIDENCE_SOURCE']});
 l.recordObservedHumanIntervention('ENVIRONMENT_PREPARED',{role:'ENGINEER',origin:'TEST_OPERATOR_ACTION',purpose:'ENGINEERING_PREPARATION',outcome:'OBSERVED_COMPLETE',reason_class:'ENGINEERING_DEPENDENCY'});
 l.recordObservedHumanIntervention('OWNER_APPROVAL',{role:'FARM_OWNER',origin:'TEST_OPERATOR_ACTION',purpose:'AUTHORIZATION',outcome:'UNKNOWN',reason_class:'OWNER_OR_SAFETY_AUTHORITY'});
 const x=l.summarize().summary;
 assert.equal(x.observed_role_intervention_event_count,5);
 assert.equal(x.role_intervention_observations.FIELD_EXECUTOR.completed_events,2);
 assert.equal(x.role_intervention_observations.FARM_MANAGER.explicit_field_entry_events,3);
 assert.equal(x.role_intervention_observations.ENGINEER.observed_events,1);
 assert.equal(x.role_intervention_observations.FARM_OWNER.unknown_events,1);
 assert.equal(x.observed_test_manager_ui_business_inputs,1);
 assert.equal(x.full_business_required_human_interventions,null);
 assert.equal(x.role_intervention_observation_coverage,'OBSERVED_MODEL_TEST_ROLE_EVENTS_ONLY_NOT_COMPLETE');
 assert.throws(()=>l.recordObservedHumanIntervention('REPORT',{role:'UNKNOWN',origin:'TEST_BROWSER_ACTION',purpose:'RESULT_REPORT',outcome:'OBSERVED_COMPLETE'}),/OBSERVED_HUMAN_INTERVENTION_INVALID/);
 assert.throws(()=>l.recordObservedHumanIntervention('REPORT',{role:'FARM_MANAGER',origin:'TEST_BROWSER_ACTION',purpose:'RESULT_REPORT',outcome:'OBSERVED_COMPLETE',field_labels:['private input value']}),/OBSERVED_HUMAN_INTERVENTION_INVALID/);
});


test('one observed manager click remains counted on 403 with a durable consent, transport unknown and 200 without RUNNING',async t=>{
 const app=Fastify();t.after(()=>app.close());const l=createManagerBusinessInterventionLedgerV1({scenario:'TEST_ONLY_START_ATTEMPT_ACCOUNTING'});
 l.installServerObserver(app,{isManagerRequest:()=>true});
 app.post(path,async(req,reply)=>req.body?.reject?reply.code(403).send({ok:false}):{ok:true,item:{state:req.body?.running?'RUNNING':'HOLD'}});
 const rejected=l.recordObservedManagerAuthorizationAttempt('START_AUTHORIZATION'),snapshot=l.summarize();
 assert.equal(snapshot.summary.observed_manager_start_authorization_role_attempts,1);assert.equal(snapshot.summary.observed_manager_start_authorization_role_unconfirmed,1);assert.equal(snapshot.summary.durable_authorization_count,null);
 let r=await app.inject({method:'POST',url:path,payload:{action:'START',reject:true}});rejected.observeResponse(r.statusCode);
 // D92 shape: the response is rejected, independent DB observation may
 // still show a committed consent. Never manufacture an accepted UI action.
 const denial=l.summarize({durable_authorization_count:1});assert.equal(denial.summary.observed_manager_start_authorization_ui_attempts,1);assert.equal(denial.summary.observed_manager_start_authorization_role_attempts,1);assert.equal(denial.summary.observed_manager_start_authorization_role_rejected,1);assert.equal(denial.summary.manager_start_authorization_http_observed_attempts,1);assert.equal(denial.summary.manager_start_authorization_http_success,0);assert.equal(denial.summary.durable_authorization_count,1);assert.equal(denial.summary.authorization_count_reconciled,false);assert.equal(denial.summary.manager_business_request_attempts,1);assert.equal(snapshot.events.find(x=>x.category==='OBSERVED_MODEL_TEST_ROLE_INTERVENTION').outcome,'OBSERVED_ATTEMPT');assert.throws(()=>rejected.confirmObservedResult(),/RESULT_INVALID/);
 const noRunning=l.recordObservedManagerAuthorizationAttempt('START_AUTHORIZATION');r=await app.inject({method:'POST',url:path,payload:{action:'START'}});noRunning.observeResponse(r.statusCode);assert.equal(r.json().item.state,'HOLD');
 const unknown=l.recordObservedManagerAuthorizationAttempt('START_AUTHORIZATION');unknown.observeResponse(null);
 const successful=l.recordObservedManagerAuthorizationAttempt('START_AUTHORIZATION');r=await app.inject({method:'POST',url:path,payload:{action:'START',running:true}});successful.observeResponse(r.statusCode);assert.equal(r.json().item.state,'RUNNING');successful.confirmObservedResult();assert.throws(()=>successful.confirmObservedResult(),/RESULT_INVALID/);assert.throws(()=>successful.observeResponse(200),/RESPONSE_INVALID/);
 const s=l.summarize();assert.equal(s.summary.observed_manager_start_authorization_ui_attempts,4);assert.equal(s.summary.observed_manager_start_authorization_role_attempts,4);assert.equal(s.summary.observed_manager_start_authorization_role_completed,1);assert.equal(s.summary.observed_manager_start_authorization_role_rejected,1);assert.equal(s.summary.observed_manager_start_authorization_role_unconfirmed,2);assert.equal(s.summary.manager_start_authorization_http_observed_attempts,3);assert.equal(s.summary.manager_start_authorization_http_success,2);assert.equal(s.summary.manager_business_request_attempts,3);assert.equal(s.summary.durable_authorization_count,null);assert.equal(s.summary.full_business_required_human_interventions,null);
 assert(s.events.filter(x=>x.category==='OBSERVED_MODEL_TEST_ROLE_INTERVENTION').every(x=>x.role==='FARM_MANAGER'&&x.origin==='TEST_BROWSER_ACTION'&&x.actual_human_identity_established===false));
});

test('browser observed pending or failed transport START is one HTTP attempt independent of explicit manager role observation',()=>{
 const callbacks={},l=createManagerBusinessInterventionLedgerV1({scenario:'TEST_ONLY_BROWSER_AUTH_UNKNOWN'});
 l.attachBrowserContext({on:(e,fn)=>callbacks[e]=fn},{origin:'http://127.0.0.1:8000'});
 const req={url:()=> 'http://127.0.0.1:8000'+path,method:()=> 'POST',postDataJSON:()=>({action:'START'})};
 callbacks.request(req);const h=l.recordObservedManagerAuthorizationAttempt('START_AUTHORIZATION');
 let s=l.summarize();assert.equal(s.summary.manager_start_authorization_http_observed_attempts,1);assert.equal(s.summary.manager_start_authorization_http_pending,1);assert.equal(s.summary.observed_manager_start_authorization_role_attempts,1);assert.equal(s.summary.durable_authorization_count,null);
 callbacks.requestfailed(req);h.observeResponse(null);s=l.summarize();assert.equal(s.summary.manager_start_authorization_http_observed_attempts,1);assert.equal(s.summary.manager_start_authorization_http_pending,0);assert.equal(s.summary.manager_start_authorization_http_rejected_or_unconfirmed,1);assert.equal(s.summary.manager_business_request_attempts,1);assert.equal(s.summary.role_intervention_observations.FARM_MANAGER.attempt_or_rejected_events,1);assert.equal(s.summary.full_business_required_human_interventions,null);
});
