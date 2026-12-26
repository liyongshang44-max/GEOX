import {test} from 'node:test';
import assert from 'node:assert/strict';
import {digest} from '../field/soil_csv_p2_v1.js';
import {createNativeAutonomousCheckpointStoreV1,readNativeAutonomousStatusV1} from './manager_autonomous_native_checkpoint_store_v1.js';
const scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'pr',program_fact_id:'pv'};
const grant={...scope,action:'READ_FIELD_PROGRAM'} as any,program={fact_id:'pv',payload:scope} as any;
const source='fop/autonomous/native-checkpoint/test-only/v1',type='fop_autonomous_native_checkpoint_test_only_v1',approval='TEST_ONLY-approval';
function row(revision:number,state='WAIT'){
 const checkpoint={scope:{tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'pr'},approval_ref:approval,revision,source_event_ref:'source-event',program_fact_id:state==='STOPPED'?null:'pv',state,reason:state==='STOPPED'?'AUTHORITY_REVOKED':'BELOW_REFERENCE_THRESHOLD_RECHECK',checked_at_ms:1000+revision,next_check_at_ms:state==='STOPPED'?null:2000+revision,candidate_ids:[],test_only:true,production_hold:true,physical_execution:false,action_authority:false};
 const body={scope,approval_ref:approval,valid_until_ms:20000,checkpoint,test_only:true,physical_execution:false,action_authority:false};
 return {fact_id:'fop_native_checkpoint_'+digest([Object.values(scope),approval,revision]),source,record_json:{type,payload:{...scope,approval_ref:approval,body,body_sha256:digest(body)}}};
}
const db=(rows:any[])=>({query:async(sql:string,args:any[])=>{assert(sql.includes("LIMIT 2"));assert.deepEqual(args,[source,type,...Object.values(scope)]);return {rows,rowCount:rows.length};}} as any);
test('manager sees only sanitized last recorded status and freshness, not execution authority or source payload',async()=>{
 const x=await readNativeAutonomousStatusV1(db([row(2),row(1)]),grant,program,1500);
 assert.deepEqual(x,{state:'WAIT',reason:'BELOW_REFERENCE_THRESHOLD_RECHECK',checked_at_ms:1002,next_check_at_ms:2002,recorded_revision:2,freshness:'LAST_RECORDED',test_only:true,action_authority:false,physical_execution:false});
 assert.equal((await readNativeAutonomousStatusV1(db([row(2),row(1)]),grant,program,8000))?.freshness,'CHECK_OVERDUE');
 assert.equal((await readNativeAutonomousStatusV1(db([row(2),row(1)]),grant,program,20001))?.freshness,'AUTHORIZATION_WINDOW_ENDED');
 assert.deepEqual((await readNativeAutonomousStatusV1(db([row(3,'STOPPED'),row(2)]),grant,program,50000))?.freshness,'STOPPED');
});
test('invalid or unscoped status is never displayed',async()=>{
 const bad=row(2);bad.record_json.payload.body.checkpoint.reason='changed';
 assert.equal(await readNativeAutonomousStatusV1(db([bad,row(1)]),grant,program,1500),null);
 assert.equal(await readNativeAutonomousStatusV1(db([row(4),row(1)]),grant,program,1500),null);
 await assert.rejects(readNativeAutonomousStatusV1(db([row(1)]),{...grant,field_id:'different'},program,1500),/READ_SCOPE_DENIED/);
});
test('durable checkpoint writer is private only, before DB access',()=>{
 let count=0;assert.throws(()=>createNativeAutonomousCheckpointStoreV1({pool:{connect(){count++;throw Error('touched');}} as any} as any),/PRIVATE_RUNTIME_ONLY/);assert.equal(count,0);
});
