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

test('continuous reference checks same original plan across current capability and candidate changes without work or stage-specific logic',async()=>{
 const {projectManagerAutonomousSeasonPlanV1}=await import('../domain/program/manager_autonomous_season_plan_v1.js');
 let now=1000,active=true,checkpoint:AutonomousReferenceCheckpointV1|null=null,source='absent',resource=false,draft=0;
 const candidate={candidate_id:'second-crop-current-sowing',action_authority:false,measure:{kind:'SOWING',area_ha:1,seed_rate_seeds_per_ha:10,depth_cm:3,condition:'retained independent reference'}};
 const preview=()=>source==='absent'?{status:'SOURCE_UNAVAILABLE',action_authority:false}:{status:'CURRENT_REFERENCE_PREVIEW',persisted:false,test_only:true,production_eligible:false,action_authority:false,input_sha256:'b'.repeat(64),decision_time:new Date(now).toISOString(),candidates:source==='zero'?[]:[candidate]};
 const window={scope,approval_ref:'continuous-owner-reference',valid_until_ms:6000,interval_ms:1000,test_only:true as const,production_hold:true as const,reference_only:true as const,continuous_reference:true as const};
 const loop=createManagerAutonomousReferenceLoopV1(window,{
  clock:()=>now,grantCurrent:async()=>active,
  readCheckpoint:async()=>checkpoint,persist:async(rev,cp)=>{assert.equal(rev,checkpoint?.revision??0);checkpoint=cp;},
  readSnapshot:async()=>({scope,program_fact_id:'program-fact',program_status:'ACTIVE',production_plan:{program_fact_id:'program-fact',season_id:scope.season_id,sources:{current_science_preview:preview()}},test_only:true as const,action_authority:false as const}),
  async projectSeasonPlan(snap,previous){return projectManagerAutonomousSeasonPlanV1({scope,program_fact_id:snap.program_fact_id,crop_code:'SOYBEAN',planned_area_ha:1,season_start:'1970-01-01',season_end:'1970-01-03',preview:snap.production_plan.sources.current_science_preview,resources:resource?{scope,program_fact_id:snap.program_fact_id,source_ref:'current-resource',observed_at_ms:now,valid_until_ms:now+1000,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows:[{candidate_id:candidate.candidate_id,resource_ref:'matched-capability',quantity_unit:'SEEDS',available_quantity:1000,duration_ms:50,windows:[{start_ms:now,end_ms:now+500}]}]}:null,now_ms:now},previous);},
  async materializeReferenceDrafts(){draft++;throw Error('CONTINUOUS_REFERENCE_MUST_NOT_DRAFT');}
 });
 const first=await loop.tick('retained-unknown');assert.equal(first?.state,'WAIT');assert.equal(first?.reason,'CURRENT_SCIENCE_UNAVAILABLE');assert.equal(first?.next_check_at_ms,2000);
 source='current';now=1100;const second=await loop.tick('independent-new-source');assert.equal(second?.state,'REVIEW_REQUIRED');assert.deepEqual(second?.candidate_ids,[candidate.candidate_id]);assert.equal(second?.plan_review?.lines[0].status,'AWAIT_RESOURCE');
 resource=true;now=1200;const third=await loop.tick('independent-capability-change');assert.equal(third?.state,'REVIEW_REQUIRED');assert.equal(third?.plan_review?.lines[0].status,'AWAIT_SCIENCE_WINDOW');
 source='zero';now=1300;const fourth=await loop.tick('independent-no-current-candidate');assert.equal(fourth?.state,'WAIT');assert.equal(fourth?.reason,'NO_APPLICABLE_CURRENT_REFERENCE_RECHECK');
 active=false;now=1400;const stopped=await loop.tick();assert.equal(stopped?.state,'STOPPED');assert.equal(stopped?.next_check_at_ms,null);assert.equal(draft,0);
 assert.throws(()=>createManagerAutonomousReferenceLoopV1({...window,reference_only:undefined},{clock:()=>now,grantCurrent:async()=>true,readCheckpoint:async()=>null,persist:async()=>{},readSnapshot:async()=>{throw Error('no read');}}),/AUTONOMOUS_TEST_WINDOW_INVALID/);
});

