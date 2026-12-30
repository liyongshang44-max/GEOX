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
 assert.deepEqual(x,{lane:'NATIVE_SIMULATION_TEST_ONLY',state:'WAIT',reason:'BELOW_REFERENCE_THRESHOLD_RECHECK',checked_at_ms:1002,next_check_at_ms:2002,recorded_revision:2,freshness:'LAST_RECORDED',test_only:true,action_authority:false,physical_execution:false});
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
test('isolated trial status shows only exact model receipt and never native or actual cost',async()=>{
 const {readIsolatedAutonomousModelStatusV1}=await import('./manager_autonomous_native_checkpoint_store_v1.js');
 const checkpoint=row(3,'STOPPED').record_json.payload.body.checkpoint;
 const grant_ref='virtual-grant',event='source-event',modelScope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'pr'};
 const receipt={receipt_id:'sim-'+digest([Object.values(modelScope),approval,grant_ref,'pv',event]),scope:modelScope,program_fact_id:'pv',source_event_ref:event,approval_ref:approval,grant_ref,simulation:{status:'SIMULATED_MODEL_RESULT_TEST_ONLY',actual_metered_volume_l:null,physical_execution:false,simulated_calculated_volume_l:120},cost:{currency:'EUR',modeled_water_m3:.12,unit_price_per_m3:2,modeled_total:.24,actual_cost:null},test_only:true,production_hold:true,physical_execution:false,formal_eligible:false,native_receipt:false,actual_consumption:false};
 const record={scope,approval_ref:approval,valid_until_ms:20000,checkpoint,receipt,test_only:true,physical_execution:false};
 const p=(value:any)=>({mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',read:async()=>value}) as any;
 const result=await readIsolatedAutonomousModelStatusV1(p(record),grant,program,5000);
 assert.equal(result?.lane,'ISOLATED_MODEL_TEST_ONLY');assert.deepEqual(result?.model_receipt,{water_m3:.12,estimated_cost:.24,currency:'EUR',actual_cost:null,native_receipt:false});
 for(const altered of [{...receipt,native_receipt:true},{...receipt,actual_consumption:true},{...receipt,cost:{...receipt.cost,actual_cost:.24}},{...receipt,program_fact_id:'other'},{...receipt,cost:{...receipt.cost,modeled_total:99}}])assert.equal(await readIsolatedAutonomousModelStatusV1(p({...record,receipt:altered}),grant,program,5000),null);
 const cross=await readIsolatedAutonomousModelStatusV1(p({...record,scope:{...scope,field_id:'other'}}),grant,program,5000);assert.equal(cross,null);
});
