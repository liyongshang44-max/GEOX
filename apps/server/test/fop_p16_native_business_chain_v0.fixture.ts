// Actual isolated Keycloak manager, FDW SQLite case, native Fastify and PostgreSQL.
// Test declarations are not field observations or scientific recommendations.
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {chromium} from '@playwright/test';
import {Pool} from 'pg';
import {createDatabasePool} from '../src/infra/database.js';
import {registerControlPlaneV1Routes} from '../src/domain/controlplane/task_service.js';
import {registerDecisionEngineV1Routes} from '../src/routes/decision_engine_v1.js';
import {registerAsExecutedV1Routes} from '../src/routes/as_executed_v1.js';
import {registerAcceptanceV1Routes} from '../src/routes/acceptance_v1.js';
import {registerFopManagerNativeReadTestOnlyV0} from '../src/routes/product_fop_v0.js';
import {registerEvidenceArtifactFromAsExecutedV1Routes} from '../src/routes/evidence_artifact_from_as_executed_v1.js';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {prepareRealManagerIdentity} from '../../../scripts/product/e2e01/fdw-real-manager.fixture.mjs';
import {registerManagerPilotModuleV1,type ManagerPilotCompositionV1} from '../src/modules/product/registerManagerPilotModuleV1.js';
import {createFopP16BusinessControlTestOnlyV0,registerApprovalRequestV1Routes} from '../src/routes/control_approval_request_v1.js';
import {registerOperationPlanV1Routes} from '../src/routes/control_operation_plan_v1.js';
import {registerAoActV1PrimaryRoutes} from '../src/routes/v1/ao_act.js';
import {registerOperatorDispatchActionRoutes} from '../src/routes/v1/operator_dispatch_actions.js';
import {prepareIrrigationExecutionTestOnlyV1,type IrrigationExecutionPreparationV1} from '../src/domain/controlplane/irrigation_action_mapping_v1.js';
import type {GeoxLandGrantV1} from '../src/auth/manager_authority_v1.js';
import {runFopNativeAutonomousDispatchFixtureV1} from './fop_p16_autonomous_native_dispatch_v1.fixture.mjs';
import {createIsolatedAutonomousKeycloakServiceIdentityV1} from '../../../scripts/product/e2e01/adr-formal-credential.mjs';
import {createManagerAutonomousServiceAuthorityV1,type AutonomousNativeDelegationV1} from '../src/auth/manager_autonomous_service_authority_v1.js';
import {createManagerProgramV1} from '../src/domain/program/manager_field_program_v1.js';
import {bindNativeSimulatedOperatingProgramV1,recordNativeSimulatedOperatingV1,type NativeSimulatedOperatingPermitV1} from '../src/domain/program/manager_native_simulated_operating_v1.js';
assert.equal(process.env.P6_TEST_ONLY,'1');assert.equal(process.env.FOP_B1_NATIVE_TEST_ONLY,'1');
assert.equal(process.env.GITHUB_REPOSITORY,'liyongshang44-max/farm-decision-workspace');
assert.equal(process.env.GITHUB_HEAD_REF,'acceptance/fop01b-native-b1-private');
const adminUrl=new URL(process.env.P6_TEST_DATABASE_URL!),runUrl=new URL(process.env.P6_TEST_RUNTIME_URL!);
assert.equal(adminUrl.hostname,'127.0.0.1');assert.equal(adminUrl.pathname,'/geox_p6_bc_native_test');assert.equal(adminUrl.username,'landos');
assert.equal(runUrl.host,adminUrl.host);assert.equal(runUrl.pathname,adminUrl.pathname);assert.equal(runUrl.username,'geox_runtime_v1');
const admin=new Pool({connectionString:adminUrl.href,max:1}),runtime=createDatabasePool(runUrl.href);
const app=Fastify({logger:false}),dir=await mkdtemp(join(tmpdir(),'fop-b1-'));
const cfg=JSON.parse(await readFile(process.env.GEOX_ISOLATED_KEYCLOAK_CONFIG!,'utf8'));
const real=await prepareRealManagerIdentity(cfg);
const field=real.field,scope={tenant_id:'p6_native_t',project_id:'p6_native_p',group_id:'p6_native_g',field_id:field};
const actor='fdw_'+real.subject,mapping='fdw-local-mapping-v1';
const b6=process.env.FOP_B6_SIMULATED_OPERATING_TEST_ONLY==='1';
const b7=process.env.FOP_B7_NATIVE_AUTONOMOUS_TEST_ONLY==='1';
const b8=process.env.FOP_B8_NATIVE_AUTONOMOUS_DISPATCH_TEST_ONLY==='1';
const b12=process.env.FOP_B12_NATIVE_MULTI_OPERATION_TEST_ONLY==='1';if(b12)assert(b8);
if(b8){assert.equal(b7,true);assert.ok(process.env.FOP_B8_RECEIPT);}
if(b7){assert.equal(b6,true);assert.ok(process.env.FOP_B7_RECEIPT);assert.ok(process.env.FDW_SERVICE_SOURCE);}
let allowCreate=false,readAllowed=true,businessActive=true,businessExpiry=Date.now()+600000,programWriteAllowed=b6;
const config:ManagerPilotCompositionV1={identity:real.identity,issuer:real.issuer,canonicalTenantRef:real.tenant,async resolveLandGrant({assertion,field_id,action}){
 if(assertion.subject!==real.subject||assertion.mapping_version!==mapping)return null;
 if(action==='CREATE_FIELD'?!allowCreate:field_id!==field||!readAllowed||!(action==='READ_FIELD_GEOMETRY'||b6&&(action==='READ_FIELD_PROGRAM'||programWriteAllowed&&['WRITE_FIELD_PROGRAM','CREATE_PLANNED_SEASON'].includes(action))))return null;
 const now=Date.now();return {status:'ACTIVE',issuer:real.issuer,subject:real.subject,canonical_tenant_ref:real.tenant,membership_ref:real.membership,mapping_version:mapping,source_ref:{...real.tenant,id:'private-b1-current-land-grant'},actor_id:actor,tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id,action,checked_at:new Date(now).toISOString(),valid_until:new Date(now+30000).toISOString()} as GeoxLandGrantV1;
}};
const authority=registerManagerPilotModuleV1(app,runtime,config);
const imp=(p:string)=>import(pathToFileURL(resolve(b7?process.env.FDW_SERVICE_SOURCE!:process.env.FDW_B1_SOURCE!,p)).href);
const {createManagerBusinessTestOnly}=await imp('src/manager-business-test-only.mjs');
const {registerManagerBusinessHttpTestOnly}=await imp('src/manager-business-http-test-only.mjs');
const bs={...scope,crop_cycle_id:'research-2027',canonical_tenant_ref:real.tenant};
const options={mode:'REAL_MANAGER_TEST_ONLY',dataDir:dir,formalIdentity:real.identity,managerAuthority:authority,scope:bs,resolveBusinessGrant:()=>({...bs,status:businessActive?'ACTIVE':'REVOKED',issuer:real.issuer,subject:real.subject,actor_id:actor,mapping_version:mapping,operations:['READ','PREPARE','DECIDE','OBSERVE'],valid_from:new Date(businessExpiry-600000).toISOString(),valid_until:new Date(businessExpiry).toISOString()})};
let business=createManagerBusinessTestOnly(options),managerCredential:string|null=null,authorizedReads=0;
registerManagerBusinessHttpTestOnly(app,{async invoke(v:any){const result=await business.invoke(v);if(v.method==='get')managerCredential=v.credential;return result;}});
const control=createFopP16BusinessControlTestOnlyV0(runtime,async(s,id)=>{
 assert.deepEqual(s,scope);assert.ok(managerCredential,'CURRENT_REAL_MANAGER_CREDENTIAL_REQUIRED');
 const actual=await business.invoke({credential:managerCredential,field_id:field,method:'get',args:[id]});authorizedReads++;
 return {source:'fdw.p16.actual-manager-read.test-only.v0',source_method:'FDW_P16_GET',scope:s,case:actual};
});
// No test-only endpoints are registered by the production application.
app.post('/isolated/b1/request',control.request);app.post('/isolated/b1/decide',control.decide);app.post('/isolated/b1/plan',control.plan);
registerApprovalRequestV1Routes(app,runtime);
const b2=process.env.FOP_B2_NATIVE_TEST_ONLY==='1';
const b3Preparation=process.env.FOP_B3_PREPARATION_TEST_ONLY==='1';
if(b3Preparation){assert.equal(b2,true);assert.ok(process.env.FOP_B3_PREPARATION_RECEIPT);}
const b3Intent=process.env.FOP_B3_INTENT_TEST_ONLY==='1';
const b3Outbox=process.env.FOP_B3_OUTBOX_TEST_ONLY==='1';
const b3Execution=process.env.FOP_B3_EXECUTOR_TEST_ONLY==='1';
if(b3Execution){assert.equal(b3Outbox,true);assert.ok(process.env.FOP_B3_EXECUTION_RECEIPT);}
const b4=process.env.FOP_B4_AS_EXECUTED_TEST_ONLY==='1';
const b5=process.env.FOP_B5_NATIVE_READ_TEST_ONLY==='1';
if(b6){assert.equal(b5,true);assert.equal(b4,true);assert.ok(process.env.FOP_B6_RECEIPT);}
const b3Failure=process.env.FOP_B3_FAILURE_CASE_TEST_ONLY==='1';
if(b3Failure){assert.equal(b3Execution,true);assert.equal(b4,false);assert.equal(b5,false);assert.ok(process.env.FOP_B3_FAILURE_RECEIPT);}
if(b5){assert.equal(b4,true);assert.ok(process.env.FOP_B5_RECEIPT);registerFopManagerNativeReadTestOnlyV0(app,runtime,authority,async(credential,s,id)=>{
 assert.deepEqual(s,scope);
 const actual=await business.invoke({credential,field_id:s.field_id,method:'get',args:[id]});
 return {source:'fdw.p16.actual-manager-read.test-only.v0',source_method:'FDW_P16_GET',scope:s,case:actual};
},{evidence_class:'TEST_ONLY',source_ref:'FOP_B5_DECLARED_CONTROLLED_COMPARISON_V1',pre_fraction:0.23,post_fraction:0.27,depth_top_cm:0,depth_bottom_cm:30,water_rate_eur_m3:2});}
if(b4){assert.equal(b3Execution,true);assert.ok(process.env.FOP_B4_RECEIPT);registerAsExecutedV1Routes(app,runtime);registerAcceptanceV1Routes(app,runtime);registerEvidenceArtifactFromAsExecutedV1Routes(app,runtime);}
const virtualConfiguration:IrrigationExecutionPreparationV1['configuration']={evidence_class:'TEST_ONLY',source_ref:'FOP_B3_VIRTUAL_GROSS_SCENARIO_V1',depth_basis:'GROSS_APPLIED',coverage:{...scope,kind:'ISOLATED_VIRTUAL_COVERAGE',coverage_ref:'fop-b3-virtual-10m2',area_m2:10},binding:{...scope,kind:'DECLARED_TEST_CONFIGURATION',binding_ref:'fop-b3-unqualified-virtual-binding-v1',device_id:'fop-b3-virtual-device',valve_id:'fop-b3-virtual-valve',adapter_type:'irrigation_simulator',flow_lpm:120},application_efficiency:null,efficiency_source_ref:null};
if(b3Outbox){assert.equal(b3Intent,true);assert.ok(process.env.FOP_B3_OUTBOX_RECEIPT);registerControlPlaneV1Routes(app,runtime,{fopIrrigationTestConfiguration:virtualConfiguration});registerDecisionEngineV1Routes(app,runtime);}
if(b3Intent){assert.equal(b3Preparation,true);assert.ok(process.env.FOP_B3_INTENT_RECEIPT);registerOperatorDispatchActionRoutes(app,runtime);}
if(b2){
 assert.equal(process.env.GEOX_RUNTIME_ENV,'test');
 assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
 assert.ok(process.env.FOP_B2_RECEIPT,'B2_RECEIPT_PATH_REQUIRED');
 registerOperationPlanV1Routes(app,runtime);
 registerAoActV1PrimaryRoutes(app,runtime);
}
const makeToken=(name:string,role:string,scopes:string[],allowed=[field],tenant=scope.tenant_id)=>({token:randomBytes(32).toString('hex'),token_id:'b1-token-'+name,actor_id:'b1-'+name,role,scopes,revoked:false,allowed_field_ids:allowed,...scope,tenant_id:tenant});
const requester=makeToken('requester','admin',['approval.request','approval.decide']);
const approver=makeToken('approver','approver',['approval.decide']);
const operator=makeToken('operator','operator',['operation.plan.create']);
const foreign=makeToken('foreign','admin',['approval.request'],[field],'other-tenant');
const transitioner=makeToken('transitioner','operator',['operation.plan.transition']);
const taskWriter=makeToken('task-writer','operator',['action.task.create']);
const foreignTask=makeToken('foreign-task','operator',['action.task.create'],[field],'other-tenant');
const dispatcher=makeToken('dispatch-intent','operator',['action.task.dispatch']);
const outboxWriter=makeToken('outbox-writer','admin',['ao_act.task.write','action.task.dispatch']);
const executor=makeToken('executor','executor',['action.task.dispatch','ao_act.receipt.write']);
const asExecutedWriter=makeToken('as-executed','operator',['ao_act.receipt.write']);
const acceptanceWriter=makeToken('acceptance','operator',['acceptance.evaluate']);
const evidenceWriter=makeToken('evidence','operator',['evidence.artifact.write']);
process.env.GEOX_TOKENS_JSON=JSON.stringify({version:'ao_act_tokens_v0',tokens:[requester,approver,operator,foreign,...(b2?[transitioner,taskWriter,foreignTask]:[]),...(b3Intent?[dispatcher]:[]),...(b3Outbox?[outboxWriter,executor]:[]),...(b4?[asExecutedWriter,acceptanceWriter,evidenceWriter]:[])]});
const base='/api/v1/manager/fields',root=base+'/'+field+'/business-cases';
const actual=async(method:string,url:string,body?:any)=>{const r=await real.request(method,url,body);assert.equal(r.statusCode,200,r.body);return r.json()};
const call=async(path:string,body:any,token?:string)=>{
 const r=await fetch('http://127.0.0.1:14175'+path,{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
 return {status:r.status,body:await r.json()};
};
const yes=async(path:string,body:any,token:string)=>{const x=await call(path,body,token);assert.equal(x.status,200,JSON.stringify(x.body));return x.body;};
const no=async(path:string,body:any,token?:string)=>{const x=await call(path,body,token);assert.ok([400,401,403,404,409].includes(x.status),JSON.stringify(x));return x;};
const snapshot=async()=> (await admin.query("SELECT fact_id,source,record_json FROM public.facts ORDER BY fact_id")).rows;
const downstream=async()=>{
 const rels=(await admin.query("SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename ~ '(task|dispatch|receipt|as_executed|acceptance|outcome|roi|field_memory|operation_plan_transition)' ORDER BY tablename")).rows;
 const out:Record<string,string>={};for(const {tablename} of rels){assert.match(tablename,/^[a-z0-9_]+$/);out[tablename]=(await admin.query('SELECT md5(coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text)::text,\'[]\')) AS h FROM public.'+tablename+' t')).rows[0].h;}return out;
};
async function caseWithDecision(id:string,decision:string,depth=12){
 const path=root+'/'+id;
 let c=await actual('POST',root,{id,field_id:field,crop_cycle_id:bs.crop_cycle_id,task_id:'P16-04',title:'B1 isolated business dose',proposal:'manual TEST_ONLY proposal',observations:[]});
 c=await actual('POST',path+'/workflow',{expected_version:c.version,workflow_data:{business_constraints:'TEST_ONLY manual business proposal; no device',unknown_conditions:'field observation and scientific qualification unknown',quantity:String(depth),unit:'mm',irrigation_method:'drip',zone:field,water_constraint:'TEST_ONLY',equipment_source:'no device',cost:'unknown',quantity_source_kind:'MANUAL',quantity_source:'manual test declaration',calculator_identity:'not applicable',method_version:'not applicable',input_sources:'none',calculated_at:'',evidence_refs:[]},case_refs:[],field_record_refs:[]});
 c=await actual('POST',path+'/alternatives',{expected_version:c.version,title:'B1 selected dose',proposal:'test-only manual '+depth+' mm',benefits:'test declaration',risks:'no field qualification',option_kind:'DOSE_OPTION',reason:'manual business test',quantity:String(depth),unit:'mm',irrigation_method:'drip',cost:'unknown',basis_refs:[]});
 const option=c.alternatives.at(-1);
 c=await actual('POST',path+'/review',{expected_version:c.version});assert.equal(c.review.status,'SUCCEEDED');
 c=await actual('POST',path+'/decision',{expected_version:c.version,decision,reason:'isolated business decision',selected_alternative_id:option.id});
 return actual('GET',path);
}
try{
 await real.start(app);allowCreate=true;
 await actual('POST',base,{field_id:field,name:'Private B1 reference field',area_ha:3.565839});allowCreate=false;
 // B6 opt-in is part of the same private CI only. At initial setup the
 // ordinary authenticated manager creates one original Test-only Program
 // on the exact existing field, with the FDW crop cycle as the season.
 let b6Program:any=null,b6Permit:NativeSimulatedOperatingPermitV1|null=null,b6Binding:string|null=null;
 const approved=await caseWithDecision('b1-approved','APPROVE'),deferred=await caseWithDecision('b1-deferred','DEFER'),mutable=await caseWithDecision('b1-mutable','APPROVE');
 business.close();business=createManagerBusinessTestOnly(options);
 const stored=await actual('GET',root+'/b1-approved');assert.deepEqual(stored.exact_ref,approved.exact_ref);assert.equal(stored.status,'APPROVED');
 const extraApproved=b12?[await caseWithDecision('b12-second-approved','APPROVE',8),await caseWithDecision('b12-cap-rejected','APPROVE',1)]:[];
 if(b6){
  // The E2E01 gateway intentionally denies R2 Program routes. Keep that
  // frozen grammar. The initial authorized setup calls the same existing
  // native domain transaction directly, using the real manager proof already
  // resolved by the original authenticated FDW Case GET. No additional route.
  assert(managerCredential);
  const write=await authority.authorize(managerCredential,field,'WRITE_FIELD_PROGRAM');
  const season=await authority.authorize(managerCredential,field,'CREATE_PLANNED_SEASON');
  assert.equal(write.actor_id,season.actor_id);assert.equal(write.credential_ref,season.credential_ref);assert.equal(write.tenant_id,season.tenant_id);
  const checkWrite=()=>authority.assertCurrent(write,field,'WRITE_FIELD_PROGRAM');
  const checkSeason=()=>authority.assertCurrent(season,field,'CREATE_PLANNED_SEASON');
  const period={start_date:new Date(Date.now()-86400000).toISOString().slice(0,10),end_date:new Date(Date.now()+60*86400000).toISOString().slice(0,10)};
  const c=await runtime.connect();
  try{
   await c.query('BEGIN');checkWrite();checkSeason();
   b6Program=await createManagerProgramV1(c,write,{request_id:'b6-native-original-program',season_id:bs.crop_cycle_id,crop_code:'CORN',name:'TEST_ONLY B6 original season program',create_planned_season:true,planned_season_period:period,
    goal_profile:{yield_priority:'medium',quality_priority:'medium',residue_priority:'medium',water_saving_priority:'high',cost_priority:'high'},
    // Only B8 has an explicit synthetic grain-maize production objective.
    // The native FAO56 reference requires the declared product type AND
    // covered area; the original B1–B7 business-only setup remains unknown.
    targets:b8?{yield_kg_per_ha:1000,seasonal_irrigation_mm:null,planned_area_ha:0.001,yield_target_basis:{product_type:'GRAIN_MAIZE',moisture_pct:null,semantics:'MANAGER_DECLARED_PRODUCTION_TARGET'}}:{yield_kg_per_ha:null,seasonal_irrigation_mm:null,planned_area_ha:null},
    constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:20,manual_approval_required_for:[],allow_night_irrigation:false},budget:null},checkWrite,undefined,checkSeason,season.grant_source_ref);
   checkWrite();checkSeason();await c.query('COMMIT');
  }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
  assert.equal(b6Program.payload.season_id,bs.crop_cycle_id);assert.equal(b6Program.payload.field_id,field);programWriteAllowed=false;
 }
 const before=await snapshot(),down=await downstream();
 assert.equal((await admin.query("SELECT to_regclass('public.operation_plan_index_v1') IS NOT NULL AS present")).rows[0].present,true);
 // Newly approved test window only; retain the full 600-second interval.
 const start=Date.now()+(b3Execution?30000:600000);
 const window={start_ts:start,end_ts:start+600000};
 const input={field_id:field,case_ref:stored.exact_ref,time_window:window};
 const badHash={...input,case_ref:{...input.case_ref,content_hash:'sha256:'+'0'.repeat(64)}};
 await no('/isolated/b1/request',input);await no('/isolated/b1/request',input,approver.token);await no('/isolated/b1/request',input,foreign.token);
 await no('/isolated/b1/request',badHash,requester.token);
 await no('/isolated/b1/request',{...input,case_ref:deferred.exact_ref},requester.token);
 await no('/isolated/b1/request',{...input,time_window:{start_ts:Date.now()-60000,end_ts:Date.now()-1000}},requester.token);
 await no('/isolated/b1/request',{...input,source:'verified'},requester.token);
 businessActive=false;await no('/isolated/b1/request',input,requester.token);businessActive=true;
 readAllowed=false;await no('/isolated/b1/request',input,requester.token);readAllowed=true;
 businessExpiry=Date.now()-1;await no('/isolated/b1/request',input,requester.token);businessExpiry=Date.now()+600000;
 assert.deepEqual(await snapshot(),before,'B1_DENIALS_MUTATED_FACTS');
 const reqs=await Promise.all([yes('/isolated/b1/request',input,requester.token),yes('/isolated/b1/request',input,requester.token)]);assert.equal(reqs[0].request_id,reqs[1].request_id);assert.equal(reqs[0].fact_id,reqs[1].fact_id);assert.deepEqual(reqs.map(x=>x.replayed).sort(),[false,true]);const req=reqs[0];
 const pending=(await admin.query('SELECT record_json FROM facts WHERE fact_id=$1',[req.fact_id])).rows[0].record_json.payload;
 assert.equal(pending.status,'PENDING');assert.equal(pending.proposal.meta.skip_auto_task_issue,true);assert.equal(pending.proposal.meta.allow_auto_task_issue,false);
 assert.deepEqual(pending.proposal.meta.fop_case_source.case_ref,stored.exact_ref);
 const decInput={...input,request_id:req.request_id,decision:'APPROVED',reason:'independent native review'};
 await no('/api/v1/approvals/approve',{request_id:req.request_id},approver.token);
 await no('/isolated/b1/decide',decInput,requester.token);
 await no('/isolated/b1/decide',{...decInput,time_window:{...window,end_ts:window.end_ts+1}},approver.token);
 const d=await yes('/isolated/b1/decide',decInput,approver.token);
 assert.equal((await yes('/isolated/b1/decide',decInput,approver.token)).decision_fact_id,d.decision_fact_id);
 const planInput={...input,request_id:req.request_id,decision_fact_id:d.decision_fact_id};
 await no('/isolated/b1/plan',planInput,approver.token);await no('/isolated/b1/plan',{...planInput,decision_fact_id:randomUUID()},operator.token);
 await no('/isolated/b1/plan',{...planInput,time_window:{...window,end_ts:window.end_ts+1}},operator.token);
 const h38=await no('/api/v1/operator/approval-decisions/'+d.decision_id+'/create-operation-plan',{...scope,zone_id:null,idempotency_key:'b1-not-recommendation',submission_reason:'reject B1 source in H38'},operator.token);
 assert.equal(h38.body.status,'REJECTED_NOT_RECOMMENDATION_DERIVED');
 businessActive=false;await no('/isolated/b1/plan',planInput,operator.token);businessActive=true;
 const plans=await Promise.all([yes('/isolated/b1/plan',planInput,operator.token),yes('/isolated/b1/plan',planInput,operator.token)]);
 const plan=plans[0];assert.deepEqual(plans.map(x=>x.replayed).sort(),[false,true]);assert.equal(plans[1].operation_plan_fact_id,plan.operation_plan_fact_id);
 const facts=await snapshot(),old=new Map(before.map(x=>[x.fact_id,x]));for(const row of facts)if(old.has(row.fact_id))assert.deepEqual(row,old.get(row.fact_id));const added=facts.filter(x=>!old.has(x.fact_id));
 assert.deepEqual(added.map(x=>x.record_json.type).sort(),['approval_request_v1','approval_request_v1','approval_decision_v1','fop_p16_approval_submission_v0','operation_plan_v1'].sort());
 const persisted=added.find(x=>x.fact_id===plan.operation_plan_fact_id)!.record_json.payload;
 assert.equal(persisted.status,'CREATED');assert.equal(persisted.recommendation_id,null);assert.equal(persisted.recommendation_fact_id,null);assert.deepEqual(persisted.business_case_source.case_ref,stored.exact_ref);
 assert.equal(persisted.approval_request_fact_id,req.fact_id);assert.equal(persisted.approval_decision_fact_id,d.decision_fact_id);assert.equal(persisted.parameters.irrigation_mm,12);assert.equal(persisted.irrigation_method,'drip');assert.deepEqual(persisted.time_window,window);assert.deepEqual(persisted.spatial_scope,{field_id:field,zone_id:null});
 const index=(await admin.query('SELECT * FROM public.operation_plan_index_v1 WHERE operation_plan_id=$1',[plan.operation_plan_id])).rows;assert.equal(index.length,1);assert.equal(index[0].source_fact_id,plan.operation_plan_fact_id);assert.equal(index[0].status,'CREATED');assert.equal(index[0].act_task_id,null);assert.equal(index[0].approval_decision_fact_id,d.decision_fact_id);
 // Another actual persisted case changes after native request; deny on reread.
 const mi={...input,case_ref:mutable.exact_ref};const mr=await yes('/isolated/b1/request',mi,requester.token);
 await actual('PATCH',root+'/b1-mutable',{expected_version:mutable.version,proposal:'revised TEST_ONLY',observations:[]});
 const preDeny=await snapshot();await no('/isolated/b1/decide',{...mi,request_id:mr.request_id,decision:'APPROVED',reason:'stale'},approver.token);assert.deepEqual(await snapshot(),preDeny);
 assert.deepEqual(await downstream(),down,'B1_DOWNSTREAM_TABLES_CHANGED');
 const receipt={status:'PASS_FOP_01B_B1_NATIVE_CASE_APPROVAL_CREATED_PLAN_TEST_ONLY',case_ref:stored.exact_ref,request_fact_id:req.fact_id,request_id:req.request_id,decision_fact_id:d.decision_fact_id,decision_id:d.decision_id,operation_plan_id:plan.operation_plan_id,operation_plan_fact_id:plan.operation_plan_fact_id,actual_fact_types:added.map(x=>x.record_json.type),index_status:index[0].status,fdw_authorized_reads:authorizedReads,denial_cases:['missing credential','scope','foreign','hash','DEFER','expired window','extra source field','FDW revoked','land revoked','grant expired','self approval','changed window','invalid decision fact','H38 rejection','stale modified persisted Case'],idempotent:true,downstream_tables_unchanged:Object.keys(down),production:false,action_authority:false};
 console.log(JSON.stringify(receipt));if(process.env.FOP_B1_RECEIPT)await writeFile(process.env.FOP_B1_RECEIPT,JSON.stringify(receipt,null,2)+'\n');
 if(b6){
  assert(b6Program&&managerCredential);
  b6Permit={purpose:'BIND_AND_READ_NATIVE_SIMULATED_OPERATING_TEST_ONLY',status:'ACTIVE',test_only:true,production_hold:true,physical_execution:false,scope:{...scope,season_id:bs.crop_cycle_id,program_id:b6Program.payload.program_id,program_fact_id:b6Program.fact_id},owner_actor_id:actor,approval_ref:'TEST_ONLY-b6-native-program-binding',valid_until_ms:businessExpiry,case_ref:stored.exact_ref,operation_plan_id:plan.operation_plan_id,operation_plan_fact_id:plan.operation_plan_fact_id,comparison:{evidence_class:'TEST_ONLY',source_ref:'FOP_B6_DECLARED_SCENARIO_PRICE_V1',pre_fraction:0.23,post_fraction:0.27,depth_top_cm:0,depth_bottom_cm:30,water_rate_eur_m3:2}};
  const b6Grant=await authority.authorize(managerCredential,field,'READ_FIELD_PROGRAM');
  const b6Ports={readCurrentPermit:()=>businessActive&&readAllowed?structuredClone(b6Permit):null,assertCurrentAuthority:()=>authority.assertCurrent(b6Grant,field,'READ_FIELD_PROGRAM'),readAuthorizedCase:async({scope:s,caseId:id}:any)=>({source:'fdw.p16.actual-manager-read.test-only.v0',source_method:'FDW_P16_GET',scope:s,case:await business.invoke({credential:managerCredential!,field_id:field,method:'get',args:[id]})})};
  const link=await bindNativeSimulatedOperatingProgramV1(runtime,b6Grant,b6Permit,b6Ports);b6Binding=link.binding_fact_id;assert.equal(link.idempotent_replay,false);
  assert.equal((await bindNativeSimulatedOperatingProgramV1(runtime,b6Grant,b6Permit,b6Ports)).idempotent_replay,true);
  await assert.rejects(bindNativeSimulatedOperatingProgramV1(runtime,b6Grant,{...b6Permit,scope:{...b6Permit.scope,program_fact_id:'wrong-version'}},b6Ports),/PERMIT_DENIED/);
 }
 if(b8){
  // B8 is a separate private sandbox run, not a substitute for B1–B7
  // positive and negative suite. Initial manager goal and one-time plan
  // approval already exist; the host owns subsequent native operations.
  assert(b6Permit&&b6Binding&&b6Program&&managerCredential);
  const extraOperations=[];
  if(b12){
   // Initial owner authorizes a finite TEST_ONLY envelope of three exact
   // native plans. Further source-triggered selection requires no manager.
   // Third plan individually valid but exceeds cumulative 20 mm daily cap.
   for(const [i,caseRecord] of extraApproved.entries()){
    const extraWindow={start_ts:window.start_ts+(i===0?60000:100000),end_ts:window.end_ts};
    const requestInput={field_id:field,case_ref:caseRecord.exact_ref,time_window:extraWindow};
    const rq=await yes('/isolated/b1/request',requestInput,requester.token);
    const decision=await yes('/isolated/b1/decide',{...requestInput,request_id:rq.request_id,decision:'APPROVED',reason:'initial isolated operation envelope'},approver.token);
    const extraPlan=await yes('/isolated/b1/plan',{...requestInput,request_id:rq.request_id,decision_fact_id:decision.decision_fact_id},operator.token);
    assert(managerCredential);
    const extraPermit:NativeSimulatedOperatingPermitV1={...b6Permit,approval_ref:'TEST_ONLY-b12-native-envelope-'+i,case_ref:caseRecord.exact_ref,operation_plan_id:extraPlan.operation_plan_id,operation_plan_fact_id:extraPlan.operation_plan_fact_id};
    const grant=await authority.authorize(managerCredential,field,'READ_FIELD_PROGRAM');
    const ports={readCurrentPermit:()=>businessActive&&readAllowed?structuredClone(extraPermit):null,assertCurrentAuthority:()=>authority.assertCurrent(grant,field,'READ_FIELD_PROGRAM'),readAuthorizedCase:async({scope:s,caseId:id}:any)=>({source:'fdw.p16.actual-manager-read.test-only.v0',source_method:'FDW_P16_GET',scope:s,case:await business.invoke({credential:managerCredential!,field_id:field,method:'get',args:[id]})})};
    const bound=await bindNativeSimulatedOperatingProgramV1(runtime,grant,extraPermit,ports);
    extraOperations.push({plan:extraPlan,permit:extraPermit,window:extraWindow,stored:caseRecord,bindingId:bound.binding_fact_id});
   }
  }
  await runFopNativeAutonomousDispatchFixtureV1({cfg,real,scope,field,actor,mapping,admin,runtime,program:b6Program,permit:b6Permit,plan,window,virtualConfiguration,stored,options,bindingId:b6Binding,extraOperations,createManagerBusinessTestOnly,replaceBusiness:(next:any)=>{business.close();business=next;},clearManagerCredential:()=>{managerCredential=null;},yes,tokens:{transitioner,taskWriter,dispatcher,outboxWriter,executor,asExecutedWriter,acceptanceWriter}});
 }else if(b2){
  // Continue from the actual B1 case/plan in the same running app and database.
  // No synthetic plan, approval or task rows; all writes below use native HTTP.
  const identity=(await runtime.query("SELECT current_database() AS db,current_user AS principal,pg_catalog.has_schema_privilege(current_user,'public','CREATE') AS can_create")).rows[0];
  assert.deepEqual(identity,{db:'geox_p6_bc_native_test',principal:'geox_runtime_v1',can_create:false});
  assert.equal(taskWriter.scopes.includes('action.task.dispatch'),false);
  assert.equal(taskWriter.scopes.includes('action.receipt.submit'),false);
  const transitionPath='/api/v1/operator/operation-plans/'+plan.operation_plan_id+'/transition';
  const taskPath='/api/v1/actions/task/from-operation-plan';
  const transitionBody={...scope,zone_id:null,operator_id:transitioner.actor_id,idempotency_key:'b2-transition-approved',transition_reason:'isolated native B2 transition',source_status:'CREATED',target_status:'APPROVED'};
  const taskBody={...scope,zone_id:null,operation_plan_id:plan.operation_plan_id,operator_id:taskWriter.actor_id,idempotency_key:'b2-task-exact',projection_reason:'isolated native B2 task projection'};
  const readIndex=async()=>{const rows=(await admin.query('SELECT * FROM public.operation_plan_index_v1 WHERE operation_plan_id=$1',[plan.operation_plan_id])).rows;assert.equal(rows.length,1);return rows[0];};
  const planFacts=async()=> (await admin.query("SELECT fact_id,source,record_json FROM public.facts WHERE record_json::jsonb#>>'{payload,operation_plan_id}'=$1 ORDER BY fact_id",[plan.operation_plan_id])).rows;
  const blockedFacts=async()=> (await snapshot()).filter(x=>/(dispatch|receipt|as_executed|acceptance|outcome|roi|field_memory)/i.test(x.record_json.type));
  const b2Down=await downstream(),b2Blocked=await blockedFacts();
  const denied=async(path:string,body:any,token:string|undefined,expected?:string)=>{
   const x=await call(path,body,token);
   assert.ok([400,401,403,404,409].includes(x.status)||(x.status===200&&x.body.ok===false),JSON.stringify(x));
   if(expected)assert.equal(x.body.status,expected,JSON.stringify(x));
   return x;
  };
  const initialFacts=await planFacts(),initialIndex=await readIndex();
  assert.equal(initialIndex.status,'CREATED');assert.equal(initialIndex.source_fact_id,plan.operation_plan_fact_id);
  await denied(transitionPath,transitionBody,operator.token);
  await denied(taskPath,taskBody,approver.token);
  await denied(taskPath,taskBody,taskWriter.token,'REJECTED_OPERATION_PLAN_NOT_READY');
  assert.deepEqual(await planFacts(),initialFacts);assert.deepEqual(await readIndex(),initialIndex);
  const approvedTransition=await yes(transitionPath,transitionBody,transitioner.token);
  assert.equal(approvedTransition.status,'OPERATION_PLAN_TRANSITION_RECORDED');
  assert.equal(approvedTransition.operation_plan_fact_id,plan.operation_plan_fact_id);
  assert.equal((await readIndex()).status,'APPROVED');
  assert.equal((await readIndex()).source_fact_id,approvedTransition.operation_plan_transition_fact_id);
  const readyTransition=await yes(transitionPath,{...transitionBody,source_status:'APPROVED',target_status:'READY',idempotency_key:'b2-transition-ready'},transitioner.token);
  assert.equal(readyTransition.status,'OPERATION_PLAN_TRANSITION_RECORDED');
  const readyIndex=await readIndex();
  assert.equal(readyIndex.status,'READY');assert.equal(readyIndex.source_fact_id,readyTransition.operation_plan_transition_fact_id);assert.equal(readyIndex.act_task_id,null);
  const beforeTask=await planFacts();
  await denied(taskPath,taskBody,undefined);
  await denied(taskPath,taskBody,transitioner.token);
  await denied(taskPath,taskBody,foreignTask.token);
  await denied(taskPath,{...taskBody,field_id:'foreign-field'},taskWriter.token,'REJECTED_OPERATION_PLAN_NOT_FOUND');
  assert.deepEqual(await planFacts(),beforeTask);assert.deepEqual(await readIndex(),readyIndex);
  const task=await yes(taskPath,taskBody,taskWriter.token);
  assert.equal(task.status,'AO_ACT_TASK_PROJECTED');assert.equal(task.task_created,true);
  assert.equal(task.dispatch_created,false);assert.equal(task.receipt_created,false);
  assert.equal(task.operation_plan_fact_id,plan.operation_plan_fact_id);
  assert.equal(task.operation_plan_index_source_fact_id,readyTransition.operation_plan_transition_fact_id);
  const taskFacts=await planFacts();
  const rows=taskFacts.filter(x=>x.record_json.type==='ao_act_task_v0');
  assert.equal(rows.length,1);assert.equal(rows[0].fact_id,task.ao_act_task_fact_id);
  const t=rows[0].record_json.payload;
  assert.equal(t.act_task_id,task.act_task_id);
  assert.equal(t.operation_plan_id,plan.operation_plan_id);assert.equal(t.approval_request_id,req.request_id);
  for(const [k,v] of Object.entries(scope))assert.equal(t[k],v);
  assert.equal(t.action_type,'IRRIGATE');assert.deepEqual(t.parameters,persisted.parameters);
  assert.deepEqual(t.target,persisted.target);assert.deepEqual(t.time_window,persisted.time_window);
  assert.equal(t.issuer.id,taskWriter.actor_id);
  assert.equal(t.meta.operation_plan_fact_id,plan.operation_plan_fact_id);
  assert.equal(t.meta.approval_request_fact_id,persisted.approval_request_transition_fact_id);
  assert.equal(t.meta.approval_decision_fact_id,d.decision_fact_id);
  assert.equal(t.meta.recommendation_id,null);assert.equal(t.meta.recommendation_fact_id,null);
  const transitions=taskFacts.filter(x=>x.record_json.type==='operation_plan_transition_v1');
  assert.equal(transitions.length,2);
  for(const [status,predecessor,res] of [['APPROVED','CREATED',approvedTransition],['READY','APPROVED',readyTransition]] as const){
   const row=transitions.find(x=>x.fact_id===res.operation_plan_transition_fact_id);
   assert.ok(row);const p=row.record_json.payload;assert.equal(p.status,status);assert.equal(p.from_status,predecessor);
   assert.equal(p.approval_request_id,req.request_id);assert.equal(p.decision_fact_id,d.decision_fact_id);
  }
  const submissions=taskFacts.filter(x=>x.record_json.type==='operator_operation_plan_task_projection_submission_v1');
  assert.equal(submissions.length,1);assert.equal(submissions[0].record_json.payload.ao_act_task_fact_id,rows[0].fact_id);
  const finalIndex=await readIndex();
  assert.equal(finalIndex.status,'READY');assert.equal(finalIndex.act_task_id,t.act_task_id);assert.equal(finalIndex.source_fact_id,rows[0].fact_id);assert.equal(finalIndex.receipt_fact_id,null);
  const duplicate=await yes(taskPath,taskBody,taskWriter.token);assert.equal(duplicate.status,'REJECTED_DUPLICATE');assert.equal(duplicate.task_created,false);
  await denied(taskPath,{...taskBody,idempotency_key:'b2-second-key'},taskWriter.token,'REJECTED_TASK_ALREADY_CREATED');
  assert.deepEqual(await planFacts(),taskFacts);assert.deepEqual(await readIndex(),finalIndex);
  assert.deepEqual(await blockedFacts(),b2Blocked,'B2_EXECUTION_FACTS_CHANGED');
  const afterDown=await downstream();
  const unchanged=Object.keys(b2Down).filter(k=>!/(operation_plan_transition|task)/.test(k));
  for(const k of unchanged)assert.equal(afterDown[k],b2Down[k],'B2_DOWNSTREAM_TABLE_CHANGED:'+k);
  const b2Receipt={status:'PASS_FOP_01B_B2_NATIVE_PLAN_TASK_PERSISTENCE_TEST_ONLY',case_ref:stored.exact_ref,request_id:req.request_id,request_fact_id:req.fact_id,decision_fact_id:d.decision_fact_id,operation_plan_id:plan.operation_plan_id,operation_plan_fact_id:plan.operation_plan_fact_id,approved_transition_fact_id:approvedTransition.operation_plan_transition_fact_id,ready_transition_fact_id:readyTransition.operation_plan_transition_fact_id,task_fact_id:rows[0].fact_id,task_projection_fact_id:submissions[0].fact_id,act_task_id:t.act_task_id,index_status:finalIndex.status,index_source_fact_id:finalIndex.source_fact_id,field_id:t.field_id,parameters:t.parameters,time_window:t.time_window,irrigation_method:persisted.irrigation_method,task_count:rows.length,duplicate_status:duplicate.status,denial_cases:['missing token','plan create only cannot transition','approver cannot create task','not ready','transition only cannot create task','foreign tenant','foreign field','second task key'],downstream_tables_unchanged:unchanged,runtime_principal:identity.principal,production:false,action_authority:false,dispatch_created:false,receipt_created:false};
  console.log(JSON.stringify(b2Receipt));await writeFile(process.env.FOP_B2_RECEIPT!,JSON.stringify(b2Receipt,null,2)+'\n');
  if(b3Preparation){
   // Explicit virtual scenario, not the actual reference field area or equipment.
   // The historical Case does not establish the gross/effective depth basis.
   // The scenario declaration is not an amendment to the approved Case.
   const actualTaskRows=(await admin.query("SELECT fact_id,record_json FROM facts WHERE fact_id=$1 AND record_json::jsonb->>'type'='ao_act_task_v0'",[b2Receipt.task_fact_id])).rows;
   assert.equal(actualTaskRows.length,1);
   const actualTask=actualTaskRows[0].record_json.payload;
   assert.equal(actualTask.act_task_id,b2Receipt.act_task_id);
   assert.deepEqual(actualTask.parameters,persisted.parameters);
   assert.deepEqual(actualTask.time_window,persisted.time_window);
   const configuration:IrrigationExecutionPreparationV1['configuration']={
    evidence_class:'TEST_ONLY',source_ref:'FOP_B3_VIRTUAL_GROSS_SCENARIO_V1',
    depth_basis:'GROSS_APPLIED',
    coverage:{...scope,kind:'ISOLATED_VIRTUAL_COVERAGE',coverage_ref:'fop-b3-virtual-10m2',area_m2:10},
    binding:{...scope,kind:'DECLARED_TEST_CONFIGURATION',binding_ref:'fop-b3-unqualified-virtual-binding-v1',device_id:'fop-b3-virtual-device',valve_id:'fop-b3-virtual-valve',adapter_type:'irrigation_simulator',flow_lpm:120},
    application_efficiency:null,efficiency_source_ref:null
   };
   const source:IrrigationExecutionPreparationV1={task:actualTask,task_fact_id:actualTaskRows[0].fact_id,configuration};
   const pre=await snapshot(),downBefore=await downstream(),now=Date.now();
   const prepared=prepareIrrigationExecutionTestOnlyV1(source,now);
   assert.equal(prepared.status,'PREPARED_TEST_CONFIGURATION');if(prepared.status!=='PREPARED_TEST_CONFIGURATION')throw Error('PREPARATION_REJECTED');
   assert.equal(prepared.approved_depth_mm,12);assert.equal(prepared.gross_target_l,120);assert.equal(prepared.planned_duration_sec,60);
   assert.equal(prepared.effective_target_l,null);assert.equal(prepared.actual_metered_volume_l,null);
   assert.equal(prepared.declared_test_binding.authority_verified,false);assert.equal(prepared.dispatch_authority,false);
   assert.deepEqual(prepared.approved_window,window);assert.equal(prepared.source_task_fact_id,b2Receipt.task_fact_id);
   const rejection=(overrides:Partial<IrrigationExecutionPreparationV1['configuration']>,reason:string,at=now)=>{
    const result=prepareIrrigationExecutionTestOnlyV1({...source,configuration:{...configuration,...overrides}},at);
    assert.equal(result.status,'REJECTED');if(result.status==='REJECTED')assert.equal(result.reason,reason);
   };
   rejection({binding:{...configuration.binding,field_id:'foreign-field'}},'SCOPE_MISMATCH');
   rejection({depth_basis:'EFFECTIVE_INFILTRATION'},'EFFICIENCY_REQUIRED');
   rejection({binding:{...configuration.binding,flow_lpm:1}},'INSUFFICIENT_APPROVED_WINDOW');
   rejection({},'APPROVED_WINDOW_EXPIRED',window.end_ts);
   rejection({application_efficiency:1.2,efficiency_source_ref:'invalid'},'INVALID_QUANTITY');
   const net=prepareIrrigationExecutionTestOnlyV1({...source,configuration:{...configuration,depth_basis:'EFFECTIVE_INFILTRATION',application_efficiency:0.8,efficiency_source_ref:'FOP_B3_VIRTUAL_EFFICIENCY_SCENARIO_V1'}},now);
   assert.equal(net.status,'PREPARED_TEST_CONFIGURATION');if(net.status!=='PREPARED_TEST_CONFIGURATION')throw Error('NET_SCENARIO_REJECTED');
   assert.equal(net.gross_target_l,150);assert.equal(net.effective_target_l,120);assert.equal(net.planned_duration_sec,75);
   assert.deepEqual(await snapshot(),pre,'B3_PREPARATION_MUTATED_FACTS');assert.deepEqual(await downstream(),downBefore);assert.deepEqual(await readIndex(),finalIndex);
   const b3Receipt={status:'PASS_FOP_01B_B3_IRRIGATION_PREPARATION_TEST_ONLY',case_ref:stored.exact_ref,operation_plan_fact_id:plan.operation_plan_fact_id,task_fact_id:b2Receipt.task_fact_id,act_task_id:b2Receipt.act_task_id,configuration,prepared,effective_depth_scenario:{gross_target_l:net.gross_target_l,effective_target_l:net.effective_target_l,planned_duration_sec:net.planned_duration_sec},denial_cases:['foreign field','missing efficiency','insufficient flow/window','expired window','invalid efficiency'],business_depth_basis_authority:'UNRESOLVED',native_device_binding:'UNVERIFIED',production:false,action_authority:false,dispatch_created:false,receipt_created:false};
   console.log(JSON.stringify(b3Receipt));await writeFile(process.env.FOP_B3_PREPARATION_RECEIPT!,JSON.stringify(b3Receipt,null,2)+'\n');
   if(b3Intent){
    // Native operator intent is distinct from device delivery or acknowledgement.
    // This stage never calls the device dispatcher or simulator and never writes
    // a receipt. The persisted Task has no qualified executable device binding.
    assert.equal(dispatcher.scopes.length,1);
    assert.equal(dispatcher.scopes[0],'action.task.dispatch');
    assert.notEqual(dispatcher.actor_id,taskWriter.actor_id);
    assert.ok(!actualTask.meta?.device_id,'UNEXPECTED_EXECUTABLE_DEVICE_BINDING');
    const nativeIntentPath='/api/v1/operator/dispatch/'+encodeURIComponent(actualTask.act_task_id)+'/dispatch';
    const beforeIntent=await snapshot(),beforeTables=await downstream(),beforeIndex=await readIndex();
    const intentBody={note:'TEST_ONLY native dispatch intent; no physical delivery'};
    for(const token of [undefined,taskWriter.token,approver.token,operator.token]){
     const deny=await call(nativeIntentPath,intentBody,token);
     assert.ok([401,403].includes(deny.status),JSON.stringify(deny));
    }
    assert.deepEqual(await snapshot(),beforeIntent,'UNAUTHORIZED_INTENT_MUTATED_FACTS');
    const intent=await yes(nativeIntentPath,intentBody,dispatcher.token);
    assert.equal(intent.ok,true);
    assert.equal(intent.target_id,actualTask.act_task_id);
    assert.equal(intent.status_after,'DISPATCH_REQUESTED');
    const first=await snapshot();
    const priorIds=new Set(beforeIntent.map(x=>x.fact_id));
    const created=first.filter(x=>!priorIds.has(x.fact_id));
    assert.deepEqual(created.map(x=>x.record_json.type).sort(),['ao_act_dispatch_v1','operator_action_audit_v1'].sort());
    const dispatchFact=created.find(x=>x.record_json.type==='ao_act_dispatch_v1')!;
    const auditFact=created.find(x=>x.record_json.type==='operator_action_audit_v1')!;
    const dp=dispatchFact.record_json.payload,ap=auditFact.record_json.payload;
    assert.equal(dp.task_fact_id,b2Receipt.task_fact_id);
    assert.equal(dp.act_task_id,b2Receipt.act_task_id);
    assert.equal(dp.operation_plan_id,plan.operation_plan_id);
    assert.equal(dp.actor_id,dispatcher.actor_id);
    assert.equal(dp.status,'DISPATCH_REQUESTED');
    assert.equal(dp.dispatch_intent,true);
    assert.equal(dp.delivery_confirmed,false);
    assert.equal(dp.acknowledgement_confirmed,false);
    assert.equal(ap.audit_id,intent.audit_id);
    assert.equal(ap.actor_id,dispatcher.actor_id);
    assert.equal(ap.result,'SUCCESS');
    assert.deepEqual(await readIndex(),beforeIndex);
    assert.deepEqual(await downstream(),beforeTables,'INTENT_CHANGED_DOWNSTREAM_TABLES');
    const repeated=await call(nativeIntentPath,intentBody,dispatcher.token);
    assert.equal(repeated.status,409,JSON.stringify(repeated));
    assert.equal(repeated.body.ok,false);
    assert.equal(repeated.body.error_code,'INVALID_STATE');
    const second=await snapshot();
    const firstIds=new Set(first.map(x=>x.fact_id));
    const repeatedFacts=second.filter(x=>!firstIds.has(x.fact_id));
    assert.deepEqual(repeatedFacts.map(x=>x.record_json.type),['operator_action_audit_v1']);
    assert.equal(repeatedFacts[0].record_json.payload.result,'FAILED');
    const dispatches=second.filter(x=>x.record_json.type==='ao_act_dispatch_v1'&&x.record_json.payload.act_task_id===actualTask.act_task_id);
    assert.equal(dispatches.length,1);
    assert.deepEqual(await readIndex(),beforeIndex);
    assert.deepEqual(await downstream(),beforeTables);
    const intentReceipt={status:'PASS_FOP_01B_B3_NATIVE_DISPATCH_INTENT_ONLY',case_ref:stored.exact_ref,task_fact_id:b2Receipt.task_fact_id,act_task_id:b2Receipt.act_task_id,operation_plan_fact_id:plan.operation_plan_fact_id,dispatch_intent_fact_id:dispatchFact.fact_id,audit_fact_id:auditFact.fact_id,duplicate_audit_fact_id:repeatedFacts[0].fact_id,dispatch_intent_count:dispatches.length,dispatch_intent_status:dp.status,delivery_confirmed:false,acknowledgement_confirmed:false,receipt_created:false,device_binding:'UNVERIFIED',actual_metered_volume_l:null,denial_count:4,duplicate_http_status:repeated.status,production:false,action_authority:false,physical_execution:false};
    console.log(JSON.stringify(intentReceipt));
    await writeFile(process.env.FOP_B3_INTENT_RECEIPT!,JSON.stringify(intentReceipt,null,2)+'\n');
    if(b3Outbox){
     // Platform-owned seed of explicit virtual fixture inputs only. No device
     // credential, physical command, synthetic dispatch or receipt is written.
     // The existing device and binding indexes are the native lookup authority.
     const nativeDispatchPath='/api/v1/ao-act/tasks/'+encodeURIComponent(actualTask.act_task_id)+'/dispatch';
     const nativeBody={tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,command_id:actualTask.act_task_id};
     const prior=await snapshot();
     for(const token of [undefined,taskWriter.token,approver.token,dispatcher.token]){
      const deny=await call(nativeDispatchPath,nativeBody,token);
      assert.ok([401,403].includes(deny.status),JSON.stringify(deny));
     }
     const unbound=await call(nativeDispatchPath,nativeBody,outboxWriter.token);
     assert.equal(unbound.status,409,JSON.stringify(unbound));assert.equal(unbound.body.error,'FOP_OUTBOX_VIRTUAL_BINDING_REQUIRED');
     assert.deepEqual(await snapshot(),prior);
     const deviceId=virtualConfiguration.binding.device_id,bindTs=Date.now();
     assert.equal((await admin.query('SELECT count(*)::int AS n FROM device_index_v1 WHERE tenant_id=$1 AND device_id=$2',[scope.tenant_id,deviceId])).rows[0].n,0);
     await admin.query("INSERT INTO device_index_v1(tenant_id,device_id,display_name,device_mode,created_ts_ms,last_credential_id,last_credential_status) VALUES($1,$2,'TEST_ONLY virtual irrigation device','simulator',$3,NULL,NULL)",[scope.tenant_id,deviceId,bindTs]);
     await admin.query('INSERT INTO device_binding_index_v1(tenant_id,device_id,field_id,bound_ts_ms) VALUES($1,$2,$3,$4)',[scope.tenant_id,deviceId,field,bindTs]);
     const bindingRows=(await runtime.query("SELECT d.device_id,d.device_mode,b.field_id,b.bound_ts_ms FROM device_index_v1 d JOIN device_binding_index_v1 b USING(tenant_id,device_id) WHERE d.tenant_id=$1 AND d.device_id=$2",[scope.tenant_id,deviceId])).rows;
     assert.equal(bindingRows.length,1);assert.equal(bindingRows[0].device_mode,'simulator');assert.equal(bindingRows[0].field_id,field);
     const override=await call(nativeDispatchPath,{...nativeBody,adapter_hint:'mqtt'},outboxWriter.token);
     assert.equal(override.status,400,JSON.stringify(override));assert.equal(override.body.error,'FOP_OUTBOX_OVERRIDE_DENIED');
     assert.deepEqual(await snapshot(),prior);
     const dispatched=await yes(nativeDispatchPath,nativeBody,outboxWriter.token);
     assert.equal(dispatched.ok,true);assert.equal(dispatched.already_queued,false);assert.equal(dispatched.device_id,deviceId);
     const afterDispatch=await snapshot();
     const outbox=afterDispatch.find(x=>x.fact_id===dispatched.outbox_fact_id);
     assert.ok(outbox);assert.equal(outbox.source,'api/v1/ao-act/dispatches');assert.equal(outbox.record_json.type,'ao_act_dispatch_outbox_v1');
     const op=outbox.record_json.payload;
     assert.equal(op.task_fact_id,b2Receipt.task_fact_id);assert.equal(op.dispatch_intent_fact_id,dispatchFact.fact_id);
     assert.equal(op.ready_transition_fact_id,b2Receipt.ready_transition_fact_id);assert.equal(op.adapter_hint,'irrigation_simulator');
     const prep=op.irrigation_execution_preparation_v1;
     assert.equal(prep.prepared.gross_target_l,120);assert.equal(prep.prepared.planned_duration_sec,60);
     assert.equal(prep.prepared.actual_metered_volume_l,null);assert.deepEqual(prep.configuration,virtualConfiguration);
     assert.equal(prep.native_virtual_binding.field_id,field);assert.equal(prep.native_virtual_binding.device_id,deviceId);
     const q=(await runtime.query('SELECT * FROM dispatch_queue_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND act_task_id=$4',[scope.tenant_id,scope.project_id,scope.group_id,actualTask.act_task_id])).rows;
     assert.equal(q.length,1);assert.equal(q[0].state,'READY');assert.equal(q[0].outbox_fact_id,outbox.fact_id);assert.equal(q[0].task_fact_id,b2Receipt.task_fact_id);
     assert.equal(q[0].device_id,deviceId);assert.equal(q[0].adapter_hint,'irrigation_simulator');assert.equal(q[0].receipt_fact_id,null);
     const idx=await readIndex();assert.equal(idx.status,'DISPATCHED');assert.equal(idx.source_fact_id,dispatched.operation_plan_update_fact_id);
     assert.deepEqual(afterDispatch.find(x=>x.fact_id===b2Receipt.task_fact_id),prior.find(x=>x.fact_id===b2Receipt.task_fact_id));
     const replay=await yes(nativeDispatchPath,nativeBody,outboxWriter.token);assert.equal(replay.already_queued,true);assert.equal(replay.outbox_fact_id,outbox.fact_id);
     assert.deepEqual(await snapshot(),afterDispatch);
     // Exercise the actual native simulator entry, which must refuse an
     // undelivered outbox. The next stage must obtain delivery from Executor.
     const premature=await call('/api/v1/simulators/irrigation/execute',{...nativeBody,act_task_id:actualTask.act_task_id,task_id:actualTask.act_task_id,parameters:actualTask.parameters},executor.token);
     assert.equal(premature.status,409,JSON.stringify(premature));assert.equal(premature.body.error,'FOP_SIMULATOR_NATIVE_DELIVERY_REQUIRED');
     assert.deepEqual(await snapshot(),afterDispatch);
     const receipt={status:'PASS_FOP_01B_B3_NATIVE_OUTBOX_BINDING_TEST_ONLY',case_ref:stored.exact_ref,task_fact_id:b2Receipt.task_fact_id,operation_plan_fact_id:plan.operation_plan_fact_id,act_task_id:actualTask.act_task_id,outbox_fact_id:outbox.fact_id,dispatch_fact_id:dispatched.dispatch_fact_id,dispatch_intent_fact_id:dispatchFact.fact_id,ready_transition_fact_id:b2Receipt.ready_transition_fact_id,device_binding_source:'ISOLATED_PLATFORM_FIXTURE_NATIVE_INDEX',device_binding:bindingRows[0],prepared:prep.prepared,queue_state:q[0].state,duplicate_outbox_id:replay.outbox_fact_id,simulator_premature_rejection:premature.body.error,receipt_created:false,physical_execution:false,production:false};
     console.log(JSON.stringify(receipt));await writeFile(process.env.FOP_B3_OUTBOX_RECEIPT!,JSON.stringify(receipt,null,2)+'\n');
     if(b3Execution){
      // Wait for the NEW native approved window, not an altered historical plan.
      const delay=Math.max(0,window.start_ts-Date.now());
      assert.ok(delay<=30000,'FOP_B3_APPROVED_WINDOW_WAIT_BOUND');
      const deadline=performance.now()+delay+2000;
      while(Date.now()<window.start_ts&&performance.now()<deadline)await new Promise(r=>setTimeout(r,Math.max(1,window.start_ts-Date.now())));
      assert.ok(Date.now()>=window.start_ts&&Date.now()+60000<=window.end_ts);
      const preExecution=await snapshot();
      const execPath=resolve('apps/executor/dist/run_dispatch_once.js');
      const childEnv:NodeJS.ProcessEnv={
       PATH:process.env.PATH,HOME:process.env.HOME,NODE_ENV:'test',
       GITHUB_ACTIONS:process.env.GITHUB_ACTIONS,RUNNER_ENVIRONMENT:process.env.RUNNER_ENVIRONMENT,
       GITHUB_EVENT_NAME:process.env.GITHUB_EVENT_NAME,GITHUB_REPOSITORY:process.env.GITHUB_REPOSITORY,
       GITHUB_HEAD_REF:process.env.GITHUB_HEAD_REF,FOP_B3_EXECUTOR_TEST_ONLY:'1',
       GEOX_BASE_URL:'http://127.0.0.1:14175',GEOX_AO_ACT_TOKEN:executor.token,GEOX_EXECUTOR_TOKEN:executor.token,
       GEOX_TENANT_ID:scope.tenant_id,GEOX_PROJECT_ID:scope.project_id,GEOX_GROUP_ID:scope.group_id,
       GEOX_EXECUTOR_ID:executor.actor_id,GEOX_EXECUTOR_LIMIT:'1',GEOX_DISPATCH_LEASE_SECONDS:'120',
       GEOX_ACT_TASK_ID:actualTask.act_task_id,GEOX_AUTO_EVALUATE:'false'
      };
      if(b3Failure){
        // Independently approved test event in a fresh disposable database.
        // Revoke only the virtual field binding after Outbox; no forged receipt.
        const revoked=await admin.query('DELETE FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2 AND field_id=$3',[scope.tenant_id,deviceId,field]);
        assert.equal(revoked.rowCount,1);
        let exitCode:number|null=null,log='';
        try{await promisify(execFile)(process.execPath,[execPath],{env:childEnv,timeout:90000,maxBuffer:1024*1024});}
        catch(e:any){exitCode=Number(e.code);log=String(e.stdout??'')+'\n'+String(e.stderr??'');}
        assert.equal(exitCode,1,'EXPECTED_NATIVE_EXECUTOR_FAILURE');
        assert.match(log,/DISPATCH_TRACE phase=claim/);
        assert.match(log,/FOP_NATIVE_SIMULATION_HOLD/);
        assert.match(log,/FOP_SIMULATOR_NATIVE_DELIVERY_REQUIRED/);
        assert.doesNotMatch(log,/PASS: dispatch acked/);
        const after=await snapshot(),known=new Set(preExecution.map(x=>x.fact_id)),fresh=after.filter(x=>!known.has(x.fact_id));
        const published=fresh.filter(x=>x.record_json.type==='ao_act_downlink_published_v1'&&x.record_json.payload.outbox_fact_id===outbox.fact_id);
        assert.equal(published.length,1);
        assert.equal(fresh.filter(x=>/receipt|acceptance|as_executed|roi|field_memory/i.test(x.record_json.type)).length,0);
        assert.equal(fresh.filter(x=>x.record_json.type==='operation_plan_transition_v1'&&['ACKED','SUCCEEDED'].includes(x.record_json.payload.status)).length,0);
        const queue=(await runtime.query('SELECT state,receipt_fact_id,attempt_count,publish_fact_id FROM dispatch_queue_v1 WHERE outbox_fact_id=$1',[outbox.fact_id])).rows;
        assert.equal(queue.length,1);assert.equal(queue[0].state,'DISPATCHED');assert.equal(queue[0].receipt_fact_id,null);assert.equal(queue[0].attempt_count,1);
        const index=await readIndex();assert.equal(index.status,'DISPATCHED');assert.equal(index.receipt_fact_id,null);
        const failure={status:'PASS_FOP_01B_B3_NATIVE_FAILURE_HOLD_TEST_ONLY',case_ref:stored.exact_ref,task_fact_id:b2Receipt.task_fact_id,act_task_id:actualTask.act_task_id,outbox_fact_id:outbox.fact_id,publish_fact_id:published[0].fact_id,executor_exit:exitCode,fault:'VIRTUAL_FIELD_BINDING_REVOKED_AFTER_OUTBOX',native_error:'FOP_SIMULATOR_NATIVE_DELIVERY_REQUIRED',queue_state:queue[0].state,index_status:index.status,receipt_created:false,acceptance_created:false,recovery_status:'HOLD_NOT_RECOVERED',actual_metered_volume_l:null,production:false,physical_execution:false};
        console.log(JSON.stringify(failure));await writeFile(process.env.FOP_B3_FAILURE_RECEIPT!,JSON.stringify(failure,null,2)+'\n');
      }else{
      let executorOutput='';
      try{
       const result=await promisify(execFile)(process.execPath,[execPath],{env:childEnv,timeout:90000,maxBuffer:1024*1024});
       executorOutput=result.stdout;console.log(result.stdout);if(result.stderr)console.log(result.stderr);
      }catch(e:any){console.log(String(e.stdout??''));console.log(String(e.stderr??''));throw new Error('FOP_B3_NATIVE_EXECUTOR_EXIT:'+String(e.code??'UNKNOWN'));}
      assert.match(executorOutput,/DISPATCH_TRACE phase=claim/);
      assert.match(executorOutput,/PASS: dispatch acked/);
      const all=await snapshot(),priorIds=new Set(preExecution.map(x=>x.fact_id));
      const fresh=all.filter(x=>!priorIds.has(x.fact_id));
      const nativeReceipts=fresh.filter(x=>x.record_json.type==='ao_act_receipt_v0');
      assert.equal(nativeReceipts.length,1,'NATIVE_RECEIPT_CARDINALITY');
      const nr=nativeReceipts[0],rp=nr.record_json.payload,rm=rp.meta,model=rm.irrigation_simulation_result_v1;
      assert.equal(rp.act_task_id,actualTask.act_task_id);assert.equal(rp.operation_plan_id,plan.operation_plan_id);
      assert.equal(rp.executor_id.id,executor.actor_id);assert.equal(rp.status,'executed');
      assert.equal(rm.outbox_fact_id,outbox.fact_id);assert.equal(rm.evidence_class,'TEST_ONLY');
      assert.equal(rm.source_lane,'SIMULATED_DEV_ONLY');assert.equal(rm.is_simulated,true);assert.equal(rm.formal_eligible,false);
      assert.equal(rm.physical_execution,false);assert.equal(model.source_task_fact_id,b2Receipt.task_fact_id);
      assert.equal(model.simulated_calculated_volume_l,120);assert.equal(model.simulated_duration_sec,60);
      assert.equal(model.measurement_kind,'SIMULATED_CALCULATED_NOT_METERED');
      assert.equal(model.actual_metered_volume_l,null);assert.equal(model.actual_execution_duration_sec,null);
      assert.deepEqual(rp.resource_usage,{fuel_l:null,electric_kwh:null,water_l:null,chemical_ml:null});
      assert.deepEqual(model.approved_window,window);
      assert.ok(model.virtual_execution_time.start_ts>=window.start_ts&&model.virtual_execution_time.end_ts<=window.end_ts);
      assert.equal(model.virtual_execution_time.end_ts-model.virtual_execution_time.start_ts,60000);
      const published=fresh.filter(x=>x.record_json.type==='ao_act_downlink_published_v1');
      assert.equal(published.length,1);assert.equal(published[0].record_json.payload.outbox_fact_id,outbox.fact_id);
      assert.equal(published[0].record_json.payload.actor_id,executor.actor_id);
      const sims=fresh.filter(x=>x.record_json.type==='irrigation_simulation_receipt_v1');
      assert.equal(sims.length,1);const sr=sims[0].record_json.payload;
      assert.equal(sr.receipt_fact_id,nr.fact_id);assert.equal(sr.outbox_fact_id,outbox.fact_id);
      assert.deepEqual(sr.irrigation_simulation_result_v1,model);
      assert.match(sr.evidence_path,/^acceptance\/simulator_evidence\/irrigation_receipt_[a-zA-Z0-9_]+\.json$/);
      const file=JSON.parse(await readFile(resolve(sr.evidence_path),'utf8'));
      assert.equal(createHash('sha256').update(JSON.stringify(file)).digest('hex'),sr.evidence_sha256);
      assert.deepEqual(file.irrigation_simulation_result_v1,model);
      const ack=fresh.filter(x=>x.record_json.type==='operation_plan_transition_v1'&&x.record_json.payload.status==='ACKED'&&x.record_json.payload.act_task_id===actualTask.act_task_id);
      assert.equal(ack.length,1);assert.equal(ack[0].record_json.payload.from_status,'DISPATCHED');
      const terminal=fresh.filter(x=>x.record_json.type==='operation_plan_transition_v1'&&x.record_json.payload.status==='SUCCEEDED'&&x.record_json.payload.receipt_fact_id===nr.fact_id);
      assert.equal(terminal.length,1);assert.equal(terminal[0].record_json.payload.from_status,'ACKED');
      const qq=(await runtime.query('SELECT * FROM dispatch_queue_v1 WHERE outbox_fact_id=$1',[outbox.fact_id])).rows;
      assert.equal(qq.length,1);assert.equal(qq[0].publish_fact_id,published[0].fact_id);assert.equal(qq[0].attempt_count,1);
      assert.equal(qq[0].state,'SUCCEEDED');
      assert.equal(qq[0].receipt_fact_id,nr.fact_id);
      for(const k of ['claim_id','lease_token','leased_by','lease_expires_at','lease_expire_at','lease_until_ts'])assert.equal(qq[0][k],null,k);
      const terminalPlans=fresh.filter(x=>x.record_json.type==='operation_plan_v1'&&x.record_json.payload.status==='SUCCEEDED'&&x.record_json.payload.receipt_fact_id===nr.fact_id);
      assert.equal(terminalPlans.length,1);
      assert.equal(terminalPlans[0].record_json.payload.operation_plan_id,plan.operation_plan_id);
      assert.equal(terminalPlans[0].record_json.payload.actual_effect,null);
      const postIndex=await readIndex();
      assert.equal(postIndex.status,'SUCCEEDED');assert.equal(postIndex.receipt_fact_id,nr.fact_id);
      assert.equal(postIndex.source_fact_id,terminalPlans[0].fact_id);assert.equal(postIndex.act_task_id,actualTask.act_task_id);
      const terminalQueue=qq[0];
      assert.equal(fresh.filter(x=>/(acceptance|as_executed|roi|field_memory)/i.test(x.record_json.type)).length,0);
      assert.deepEqual(all.find(x=>x.fact_id===b2Receipt.task_fact_id),preExecution.find(x=>x.fact_id===b2Receipt.task_fact_id));
      const duplicateExecution=await call('/api/v1/simulators/irrigation/execute',{...nativeBody,act_task_id:actualTask.act_task_id,task_id:actualTask.act_task_id,parameters:actualTask.parameters},executor.token);
      assert.equal(duplicateExecution.status,409,JSON.stringify(duplicateExecution));
      assert.deepEqual(await snapshot(),all);
      assert.deepEqual(await readIndex(),postIndex);
      const repeatedAck=await yes('/api/v1/ao-act/dispatches/state',{...nativeBody,act_task_id:actualTask.act_task_id,state:'ACKED'},executor.token);
      assert.equal(repeatedAck.idempotent,true);
      assert.deepEqual(await snapshot(),all);
      assert.deepEqual(await readIndex(),postIndex);
      assert.deepEqual((await runtime.query('SELECT * FROM dispatch_queue_v1 WHERE outbox_fact_id=$1',[outbox.fact_id])).rows,[terminalQueue]);
      const executionReceipt={status:'PASS_FOP_01B_B3_NATIVE_SIMULATOR_RECEIPT_TEST_ONLY',case_ref:stored.exact_ref,task_fact_id:b2Receipt.task_fact_id,act_task_id:actualTask.act_task_id,operation_plan_fact_id:plan.operation_plan_fact_id,outbox_fact_id:outbox.fact_id,publish_fact_id:published[0].fact_id,ack_transition_fact_id:ack[0].fact_id,receipt_fact_id:nr.fact_id,simulation_fact_id:sims[0].fact_id,terminal_transition_fact_id:terminal[0].fact_id,terminal_plan_fact_id:terminalPlans[0].fact_id,index_source_fact_id:postIndex.source_fact_id,lease_released:true,duplicate_ack_idempotent:true,terminal_projection_converged:true,executor_actor_id:executor.actor_id,simulation:model,resource_usage:rp.resource_usage,receipt_count:nativeReceipts.length,duplicate_http_status:duplicateExecution.status,queue_state:qq[0].state,queue_receipt_fact_id:qq[0].receipt_fact_id,index_status:postIndex.status,index_receipt_fact_id:postIndex.receipt_fact_id,acceptance_created:false,production:false,physical_execution:false,formal_eligible:false};
      console.log(JSON.stringify(executionReceipt));await writeFile(process.env.FOP_B3_EXECUTION_RECEIPT!,JSON.stringify(executionReceipt,null,2)+'\n');
      if(b4){
       const chain={...scope,task_id:actualTask.act_task_id,receipt_id:nr.fact_id};
       const aePath='/api/v1/as-executed/from-receipt';
       const beforeB4=await snapshot(),beforeIndexB4=await readIndex();
       const rowsBefore=(await runtime.query('SELECT count(*)::int n FROM as_executed_record_v1 WHERE task_id=$1',[actualTask.act_task_id])).rows[0].n;assert.equal(rowsBefore,0);
       const denied=await call(aePath,chain,acceptanceWriter.token);assert.equal(denied.status,403,JSON.stringify(denied));
       const wrong=await call(aePath,{...chain,receipt_id:randomUUID()},asExecutedWriter.token);assert.equal(wrong.status,422,JSON.stringify(wrong));
       const h42=await call('/api/v1/as-executed/from-ao-act-receipt-v1',{...chain,zone_id:null,operation_plan_id:plan.operation_plan_id,act_task_id:actualTask.act_task_id,idempotency_key:'b4-h42-native-v0-rejected'},asExecutedWriter.token);
       assert.equal(h42.status,422,JSON.stringify(h42));assert.equal(h42.body.status,'REJECTED_RECEIPT_NOT_V1');
       assert.deepEqual(await snapshot(),beforeB4);
       assert.equal((await runtime.query('SELECT count(*)::int n FROM as_executed_record_v1 WHERE task_id=$1',[actualTask.act_task_id])).rows[0].n,0);
       const result=await yes(aePath,chain,asExecutedWriter.token);
       assert.equal(result.idempotent,false);
       const ae=result.as_executed,am=result.as_applied;
       assert.equal(ae.task_id,actualTask.act_task_id);assert.equal(ae.receipt_id,nr.fact_id);assert.equal(ae.field_id,field);
       assert.equal(ae.prescription_id,null);assert.equal(ae.planned.operation_plan_id,plan.operation_plan_id);
       assert.equal(ae.planned.task_fact_id,b2Receipt.task_fact_id);assert.equal(ae.planned.amount,12);assert.equal(ae.planned.unit,'mm');
       assert.equal(ae.executed.status,'SIMULATED_TEST_ONLY');assert.equal(ae.executed.formal_eligible,false);
       assert.equal(ae.executed.amount,null);assert.equal(ae.executed.started_at,null);assert.equal(ae.executed.completed_at,null);
       assert.deepEqual(ae.executed.resource_usage,rp.resource_usage);assert.deepEqual(ae.executed.simulated_result,model);
       assert.equal(am.as_executed_id,ae.as_executed_id);assert.equal(am.receipt_id,nr.fact_id);
       assert.equal(am.coverage.coverage_percent,null);assert.equal(am.application.applied_amount,null);assert.equal(am.application.formal_eligible,false);
       const exactRead=(await runtime.query('SELECT * FROM as_executed_record_v1 WHERE as_executed_id=$1 AND task_id=$2 AND receipt_id=$3',[ae.as_executed_id,actualTask.act_task_id,nr.fact_id])).rows;
       assert.equal(exactRead.length,1);assert.deepEqual(exactRead[0].executed,ae.executed);
       const exactMap=(await runtime.query('SELECT * FROM as_applied_map_v1 WHERE as_executed_id=$1 AND receipt_id=$2',[ae.as_executed_id,nr.fact_id])).rows;
       assert.equal(exactMap.length,1);assert.deepEqual(exactMap[0].coverage,am.coverage);assert.deepEqual(exactMap[0].application,am.application);
       const repeat=await yes(aePath,chain,asExecutedWriter.token);assert.equal(repeat.idempotent,true);assert.equal(repeat.as_executed.as_executed_id,ae.as_executed_id);assert.equal(repeat.as_applied.as_applied_id,am.as_applied_id);
       const formal=await call('/api/v1/evidence-artifacts/from-as-executed',{...chain,zone_id:null,as_executed_id:ae.as_executed_id,operation_plan_id:plan.operation_plan_id,operator_id:evidenceWriter.actor_id,idempotency_key:'b4-formal-rejection',materialization_reason:'TEST_ONLY must not become formal'},evidenceWriter.token);
       assert.equal(formal.status,422,JSON.stringify(formal));assert.equal(formal.body.status,'REJECTED_DEV_EVIDENCE_NOT_FORMAL');
       assert.deepEqual(await snapshot(),beforeB4,'AS_EXECUTED_MUST_NOT_CREATE_ACCEPTANCE_OR_FORMAL_EVIDENCE');
       const acceptanceInput={tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,act_task_id:actualTask.act_task_id,receipt_id:nr.fact_id};
       const unauthorized=await call('/api/v1/acceptance/evaluate',acceptanceInput,asExecutedWriter.token);assert.equal(unauthorized.status,403);
       assert.deepEqual(await snapshot(),beforeB4);
       const acceptance=await yes('/api/v1/acceptance/evaluate',acceptanceInput,acceptanceWriter.token);
       assert.notEqual(acceptance.verdict,'PASS');assert.equal(acceptance.acceptance.formal_acceptance,false);
       assert.equal(acceptance.acceptance.is_simulated,true);assert.equal(acceptance.acceptance.source_lane,'SIMULATED_DEV_ONLY');
       assert.equal(acceptance.acceptance.customer_visible_eligible,false);
       const af=(await runtime.query('SELECT record_json FROM facts WHERE fact_id=$1',[acceptance.fact_id])).rows;
       assert.equal(af.length,1);const ap=af[0].record_json.payload;assert.equal(af[0].record_json.type,'acceptance_result_v1');
       assert.equal(ap.receipt_id,nr.fact_id);assert.equal(ap.act_task_id,actualTask.act_task_id);assert.equal(ap.operation_plan_id,plan.operation_plan_id);
       assert.ok(ap.evidence_refs.includes(nr.fact_id)&&ap.evidence_refs.includes(b2Receipt.task_fact_id));
       assert.equal(ap.formal_acceptance,false);assert.equal(ap.is_simulated,true);
       assert.deepEqual(await readIndex(),beforeIndexB4);
       const afterB4=await snapshot(),beforeIds=new Set(beforeB4.map(x=>x.fact_id));
       const newFacts=afterB4.filter(x=>!beforeIds.has(x.fact_id));
       assert.equal(newFacts.filter(x=>x.record_json.type==='acceptance_result_v1').length,1);
       assert.equal(newFacts.filter(x=>/(^evidence_artifact|roi|field_memory|outcome)/i.test(x.record_json.type)).length,0);
       const b4Receipt={status:'PASS_FOP_01B_B4_NATIVE_AS_EXECUTED_ACCEPTANCE_BOUNDARY_TEST_ONLY',case_ref:stored.exact_ref,operation_plan_fact_id:plan.operation_plan_fact_id,task_fact_id:b2Receipt.task_fact_id,act_task_id:actualTask.act_task_id,receipt_fact_id:nr.fact_id,simulation_fact_id:sims[0].fact_id,as_executed_id:ae.as_executed_id,as_applied_id:am.as_applied_id,acceptance_fact_id:acceptance.fact_id,acceptance_verdict:acceptance.verdict,formal_acceptance:false,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_artifact_promotion:'REJECTED_DEV_EVIDENCE_NOT_FORMAL',h42:'REJECTED_RECEIPT_NOT_V1',actual_applied_amount:null,actual_coverage_percent:null,actual_metered_volume_l:null,simulated_calculated_volume_l:model.simulated_calculated_volume_l,physical_execution:false,production:false,agricultural_outcome:'UNKNOWN',causal_effect:'NOT_ESTABLISHED',idempotent:true};
       console.log(JSON.stringify(b4Receipt));await writeFile(process.env.FOP_B4_RECEIPT!,JSON.stringify(b4Receipt,null,2)+'\n');
       if(b5){
        const path=root+'/b1-approved/native-outcome',before=await snapshot(),downBefore=await downstream();
        const deniedAnonymous=await fetch('http://127.0.0.1:14175'+path);assert.equal(deniedAnonymous.status,401);
        const native=await actual('GET',path),v=native.projection;
        assert.equal(native.evidence_class,'TEST_ONLY');assert.equal(native.production,false);
        assert.deepEqual({kind:'CASE',id:v.case.id,version:v.case.version,content_hash:v.case.content_hash},stored.exact_ref);
        assert.equal(v.case_link.status,'EXACT_VERIFIED');assert.equal(v.operation.operation_plan_id,plan.operation_plan_id);
        assert.equal(v.operation.task_id,actualTask.act_task_id);assert.equal(v.operation.receipt_fact_id,nr.fact_id);
        assert.equal(v.operation.as_executed_fact_id,null);assert.equal(v.operation.as_executed_record_id,ae.as_executed_id);
        assert.equal(v.execution.source_lane,'SIMULATED_DEV_ONLY');assert.deepEqual(v.execution.simulation,model);
        assert.equal(v.execution.actual_applied_amount,null);assert.equal(v.execution.actual_coverage_percent,null);
        assert.equal(v.acceptance.source_fact_id,acceptance.fact_id);assert.equal(v.acceptance.verdict,'PARTIAL');
        assert.equal(v.outcome.status,'UNKNOWN');assert.equal(v.outcome.agronomic_causal_effect,'NOT_ESTABLISHED');
        assert.equal(v.cost.total_actual_cost,null);assert.equal(v.cost.verified_partial_amount,null);
        assert.ok(v.cost.buckets.every((x:any)=>x.value===null));assert.equal(v.rights.production,false);assert.equal(v.rights.device_execution,false);
        const comparison=v.controlled_comparison;
        assert.equal(comparison.evidence_class,'TEST_ONLY');assert.equal(comparison.observation_source,'CONTROLLED_INPUT_NOT_FIELD_OBSERVATION');
        assert.equal(comparison.pre_fraction,0.23);assert.equal(comparison.post_fraction,0.27);assert.equal(comparison.delta_percentage_points,4);
        assert.equal(comparison.simulated_volume_l,120);assert.equal(comparison.water_rate_eur_m3,2);assert.equal(comparison.estimated_water_cost_eur,0.24);
        assert.equal(comparison.estimated_total_cost,null);assert.equal(comparison.actual_cost,null);assert.equal(comparison.cost_basis,'SCENARIO_ESTIMATE_NOT_ACTUAL');
        assert.equal(comparison.agricultural_outcome,'UNKNOWN');assert.equal(comparison.causal_effect,'NOT_ESTABLISHED');
        const browser=await chromium.launch({headless:true});
        try{
         const ctx=await browser.newContext({viewport:{width:1440,height:1000}});
         await ctx.route('**/*',r=>real.allowed(r.request().url())?r.continue():r.abort());
         const page=await ctx.newPage();await page.goto(real.origin+'/manager');await real.login(page);
         const panel=page.getByRole('region',{name:'原生灌溉经营结果'});
         await panel.getByRole('button',{name:'读取灌溉经营事件'}).click();
         await panel.getByRole('combobox',{name:'原生经营事件'}).selectOption('b1-approved');
         const pending=page.waitForResponse(r=>r.url()===real.origin+path&&r.request().method()==='GET');
         await panel.getByRole('button',{name:'读取原生经营结果'}).click();const response=await pending;
         assert.equal(response.status(),200);const displayed=(await response.json()).projection;
         assert.deepEqual(displayed.operation,v.operation);assert.deepEqual(displayed.acceptance,v.acceptance);
         await panel.getByTestId('native-outcome-result').waitFor();
         for(const [id,value] of Object.entries({'native-plan':plan.operation_plan_id,'native-task':actualTask.act_task_id,'native-receipt':nr.fact_id,'native-as-executed':ae.as_executed_id,'native-acceptance':acceptance.fact_id,'native-verdict':'PARTIAL','native-sim-water':'120 L','native-metered':'未知（null）','native-agricultural-outcome':'UNKNOWN','native-actual-cost':'未知（null）','controlled-delta':'4 个百分点','controlled-water-cost':'0.24 EUR（情景估算）'})){
          assert.equal(await panel.getByTestId(id).textContent(),value,id);
         }
         assert.ok(process.env.FOP_B5_SCREENSHOT);await panel.screenshot({path:process.env.FOP_B5_SCREENSHOT});
         await ctx.close();
        }finally{await browser.close();}
        readAllowed=false;try{const blocked=await real.request('GET',path);assert.equal(blocked.statusCode,403,blocked.body);}finally{readAllowed=true;}
        businessActive=false;try{const blocked=await real.request('GET',path);assert.ok([403,503].includes(blocked.statusCode),blocked.body);}finally{businessActive=true;}
        assert.deepEqual(await snapshot(),before);assert.deepEqual(await downstream(),downBefore);assert.deepEqual(await readIndex(),beforeIndexB4);
        const receiptB5={status:'PASS_FOP_01B_B5_NATIVE_MANAGER_OUTCOME_READ_TEST_ONLY',case_ref:stored.exact_ref,operation_plan_fact_id:plan.operation_plan_fact_id,task_fact_id:b2Receipt.task_fact_id,receipt_fact_id:nr.fact_id,as_executed_id:ae.as_executed_id,acceptance_fact_id:acceptance.fact_id,manager_http:200,case_link:v.case_link.status,source_lane:v.execution.source_lane,actual_cost:v.cost.total_actual_cost,outcome:v.outcome.status,causal_effect:v.outcome.agronomic_causal_effect,actual_metered_volume_l:v.execution.simulation.actual_metered_volume_l,read_only:true,production:false,physical_execution:false,negative_checks:['anonymous','land grant revoked','business grant revoked'],browser_verified:true,controlled_comparison:comparison};
        console.log(JSON.stringify(receiptB5));await writeFile(process.env.FOP_B5_RECEIPT!,JSON.stringify(receiptB5,null,2)+'\n');
        if(b6){
         assert(b6Permit&&b6Binding&&managerCredential);
         const b6Grant=await authority.authorize(managerCredential,field,'READ_FIELD_PROGRAM');
         const b6Ports={readCurrentPermit:()=>businessActive&&readAllowed?structuredClone(b6Permit):null,assertCurrentAuthority:()=>authority.assertCurrent(b6Grant,field,'READ_FIELD_PROGRAM'),readAuthorizedCase:async({scope:s,caseId:id}:any)=>({source:'fdw.p16.actual-manager-read.test-only.v0',source_method:'FDW_P16_GET',scope:s,case:await business.invoke({credential:managerCredential!,field_id:field,method:'get',args:[id]})})};
         const actualCount=async()=>Number((await admin.query("SELECT count(*)::int n FROM public.facts WHERE source='manager/season-operating/v1'")).rows[0].n);
         const actualBefore=await actualCount(),indexBefore=await readIndex();
         const op=await recordNativeSimulatedOperatingV1(runtime,b6Grant,b6Permit,b6Ports);assert.equal(op.idempotent_replay,false);
         const replay=await recordNativeSimulatedOperatingV1(runtime,b6Grant,b6Permit,b6Ports);assert.equal(replay.idempotent_replay,true);assert.deepEqual(replay.item,op.item);assert.equal(replay.fact_id,op.fact_id);
         assert.equal(op.item.scope.program_fact_id,b6Program.fact_id);assert.equal(op.item.scope.season_id,bs.crop_cycle_id);assert.equal(op.item.binding_fact_id,b6Binding);
         assert.equal(op.item.receipt_fact_id,nr.fact_id);assert.equal(op.item.as_executed_record_id,ae.as_executed_id);assert.equal(op.item.acceptance_fact_id,acceptance.fact_id);
         assert.equal(op.item.simulated_consumption.quantity,0.12);assert.equal(op.item.simulated_water_cost.estimated_amount_minor,24);assert.equal(op.item.simulated_water_cost.actual_cost,null);
         assert.equal(op.item.simulated_consumption.actual_quantity,null);assert.equal(op.item.actual_operating_fact_written,false);
         businessActive=false;try{await assert.rejects(recordNativeSimulatedOperatingV1(runtime,b6Grant,b6Permit,b6Ports),/PERMIT_DENIED/);}finally{businessActive=true;}
         assert.equal(await actualCount(),actualBefore);assert.deepEqual(await readIndex(),indexBefore);
         const result={status:'PASS_FOP_B6_NATIVE_SIMULATED_OPERATING_SAME_PROGRAM_TEST_ONLY',binding_fact_id:b6Binding,operating_fact_id:op.fact_id,program_fact_id:b6Program.fact_id,season_id:bs.crop_cycle_id,receipt_fact_id:nr.fact_id,simulated_cost_minor:24,simulated_water_m3:0.12,actual_cost:null,actual_operating_fact_written:false,physical_execution:false,production:false,idempotent:true};
         console.log(JSON.stringify(result));await writeFile(process.env.FOP_B6_RECEIPT!,JSON.stringify(result,null,2)+'\n');
         if(b7){
          // The original manager session is explicitly ended. A separate real
          // isolated Keycloak service account may only read the same bound case.
          const membershipRef={issuer:real.issuer,id:'TEST_ONLY-autonomous-service-membership',version:'1'};
          const validUntil=Math.min(b6Permit.valid_until_ms,Date.now()+180000);
          const serviceDelegation:AutonomousNativeDelegationV1={purpose:'AUTONOMOUS_REFERENCE_READ_TEST_ONLY',status:'ACTIVE',test_only:true,production_hold:true,scope:{...b6Permit.scope},owner_actor_id:actor,service_subject:cfg.autonomous.subject,service_issuer:real.issuer,principal_kind:'SERVICE_ACCOUNT',canonical_tenant_ref:real.tenant,membership_ref:membershipRef,mapping_version:mapping,approval_ref:'TEST_ONLY-b7-service-case-read',grant_source_ref:{issuer:'urn:geox:private-test-owner',id:'b7-exact-case-read',version:'1'},valid_until_ms:validUntil,actions:['READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','READ_FIELD_GEOMETRY']};
          let serviceActive=true;
          const directory={status:'ACTIVE',issuer:real.issuer,subject:cfg.autonomous.subject,principal_kind:'SERVICE_ACCOUNT',canonical_tenant_ref:real.tenant,membership_ref:membershipRef,mapping_version:mapping,valid_until:new Date(validUntil).toISOString()};
          assert.notEqual(cfg.autonomous.subject,real.subject);
          const serviceIdentity=createIsolatedAutonomousKeycloakServiceIdentityV1({client:cfg.autonomous,ca:await readFile(cfg.ca),canonicalTenantRef:real.tenant,membershipRef,mappingVersion:mapping,readDirectory:()=>serviceActive?directory:null});
          try{
           const serviceAuthority=createManagerAutonomousServiceAuthorityV1({delegation:serviceDelegation,identity:serviceIdentity.identity as any,readCurrentDelegation:()=>serviceActive?structuredClone(serviceDelegation):null});
           const serviceOptions={...options,serviceRead:{identity:serviceIdentity.identity,authority:serviceAuthority,resolveBusinessGrant:({assertion,land,caseId}:any)=>serviceActive&&caseId===stored.exact_ref.id?{...bs,status:'ACTIVE',test_only:true,production_hold:true,principal_kind:'SERVICE_ACCOUNT',issuer:assertion.issuer,subject:assertion.subject,actor_id:land.actor_id,mapping_version:assertion.mapping_version,operations:['READ'],case_ref:stored.exact_ref,valid_from:new Date(validUntil-180000).toISOString(),valid_until:new Date(validUntil).toISOString()}:null}};
           business.close();business=createManagerBusinessTestOnly(serviceOptions);
           const oldManager=managerCredential;await real.logoutForAutonomousTest();managerCredential=null;
           const token=await serviceIdentity.getCredential();assert.ok(token,'ACTUAL_KEYCLOAK_SERVICE_CREDENTIAL_REQUIRED');
           const caseRead=await business.invokeServiceRead({credential:token,field_id:field,case_id:stored.exact_ref.id});
           assert.deepEqual(caseRead.exact_ref,stored.exact_ref);
           await assert.rejects(business.invokeServiceRead({credential:oldManager,field_id:field,case_id:stored.exact_ref.id}));
           await assert.rejects(business.invokeServiceRead({credential:token,field_id:'wrong-field',case_id:stored.exact_ref.id}));
           await assert.rejects(business.invokeServiceRead({credential:token,field_id:field,case_id:'wrong-case'}));
           await assert.rejects(serviceAuthority.authorize(token,field,'WRITE_FIELD_PROGRAM'));
           const grant=await serviceAuthority.authorize(token,field,'READ_FIELD_PROGRAM');
           const servicePorts={readCurrentPermit:()=>serviceActive?structuredClone(b6Permit):null,assertCurrentAuthority:()=>serviceAuthority.assertCurrent(grant,field,'READ_FIELD_PROGRAM'),readAuthorizedCase:async({scope:s,caseId:id}:any)=>({source:'fdw.p16.actual-service-read.test-only.v1',source_method:'FDW_P16_SERVICE_GET',scope:s,service_identity:{principal_kind:'SERVICE_ACCOUNT',subject:serviceDelegation.service_subject,delegation_ref:serviceDelegation.approval_ref,credential_ref:grant.credential_ref},case:await business.invokeServiceRead({credential:token,field_id:field,case_id:id})})};
           const serviceReplay=await recordNativeSimulatedOperatingV1(runtime,grant,b6Permit,servicePorts);
           assert.equal(serviceReplay.idempotent_replay,true);assert.equal(serviceReplay.fact_id,op.fact_id);assert.deepEqual(serviceReplay.item,op.item);
           serviceActive=false;assert.equal(await serviceIdentity.getCredential(),null);
           await assert.rejects(business.invokeServiceRead({credential:token,field_id:field,case_id:stored.exact_ref.id}));
           await assert.rejects(recordNativeSimulatedOperatingV1(runtime,grant,b6Permit,servicePorts),{message:'AUTONOMOUS_NATIVE_DELEGATION_DENIED',status:403});
           assert.equal(await actualCount(),actualBefore);assert.deepEqual(await readIndex(),indexBefore);
           const b7Receipt={status:'PASS_FOP_B7_ACTUAL_SERVICE_ACCOUNT_CASE_AND_OPERATING_READ_TEST_ONLY',case_ref:stored.exact_ref,program_fact_id:b6Program.fact_id,operating_fact_id:op.fact_id,receipt_fact_id:nr.fact_id,real_keycloak_client_credentials:true,human_session_logged_out:true,owner_delegation_revoked_denied:true,old_manager_credential_denied:true,wrong_field_and_case_denied:true,new_operating_fact_written:false,actual_cost:null,physical_execution:false,production:false};
           console.log(JSON.stringify(b7Receipt));await writeFile(process.env.FOP_B7_RECEIPT!,JSON.stringify(b7Receipt,null,2)+'\n');
          }finally{serviceIdentity.close();}
         }

        }
       }
      }
      }
     }
    }
   }
  }
 }
}finally{delete process.env.GEOX_TOKENS_JSON;business.close();await real.close();await app.close();await runtime.end();await admin.end();await rm(dir,{recursive:true,force:true});}