test('generic continuous reference driver never invokes work or model adapters even with a ready current candidate',async()=>{
 const {createManagerAutonomousVirtualRuntimeV1}=await import('./manager_autonomous_virtual_runtime_v1.js');
 const {projectManagerAutonomousSeasonPlanV1}=await import('../domain/program/manager_autonomous_season_plan_v1.js');
 const now=Date.now(),until=now+5000,flags={test_only:true as const,production_hold:true as const,physical_execution:false as const,action_authority:false as const},program='program-fact';
 let stored:AutonomousReferenceCheckpointV1|null=null,actions=0,error:unknown;
 const candidate={candidate_id:'SOWING_REFERENCE',action_authority:false,measure:{kind:'SOWING',area_ha:1,seed_rate_seeds_per_ha:10,depth_cm:3,condition:'reference only'}};
 const preview={status:'CURRENT_REFERENCE_PREVIEW',persisted:false,test_only:true,production_eligible:false,action_authority:false,input_sha256:'b'.repeat(64),decision_time:new Date(now).toISOString(),candidates:[candidate],sowing_window_reference:{status:'REFERENCE_CANDIDATE',sowing_readiness:'CONDITIONAL_WINDOW_AVAILABLE',test_only:true,production_eligible:false,action_authority:false,program_fact_id:program,season_id:scope.season_id,scope,candidate_windows:[{start:new Date(now).toISOString(),end:new Date(until).toISOString(),condition_fact_id:'current-window',status:'CONDITIONAL_REFERENCE_WINDOW'}]}};
 const fail=async()=>{actions++;throw Error('READ_ONLY_ACTION_CALLED');};
 const runtime=createManagerAutonomousVirtualRuntimeV1({scope,approval_ref:'trial',valid_until_ms:until,interval_ms:1000,reference_only:true,continuous_reference:true,test_only:true,production_hold:true},{
  reference:{clock:()=>now,grantCurrent:async()=>true,readCheckpoint:async()=>stored,persist:async(_,cp)=>{stored=cp;},readSnapshot:async()=>({scope,program_fact_id:program,program_status:'ACTIVE',production_plan:{program_fact_id:program,season_id:scope.season_id,sources:{current_science_preview:preview}},...flags}),
   async projectSeasonPlan(){return projectManagerAutonomousSeasonPlanV1({scope,program_fact_id:program,crop_code:'SOYBEAN',planned_area_ha:1,season_start:new Date(now).toISOString().slice(0,10),season_end:new Date(until+86400000).toISOString().slice(0,10),preview,resources:{scope,program_fact_id:program,source_ref:'resource',observed_at_ms:now,valid_until_ms:until,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows:[{candidate_id:candidate.candidate_id,resource_ref:'seed',available_quantity:30,quantity_unit:'SEEDS',duration_ms:50,windows:[{start_ms:now,end_ms:until}]}]},now_ms:now});}},
  virtual:{clock:()=>now,grantCurrent:async()=>{actions++;return true;},claim:fail,finish:fail},resolveVirtualInputs:fail,applyModeledReceipt:fail,processScheduledWork:fail,subscribe:()=>()=>{},onOutcome(){actions++;},onError(e){error=e;}
 });
 try{runtime.start();await runtime.settled();assert.ifError(error);const cp=stored as AutonomousReferenceCheckpointV1|null;assert.equal(cp?.state,'AWAITING_AUTHORIZATION',JSON.stringify(cp));assert.equal(cp?.reason,'CURRENT_REFERENCE_CANDIDATES_READ_ONLY');assert.deepEqual(cp?.candidate_ids,[candidate.candidate_id]);assert.equal(actions,0);assert.equal(cp?.action_authority,false);}finally{runtime.stop();await runtime.settled();}
});

