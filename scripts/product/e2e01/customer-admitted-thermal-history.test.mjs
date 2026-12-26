import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {customerWorkspaceProfile} from './contract.mjs';
import {createCustomerAdmittedThermalHistoryV1} from './customer-admitted-thermal-history.mjs';
import {composeCustomerNativeReadPortsV1} from './customer-native-read-ports.mjs';
const NOW=Date.parse('2026-05-04T00:00:00.000Z'),until='2026-05-04T01:00:00.000Z';
const subject='90cfa68e-fda1-4eb9-82d1-2128595dba57';
const policy={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'Isolated thermal',revision:1,status:'ACTIVE',create_status:'REVOKED',field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM'],approval_ref:'fixture-land',expires_at:until};
const profile=customerWorkspaceProfile(policy,subject);
const scope={...profile.scope,field_id:profile.field_id,season_id:'season-a',program_fact_id:'plan-a',boundary_version:'1',boundary_sha256:'a'.repeat(64)};
const auth={...profile.scope,field_id:profile.field_id,actor_id:'fdw_'+subject,mapping_version:'fdw-local-mapping-v1',action:'READ_FIELD_GEOMETRY',valid_until_ms:Date.parse(until)};
const source={scope,approval_ref:'thermal-fixture',history_semantics:'FIELD_BOUND_HISTORICAL_LOCAL_DAY_EXTREMA_F',available_at:'2026-05-03T23:00:00.000Z',valid_until:until,local_time_zone:'UTC',history_ref:{source_ref:'fixture-temp',source_sha256:'sha256:'+'b'.repeat(64)},days:[{local_date:'2026-05-02',coverage:'COMPLETE',max_temp_f:70,min_temp_f:50}]};
const raw=Buffer.from(JSON.stringify(source)),context_sha256=createHash('sha256').update(raw).digest('hex');
const row={scope,mode:'TEST_ONLY',actor_id:auth.actor_id,mapping_version:auth.mapping_version,approval_ref:source.approval_ref,context_sha256,valid_from:'2026-05-03T23:00:00.000Z',valid_until:until};
const provision=options=>createCustomerAdmittedThermalHistoryV1({testOnly:true,subject,readPolicy:()=>policy,readAdmissions:()=>[row],readContext:()=>raw,assertAuthority:()=>true,assertCurrentAdmission:()=>true,clock:()=>NOW,...options});

test('fixed admitted reader verifies retained bytes and exact scope; no inputs are fabricated',async()=>{
 const port=provision();
 const read=await port.read(auth,scope);assert.equal(read.admitted_context_sha256,context_sha256);assert.deepEqual(read.days,source.days);
 assert.equal(port.assertCurrent(auth,scope,read),true);
 assert.equal(await port.read(auth,{...scope,season_id:'other'}),null);
 assert.equal(await port.read(auth,{...scope,boundary_sha256:'c'.repeat(64)}),null);
 assert.equal(port.assertCurrent(auth,scope,{...read,days:[]}),false);
 await assert.rejects(()=>provision({readContext:()=>Buffer.from('tampered')}).read(auth,scope),/CUSTOMER_THERMAL_SOURCE_NOT_CURRENT/);
 await assert.rejects(()=>provision({readAdmissions:()=>[row,row]}).read(auth,scope),/CUSTOMER_THERMAL_SOURCE_NOT_CURRENT/);
});
test('independent authority expiry, revoked source, async admission, wrong actor and invalid config fail closed',async()=>{
 for(const options of [{clock:()=>Date.parse(until)},{assertCurrentAdmission:()=>false},{assertCurrentAdmission:()=>Promise.resolve(true)},{assertCurrentAdmission:()=>Promise.reject(Error('async'))},{assertAuthority:()=>false}]){
  await assert.rejects(()=>provision(options).read(auth,scope),/CUSTOMER_THERMAL_SOURCE_NOT_CURRENT/);
 }
 await assert.rejects(()=>provision().read({...auth,actor_id:'foreign'},scope),/CUSTOMER_THERMAL_SOURCE_NOT_CURRENT/);
 const config={customerWorkspace:'TEST_ONLY',r2DecisionWorkbench:'TEST_ONLY',subject};
 const args={testOnly:true,config,profile,readConfig:()=>config,readPolicy:()=>policy,clock:()=>NOW};
 assert.equal(composeCustomerNativeReadPortsV1(args).seasonThermalHistory,undefined);
 const composed=composeCustomerNativeReadPortsV1({...args,sourceBindings:{thermal:{readAdmissions:()=>[row],readContext:()=>raw,assertAuthority:()=>true,assertCurrentAdmission:()=>true}}});
 assert.equal((await composed.seasonThermalHistory.read(auth,scope)).admitted_context_sha256,context_sha256);
});
