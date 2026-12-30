import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assessNativeDailyDepthBudgetV1,reserveNativeDailyDepthV1} from './manager_native_simulated_operating_v1.js';
test('daily depth includes prior unconfirmed claims and refuses cumulative exceedance',()=>{
 assert.deepEqual(assessNativeDailyDepthBudgetV1([12_000_000],8_000_000,20_000_000),{admitted:true,reserved_micro_mm:12_000_000,remaining_micro_mm:8_000_000});
 assert.deepEqual(assessNativeDailyDepthBudgetV1([12_000_000,8_000_000],1_000_000,20_000_000),{admitted:false,reserved_micro_mm:20_000_000,remaining_micro_mm:0});
 assert.equal(assessNativeDailyDepthBudgetV1([8_000_000],12_000_001,20_000_000).admitted,false);
 assert.throws(()=>assessNativeDailyDepthBudgetV1([NaN],1,20),/UNIT_INVALID/);
 assert.throws(()=>assessNativeDailyDepthBudgetV1([Number.MAX_SAFE_INTEGER],1,20),/TOTAL_INVALID/);
});
test('private reservation cannot access database or authority in ordinary runtime',async()=>{
 let accessed=0;const no=()=>{accessed++;throw Error('TOUCHED');};
 await assert.rejects(reserveNativeDailyDepthV1({connect:no} as any,{} as any,{} as any,{} as any,{} as any),/PRIVATE_RUNTIME_ONLY/);assert.equal(accessed,0);
});