test('a persisted mixed-plan WAIT water reason still reaches the independent scheduled-work callback and exposes the exact candidate reference without extra reads',async t=>{
 const {createManagerAutonomousVirtualRuntimeV1}=await import('./manager_autonomous_virtual_runtime_v1.js');
 const {projectManagerAutonomousSeasonPlanV1}=await import('../domain/program/manager_autonomous_season_plan_v1.js');
 const now=Date.now(),until=now+10000,program='program-fact',flags={test_only:true as const,production_hold:true as const,physical_execution:false as const,action_authority:false as const};
 const candidate={candidate_id:'SOWING_REFERENCE',action_authority:false,measure:{kind:'SOWING',area_ha:1,seed_rate_seeds_per_ha:10,depth_cm:3,condition:'reference only'}};
 const preview={status:'CURRENT_REFERENCE_PREVIEW',persisted:false,test_only:true,production_eligible:false,action_authority:false,input_sha256:'b'.repeat(64),decision_time:new Date(now).toISOString(),candidates:[candidate],sowing_window_reference:{status:'REFERENCE_CANDIDATE',sowing_readiness:'CONDITIONAL_WINDOW_AVAILABLE',test_only:true,production_eligible:false,action_authority:false,program_fact_id:program,season_id:scope.season_id,scope,candidate_windows:[{start:new Date(now).toISOString(),end:new Date(until).toISOString(),condition_fact_id:'current-window',status:'CONDITIONAL_REFERENCE_WINDOW'}]}};
 const plan=projectManagerAutonomousSeasonPlanV1({scope,program_fact_id:program,crop_code:'SOYBEAN',planned_area_ha:1,season_start:new Date(now).toISOString().slice(0,10),season_end:new Date(until+86400000).toISOString().slice(0,10),preview,resources:{scope,program_fact_id:program,source_ref:'resource',observed_at_ms:now,valid_until_ms:until,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows:[{candidate_id:candidate.candidate_id,resource_ref:'seed',available_quantity:30,quantity_unit:'SEEDS',duration_ms:50,windows:[{start_ms:now,end_ms:until}]}]},now_ms:now});
 assert.equal(plan.lines.find(l=>l.candidate_id===candidate.candidate_id)?.status,'CONDITIONAL_SCHEDULE_REFERENCE');
 let stored:AutonomousReferenceCheckpointV1|null=null,snapshots=0,projects=0,scheduled=0,irrigation=0,error:unknown;
 const logs=t.mock.method(console,'log',()=>{});
 const fail=async()=>{irrigation++;throw Error('NO_IRRIGATION_CANDIDATE');};
 const runtime=createManagerAutonomousVirtualRuntimeV1({scope,approval_ref:'trial',valid_until_ms:until,interval_ms:5000,generic_harvest_reference:{approval_ref:'harvest',world_ref:'harvest-world',max_total_kg:100,irrigation_also_admitted:true,other_work_also_admitted:true},test_only:true,production_hold:true},{
  reference:{clock:()=>now,grantCurrent:async()=>true,readCheckpoint:async()=>stored,persist:async(_,cp)=>{stored=cp;},readSnapshot:async()=>{snapshots++;return {scope,program_fact_id:program,program_status:'ACTIVE',production_plan:{program_fact_id:program,season_id:scope.season_id,sources:{current_science_preview:preview}},...flags};},async projectSeasonPlan(){projects++;return plan;}},
  virtual:{clock:()=>now,grantCurrent:async()=>{irrigation++;return false;},claim:fail,finish:fail},resolveVirtualInputs:fail,applyModeledReceipt:fail,subscribe:fn=>{fn('current-independent-sowing-source');return ()=>{};},onOutcome(){irrigation++;},onError(e){error=e;},
  async processScheduledWork(cp){scheduled++;assert.deepEqual(cp,stored);assert.equal(cp.state,'WAIT');assert.equal(cp.reason,'NO_APPLICABLE_CURRENT_IRRIGATION_REFERENCE');assert.equal(cp.plan_review?.lines[0].status,'CONDITIONAL_SCHEDULE_REFERENCE');return {handled:true,followup:null};}
 });
 try{runtime.start();await runtime.settled();assert.ifError(error);assert.equal(scheduled,1);assert.equal(snapshots,1);assert.equal(projects,1);assert.equal(irrigation,0);
  const row=logs.mock.calls.find(c=>c.arguments[0]==='LOCAL_AUTONOMOUS_CURRENT_WORK_REFERENCES');assert(row);const d=JSON.parse(String(row.arguments[1]));assert.equal(d.aggregate_reason,'NO_APPLICABLE_CURRENT_IRRIGATION_REFERENCE');assert.equal(d.candidates[0].candidate_id,'SOWING_REFERENCE');assert.equal(d.candidates[0].status,'CONDITIONAL_SCHEDULE_REFERENCE');assert.equal(d.candidates[0].engineering_reference_present,false);assert.equal(d.next_check_at_ms,now+5000);assert.equal(d.action_authority,false);
 }finally{runtime.stop();await runtime.settled();}
});

