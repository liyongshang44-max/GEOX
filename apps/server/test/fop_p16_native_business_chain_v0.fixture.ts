// Actual isolated Keycloak manager, FDW SQLite case, native Fastify and PostgreSQL.
// Test declarations are not field observations or scientific recommendations.
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {Pool} from 'pg';
import {randomUUID,randomBytes} from 'node:crypto';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {prepareRealManagerIdentity} from '../../../scripts/product/e2e01/fdw-real-manager.fixture.mjs';
import {registerManagerPilotModuleV1,type ManagerPilotCompositionV1} from '../src/modules/product/registerManagerPilotModuleV1.js';
import {createFopP16BusinessControlTestOnlyV0,registerApprovalRequestV1Routes} from '../src/routes/control_approval_request_v1.js';
import type {GeoxLandGrantV1} from '../src/auth/manager_authority_v1.js';
assert.equal(process.env.P6_TEST_ONLY,'1');assert.equal(process.env.FOP_B1_NATIVE_TEST_ONLY,'1');
assert.equal(process.env.GITHUB_REPOSITORY,'liyongshang44-max/farm-decision-workspace');
assert.equal(process.env.GITHUB_HEAD_REF,'acceptance/fop01b-native-b1-private');
const adminUrl=new URL(process.env.P6_TEST_DATABASE_URL!),runUrl=new URL(process.env.P6_TEST_RUNTIME_URL!);
assert.equal(adminUrl.hostname,'127.0.0.1');assert.equal(adminUrl.pathname,'/geox_p6_bc_native_test');assert.equal(adminUrl.username,'landos');
assert.equal(runUrl.host,adminUrl.host);assert.equal(runUrl.pathname,adminUrl.pathname);assert.equal(runUrl.username,'geox_runtime_v1');
const admin=new Pool({connectionString:adminUrl.href,max:1}),runtime=new Pool({connectionString:runUrl.href,max:4});
const app=Fastify({logger:false}),dir=await mkdtemp(join(tmpdir(),'fop-b1-'));
const cfg=JSON.parse(await readFile(process.env.GEOX_ISOLATED_KEYCLOAK_CONFIG!,'utf8'));
const real=await prepareRealManagerIdentity(cfg);
const field=real.field,scope={tenant_id:'p6_native_t',project_id:'p6_native_p',group_id:'p6_native_g',field_id:field};
const actor='fdw_'+real.subject,mapping='fdw-local-mapping-v1';
let allowCreate=false,readAllowed=true,businessActive=true,businessExpiry=Date.now()+600000;
const config:ManagerPilotCompositionV1={identity:real.identity,issuer:real.issuer,canonicalTenantRef:real.tenant,async resolveLandGrant({assertion,field_id,action}){
 if(assertion.subject!==real.subject||assertion.mapping_version!==mapping)return null;
 if(action==='CREATE_FIELD'?!allowCreate:field_id!==field||action!=='READ_FIELD_GEOMETRY'||!readAllowed)return null;
 const now=Date.now();return {status:'ACTIVE',issuer:real.issuer,subject:real.subject,canonical_tenant_ref:real.tenant,membership_ref:real.membership,mapping_version:mapping,source_ref:{...real.tenant,id:'private-b1-current-land-grant'},actor_id:actor,tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id,action,checked_at:new Date(now).toISOString(),valid_until:new Date(now+30000).toISOString()} as GeoxLandGrantV1;
}};
const authority=registerManagerPilotModuleV1(app,runtime,config);
const imp=(p:string)=>import(pathToFileURL(resolve(process.env.FDW_B1_SOURCE!,p)).href);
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
const makeToken=(name:string,role:string,scopes:string[],allowed=[field],tenant=scope.tenant_id)=>({token:randomBytes(32).toString('hex'),token_id:'b1-token-'+name,actor_id:'b1-'+name,role,scopes,revoked:false,allowed_field_ids:allowed,...scope,tenant_id:tenant});
const requester=makeToken('requester','admin',['approval.request','approval.decide']);
const approver=makeToken('approver','approver',['approval.decide']);
const operator=makeToken('operator','operator',['operation.plan.create']);
const foreign=makeToken('foreign','admin',['approval.request'],[field],'other-tenant');
process.env.GEOX_TOKENS_JSON=JSON.stringify({version:'ao_act_tokens_v0',tokens:[requester,approver,operator,foreign]});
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
async function caseWithDecision(id:string,decision:string){
 const path=root+'/'+id;
 let c=await actual('POST',root,{id,field_id:field,crop_cycle_id:bs.crop_cycle_id,task_id:'P16-04',title:'B1 isolated business dose',proposal:'manual TEST_ONLY proposal',observations:[]});
 c=await actual('POST',path+'/workflow',{expected_version:c.version,workflow_data:{business_constraints:'TEST_ONLY manual business proposal; no device',unknown_conditions:'field observation and scientific qualification unknown',quantity:'12',unit:'mm',irrigation_method:'drip',zone:field,water_constraint:'TEST_ONLY',equipment_source:'no device',cost:'unknown',quantity_source_kind:'MANUAL',quantity_source:'manual test declaration',calculator_identity:'not applicable',method_version:'not applicable',input_sources:'none',calculated_at:'',evidence_refs:[]},case_refs:[],field_record_refs:[]});
 c=await actual('POST',path+'/alternatives',{expected_version:c.version,title:'B1 selected dose',proposal:'test-only manual 12 mm',benefits:'test declaration',risks:'no field qualification',option_kind:'DOSE_OPTION',reason:'manual business test',quantity:'12',unit:'mm',irrigation_method:'drip',cost:'unknown',basis_refs:[]});
 const option=c.alternatives.at(-1);
 c=await actual('POST',path+'/review',{expected_version:c.version});assert.equal(c.review.status,'SUCCEEDED');
 c=await actual('POST',path+'/decision',{expected_version:c.version,decision,reason:'isolated business decision',selected_alternative_id:option.id});
 return actual('GET',path);
}
try{
 await real.start(app);allowCreate=true;
 await actual('POST',base,{field_id:field,name:'Private B1 reference field',area_ha:3.565839});allowCreate=false;
 const approved=await caseWithDecision('b1-approved','APPROVE'),deferred=await caseWithDecision('b1-deferred','DEFER'),mutable=await caseWithDecision('b1-mutable','APPROVE');
 business.close();business=createManagerBusinessTestOnly(options);
 const stored=await actual('GET',root+'/b1-approved');assert.deepEqual(stored.exact_ref,approved.exact_ref);assert.equal(stored.status,'APPROVED');
 const before=await snapshot(),down=await downstream();
 assert.equal((await admin.query("SELECT to_regclass('public.operation_plan_index_v1') IS NOT NULL AS present")).rows[0].present,true);
 const window={start_ts:Date.now()+600000,end_ts:Date.now()+1200000};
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
}finally{delete process.env.GEOX_TOKENS_JSON;business.close();await real.close();await app.close();await runtime.end();await admin.end();await rm(dir,{recursive:true,force:true});}
