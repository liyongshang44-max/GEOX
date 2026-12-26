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
test('finite owner plan envelope selects unresolved prior operations before any successor',async()=>{
 const {selectAutonomousNativePlanV1}=await import('./manager_autonomous_native_dispatch_v1.js');
 const scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'pr',program_fact_id:'pv'};
 const g=(i:number)=>({purpose:'AUTONOMOUS_NATIVE_SIMULATION_TEST_ONLY',status:'ACTIVE',test_only:true,production_hold:true,physical_execution:false,approval_ref:'approval',scope,operation_plan_id:'p'+i,operation_plan_fact_id:'p-fact'+i,binding_fact_id:'binding'+i,grant_ref:'grant'+i,case_ref:{id:'case'+i},valid_until_ms:2000}) as any;
 const checkpoint={scope,program_fact_id:'pv',approval_ref:'approval'},grants=[g(1),g(2),g(3)],seen:string[]=[];
 assert.equal((await selectAutonomousNativePlanV1(grants,checkpoint,1000,async x=>{seen.push(x.operation_plan_id);return x.operation_plan_id==='p1'?'UNKNOWN':'NOT_APPLIED';}))?.operation_plan_id,'p1');assert.deepEqual(seen,['p1']);
 assert.equal((await selectAutonomousNativePlanV1(grants,checkpoint,1000,async x=>x.operation_plan_id==='p1'?'APPLIED':'NOT_APPLIED'))?.operation_plan_id,'p2');
 assert.equal(await selectAutonomousNativePlanV1([g(1),g(1)],checkpoint,1000,async()=>{throw Error('must not read progress');}),null);
 assert.equal(await selectAutonomousNativePlanV1(grants,checkpoint,2000,async()=> 'UNKNOWN'),null);
 assert.equal(await selectAutonomousNativePlanV1(grants,checkpoint,1000,async()=> 'APPLIED'),null);
});