test('same-observation scientific readiness is read immediately after busy work, coalesces latest readiness without changing evidence identity',async()=>{
 const {createManagerAutonomousVirtualRuntimeV1}=await import('./manager_autonomous_virtual_runtime_v1.js');
 for(const delay of [0,43522]){
  let now=1000000,grant=true,checkpoint:AutonomousReferenceCheckpointV1|null=null,ready=false;
  let notify!:(ref:string,version?:string)=>void,error:unknown,reads:number[]=[],reviewed:string[]=[],actions=0;
  let started!:()=>void,release!:()=>void;
  const busy=new Promise<void>(r=>{started=r}),unlocked=new Promise<void>(r=>{release=r});
  const fail=async()=>{actions++;throw Error('NO_ACTION_AUTHORITY');};
  const runtime=createManagerAutonomousVirtualRuntimeV1({scope,approval_ref:'science-ready-test',valid_until_ms:now+100000,interval_ms:5000,test_only:true,production_hold:true},{
   reference:{clock:()=>now,grantCurrent:async()=>grant,readCheckpoint:async()=>checkpoint,
    persist:async(rev,cp)=>{assert.equal(rev,checkpoint?.revision??0);checkpoint=cp;},
    readSnapshot:async()=>{reads.push(now-1000000);return {scope,program_fact_id:'p',program_status:'ACTIVE',test_only:true,action_authority:false,production_plan:{program_fact_id:'p',season_id:scope.season_id,sources:{current_science_preview:{status:'CURRENT_REFERENCE_PREVIEW',action_authority:false,test_only:true,production_eligible:false,persisted:false,candidates:ready?[{candidate_id:'IRRIGATION_REVIEW',action_authority:false,measure:{}}]:[]}}}};},
    projectSeasonPlan:async()=>{if(reads.length===1){started();await unlocked;}return null;}},
   virtual:{clock:()=>now,grantCurrent:async()=>false,claim:fail,finish:fail},resolveVirtualInputs:async cp=>{reviewed.push(cp.source_event_ref!);return null;},applyModeledReceipt:fail,
   subscribe:fn=>{notify=fn;fn('obs1');return()=>{};},onOutcome(){actions++;},onError(e){error=e;}
  });
  try{
   runtime.start();await busy;
   if(!delay){release();await runtime.settled();}
   now+=1000;ready=true;
   notify('obs1'); // old repeated observation must not force a reread
   if(!delay){await runtime.settled();assert.deepEqual(reads,[0]);}
   notify('obs1','a'.repeat(64));notify('obs1','a'.repeat(64));notify('obs1','b'.repeat(64));
   if(delay){now=1000000+delay;release();}
   await runtime.settled();assert.ifError(error);
   assert.deepEqual(reads,[0,delay||1000]);assert.deepEqual(reviewed,['obs1']);assert.equal((checkpoint as AutonomousReferenceCheckpointV1|null)?.source_event_ref,'obs1');
   assert.equal((checkpoint as AutonomousReferenceCheckpointV1|null)?.reason,'IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED');
   assert.equal((checkpoint as AutonomousReferenceCheckpointV1|null)?.action_authority,false);
   now+=1000;notify('obs1','c'.repeat(64));await runtime.settled();
   assert.deepEqual(reads,[0,delay||1000,(delay||1000)+1000]);assert.deepEqual(reviewed,['obs1','obs1']);
   const before=reads.length;grant=false;notify('obs1','d'.repeat(64));await runtime.settled();
   assert.equal(reads.length,before);assert.equal((checkpoint as AutonomousReferenceCheckpointV1|null)?.state,'STOPPED');assert.equal(actions,0);
  }finally{release();runtime.stop();await runtime.settled();}
 }
});

