import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createManagerAutonomousReferenceLoopV1,type AutonomousReferenceCheckpointV1} from './manager_autonomous_reference_loop_v1.js';
const scope={tenant_id:'tenant-test',project_id:'project-test',group_id:'group-test',field_id:'field-test',season_id:'season-test',program_id:'program-test'};
function fixture(){
 let now=1000,grant=true,checkpoint:AutonomousReferenceCheckpointV1|null=null,reads=0,expireOnRead=false;
 const window={scope,approval_ref:'test-approved',valid_until_ms:6000,interval_ms:1000,test_only:true as const,production_hold:true as const};
 const ports={clock:()=>now,grantCurrent:async()=>grant,readCheckpoint:async()=>checkpoint,
  persist:async(revision:number,value:AutonomousReferenceCheckpointV1)=>{assert.equal(revision,checkpoint?.revision??0);checkpoint=value;},
  readSnapshot:async()=>{reads++;if(expireOnRead)grant=false;return {scope,program_fact_id:'program-fact',program_status:'DRAFT',production_plan:{program_fact_id:'program-fact',season_id:scope.season_id,sources:{current_science_preview:{status:'CURRENT_REFERENCE_PREVIEW',action_authority:false,test_only:true,production_eligible:false,persisted:false,candidates:[],reference_summary:{irrigation_days:[{threshold_status:'BELOW_RAW',depletion_mm:50,raw_mm:60}]}}}},test_only:true as const,action_authority:false as const};}};
 return {window,ports,time:(n:number)=>{now=n;},revoke:()=>{grant=false;},expireOnRead:()=>{expireOnRead=true;},reads:()=>reads,checkpoint:()=>checkpoint};
}
test('a same source event before next review neither recomputes nor writes; restart resumes checkpoint',async()=>{
 const f=fixture();let loop=createManagerAutonomousReferenceLoopV1(f.window,f.ports);
 const first=await loop.tick('observation-1');assert.equal(first?.state,'WAIT');assert.equal(first?.next_check_at_ms,2000);
 assert.equal(await loop.tick('observation-1'),null);assert.equal(f.reads(),1);
 loop.stop();loop=createManagerAutonomousReferenceLoopV1(f.window,f.ports);assert.equal(await loop.tick(),null);
 f.time(2000);assert.equal((await loop.tick())?.revision,2);assert.equal(f.reads(),2);
});
test('revocation mid-read discards candidate and future reads; no execution authority',async()=>{
 const f=fixture();f.expireOnRead();const loop=createManagerAutonomousReferenceLoopV1(f.window,f.ports);
 const result=await loop.tick();assert.equal(result?.state,'STOPPED');assert.equal(result?.program_fact_id,null);assert.deepEqual(result?.candidate_ids,[]);assert.equal(result?.next_check_at_ms,null);assert.equal(result?.action_authority,false);assert.equal(await loop.tick(),null);assert.equal(f.reads(),1);
});
test('expired approval and invalid window fail closed without provider read',async()=>{
 const f=fixture();const loop=createManagerAutonomousReferenceLoopV1(f.window,f.ports);f.time(6000);
 assert.equal((await loop.tick())?.reason,'APPROVAL_EXPIRED');assert.equal(f.reads(),0);
 assert.throws(()=>createManagerAutonomousReferenceLoopV1({...f.window,test_only:false as true},f.ports),/AUTONOMOUS_TEST_WINDOW_INVALID/);
});
