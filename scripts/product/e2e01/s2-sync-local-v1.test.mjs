import test from 'node:test';
import assert from 'node:assert/strict';
import {runIndependentS2ForegroundV1,independentS2AttemptBudgetV1,validateS2ForegroundBudgetV1} from './s2-sync-local-v1.mjs';

const ok=(next_due_ms,status='UPDATED')=>({exit_code:0,receipt:{status,result:{next_due_ms},counts:{oauth:status==='NOT_DUE'?0:1,catalog:0,statistics:0,process:0,s3_put:0,s3_get:1}}});
test('foreground follows producer due time, does not overlap and honors the explicit cycle cap',async()=>{
 let now=1,running=false;const calls=[],receipts=[];
 const result=await runIndependentS2ForegroundV1({untilMs:200000,maxCycles:2},{
  clock:()=>now,sleep:async ms=>{assert(ms<=60000);now+=ms;},assertCurrent(){},
  cycle:async()=>{assert.equal(running,false);running=true;calls.push(now);await Promise.resolve();running=false;return ok(now+120000);},
  emit:r=>receipts.push(r),
 });
 assert.deepEqual(calls,[1,120001]);assert.equal(receipts.length,2);assert.equal(result.status,'S2_FOREGROUND_LIMIT_REACHED');
});
test('no repeat if source approval is revoked while waiting for the next due cycle',async()=>{
 let now=1,cycles=0,revoked=false;
 const result=await runIndependentS2ForegroundV1({untilMs:300000,maxCycles:4},{
  clock:()=>now,sleep:async ms=>{now+=ms;revoked=true;},assertCurrent(){if(revoked)throw Error('revoked');},
  cycle:async()=>{cycles++;return ok(120001);},
 });
 assert.equal(cycles,1);assert.equal(result.status,'HOLD_S2_FOREGROUND_AUTHORITY');assert.equal(result.exit_code,2);
});
test('due after authorized window cannot cause a second cycle',async()=>{
 let cycles=0;
 const result=await runIndependentS2ForegroundV1({untilMs:30000,maxCycles:3},{
  clock:()=>1,sleep:async()=>assert.fail('unnecessary wait'),assertCurrent(){},
  cycle:async()=>{cycles++;return ok(30000,'NOT_DUE');},
 });
 assert.equal(cycles,1);assert.equal(result.status,'S2_FOREGROUND_NEXT_DUE_OUTSIDE_WINDOW');
});
test('failed cycle or invalid due time stops without automatic retry',async()=>{
 for(const out of [{exit_code:2,receipt:{status:'HOLD_S2_LOCAL_CYCLE'}},ok(1)]){
  let calls=0;
  const result=await runIndependentS2ForegroundV1({untilMs:300000,maxCycles:4},{
   clock:()=>1,sleep:async()=>assert.fail('must not retry'),assertCurrent(){},cycle:async()=>{calls++;return out;},
  });
  assert.equal(calls,1);assert.equal(result.exit_code,2);
 }
});

