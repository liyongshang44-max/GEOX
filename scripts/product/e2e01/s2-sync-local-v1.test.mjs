import test from 'node:test';
import assert from 'node:assert/strict';
import {runIndependentS2ForegroundV1} from './s2-sync-local-v1.mjs';

const ok=(next_due_ms,status='UPDATED')=>({exit_code:0,receipt:{status,result:{next_due_ms}}});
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
