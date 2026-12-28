import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareManagerLocalScenarioNTopSourceV1} from './manager-local-season-n-top-source.mjs';
import {customerWorkspaceProfile} from './contract.mjs';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false};
function fixture(){
 const now=Date.now(),until=now+600000,subject='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',actor_id='fdw_'+subject;
 const policy={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'Independent test farm',revision:1,status:'ACTIVE',create_status:'ACTIVE',field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','READ_PRODUCTION_INPUTS','READ_DECISION_BASIS'],approval_ref:'workspace-test',expires_at:new Date(until).toISOString()};
 const profile=customerWorkspaceProfile(policy,subject),scope={...profile.scope,field_id:profile.field_id,season_id:'s',program_id:'p',program_fact_id:'current-plan'},cs=Object.fromEntries(Object.entries(scope).filter(([k])=>k!=='program_fact_id'));
 const calendar={...flags,scope:cs,program_fact_id:scope.program_fact_id,crop_code:'CORN',scenario_ref:'test-calendar',start_day:'2027-04-01',end_day:'2027-08-01',bindings:[{device_id:'sample',source:'device_simulator_v1',max_age_ms:120000,modeled_day_metric:'scenario_modeled_day',calendar_sha256_metric:'scenario_calendar_sha256',observations:[['sample_nmin','kg_N/ha'],['sample_depth_top','cm'],['sample_depth_bottom','cm'],['sample_row_distance','cm']].map(([metric,unit])=>({metric,unit}))}]};
 const consent={...flags,scope,actor_id,approval_ref:'trial-exact',owner_ref:'owner-exact',valid_until_ms:until,scenario_calendar:calendar};
 const fertilizer={product_label:'TEST_ONLY 27% N',form:'MINERAL_SINGLE_N',n_mass_pct:27,p2o5_mass_pct:0,k2o_mass_pct:0,effective_n_fraction:1};
 const audit={...flags,scope,actor_id,scientific_qualification:'NOT_ESTABLISHED',status:'ACTIVE',approved_at_ms:now-100,valid_until_ms:until};
 const g={...audit,schema:'geox.local-owner-ntop-synthetic-reference.v1',decision:'AUTHORIZE_N_TOP_SIMULATED_REFERENCE_ONLY',approval_ref:'science-n-top',source_approval_ref:'raw-n-top',world:{source_ref:'test:independent-n-top',sample_device_id:'sample',site:{region:'NL',reference_applicability:'MAIZE_BROADCAST_REFERENCE_CONFIRMED'},fertilizer,credit_history:{basis:'BROADCAST_EQUIVALENT_EFFECTIVE_N_KG_HA',complete:true,excludes_sampled_n:true,residual_n_kg_ha:0,other_committed_effective_n_kg_ha:0}}};
 const s={scope,approval_ref:'raw-n-top',mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false,approved_at_ms:now-100,valid_until_ms:until,sample_device_id:'sample'};
 const b={...audit,schema:'geox.local-owner-preseason-synthetic-science.v1',decision:'AUTHORIZE_PRESEASON_SIMULATED_SCIENCE_REFERENCE_ONLY',approval_ref:'science-base',world:{...fertilizer}};
 const pr={fact_id:scope.program_fact_id,source:'manager/field-program/v1',payload:{...cs,status:'DRAFT',crop_code:'CORN',targets:{yield_target_basis:{product_type:'GRAIN_MAIZE'}}}};
 const identity={scope:cs,program_fact_id:scope.program_fact_id,crop_code:'CORN',cultivar_id:'TEST-MAIZE'};
 const records=new Map();let count=0,active=true;
 const writerPool={query:async(sql,args)=>{
  if(sql.includes('pg_roles'))return {rows:[{db:'geox_pv02_i1_test',sr:'geox_runtime_v1',cr:'geox_runtime_v1',rolsuper:false,ddl:false,writing:true}]};
  if(sql.includes('clock_timestamp'))return {rows:[{now:new Date()}]};
  if(sql.includes('INSERT INTO')){const [fact_id,occurred_at,source,record_json]=args;count++;assert(!records.has(fact_id));records.set(fact_id,{fact_id,occurred_at,source,record_json:JSON.parse(record_json)});return {rows:[],rowCount:1};}
  throw Error(sql);
 }};
 const pool={query:async(sql,args)=>{
  if(sql.includes('pg_roles'))return {rows:[{db:'geox_pv02_i1_test',sr:'geox_i1_isolated_reader_v1',cr:'geox_i1_isolated_reader_v1',rolsuper:false,ddl:false,writing:false}]};
  if(sql.includes('SELECT fact_id'))return {rows:records.has(args[0])?[structuredClone(records.get(args[0]))]:[]};
  throw Error(sql);
 }};
 const args={writerPool,pool,profile,readPolicy:()=>policy,consent,current:()=>active,
  readAdmission:()=>g,readSourceAdmission:async()=>structuredClone(s),assertSourceAdmissionCurrent:r=>digest(r)===digest(s),readPreseasonAdmission:()=>b,readCurrentProgram:async()=>pr,readCurrentThermalIdentity:async()=>identity,calendar};
 return {args,g,s,b,records,count:()=>count,stop(){active=false;}};
}
test('N_TOP exact independent context retained in isolated source, same N label, current permit and exact readback',async()=>{
 const prior=process.env.MCFT_I1_TEST_ONLY;process.env.MCFT_I1_TEST_ONLY='1';
 try{
  const f=fixture(),x=await prepareManagerLocalScenarioNTopSourceV1(f.args);
  assert.equal(x.assertCurrent(),true);assert.equal(await x.refresh(),true);assert.equal(f.count(),1);
  const {content_sha256,...body}=x.context.sample_support;
  assert.equal(content_sha256,digest(body));assert.equal(body.device_id,'sample');
  assert.equal(body.approved_at_ms,Date.parse(x.proof.actual_retained_at));
  assert.equal(x.context.credit_history.residual_n_kg_ha,0);
  assert.equal(x.proof.action_authority,false);assert.equal(x.proof.scientific_qualification,'NOT_ESTABLISHED');
  const replay=await prepareManagerLocalScenarioNTopSourceV1(f.args);assert.deepEqual(replay.context,x.context);assert.equal(f.count(),1);
  x.context.sample_support.representative=false;assert.equal(x.assertCurrent(),false);
  f.s.approval_ref='other';assert.equal(replay.assertCurrent(),false);assert.equal(await replay.refresh(),false);await assert.rejects(()=>prepareManagerLocalScenarioNTopSourceV1(f.args));f.s.approval_ref='raw-n-top';assert.equal(await replay.refresh(),true);
  const f2=fixture();f2.b.world.n_mass_pct=30;await assert.rejects(()=>prepareManagerLocalScenarioNTopSourceV1(f2.args));assert.equal(f2.count(),0);
  const f3=fixture();f3.g.world.sample_device_id='foreign';await assert.rejects(()=>prepareManagerLocalScenarioNTopSourceV1(f3.args));
  const f4=fixture(),y=await prepareManagerLocalScenarioNTopSourceV1(f4.args);f4.g.status='REVOKED';assert.equal(y.assertCurrent(),false);
  const f5=fixture(),z=await prepareManagerLocalScenarioNTopSourceV1(f5.args);f5.stop();assert.equal(z.assertCurrent(),false);
  const expired=fixture();expired.g.valid_until_ms=Date.now()-1;await assert.rejects(()=>prepareManagerLocalScenarioNTopSourceV1(expired.args));
  const claimed=fixture();claimed.g.world.site.source_catalog_version='GEOX_PRODUCTION_KNOWLEDGE_CATALOG_V2';await assert.rejects(()=>prepareManagerLocalScenarioNTopSourceV1(claimed.args));
  const f6=fixture(),q=await prepareManagerLocalScenarioNTopSourceV1(f6.args);f6.records.get(q.proof.source_ref).record_json.payload.context.credit_history.complete=false;await assert.rejects(()=>prepareManagerLocalScenarioNTopSourceV1(f6.args));
 }finally{if(prior===undefined)delete process.env.MCFT_I1_TEST_ONLY;else process.env.MCFT_I1_TEST_ONLY=prior;}
});
