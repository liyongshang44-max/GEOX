import assert from 'node:assert/strict';
import {test} from 'node:test';
import {customerWorkspaceProfile,customerWorkspaceDirectory} from './contract.mjs';
import {createCustomerExecutionEvidenceReaderV1} from './customer-execution-evidence-reader.mjs';
import {createManagerObserveReadOnlyAppV1} from '../../../apps/server/src/modules/product/manager_observe_readonly_app_v1.ts';

const id='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',credential='isolated-real-contract-token';
function fixture(){
 const expires=new Date(Date.now()+600000).toISOString();
 let policy={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject:id,
  farm_name:'TEST_ONLY F13',revision:1,status:'ACTIVE',create_status:'REVOKED',field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM'],approval_ref:'isolated-land',expires_at:expires};
 const profile=customerWorkspaceProfile(policy,id);
 const scope={...profile.scope,field_id:profile.field_id};
 const config={customerWorkspace:'TEST_ONLY',r2DecisionWorkbench:'TEST_ONLY',r2ExecutionEvidence:'TEST_ONLY',
  subject:id,fdwKit:'/isolated-not-real',ownerPolicy:'/isolated-not-real/policy.json'};
 let liveConfig={...config},mode='good',caseCalls=0,providerCalls=0,indexReads=0,queueReads=0;
 const ref={kind:'CASE',id:'case-private',version:2,content_hash:'sha256:'+'a'.repeat(64)};
 const fact=(fact_id,type,payload)=>({fact_id,type,payload:{...scope,...payload}});
 const input={scope,case_record:{scope,ref,current:true,decision:'APPROVE'},link_candidates:[{scope,case_ref:ref,server_verified:true,source_authority_ref:'native-plan:plan-fact',
  approval_request_fact_id:'req',approval_decision_fact_id:'decision',operation_plan_fact_id:'plan-fact',operation_plan_id:'plan',task_fact_id:'task-fact',receipt_fact_id:'receipt'}],
  facts:[fact('req','approval_request_v1',{request_id:'req-key'}),fact('decision','approval_decision_v1',{request_id:'req-key',decision:'APPROVE'}),
   fact('plan-fact','operation_plan_v1',{operation_plan_id:'plan',approval_request_id:'req-key',approval_decision_fact_id:'decision',season_id:'season',program_id:'program',business_case_source:{case_ref:ref}}),
   fact('task-fact','ao_act_task_v0',{operation_plan_id:'plan',act_task_id:'task'}),fact('receipt','ao_act_receipt_v0',{act_task_id:'task',source_lane:'FORMAL_OPERATION'})],observations:[],costs:[]};
 const readUntil=()=>new Date(Date.now()+15000).toISOString();
 const source={
  async resolveDisplay(a,k){providerCalls++;assert.equal(k,'plans');if(mode==='denied')return null;
   return {scope:mode==='wrong-display'?{...scope,field_id:'foreign'}:scope,actor_id:a.actor_id,credential_ref:a.credential_ref,kind:k,
    approval_ref:mode==='land-as-source'?a.grant_source_ref.id:'isolated-independent-display',valid_until:readUntil()};
  },
  async resolveExecutionCase(q){
   caseCalls++;assert.equal(q.credential,credential);assert.equal(q.plan_ref,'plan');assert.equal(q.index_source_fact_ref,'receipt');
   assert.equal(q.task_ref,'task');
   const data=structuredClone(input);
   if(mode==='wrong-scope')data.scope.field_id='foreign';
   if(mode==='wrong-version')data.case_record.ref={...data.case_record.ref,version:3};
   if(mode==='wrong-task')data.facts.find(v=>v.type==='ao_act_task_v0').payload.act_task_id='foreign';
   if(mode==='simulated')data.facts.find(v=>v.type==='ao_act_receipt_v0').payload.source_lane='SIMULATED_DEV_ONLY';
   if(mode==='live-revoked')mode='denied';
   if(mode==='config-drift')liveConfig={...liveConfig,r2ExecutionEvidence:undefined};
   return data;
  }
 };
 const identity={kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(token,requested){assert.deepEqual(requested,profile.tenantRef);if(token!==credential)throw Error('DENIED');return{};},
  authorize(){return {issuer:profile.tenantRef.issuer,subject:id,principal_kind:'HUMAN',canonical_tenant_ref:profile.tenantRef,membership_ref:profile.membershipRef,membership_status:'ACTIVE',mapping_version:'fdw-local-mapping-v1',credential_ref:'c'.repeat(64),valid_until:readUntil()};},authorizeResource(){throw Error('WRITE_NOT_ALLOWED');},invalidate(){}};
 const grants=customerWorkspaceDirectory(()=>policy,profile,async field=>field===scope.field_id);
 const client={async query(sql,params){
  if(sql.includes('operation_plan_index_v1')){assert.deepEqual(params,Object.values(scope));indexReads++;return {rows:[{operation_plan_id:'plan',program_id:'program',season_id:'season',act_task_id:'task',source_fact_id:'receipt',receipt_fact_id:'receipt',status:'SUCCEEDED'}]};}
  if(sql.includes('dispatch_queue_v1')){queueReads++;assert.deepEqual(params,[scope.tenant_id,scope.project_id,scope.group_id,'task']);return {rows:[]};}
  assert.match(sql,/^(BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY|SET LOCAL|COMMIT|ROLLBACK)/);return {rows:[]};
 },release(){}};
 const pool={async query(sql,args){assert.match(sql,/^SELECT field_id FROM public\.field_index_v1/);assert.deepEqual(args,Object.values(scope));return {rows:[{field_id:scope.field_id}]};},async connect(){return client;}};
 const args={testOnly:true,config,profile,readConfig:()=>liveConfig,readPolicy:()=>policy,source};
 const reader=createCustomerExecutionEvidenceReaderV1(args);
 const app=createManagerObserveReadOnlyAppV1(pool,{identity,issuer:profile.tenantRef.issuer,canonicalTenantRef:profile.tenantRef,resolveLandInventory:grants.resolveLandInventory,resolveLandGrant:grants.resolveLandGrant,recordedContext:reader});
 const url='/api/v1/manager/fields/'+scope.field_id+'/recorded-context';
 const read=()=>app.inject({method:'GET',url,headers:{authorization:'Bearer '+credential}});
 return{args,app,read,url,scope,mode:v=>{mode=v;liveConfig={...config};},revoke:()=>{policy={...policy,status:'REVOKED',field_grants:[],revision:2};},
  counts:()=>({caseCalls,providerCalls,indexReads,queueReads})};
}

test('no host opt-in leaves F13 absent; CLI mode and invalid source cannot enable it',async()=>{
 const f=fixture();try{
  assert.equal(createCustomerExecutionEvidenceReaderV1({config:{}}),undefined);
  assert.throws(()=>createCustomerExecutionEvidenceReaderV1({...f.args,source:undefined}),/F13_TRUSTED_READER_REQUIRED/);
  assert.throws(()=>createCustomerExecutionEvidenceReaderV1({...f.args,config:{...f.args.config,r2ExecutionEvidence:undefined}}),/F13_TRUSTED_READER_REQUIRED/);
  assert.throws(()=>createCustomerExecutionEvidenceReaderV1({...f.args,testOnly:false}),/F13_TRUSTED_READER_REQUIRED/);
 }finally{await f.app.close();}
});

test('native source composition through actual manager F13 GET: exact formal chain or no evidence',async()=>{
 const f=fixture();
 try{
  assert.equal((await f.app.inject({method:'GET',url:f.url})).statusCode,401);
  assert.equal((await f.app.inject({method:'GET',url:'/api/v1/manager/fields/wrong/recorded-context',headers:{authorization:'Bearer '+credential}})).statusCode,403);
  assert.equal(f.counts().caseCalls,0);
  let r=await f.read();assert.equal(r.statusCode,200,r.body);
  let v=r.json();assert.equal(v.execution_evidence,'RECORDED',r.body);assert.equal(v.execution_details.records[0].receipt_ref,'receipt');
  assert.equal(v.execution_details.records[0].execution_state,'RECEIPT_RECORDED');assert.equal(v.execution_details.records[0].action_authority,false);
  assert.ok(!r.body.includes(credential));assert.ok(f.counts().queueReads>0);
  for(const mode of ['denied','wrong-display','land-as-source','wrong-scope','wrong-version','wrong-task','simulated','live-revoked','config-drift']){
   f.mode(mode);const before=f.counts();r=await f.read();assert.equal(r.statusCode,200,r.body);v=r.json();
   assert.equal(v.execution_evidence,'NOT_ESTABLISHED',mode+':'+r.body);assert.equal(v.execution_details,undefined);
   assert.equal(f.counts().queueReads,before.queueReads,mode+': no queue read for denied case');
  }
  f.mode('good');f.revoke();const before=f.counts();assert.equal((await f.read()).statusCode,403);assert.deepEqual(f.counts(),before);
 }finally{await f.app.close();}
});
