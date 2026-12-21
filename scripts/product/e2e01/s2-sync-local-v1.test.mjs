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