test('a current scientific readiness wake is not delayed behind an older queued ordinary observation; the ordinary wake is retained',async()=>{
 const {createManagerAutonomousVirtualRuntimeV1}=await import('./manager_autonomous_virtual_runtime_v1.js');
 let now=1000000,checkpoint:AutonomousReferenceCheckpointV1|null=null,ready=false,reads=0,actions=0,error:unknown;
 let notify!:(ref:string,version?:string)=>void,started!:()=>void,release!:()=>void;
 const persisted:AutonomousReferenceCheckpointV1[]=[],blocked=new Promise<void>(r=>{started=r}),unlock=new Promise<void>(r=>{release=r});
 const fail=async()=>{actions++;throw Error('NO_ACTION_AUTHORITY');};
 const runtime=createManagerAutonomousVirtualRuntimeV1({scope,approval_ref:'science-queue-order',valid_until_ms:now+100000,interval_ms:5000,test_only:true,production_hold:true},{
  reference:{clock:()=>now,grantCurrent:async()=>true,readCheckpoint:async()=>checkpoint,persist:async(rev,cp)=>{assert.equal(rev,checkpoint?.revision??0);checkpoint=cp;persisted.push(cp);},
   readSnapshot:async()=>{reads++;return {scope,program_fact_id:'p',program_status:'ACTIVE',test_only:true,action_authority:false,production_plan:{program_fact_id:'p',season_id:scope.season_id,sources:{current_science_preview:{status:'CURRENT_REFERENCE_PREVIEW',action_authority:false,test_only:true,production_eligible:false,persisted:false,candidates:ready?[{candidate_id:'IRRIGATION_REVIEW',action_authority:false,measure:{}}]:[]}}}};},
   projectSeasonPlan:async()=>{if(reads===1){started();await unlock;}return null;}},
  virtual:{clock:()=>now,grantCurrent:async()=>false,claim:fail,finish:fail},resolveVirtualInputs:async()=>null,applyModeledReceipt:fail,
  subscribe:fn=>{notify=fn;fn('initial-observation');return()=>{};},onOutcome(){actions++;},onError(e){error=e;}
 });
 try{
  runtime.start();await blocked;
  notify('older-ordinary-observation');
  ready=true;notify('current-scientific-observation','a'.repeat(64));
  notify('current-scientific-observation','b'.repeat(64));
  now+=43522;release();await runtime.settled();assert.ifError(error);
  assert.deepEqual(persisted.map(x=>x.source_event_ref),['initial-observation','current-scientific-observation','older-ordinary-observation']);
  assert.equal(persisted[1].reason,'IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED');
  assert(persisted.every(x=>x.action_authority===false));assert.equal(actions,0);
 }finally{release();runtime.stop();await runtime.settled();}
});
