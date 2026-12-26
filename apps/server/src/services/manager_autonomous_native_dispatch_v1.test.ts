import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runAutonomousNativeDispatchV1} from './manager_autonomous_native_dispatch_v1.js';
test('private autonomous native dispatch defaults to denial before any port access',async()=>{
 if(process.env.FOP_B8_NATIVE_AUTONOMOUS_DISPATCH_TEST_ONLY==='1')throw Error('UNIT_TEST_MUST_NOT_FAKE_PRIVATE_CI');
 let calls=0;
 const deny=()=>{calls++;throw Error('PORT_TOUCHED');};
 const result=await runAutonomousNativeDispatchV1({} as any,{clock:deny,resolveCurrent:deny,grantCurrent:deny,claim:deny,submitExistingNativePlan:deny,recordOperating:deny,finish:deny});
 assert.deepEqual(result,{status:'HOLD',reason:'PRIVATE_NATIVE_SIMULATION_RUNTIME_REQUIRED',test_only:true,production_hold:true,physical_execution:false});
 assert.equal(calls,0);
});
