// Actual private PostgreSQL/Keycloak/B-Line sandbox only. Initial owner
// authorization is prepared before browser logout; thereafter a simulated
// source schedules observations and the running server owns all native calls.
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {Pool} from 'pg';
import {createIsolatedAutonomousKeycloakServiceIdentityV1} from '../../../scripts/product/e2e01/adr-formal-credential.mjs';
import {createNativeAutonomousCheckpointStoreV1,readNativeAutonomousStatusV1} from '../src/domain/program/manager_autonomous_native_checkpoint_store_v1.ts';
import {readAutonomousReferenceWorkStatesV1} from '../src/domain/program/manager_autonomous_reference_draft_writer_v1.ts';
import {createManagerAutonomousDraftAuthorityV1} from '../src/auth/manager_autonomous_draft_authority_v1.ts';
import {createManagerAutonomousServiceAuthorityV1} from '../src/auth/manager_autonomous_service_authority_v1.ts';
import {createManagerAutonomousNativeReaderV1} from '../src/services/manager_autonomous_native_reader_v1.ts';
import {startManagerAutonomousNativeDispatchHostV1} from '../src/services/manager_autonomous_native_host_v1.ts';
import {readPreboundNativeSimulatedPlanV1,recordNativeSimulatedOperatingV1,reserveNativeDailyDepthV1} from '../src/domain/program/manager_native_simulated_operating_v1.ts';
import {nativeScienceJourneyFixture} from './manager_native_science_journey_fixture.mjs';
import {ingestTelemetryV1} from '../src/services/telemetry_ingest_service_v1.ts';
import {nativeAutonomousDispatchAdmissionV1,selectAutonomousNativePlanV1} from '../src/services/manager_autonomous_native_dispatch_v1.ts';