import {customerWorkspaceProfile,hash} from './contract.mjs';
import {independentS2PrefixV1,validateIndependentS2AcquisitionV1,runIndependentS2FarmForegroundV1,selectedLandIdentityV1} from './s2-sync-local-v1.mjs';
test('explicit non-primary S2 selection uses exact land and separate acquisition authority with bounded expiry',()=>{
 const subject='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',now=Date.parse('2026-12-22T04:00:00Z'),expires_at='2026-12-22T05:00:00.000Z',valid_until='2026-12-22T04:30:00.000Z';
 const base={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'TEST_ONLY farm',revision:1,status:'ACTIVE',create_status:'ACTIVE',approval_ref:'owner-base',expires_at,field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM']};
 const primary=customerWorkspaceProfile(base,subject).field_id,secondary='field_customer_'+hash('geox.customer.secondary.v1|'+primary.slice('field_customer_'.length)).slice(0,32),third='field_customer_'+'c'.repeat(32);
 const row={field_id:third,farm_id:'farm-test',status:'ACTIVE',approval_ref:'owner-third-read',valid_until};
 let p={...base,r2_farm_scope:{farm_id:'farm-test',revision:1,status:'ACTIVE',approval_ref:'owner-farm',valid_until:expires_at,field_ids:[primary,secondary],second_access:{status:'ACTIVE',actions:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM'],approval_ref:'owner-second',valid_until:expires_at}},r2_independent_farm_setup:{mode:'TEST_ONLY',status:'ACTIVE',approval_ref:'owner-setup',valid_until:expires_at,actions:['CONFIRM_FARM_DIRECTORY']},r2_additional_field_reads:[row]};
 const profile=customerWorkspaceProfile(p,subject),scope={...profile.scope,field_id:third},boundary_sha256='a'.repeat(64);
 const g={status:'ACTIVE',test_only:true,production_authorized:false,source_processing_retention_confirmed:true,single_host_exclusive_confirmed:true,subject,scope,boundary_sha256,boundary_version:'1',prefix:independentS2PrefixV1(scope,boundary_sha256),approval_ref:'owner-third-source',valid_until};
 assert.deepEqual(validateIndependentS2AcquisitionV1(g,profile,p,now,third),g);
 assert.throws(()=>validateIndependentS2AcquisitionV1(g,profile,p,now,primary),/ACQUISITION_NOT_CURRENT/);
 assert.throws(()=>validateIndependentS2AcquisitionV1({...g,approval_ref:row.approval_ref},profile,p,now,third),/ACQUISITION_NOT_CURRENT/);
 assert.throws(()=>validateIndependentS2AcquisitionV1({...g,valid_until:expires_at},profile,p,now,third),/ACQUISITION_NOT_CURRENT/);
 assert.throws(()=>validateIndependentS2AcquisitionV1({...g,prefix:independentS2PrefixV1({...scope,field_id:primary},boundary_sha256)},profile,p,now,third),/ACQUISITION_NOT_CURRENT/);
 assert.throws(()=>validateIndependentS2AcquisitionV1(g,profile,p,Date.parse(valid_until),third),/LAND_READ_NOT_CURRENT/);
 const oldIdentity=selectedLandIdentityV1(p,profile,primary),oldExtra=selectedLandIdentityV1(p,profile,third);
 p={...p,revision:2,r2_additional_field_reads:[{...row,status:'REVOKED'}]};
 assert.equal(selectedLandIdentityV1(p,profile,primary),oldIdentity);
 assert.notEqual(selectedLandIdentityV1(p,profile,third),oldExtra);
 assert.throws(()=>validateIndependentS2AcquisitionV1(g,profile,p,now,third),/LAND_READ_NOT_CURRENT/);
 const a={...g,scope:{...scope,field_id:primary},prefix:independentS2PrefixV1({...scope,field_id:primary},boundary_sha256),approval_ref:'owner-primary-source'};
 assert.deepEqual(validateIndependentS2AcquisitionV1(a,profile,p,now),a);
});
test('farm due queue runs one cycle at a time and continues other fields when one is revoked',async()=>{
 let now=100,running=false;const calls=[],emitted=[];
 const field=(field_id,assertCurrent)=>({field_id,assertCurrent,async cycle(){assert.equal(running,false);running=true;calls.push([field_id,now]);await Promise.resolve();running=false;return ok(now+120000);}});
 const result=await runIndependentS2FarmForegroundV1({untilMs:240001,maxCycles:2,fields:[field('a',()=>{}),field('b',()=>{if(now>100)throw Error('withdrawn');}),field('c',()=>{throw Error('no acquisition');})]},
 {clock:()=>now,sleep:async ms=>{assert(ms<=60000);now+=ms;},emit:(f,r)=>emitted.push([f,r.status])});
 assert.deepEqual(calls,[['a',100],['b',100],['a',120100]]);
 assert.deepEqual(emitted,[['a','UPDATED'],['b','UPDATED'],['a','UPDATED']]);
 assert.equal(result.status,'HOLD_S2_FARM_FOREGROUND_PARTIAL');
 assert.deepEqual(result.fields.map(f=>[f.field_id,f.cycles,f.status]),[['a',2,'S2_FOREGROUND_LIMIT_REACHED'],['b',1,'HOLD_S2_FOREGROUND_AUTHORITY'],['c',0,'HOLD_S2_FOREGROUND_AUTHORITY']]);
});

import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Pool} from 'pg';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {describeIndependentS2BindingV1} from './s2-sync-local-v1.mjs';
test('actual binding entry emits exact existing policy path, scope and boundary, without writes or provider requests',async t=>{
 const root=mkdtempSync(join(tmpdir(),'geox-s2-binding-'));
 const platform=Object.getOwnPropertyDescriptor(process,'platform'),oldUrl=process.env.GEOX_E2E01_DATABASE_URL;
 const subject='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
 const base={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'Isolated binding test',revision:1,status:'ACTIVE',create_status:'ACTIVE',approval_ref:'owner-base',expires_at:new Date(Date.now()+3600000).toISOString(),field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM']};
 const primary=customerWorkspaceProfile(base,subject).field_id,secondary='field_customer_'+hash('geox.customer.secondary.v1|'+primary.slice('field_customer_'.length)).slice(0,32),third='field_customer_'+'c'.repeat(32);
 const p={...base,r2_farm_scope:{farm_id:'farm-test',revision:1,status:'ACTIVE',approval_ref:'owner-farm',valid_until:base.expires_at,field_ids:[primary,secondary],second_access:{status:'ACTIVE',actions:['READ_FIELD_GEOMETRY'],approval_ref:'owner-second',valid_until:base.expires_at}},r2_independent_farm_setup:{mode:'TEST_ONLY',status:'ACTIVE',approval_ref:'owner-setup',valid_until:base.expires_at,actions:['CONFIRM_FARM_DIRECTORY']},r2_additional_field_reads:[{field_id:third,farm_id:'farm-test',status:'ACTIVE',approval_ref:'owner-third',valid_until:base.expires_at}]};
 const profile=customerWorkspaceProfile(p,subject),scope={...profile.scope,field_id:profile.field_id};let activeScope=scope;
 const geometry={type:'Polygon',coordinates:[[[4,52],[4.001,52],[4.001,52.001],[4,52.001],[4,52]]]},updated_ts_ms='1234',boundaryHash=digest({geometry,updated_ts_ms});
 const policyPath=join(root,'policy.json'),configPath=join(root,'config.json'),raw=JSON.stringify(p);
 writeFileSync(policyPath,raw);writeFileSync(configPath,JSON.stringify({customerWorkspace:'TEST_ONLY',r2DecisionWorkbench:'TEST_ONLY',subject,ownerPolicy:policyPath}));
 const commands=[];let releases=0,ends=0;
 try{
  Object.defineProperty(process,'platform',{value:'win32',configurable:true});
  process.env.GEOX_E2E01_DATABASE_URL='postgres://geox_runtime_v1:isolated-fixture@127.0.0.1:15435/landos';
  t.mock.method(Pool.prototype,'connect',async()=>({query:async(sql,args)=>{
    commands.push(sql);
    if(sql.startsWith('SELECT current_database()'))return {rowCount:1,rows:[{db:'landos',actor:'geox_runtime_v1',current_actor:'geox_runtime_v1',safe:true}]};
    if(sql.startsWith('SELECT p.polygon_geojson_json')){assert.deepEqual(args,[activeScope.tenant_id,activeScope.project_id,activeScope.group_id,activeScope.field_id]);return {rows:[{polygon_geojson_json:geometry,updated_ts_ms}]};}
    assert.match(sql,/^(BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY|SET LOCAL statement_timeout='5s'|COMMIT|ROLLBACK)$/);return {rows:[]};
   },release(){releases++;}}));
  t.mock.method(Pool.prototype,'end',async()=>{ends++;});
  t.mock.method(globalThis,'fetch',()=>assert.fail('binding must not make provider requests'));
  const binding=await describeIndependentS2BindingV1(configPath);
  assert.equal(binding.status,'S2_INDEPENDENT_BOUNDARY_BINDING_READ_ONLY');
  assert.equal(binding.binding_paths.owner_policy,policyPath);
  assert.equal(binding.binding_paths.config,configPath);
  assert.deepEqual(binding.scope,scope);assert.equal(binding.boundary_sha256,boundaryHash);assert.equal(binding.boundary_version,updated_ts_ms);
  assert.equal(binding.prefix,independentS2PrefixV1(scope,boundaryHash));
  assert.equal(binding.acquisition_selection_path,join(root,'s2-acquisition-selection.json'));
  assert.equal(binding.binding_paths.acquisition_selection,binding.acquisition_selection_path);
  assert.deepEqual(binding.required_independent_configuration.reader_env,['GEOX_CUSTOMER_S2_READ_ACCESS_KEY_ID','GEOX_CUSTOMER_S2_READ_SECRET_ACCESS_KEY']);
  activeScope={...scope,field_id:third};
  const nonPrimary=await describeIndependentS2BindingV1(configPath,third);
  assert.deepEqual(nonPrimary.scope,activeScope);
  assert.equal(nonPrimary.acquisition_selection_path,join(root,'s2-acquisition-selection-'+third+'.json'));
  assert.equal(nonPrimary.binding_paths.acquisition_selection,nonPrimary.acquisition_selection_path);
  const suffix='_'+third.slice('field_customer_'.length).toUpperCase();
  assert.deepEqual(nonPrimary.required_independent_configuration.reader_env,['GEOX_CUSTOMER_S2_READ_ACCESS_KEY_ID'+suffix,'GEOX_CUSTOMER_S2_READ_SECRET_ACCESS_KEY'+suffix]);
  assert.notEqual(nonPrimary.prefix,binding.prefix);
  assert.notEqual(nonPrimary.binding_paths.writer_dpapi,binding.binding_paths.writer_dpapi);
  assert.notEqual(nonPrimary.binding_paths.source_dpapi,binding.binding_paths.source_dpapi);
  assert.equal(nonPrimary.source_authorization_created,false);assert.equal(nonPrimary.schedule_registered,false);
  assert.equal(binding.source_authorization_created,false);assert.equal(binding.source_access_verified,false);assert.equal(binding.display_published,false);
  assert.equal(releases,2);assert.equal(ends,2);assert.equal(readFileSync(policyPath,'utf8'),raw);
  assert(commands.includes('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY'));assert(commands.includes('COMMIT'));
 }finally{
  Object.defineProperty(process,'platform',platform);
  if(oldUrl===undefined)delete process.env.GEOX_E2E01_DATABASE_URL;else process.env.GEOX_E2E01_DATABASE_URL=oldUrl;
  rmSync(root,{recursive:true,force:true});
 }
});

test('explicit restarted single-field foreground preserves remaining acquisition budget for a verified read-only NOT_DUE probe',async()=>{
 let now=1,calls=0;const approvals=[];
 const result=await runIndependentS2ForegroundV1({untilMs:300000,maxCycles:1},{clock:()=>now,sleep:async ms=>{now+=ms;},assertCurrent(){approvals.push(now);},cycle:async()=>++calls===1?ok(120001,'NOT_DUE'):ok(240001,'NO_NEW_SCENES')});
 assert.equal(calls,2);assert.equal(now,120001);assert.equal(result.cycles,1);assert.equal(result.status,'S2_FOREGROUND_LIMIT_REACHED');assert(approvals.includes(120001));
 const refused=await runIndependentS2ForegroundV1({untilMs:300000,maxCycles:1},{clock:()=>1,sleep:async()=>assert.fail('unverified counter does not preserve budget'),assertCurrent(){},cycle:async()=>({...ok(120001,'NOT_DUE'),receipt:{...ok(120001,'NOT_DUE').receipt,counts:{oauth:1}}})});assert.equal(refused.cycles,1);
});
test('farm scheduler preserves independently approved field budget only for verified read-only due probe',async()=>{
 let now=1;const calls=new Map();const field=field_id=>({field_id,assertCurrent(){},async cycle(){const n=(calls.get(field_id)??0)+1;calls.set(field_id,n);return n===1?ok(120001,'NOT_DUE'):ok(240001,'NO_NEW_SCENES');}});
 const result=await runIndependentS2FarmForegroundV1({untilMs:300000,maxCycles:1,fields:[field('a'),field('b')]},{clock:()=>now,sleep:async ms=>{now+=ms;}});
 assert.equal(result.status,'S2_FARM_FOREGROUND_COMPLETE');assert.deepEqual(result.fields,[{field_id:'a',cycles:1,status:'S2_FOREGROUND_LIMIT_REACHED'},{field_id:'b',cycles:1,status:'S2_FOREGROUND_LIMIT_REACHED'}]);assert.deepEqual([...calls],[['a',2],['b',2]]);
});

test('foreground budget comes only from the existing explicit new acquisition grant; legacy one-shot does not become multi-run',()=>{
 const now=Date.now(),valid_until=new Date(now+3600000).toISOString(),subject='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
 const owner={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'Budget fixture',revision:1,status:'ACTIVE',create_status:'ACTIVE',approval_ref:'owner-land',expires_at:valid_until,field_grants:['READ_FIELD_GEOMETRY']};
 const profile=customerWorkspaceProfile(owner,subject),scope={...profile.scope,field_id:profile.field_id},boundary_sha256='a'.repeat(64);
 const legacy={status:'ACTIVE',test_only:true,production_authorized:false,source_processing_retention_confirmed:true,single_host_exclusive_confirmed:true,subject,scope,boundary_sha256,boundary_version:'1',prefix:independentS2PrefixV1(scope,boundary_sha256),approval_ref:'owner-legacy-once',valid_until};
 assert.equal(independentS2AttemptBudgetV1(validateIndependentS2AcquisitionV1(legacy,profile,owner,now)).max,1);
 assert.throws(()=>validateS2ForegroundBudgetV1(legacy,now+1,1),/EXCEEDS_GRANT/);
 const grant={...legacy,approval_ref:'new-explicit-source-budget',max_provider_cycles:2,provider_budget_authorized_at:new Date(now-1000).toISOString()};
 validateIndependentS2AcquisitionV1(grant,profile,owner,now);
 validateS2ForegroundBudgetV1(grant,now+5000,2);assert.throws(()=>validateS2ForegroundBudgetV1(grant,now+5000,3),/EXCEEDS_GRANT/);
 const budget=independentS2AttemptBudgetV1(grant);
 assert.equal(budget.max,2);assert.equal(budget.key,independentS2AttemptBudgetV1({...grant,max_provider_cycles:3}).key);
 assert.notEqual(budget.binding,independentS2AttemptBudgetV1({...grant,max_provider_cycles:3}).binding);
 for(const bad of [{...grant,max_provider_cycles:5},{...grant,provider_budget_authorized_at:new Date(now+5000).toISOString()},{...grant,provider_budget_authorized_at:undefined}])assert.throws(()=>validateIndependentS2AcquisitionV1(bad,profile,owner,now),/ACQUISITION_NOT_CURRENT/);
});