export async function runFopNativeAutonomousDispatchFixtureV1(x){
 assert(nativeAutonomousDispatchAdmissionV1());
 const {cfg,real,scope,field,actor,mapping,admin,runtime,program,permit,plan,window,virtualConfiguration,stored,options,replaceBusiness,createManagerBusinessTestOnly,yes,tokens}=x;
 assert.equal(permit.scope.program_fact_id,program.fact_id);
 const multiOps=process.env.FOP_B12_NATIVE_MULTI_OPERATION_TEST_ONLY==='1';
 const entries=[{permit,plan,window,stored,bindingId:x.bindingId},...(x.extraOperations??[])];
 assert.equal(entries.length,multiOps?3:1);
 assert(entries.every(e=>isDeepStrictEqual(e.permit.scope,permit.scope)));
 const planIds=entries.map(e=>e.plan.operation_plan_id),caseIds=entries.map(e=>e.stored.exact_ref.id);
 assert.equal(new Set(planIds).size,entries.length);assert.equal(new Set(caseIds).size,entries.length);
 const claimKey=e=>'native-sim-plan-'+createHash('sha256').update(JSON.stringify([['tenant_id','project_id','group_id','field_id','season_id','program_id'].map(k=>e.permit.scope[k]),e.permit.scope.program_fact_id,e.plan.operation_plan_id,e.plan.operation_plan_fact_id,e.bindingId])).digest('hex');

 const membershipRef={issuer:real.issuer,id:'TEST_ONLY-autonomous-native-dispatch-membership',version:'1'};
 const validUntil=Math.min(permit.valid_until_ms,Date.now()+(multiOps?240000:180000)),approvalRef='TEST_ONLY-native-autonomous-owner-approval';
 const delegation={purpose:'AUTONOMOUS_REFERENCE_READ_TEST_ONLY',status:'ACTIVE',test_only:true,production_hold:true,scope:{...permit.scope},owner_actor_id:actor,service_subject:cfg.autonomous.subject,service_issuer:real.issuer,principal_kind:'SERVICE_ACCOUNT',canonical_tenant_ref:real.tenant,membership_ref:membershipRef,mapping_version:mapping,approval_ref:approvalRef,grant_source_ref:{issuer:'urn:geox:private-test-owner',id:'b8-native-service-delegation',version:'1'},valid_until_ms:validUntil,actions:['READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','READ_FIELD_GEOMETRY']};
 let active=true,unavailable=false,available=.05,notifier=null,host=null,hostError=null;
 const directory={status:'ACTIVE',issuer:real.issuer,subject:cfg.autonomous.subject,principal_kind:'SERVICE_ACCOUNT',canonical_tenant_ref:real.tenant,membership_ref:membershipRef,mapping_version:mapping,valid_until:new Date(validUntil).toISOString()};
 const identity=createIsolatedAutonomousKeycloakServiceIdentityV1({client:cfg.autonomous,ca:await readFile(cfg.ca),canonicalTenantRef:real.tenant,membershipRef,mappingVersion:mapping,readDirectory:()=>active?directory:null});
 const auth=createManagerAutonomousServiceAuthorityV1({delegation,identity:identity.identity,readCurrentDelegation:()=>active?structuredClone(delegation):null});
 const business=createManagerBusinessTestOnly({...options,serviceRead:{identity:identity.identity,authority:auth,resolveBusinessGrant:({assertion,land,caseId})=>active&&caseIds.includes(caseId)?{...options.scope,status:'ACTIVE',test_only:true,production_hold:true,principal_kind:'SERVICE_ACCOUNT',issuer:assertion.issuer,subject:assertion.subject,actor_id:land.actor_id,mapping_version:assertion.mapping_version,operations:['READ'],case_ref:entries.find(e=>e.stored.exact_ref.id===caseId).stored.exact_ref,valid_from:new Date(validUntil-(multiOps?240000:180000)).toISOString(),valid_until:new Date(validUntil).toISOString()}:null}});
 replaceBusiness(business);
 const telemetryUrl=new URL(process.env.P6_TEST_TELEMETRY_URL);
 assert.equal(telemetryUrl.hostname,'127.0.0.1');assert.equal(telemetryUrl.pathname,'/geox_p6_bc_native_test');assert.equal(telemetryUrl.username,'geox_telemetry_ingest_v1');assert.equal(telemetryUrl.host,new URL(process.env.P6_TEST_RUNTIME_URL).host);
 const telemetry=new Pool({connectionString:telemetryUrl.href,max:1});
 const device=virtualConfiguration.binding.device_id;
 const boundTs=Date.now();
 // Explicit platform-owned simulated device setup only, before authorization
 // handoff. Real devices are neither discovered nor enrolled.
 await admin.query("INSERT INTO public.device_index_v1(tenant_id,device_id,display_name,device_mode,created_ts_ms,last_credential_id,last_credential_status) VALUES($1,$2,'TEST_ONLY virtual irrigation device','simulator',$3,NULL,NULL)",[scope.tenant_id,device,boundTs]);
 await admin.query('INSERT INTO public.device_binding_index_v1(tenant_id,device_id,field_id,bound_ts_ms) VALUES($1,$2,$3,$4)',[scope.tenant_id,device,field,boundTs]);
 const native=nativeScienceJourneyFixture({A:field,profile:{scope},subject:real.subject,expires:new Date(validUntil).toISOString(),query:(sql,vars)=>runtime.query(sql,vars),nativeVisibility:true});
 const sources={...native.sources,async select(...args){if(unavailable)throw Error('TEST_ONLY-simulated-source-disconnected');return native.sources.select(...args);}};
 const multiPlan=process.env.FOP_B9_AUTONOMOUS_SEASON_PLAN_TEST_ONLY==='1';
 const planning=multiPlan?{mode:'TEST_ONLY',async readSimulatedResources({scope:requested,program_fact_id,candidate_ids}){
  assert.equal(program_fact_id,program.fact_id);assert.equal(requested.field_id,field);assert.equal(requested.season_id,permit.scope.season_id);assert.equal(requested.program_id,permit.scope.program_id);
  const now=Date.now(),stock={
   N_BASE_REFERENCE:{resource_ref:'TEST_ONLY-b9-N-stock',available_quantity:available<.12?.01:1,quantity_unit:'KG_PRODUCT'},
   N_TOP_REFERENCE:{resource_ref:'TEST_ONLY-b9-N-stock',available_quantity:available<.12?.01:1,quantity_unit:'KG_PRODUCT'},
   P_BASE_REFERENCE:{resource_ref:'TEST_ONLY-b9-P-stock',available_quantity:1,quantity_unit:'KG_PRODUCT'},
   IRRIGATION_REVIEW:{resource_ref:'TEST_ONLY-b8-virtual-reservoir',available_quantity:available,quantity_unit:'M3_GROSS'}};
  return {scope:requested,program_fact_id,source_ref:'TEST_ONLY-b9-stock-reading-'+now,observed_at_ms:now,valid_until_ms:now+60000,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows:candidate_ids.filter(id=>Object.hasOwn(stock,id)).map(id=>({candidate_id:id,...stock[id],duration_ms:null,windows:[]}))};
 }}:undefined;
 const autoDrafts=process.env.FOP_B10_NATIVE_AUTONOMOUS_DRAFT_TEST_ONLY==='1';let draftActive=true,referenceProjection=null;
 const draftPermit=autoDrafts?{purpose:'AUTONOMOUS_REFERENCE_DRAFT_TEST_ONLY',status:'ACTIVE',test_only:true,production_hold:true,physical_execution:false,action_authority:false,scope:permit.scope,owner_actor_id:actor,service_subject:cfg.autonomous.subject,service_issuer:real.issuer,principal_kind:'SERVICE_ACCOUNT',canonical_tenant_ref:real.tenant,membership_ref:membershipRef,mapping_version:mapping,approval_ref:'TEST_ONLY-b10-owner-reference-drafts',grant_source_ref:{issuer:'urn:geox:private-test-owner',id:'b10-autonomous-draft-delegation',version:'1'},valid_until_ms:validUntil,max_drafts_per_revision:8}:null;
 const draftAuthority=autoDrafts?createManagerAutonomousDraftAuthorityV1({permit:draftPermit,readCurrentPermit:()=>active&&draftActive?structuredClone(draftPermit):null,identity:identity.identity,readerAuthority:auth}):undefined;
 const readerConfig={pool:runtime,authority:auth,getCredential:identity.getCredential,sources:{mode:'TEST_ONLY',retained_only:true,basis:sources,assertCurrent:()=>{if(!active)throw Error('SERVICE_SOURCE_REVOKED');return true;}},...(planning?{planning}:{}),...(draftAuthority?{draftAuthority}:{})};
 const reader=createManagerAutonomousNativeReaderV1(readerConfig);
 const durableMode=process.env.FOP_B13_NATIVE_DURABLE_CHECKPOINT_TEST_ONLY==='1';if(durableMode)assert(multiOps);
 const durable=durableMode?createNativeAutonomousCheckpointStoreV1({pool:runtime,scope:permit.scope,approval_ref:approvalRef,valid_until_ms:validUntil,grantCurrent:reader.grantCurrent,clock:Date.now}):null;
 let restartCount=0,readStatus=null;
 const serviceGrant=async(entry=entries[0])=>{const token=await identity.getCredential();assert(token);const grant=await auth.authorize(token,field,'READ_FIELD_PROGRAM');return {grant,ports:{readCurrentPermit:()=>active?structuredClone(entry.permit):null,assertCurrentAuthority:()=>auth.assertCurrent(grant,field,'READ_FIELD_PROGRAM'),readAuthorizedCase:async({scope:s,caseId:id})=>({source:'fdw.p16.actual-service-read.test-only.v1',source_method:'FDW_P16_SERVICE_GET',scope:s,service_identity:{principal_kind:'SERVICE_ACCOUNT',subject:delegation.service_subject,delegation_ref:delegation.approval_ref,credential_ref:grant.credential_ref},case:await business.invokeServiceRead({credential:token,field_id:field,case_id:id})})}};};
 const events=[],history=[],outcomes=[];let checkpoint=null,applied=0,submitCount=0,lastTs=0,feedTimer=null,feedError=null,postPhase=0;const submitted=new Set();
 const actualCount=async()=>Number((await admin.query("SELECT count(*)::int n FROM public.facts WHERE source='manager/season-operating/v1'")).rows[0].n);
 const programCount=async()=>Number((await admin.query("SELECT count(*)::int n FROM public.facts WHERE source='manager/field-program/v1'")).rows[0].n);
 const taskCount=async()=>Number((await runtime.query("SELECT count(*)::int n FROM public.facts WHERE record_json->>'type'='ao_act_task_v0' AND record_json#>>'{payload,operation_plan_id}'=ANY($1::text[])",[planIds])).rows[0].n);
 const receiptCount=async()=>Number((await runtime.query("SELECT count(*)::int n FROM public.facts WHERE record_json->>'type'='ao_act_receipt_v0' AND record_json#>>'{payload,operation_plan_id}'=ANY($1::text[])",[planIds])).rows[0].n);
 const startProgram=await programCount(),startActual=await actualCount();
 const observe=async(n,pct)=>{
  const ts=Math.max(Date.now(),lastTs+1);lastTs=ts;
  const ctx={source:'TEST_ONLY-native-autonomous-simulator',...scope,quality_flags:['OK','SIMULATED_DEV_ONLY'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'};
  const station=await ingestTelemetryV1(telemetry,{tenant_id:scope.tenant_id,device_id:'TEST_ONLY-b8-weather',metric:'air_temperature',value:24,unit:'celsius',ts_ms:ts},ctx);
  const soil=await ingestTelemetryV1(telemetry,{tenant_id:scope.tenant_id,device_id:'TEST_ONLY-b8-rootzone',metric:'soil_moisture',value:pct,unit:'percent',ts_ms:ts},ctx);
  const row=(await runtime.query('SELECT record_json FROM public.facts WHERE fact_id=$1',[soil.observation.fact_id])).rows[0]?.record_json;
  assert.equal(row?.payload.source_lane,'SIMULATED_DEV_ONLY');assert.equal(row?.payload.formal_eligible,false);assert.equal(row?.entity.field_id,field);
  await native.activate(program,n,Math.round((30-pct)*10));
  events.push({station:station.observation.fact_id,soil:soil.observation.fact_id,synthetic:true,formal_eligible:false});
  return soil.observation.fact_id;
 };
 const grants=entries.map((e,i)=>({purpose:'AUTONOMOUS_NATIVE_SIMULATION_TEST_ONLY',status:'ACTIVE',approval_ref:approvalRef,grant_ref:multiOps?'TEST_ONLY-exact-approved-native-plan-'+i:'TEST_ONLY-exact-approved-native-plan',scope:e.permit.scope,operation_plan_id:e.plan.operation_plan_id,operation_plan_fact_id:e.plan.operation_plan_fact_id,binding_fact_id:e.bindingId,case_ref:e.permit.case_ref,valid_until_ms:validUntil,test_only:true,production_hold:true,physical_execution:false}));
 const current=async g=>active&&Date.now()<validUntil&&grants.some(expected=>isDeepStrictEqual(g,expected))&&await reader.grantCurrent();
 const entryFor=g=>{const i=grants.findIndex(expected=>isDeepStrictEqual(g,expected));assert(i>=0);return entries[i];};
 const callChecked=async(g,path,body,token)=>{assert(await current(g),'NATIVE_TEST_GRANT_REVOKED');return yes(path,body,token);};
 const waitTime=ms=>new Promise(ok=>setTimeout(ok,ms));
 const waitFor=async predicate=>{const end=Date.now()+(multiOps?215000:125000);while(!predicate()&&!hostError&&!feedError&&Date.now()<end)await waitTime(25);if(hostError)throw hostError;if(feedError)throw feedError;assert(predicate(),'NATIVE_AUTONOMOUS_TIMEOUT');};
 const factsFor=async key=>(await runtime.query("SELECT record_json FROM public.facts WHERE fact_id=$1",[key])).rows[0]?.record_json;
 const writeMark=async(key,type,body)=>runtime.query("INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,clock_timestamp(),'fop/autonomous/native-dispatch-test-only/v1',$2::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id",[key,JSON.stringify({type,payload:{...scope,...body,test_only:true,physical_execution:false}})]);
 try{
  // Initial goal/scope/operation authorization done; actually terminate manager session.
  await real.logoutForAutonomousTest();x.clearManagerCredential();
  if(autoDrafts){const token=await identity.getCredential();assert(token);await assert.rejects(auth.authorize(token,field,'CAPTURE_DECISION_BASIS'),{message:'AUTONOMOUS_NATIVE_DELEGATION_DENIED',status:403});await assert.rejects(auth.authorize(token,field,'WRITE_FIELD_PROGRAM'),{message:'AUTONOMOUS_NATIVE_DELEGATION_DENIED',status:403});}
  assert.equal(await taskCount(),0);assert.equal(await receiptCount(),0);
  const initial=await observe(1,25);
  // Read-only qualification check for fixture setup: prove the ACTUAL
  // existing science reader applies to the declared test crop/area and
  // below-threshold observation. Do not produce a task or a dose here.
  const initialPreview=(await reader.readSnapshot()).production_plan.sources.current_science_preview;
  console.log('TEST_ONLY_B8_NATIVE_SCIENCE_PREFLIGHT',JSON.stringify({irrigation:initialPreview.results?.irrigation,days:initialPreview.reference_summary?.irrigation_days,candidates:initialPreview.candidates?.map(c=>c.candidate_id)}));
  assert.equal(initialPreview.results?.irrigation?.status,'REFERENCE_EVALUATED','B8_NATIVE_REFERENCE_NOT_APPLICABLE');
  assert(initialPreview.reference_summary?.irrigation_days?.some(d=>d.threshold_status==='BELOW_RAW'),'B8_INITIAL_BELOW_THRESHOLD_REQUIRED');
  const startHost=()=>startManagerAutonomousNativeDispatchHostV1({mode:'TEST_ONLY',production_hold:true,reader:readerConfig,approval_ref:approvalRef,valid_until_ms:validUntil,interval_ms:1000,ports:{
   clock:Date.now,checkpoint:{async readCheckpoint(){return durable?durable.readCheckpoint():checkpoint;},async persist(expected,next){assert.equal(checkpoint?.revision??0,expected);if(durable)await durable.persist(expected,next);else{const key='native-b8-checkpoint-'+program.fact_id+'-'+next.revision;const saved=await writeMark(key,'fop_autonomous_native_checkpoint_test_only_v1',{checkpoint:next});assert.equal(saved.rowCount,1);}checkpoint=structuredClone(next);history.push(checkpoint);console.log("TEST_ONLY_B8_CHECKPOINT",next.revision,next.state,next.reason,...(next.draft_result?[next.draft_result.status,next.draft_result.reason??'REFERENCE_WORK_VERIFIED']:[]));}},
   native:{clock:Date.now,
    async resolveCurrent(decision){
     const view=await reader.readSnapshot(),pv=view.production_plan.sources.current_science_preview,m=pv.irrigation_method_comparison;
     assert.equal(view.program_fact_id,decision.program_fact_id);
     const selected=m?.options?.find(z=>z.facility_ref==='test-facility'&&typeof z.gross_upper_bound_mm==='number');if(!selected)return null;
     // Select the first not-yet-applied exact permitted plan, not a new
     // arbitrary dose. Durable native finish/effect evidence advances queue.
     let entry=entries[0];if(multiOps){
      const selected=await selectAutonomousNativePlanV1(grants,decision,Date.now(),async g=>{
       const e=entryFor(g),finished=await factsFor(claimKey(e)+'-finished');
       if(!finished)return await factsFor(claimKey(e))?'UNKNOWN':'NOT_APPLIED';
       const applied=await factsFor('native-b8-effect-'+finished.payload.receipt_fact_id+'-done');
       return applied?.payload?.receipt_fact_id===finished.payload.receipt_fact_id?'APPLIED':'UNKNOWN';
      });
      if(!selected)return null;entry=entryFor(selected);
     }
     const r=await serviceGrant(entry),bound=await readPreboundNativeSimulatedPlanV1(runtime,r.grant,entry.permit,r.ports,device);
     return {bound:{...bound,reference_gross_upper_mm:selected.gross_upper_bound_mm,device:{mode:'simulator',adapter:'irrigation_simulator',device_id:bound.device_id,binding_ref:virtualConfiguration.binding.binding_ref,area_m2:virtualConfiguration.coverage.area_m2,flow_lpm:virtualConfiguration.binding.flow_lpm,available_water_m3:available,resource_ref:'TEST_ONLY-b8-virtual-reservoir'}},grant:grants[entries.indexOf(entry)]};
    },
    grantCurrent:current,
    async claim(key){
     const finished=await factsFor(key+'-finished');if(finished)return 'RECORDED';
     const inserted=await writeMark(key,'fop_autonomous_native_claim_test_only_v1',{operation_plan_id:plan.operation_plan_id,program_fact_id:program.fact_id});return inserted.rowCount===1?'CLAIMED':'UNKNOWN';
    },
    ...(multiOps?{async claimDailyBudget(key,bound,g){
     assert(await current(g));const entry=entryFor(g),r=await serviceGrant(entry);
     return reserveNativeDailyDepthV1(runtime,r.grant,entry.permit,r.ports,{key,binding_fact_id:bound.binding_fact_id,plan_gross_mm:bound.plan_gross_mm,plan_daily_max_mm:bound.plan_daily_max_mm,window_start_ms:bound.window_start_ms,window_end_ms:bound.window_end_ms});
    }}:{}),
    async submitExistingNativePlan(bound,g){
     const entry=entryFor(g),{plan,window}=entry,suffix=multiOps?'-'+entries.indexOf(entry):'';
     submitCount++;assert(!submitted.has(plan.operation_plan_id));submitted.add(plan.operation_plan_id);assert(submitCount<=(multiOps?2:1));console.log('TEST_ONLY_B8_NATIVE_STAGE=TRANSITION');assert.equal(bound.plan_status,'CREATED');assert(await current(g));
     const path='/api/v1/operator/operation-plans/'+plan.operation_plan_id+'/transition';
     const transition={...scope,zone_id:null,operator_id:tokens.transitioner.actor_id,idempotency_key:'b8-transition-approved'+suffix,transition_reason:'authorized isolated background driver',source_status:'CREATED',target_status:'APPROVED'};
     await callChecked(g,path,transition,tokens.transitioner.token);
     await callChecked(g,path,{...transition,source_status:'APPROVED',target_status:'READY',idempotency_key:'b8-transition-ready'+suffix},tokens.transitioner.token);
     console.log('TEST_ONLY_B8_NATIVE_STAGE=TASK');const task=await callChecked(g,'/api/v1/actions/task/from-operation-plan',{...scope,zone_id:null,operation_plan_id:plan.operation_plan_id,operator_id:tokens.taskWriter.actor_id,idempotency_key:'b8-native-task'+suffix,projection_reason:'authorized isolated background driver'},tokens.taskWriter.token);
     assert.equal(task.status,'AO_ACT_TASK_PROJECTED');assert.equal(task.operation_plan_fact_id,plan.operation_plan_fact_id);
     console.log('TEST_ONLY_B8_NATIVE_STAGE=INTENT');await callChecked(g,'/api/v1/operator/dispatch/'+encodeURIComponent(task.act_task_id)+'/dispatch',{note:'TEST_ONLY native autonomous intent; no physical delivery'},tokens.dispatcher.token);
     const nativeBody={tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,command_id:task.act_task_id};
     console.log('TEST_ONLY_B8_NATIVE_STAGE=OUTBOX');const queue=await callChecked(g,'/api/v1/ao-act/tasks/'+encodeURIComponent(task.act_task_id)+'/dispatch',nativeBody,tokens.outboxWriter.token);
     assert.equal(queue.ok,true);assert.equal(queue.device_id,device);
     const delay=Math.max(0,window.start_ts-Date.now());assert(delay<=(multiOps?100000:30000));const deadline=performance.now()+delay+2000;while(Date.now()<window.start_ts&&performance.now()<deadline)await waitTime(Math.max(1,window.start_ts-Date.now()));
     assert(await current(g));assert(Date.now()>=window.start_ts&&Date.now()+Math.ceil(bound.plan_gross_mm*bound.device.area_m2/bound.device.flow_lpm*60000)<=window.end_ts);
     const env={PATH:process.env.PATH,HOME:process.env.HOME,NODE_ENV:'test',GITHUB_ACTIONS:process.env.GITHUB_ACTIONS,RUNNER_ENVIRONMENT:process.env.RUNNER_ENVIRONMENT,GITHUB_EVENT_NAME:process.env.GITHUB_EVENT_NAME,GITHUB_REPOSITORY:process.env.GITHUB_REPOSITORY,GITHUB_HEAD_REF:process.env.GITHUB_HEAD_REF,FOP_B3_EXECUTOR_TEST_ONLY:'1',GEOX_BASE_URL:'http://127.0.0.1:14175',GEOX_AO_ACT_TOKEN:tokens.executor.token,GEOX_EXECUTOR_TOKEN:tokens.executor.token,GEOX_TENANT_ID:scope.tenant_id,GEOX_PROJECT_ID:scope.project_id,GEOX_GROUP_ID:scope.group_id,GEOX_EXECUTOR_ID:tokens.executor.actor_id,GEOX_EXECUTOR_LIMIT:'1',GEOX_DISPATCH_LEASE_SECONDS:'120',GEOX_ACT_TASK_ID:task.act_task_id,GEOX_AUTO_EVALUATE:'false'};
     console.log('TEST_ONLY_B8_NATIVE_STAGE=EXECUTOR');const out=await promisify(execFile)(process.execPath,[resolve('apps/executor/dist/run_dispatch_once.js')],{env,timeout:90000,maxBuffer:1024*1024});assert.match(out.stdout,/PASS: dispatch acked/);
     const idx=(await runtime.query('SELECT status,receipt_fact_id,act_task_id FROM public.operation_plan_index_v1 WHERE operation_plan_id=$1',[plan.operation_plan_id])).rows;
     assert.equal(idx.length,1);assert.equal(idx[0].status,'SUCCEEDED');assert.equal(idx[0].act_task_id,task.act_task_id);
     const chain={...scope,task_id:task.act_task_id,receipt_id:idx[0].receipt_fact_id};
     console.log('TEST_ONLY_B8_NATIVE_STAGE=AS_EXECUTED');const ae=await callChecked(g,'/api/v1/as-executed/from-receipt',chain,tokens.asExecutedWriter.token);assert.equal(ae.as_executed.executed.status,'SIMULATED_TEST_ONLY');
     console.log('TEST_ONLY_B8_NATIVE_STAGE=ACCEPTANCE');const accept=await callChecked(g,'/api/v1/acceptance/evaluate',{tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,act_task_id:task.act_task_id,receipt_id:idx[0].receipt_fact_id},tokens.acceptanceWriter.token);
     assert.notEqual(accept.verdict,'PASS');assert.equal(accept.acceptance.formal_acceptance,false);
    },
    async recordOperating(p,g){console.log('TEST_ONLY_B8_NATIVE_STAGE=OPERATING_READBACK');assert(await current(g));const r=await serviceGrant(entryFor(g));return recordNativeSimulatedOperatingV1(runtime,r.grant,p,r.ports);},
    async finish(key,factId,receiptId){const existing=await factsFor(key+'-finished');if(existing){assert.equal(existing.payload.operating_fact_id,factId);assert.equal(existing.payload.receipt_fact_id,receiptId);return;}const w=await writeMark(key+'-finished','fop_autonomous_native_finished_test_only_v1',{operating_fact_id:factId,receipt_fact_id:receiptId});assert.equal(w.rowCount,1);}
   },
   async applyNativeReceipt(outcome){
    assert.equal(outcome.actual_cost,null);
    const key='native-b8-effect-'+outcome.receipt_fact_id,done=await factsFor(key+'-done');
    if(done){assert.equal(done.payload.receipt_fact_id,outcome.receipt_fact_id);if(!multiOps)assert.equal(done.payload.remaining_virtual_water_m3,.38);return done.payload.observation_ref;}
    assert.equal(outcome.water_m3,applied===0?.12:.08);
    const claim=await writeMark(key+'-claim','fop_autonomous_native_effect_claim_test_only_v1',{receipt_fact_id:outcome.receipt_fact_id});
    assert.equal(claim.rowCount,1,'UNRESOLVED_VIRTUAL_EFFECT_CLAIM_DO_NOT_REPEAT');
    applied++;available=Math.round((available-outcome.water_m3)*100)/100;assert.equal(available,applied===1?.38:.30);
    const ref=await observe(multiOps?events.length+1:3,27);const written=await writeMark(key+'-done','fop_autonomous_native_effect_done_test_only_v1',{receipt_fact_id:outcome.receipt_fact_id,observation_ref:ref,remaining_virtual_water_m3:available,actual_field_effect:null});
    assert.equal(written.rowCount,1);return ref;
   },
   subscribe(fn){notifier=fn;fn(restartCount?events.at(-1).soil:initial);return()=>{notifier=null;};},onOutcome(outcome){outcomes.push(outcome);console.log("TEST_ONLY_B8_OUTCOME",outcome.status,outcome.reason??"VERIFIED_NATIVE_RECEIPT");},onError(e){hostError=e;}
  }});
  host=await startHost();
  // Simulated source driver autonomously emits environmental changes; the
  // test itself does not call a decision, dispatch, ledger or receipt API.
  const feed=async()=>{
   if(!notifier)return;
   if(history.filter(p=>p.state==='WAIT').length>=2&&events.length===1){notifier(await observe(2,23));}
   else if(outcomes.some(o=>o.reason==='NATIVE_VIRTUAL_WATER_SHORTFALL')&&available<.12){assert.equal(await taskCount(),0);available=.5;notifier('TEST_ONLY-b8-reservoir-replenished');}
   else if(multiOps){
    if(applied===1&&checkpoint?.source_event_ref===events[2]?.soil&&checkpoint.state==='WAIT'&&postPhase===0){
     if(durable){
      const last=structuredClone(checkpoint);await host.stop();
      assert.deepEqual(await durable.readCheckpoint(),last);restartCount++;
      host=await startHost();assert.equal(await receiptCount(),1);
      const {grant}=await serviceGrant();readStatus=await readNativeAutonomousStatusV1(runtime,grant,program);
      assert.equal(readStatus?.state,'WAIT');assert(readStatus.recorded_revision>=last.revision);assert.equal(readStatus.action_authority,false);
     }
     postPhase=1;notifier(await observe(4,23));
    }
    else if(applied===2&&checkpoint?.source_event_ref===events[4]?.soil&&checkpoint.state==='WAIT'&&postPhase===1){postPhase=2;notifier(events[4].soil);}
    else if(postPhase===2){assert.equal(await receiptCount(),2);postPhase=3;notifier(await observe(6,23));}
    else if(postPhase===3&&outcomes.some(o=>o.reason==='NATIVE_DAILY_IRRIGATION_CAP_REACHED')){assert.equal(await taskCount(),2);assert.equal(await receiptCount(),2);unavailable=true;postPhase=4;notifier('TEST_ONLY-b12-source-disconnected');}
    else if(postPhase===4&&checkpoint?.reason==='SOURCE_OR_CONNECTION_UNAVAILABLE'){unavailable=false;postPhase=5;notifier(await observe(7,27));}
    else if(postPhase===5&&checkpoint?.source_event_ref===events[6]?.soil&&checkpoint.state==='WAIT'){active=false;postPhase=6;notifier('TEST_ONLY-b12-owner-revoked');return;}
   }
   else if(applied&&checkpoint?.source_event_ref===events[2]?.soil&&checkpoint.state==='WAIT'&&postPhase===0){postPhase=1;notifier(events[2].soil);}
   else if(postPhase===1){assert.equal(await receiptCount(),1);unavailable=true;postPhase=2;notifier('TEST_ONLY-b8-source-disconnected');}
   else if(postPhase===2&&checkpoint?.reason==='SOURCE_OR_CONNECTION_UNAVAILABLE'){unavailable=false;postPhase=3;notifier(await observe(4,25.2));}
   else if(postPhase===3&&checkpoint?.source_event_ref===events[3]?.soil&&checkpoint.state==='WAIT'){
    if(autoDrafts){
     // Inspect the exact persisted Program work notes using the still-active
     // scoped service read grant; this is a read-only test assertion.
     if(process.env.FOP_B11_NATIVE_AUTONOMOUS_REFERENCE_READ_TEST_ONLY==='1'){
      const r=await serviceGrant(),notes=(await runtime.query("SELECT fact_id,record_json FROM public.facts WHERE source='manager/field-program/production-measure/v1' AND record_json#>>'{payload,program_id}'=$1 AND record_json#>>'{payload,author_id}'=$2",[permit.scope.program_id,actor])).rows.map(w=>({fact_id:w.fact_id,draft:w.record_json.payload.work_draft}));
      const projection=await readAutonomousReferenceWorkStatesV1(runtime,r.grant,program,notes);
      const values=[...projection.values()];assert.equal(values.length,notes.length);
      assert.equal(values.filter(v=>v.state==='LATEST_RECORDED_REFERENCE').length,1);assert(values.some(v=>v.state==='SUPERSEDED'));assert(values.some(v=>v.state==='WITHDRAWN'));assert(!values.some(v=>v.state==='UNVERIFIED'||v.action_authority||v.physical_execution));
      assert(values.find(v=>v.state==='WITHDRAWN').candidate_id==='IRRIGATION_REVIEW');
      referenceProjection={status:'PASS_B11_NATIVE_AUTONOMOUS_REFERENCE_READ_TEST_ONLY',states:values,execution_authority:false};
     }
     draftActive=false;postPhase=5;notifier('TEST_ONLY-b10-draft-only-revoked');
    }
    else{active=false;postPhase=4;notifier('TEST_ONLY-b8-owner-revoked');return;}
   }else if(postPhase===5&&checkpoint?.source_event_ref==='TEST_ONLY-b10-draft-only-revoked'){assert.equal(checkpoint.draft_result?.status,'REFERENCE_DRAFT_HELD');assert.equal(checkpoint.draft_result.reason,'AUTONOMOUS_REFERENCE_DRAFT_DELEGATION_DENIED');assert.equal(checkpoint.state,'WAIT');active=false;postPhase=4;notifier('TEST_ONLY-b8-owner-revoked');return;}
   if(active)feedTimer=setTimeout(()=>feed().catch(e=>{feedError=e;}),250);
  };
  feedTimer=setTimeout(()=>feed().catch(e=>{feedError=e;}),250);
  await waitFor(()=>checkpoint?.state==='STOPPED');await host.settled();
  assert.equal(submitCount,multiOps?2:1);assert.equal(await taskCount(),multiOps?2:1);assert.equal(await receiptCount(),multiOps?2:1);assert.equal(applied,multiOps?2:1);assert.equal(events.length,multiOps?7:4);assert.equal(postPhase,multiOps?6:4);assert(history.some(p=>p.reason==='SOURCE_OR_CONNECTION_UNAVAILABLE'));
  assert(outcomes.some(o=>o.reason==='NATIVE_VIRTUAL_WATER_SHORTFALL'));const done=outcomes.find(o=>o.status==='NATIVE_SIMULATED');assert(done);
  assert(history.some(p=>p.source_event_ref===events[2].soil&&p.state==='WAIT'));assert.equal(await actualCount(),startActual);assert.equal(await programCount(),startProgram);
  if(multiOps){
   const successful=outcomes.filter(o=>o.status==='NATIVE_SIMULATED');assert.equal(successful.length,2);
   assert.equal(new Set(successful.map(o=>o.receipt_fact_id)).size,2);assert.equal(new Set(successful.map(o=>o.operating_fact_id)).size,2);
   assert.equal(available,.30);assert.equal(successful.reduce((n,o)=>n+o.estimated_cost_minor,0),40);
   const budget=(await runtime.query("SELECT fact_id,record_json FROM public.facts WHERE source='fop/autonomous/native-daily-depth-reservation/test-only/v1' AND record_json#>>'{payload,field_id}'=$1",[field])).rows.map(r=>r.record_json.payload.body);
   assert.equal(budget.length,2);assert.equal(budget.reduce((n,r)=>n+r.reserved_micro_mm,0),20_000_000);assert(budget.every(r=>r.cap_micro_mm===20_000_000&&r.scope.program_fact_id===program.fact_id&&r.physical_execution===false));
   assert(!submitted.has(entries[2].plan.operation_plan_id));assert(outcomes.some(o=>o.reason==='NATIVE_DAILY_IRRIGATION_CAP_REACHED'));
   let durableEvidence;
   if(durable){
    assert.equal(restartCount,1);assert.deepEqual(await durable.readCheckpoint(),checkpoint);assert.equal(checkpoint.state,'STOPPED');
    const persisted=(await runtime.query("SELECT record_json FROM public.facts WHERE source='fop/autonomous/native-checkpoint/test-only/v1' AND record_json#>>'{payload,program_fact_id}'=$1",[program.fact_id])).rows.map(r=>r.record_json.payload.body.checkpoint).sort((a,b)=>a.revision-b.revision);
    assert.deepEqual(persisted,history);assert.equal(persisted.at(-1).next_check_at_ms,null);
    durableEvidence={status:'PASS_B13_NATIVE_DURABLE_HOST_RESTART_TEST_ONLY',host_restarts:restartCount,checkpoint_revision_count:persisted.length,first_readback_status:readStatus,terminal_state:checkpoint.state,actual_os_process_restart:false,action_authority:false};
   }
   const r={status:'PASS_FOP_B12_NATIVE_AUTONOMOUS_MULTI_OPERATION_DAILY_CAP_TEST_ONLY',...(durableEvidence?{durable_checkpoint:durableEvidence}:{}),manager_logged_out:true,interactive_operations_after_setup:0,actual_service_account:true,program_fact_id:program.fact_id,authorized_plans:planIds,native_task_count:2,native_receipt_count:2,automatic_followup_count:2,daily_cap_mm:20,reserved_depth_mm:20,third_plan_denied:true,simulated_water_m3:.20,simulated_cost_minor:40,remaining_virtual_water_m3:.30,actual_cost:null,actual_operating_fact_written:false,source_disconnect_and_recovery:true,owner_revocation_stopped:true,duplicate_event_no_duplicate_receipt:true,successful,budget,history,events,outcomes,test_only:true,physical_execution:false,production:false};
   console.log(JSON.stringify(r));await writeFile(process.env.FOP_B8_RECEIPT,JSON.stringify(r,null,2)+'\n');return;
  }
  const planHistory=history.filter(x=>x.plan_review).map(x=>x.plan_review);
  if(multiPlan){
   assert(planHistory.some(x=>x.lines.length>=2),'MULTIPLE_NATIVE_SCIENCE_REFERENCE_CANDIDATES_REQUIRED');
   assert(planHistory.some(x=>x.lines.some(l=>l.candidate_id==='N_BASE_REFERENCE'&&l.status==='HOLD_SHORTFALL')));
   assert(planHistory.some(x=>x.changes.some(c=>c.candidate_id==='N_BASE_REFERENCE'&&c.kind==='UPDATED')));
   assert(planHistory.some(x=>x.lines.some(l=>l.candidate_id==='IRRIGATION_REVIEW'&&l.status==='AWAIT_QUANTITY')));
   assert(planHistory.some(x=>x.changes.some(c=>c.candidate_id==='IRRIGATION_REVIEW'&&c.kind==='REMOVED')));
   assert(planHistory.every((x,i)=>x.program_fact_id===program.fact_id&&x.action_authority===false&&x.physical_execution===false&&x.test_only===true&&(i===0||x.revision>=planHistory[i-1].revision)));
   assert(planHistory.some((x,i)=>i>0&&x.revision===planHistory[i-1].revision&&x.changes.length===0));
   assert.equal(checkpoint.plan_review,null);assert.equal(checkpoint.last_plan_review,null);
   console.log('PASS_B9_NATIVE_SERVICE_MULTI_MEASURE_REFERENCE_REVISIONS_TEST_ONLY');
  }
  let draftEvidence=null;
  if(autoDrafts){
   const revisionRows=(await runtime.query("SELECT fact_id,record_json FROM public.facts WHERE source='fop/autonomous/reference-work-revision/test-only/v1' AND record_json#>>'{payload,program_fact_id}'=$1 ORDER BY (record_json#>>'{payload,body,revision}')::int",[program.fact_id])).rows;
   const revisions=revisionRows.map(x=>x.record_json.payload.body);
   console.log('TEST_ONLY_B10_DRAFT_REVISION_EVIDENCE',JSON.stringify({count:revisions.length,checkpoint_results:history.map(x=>x.draft_result?.status==='REFERENCE_DRAFT_HELD'?x.draft_result.reason:x.draft_result?.status??null)}));
   assert(revisions.length>=3,'AUTONOMOUS_WORK_DRAFT_REVISIONS_REQUIRED');assert.deepEqual(revisions.map(r=>r.revision),Array.from({length:revisions.length},(_,i)=>i+1));
   assert(revisions.some(r=>r.active.length>=2));assert(revisions.some(r=>r.superseded_work_ids.length>0));assert(revisions.some(r=>r.withdrawn_work_ids.length>0));
   const works=(await runtime.query("SELECT fact_id,record_json FROM public.facts WHERE source='manager/field-program/production-measure/v1' AND record_json#>>'{payload,program_id}'=$1",[permit.scope.program_id])).rows;
   const workIds=new Set(works.map(w=>w.fact_id));assert.equal(workIds.size,works.length);assert.equal(works.length,revisions.reduce((n,r)=>n+r.created_work_ids.length,0));
   for(const w of works){const p=w.record_json.payload,d=p.work_draft;assert.equal(p.created_by_principal_kind,'SERVICE_ACCOUNT');assert.equal(p.created_by_service_subject,cfg.autonomous.subject);assert.equal(d.need_source,'SCIENTIFIC_REFERENCE_CANDIDATE_AUTONOMOUS_DELEGATED');assert.equal(d.action_authority,false);assert.equal(d.production_eligible,false);assert.equal(d.program_fact_id,program.fact_id);assert.deepEqual(d.autonomous_creation.delegation_ref,draftPermit.grant_source_ref);}
   assert(revisions.every(r=>r.scope.program_fact_id===program.fact_id&&r.service_subject===cfg.autonomous.subject&&r.actual_operating_fact_written===false&&r.physical_execution===false&&r.action_authority===false));
   assert(!revisions.at(-1).active.some(w=>w.candidate_id==='IRRIGATION_REVIEW'));assert(revisions.at(-1).active.every(w=>workIds.has(w.work_id)));
   assert.equal(checkpoint.draft_result,null);assert.equal(await taskCount(),1);assert.equal(await receiptCount(),1);assert.equal(await actualCount(),startActual);
   draftEvidence={status:'PASS_B10_NATIVE_SERVICE_AUTONOMOUS_ORIGINAL_WORK_DRAFTS_TEST_ONLY',revision_count:revisions.length,work_draft_count:works.length,active_candidate_ids:revisions.at(-1).active.map(x=>x.candidate_id),reference_revisions:revisions,ordinary_service_write_denied:true,independent_draft_revocation_denied:true,actual_operating_fact_written:false,physical_execution:false};
   console.log(JSON.stringify(draftEvidence));
  }
  const result={status:'PASS_FOP_B8_NATIVE_AUTONOMOUS_EVENT_TO_ORIGINAL_RECEIPT_TEST_ONLY',...(draftEvidence?{autonomous_work_drafts:draftEvidence}:{}),...(referenceProjection?{autonomous_reference_read:referenceProjection}:{}),...(multiPlan?{multi_measure_plan_status:'PASS_B9_NATIVE_SERVICE_MULTI_MEASURE_REFERENCE_REVISIONS_TEST_ONLY',multi_measure_plan_history:planHistory}:{}),manager_logged_out:true,interactive_operations_after_setup:0,actual_service_account:true,autonomous_native_submit_count:submitCount,native_task_count:1,native_receipt_count:1,automatic_followup_count:applied,source_disconnect_and_recovery:true,duplicate_event_no_duplicate_receipt:true,owner_revocation_stopped:true,program_fact_id:program.fact_id,case_ref:permit.case_ref,operating_fact_id:done.operating_fact_id,receipt_fact_id:done.receipt_fact_id,simulated_water_m3:done.water_m3,simulated_cost_minor:done.estimated_cost_minor,remaining_virtual_water_m3:available,actual_cost:null,actual_operating_fact_written:false,history,events,outcomes,test_only:true,physical_execution:false,production:false};
  console.log(JSON.stringify(result));await writeFile(process.env.FOP_B8_RECEIPT,JSON.stringify(result,null,2)+'\n');
 }finally{if(feedTimer)clearTimeout(feedTimer);await host?.stop();identity.close();await telemetry.end();}
}
