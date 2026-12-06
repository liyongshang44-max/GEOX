import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  EvidenceRuntimeHostV1,
  MCFT_CAP09_EVIDENCE_RUNTIME_DURABLE_RESTART_COMPONENTS_V1,
  type EvidenceRuntimeHostHealthEventV1,
} from "../../apps/server/src/external_evidence/mcft_cap09_evidence_runtime_host_v1.js";
import {
  MCFT_CAP09_EVIDENCE_RUNTIME_HOST_ATTEMPT_CONTRACT_ID_V1,
  type EvidenceRuntimeHostAttemptKindV1,
  type EvidenceRuntimeHostAttemptPlanV1,
  type EvidenceRuntimeHostAttemptResultV1,
} from "../../apps/server/src/external_evidence/mcft_cap09_evidence_runtime_host_attempt_v1.js";
import {
  MCFT_CAP09_EVIDENCE_PRODUCER_LEASE_CONTRACT_ID_V1,
  type EvidenceProducerLeaseClaimV1,
  type EvidenceProducerLeasePortV1,
  type EvidenceRuntimeScopeV1,
} from "../../apps/server/src/external_evidence/mcft_cap09_evidence_runtime_persistence_v1.js";
const OUT=path.resolve("acceptance-output/MCFT_CAP_09_PHASE3_EVIDENCE_RUNTIME_HOST_V1_RESULT.json");
const SCOPE:EvidenceRuntimeScopeV1={tenant_id:"tenantA",project_id:"projectA",group_id:"groupA",field_id:"field_e3r1",season_id:"season_2026",zone_id:"zone_root"};
function leaseClaimV1(owner:string,heartbeat:number):EvidenceProducerLeaseClaimV1{
  const second=String(Math.min(heartbeat,59)).padStart(2,"0");
  return {lease_contract_id:MCFT_CAP09_EVIDENCE_PRODUCER_LEASE_CONTRACT_ID_V1,scope:{...SCOPE},lease_owner:owner,fencing_token:3n,acquired_at:"2026-08-27T02:00:00.000Z",expires_at:"2026-08-27T02:10:00.000Z",heartbeat_at:`2026-08-27T02:00:${second}.000Z`,database_now:`2026-08-27T02:00:${second}.000Z`};
}
function leaseV1(trace:string[]=[]):EvidenceProducerLeasePortV1{
  let current:EvidenceProducerLeaseClaimV1|null=null,heartbeat=1;
  return {
    async acquireLease(input){trace.push("acquire");current=leaseClaimV1(input.lease_owner,heartbeat++);return current;},
    async renewLease(input){trace.push("renew");current={...input.claim,heartbeat_at:leaseClaimV1(input.claim.lease_owner,heartbeat).heartbeat_at,database_now:leaseClaimV1(input.claim.lease_owner,heartbeat++).database_now};return current;},
    async releaseLease(){trace.push("release");current=null;},
  };
}
function resultV1(input:{id:string;kind:EvidenceRuntimeHostAttemptKindV1;status:"COMPLETED"|"LEASE_HELD_BY_OTHER_OWNER"|"PROVIDER_NOT_DUE";owner?:string;}):EvidenceRuntimeHostAttemptResultV1{
  return {attempt_contract_id:MCFT_CAP09_EVIDENCE_RUNTIME_HOST_ATTEMPT_CONTRACT_ID_V1,attempt_id:input.id,attempt_kind:input.kind,status:input.status,lease_claim:input.status!=="LEASE_HELD_BY_OTHER_OWNER"?{lease_contract_id:MCFT_CAP09_EVIDENCE_PRODUCER_LEASE_CONTRACT_ID_V1,scope:{...SCOPE},lease_owner:input.owner??"host-A",fencing_token:3n,acquired_at:"2026-08-27T02:00:00.000Z",expires_at:"2026-08-27T02:10:00.000Z",heartbeat_at:"2026-08-27T02:00:01.000Z",database_now:"2026-08-27T02:00:01.000Z"}:null,canonical_record_count:input.status==="COMPLETED"?2:0,visible_ingress_count:input.status==="COMPLETED"?2:0,evidence_supply_cursor_advance_count:input.status==="COMPLETED"?2:0,twin_state_mutation:false,runtime_tick_cursor_mutation:false};
}
function planV1(id:string,kind:EvidenceRuntimeHostAttemptKindV1,execute:EvidenceRuntimeHostAttemptPlanV1["execute"]):EvidenceRuntimeHostAttemptPlanV1{return {attempt_id:id,attempt_kind:kind,execute};}
async function expectReject(fn:()=>Promise<unknown>,pattern:RegExp):Promise<void>{let caught:unknown=null;try{await fn();}catch(error){caught=error;}assert(caught instanceof Error,"PHASE3_HOST_EXPECTED_ERROR");assert.match(caught.message,pattern);}
async function withinV1<T>(promise:Promise<T>,token:string):Promise<T>{let timer:ReturnType<typeof setTimeout>|undefined;try{return await Promise.race([promise,new Promise<T>((_,reject)=>{timer=setTimeout(()=>reject(new Error(token)),1000);})]);}finally{if(timer)clearTimeout(timer);}}
async function waitForCancelledLeaseRenewalV1(input:{signal:AbortSignal}):Promise<"DUE"|"CANCELLED">{
  if(input.signal.aborted)return "CANCELLED";
  return await new Promise<"CANCELLED">((resolve)=>input.signal.addEventListener("abort",()=>resolve("CANCELLED"),{once:true}));
}
async function main():Promise<void>{
  const health:EvidenceRuntimeHostHealthEventV1[]=[],waits:string[]=[];let calls=0;
  const host=new EvidenceRuntimeHostV1({
    lease:leaseV1(),
    planner:{async nextAttemptPlan(input){if(input.cycle_attempt>=3)return null;const id="normal-"+input.cycle_attempt;return planV1(id,"CANONICAL_WORK_ITEM_CYCLE",async()=>{calls+=1;if(calls===1)throw new Error("RETRYABLE:provider-temporary");if(calls===2)return resultV1({id,kind:"CANONICAL_WORK_ITEM_CYCLE",status:"LEASE_HELD_BY_OTHER_OWNER"});return resultV1({id,kind:"CANONICAL_WORK_ITEM_CYCLE",status:"COMPLETED"});});}},
    wait:{waitForLeaseRenewal:waitForCancelledLeaseRenewalV1,async waitAfterAttempt(input){waits.push(input.reason);}},
    health:{async recordHealth(event){health.push(structuredClone(event));}},
    stop:{stopRequested:()=>false},
    failure_classifier:{classify(error){return error instanceof Error&&error.message.startsWith("RETRYABLE:")?"RETRYABLE":"FATAL";}},
  });
  const run=await host.run({scope:SCOPE,lease_owner:"host-A",lease_duration_seconds:300});
  assert.equal(run.stop_reason,"PLANNER_EXHAUSTED");assert.equal(run.cycle_attempt_count,3);assert.equal(run.successful_cycle_count,1);assert.equal(run.standby_cycle_count,1);assert.equal(run.retryable_failure_count,1);assert.equal(run.last_attempt_result?.lease_claim,null,"PHASE3_HOST_RELEASED_OWNER_CLAIM_MUST_NOT_ESCAPE_TO_PROCESS_CLEANUP");
  assert.equal(run.durable_restart_authority,"EVIDENCE_PLANE_DURABLE_PROGRESS_SET");assert.deepEqual(run.durable_restart_components,MCFT_CAP09_EVIDENCE_RUNTIME_DURABLE_RESTART_COMPONENTS_V1);
  assert.deepEqual(waits,["RETRY_BACKOFF","LEASE_STANDBY","SUCCESS_CADENCE"]);
  assert.deepEqual(health.map(e=>[e.status,e.detail]),[["STARTING","HOST_START"],["DEGRADED","RETRYABLE_ATTEMPT_FAILURE"],["STANDBY","LEASE_HELD_BY_OTHER_OWNER"],["HEALTHY","ATTEMPT_COMPLETED"],["STOPPING","PLANNER_EXHAUSTED"]]);

  const structuredHealth:EvidenceRuntimeHostHealthEventV1[]=[];
  const structuredRetryError=Object.assign(
    new Error("MCFT_CAP09_GFS_MEMBER_RETRY_EXHAUSTED:MCFT_CAP09_GFS_PGRB2_F041"),
    {
      name:"GfsMemberRetryExhaustedError",
      code:"MCFT_CAP09_GFS_MEMBER_RETRY_EXHAUSTED",
      diagnostic_token:"MCFT_CAP09_GFS_PGRB2_F041",
      failure_stage:"MEMBER_FETCH",
      failure_token:"MCFT_CAP09_GFS_PGRB2_F041",
      member_kind:"GFS_PGRB2_FILTER_RESPONSE",
      lead:41,
      local_retry_ordinal:1,
      url:"https://secret.example.invalid/path?credential=forbidden",
      authorization:"Bearer forbidden",
      response_body:"forbidden",
      cause:new Error("unsafe raw cause"),
    },
  );
  const structuredHost=new EvidenceRuntimeHostV1({
    lease:leaseV1(),
    planner:{async nextAttemptPlan(input){
      if(input.cycle_attempt>=1)return null;
      return planV1("structured-retry","GFS_PARTIAL_PAIR_REHYDRATION",async()=>{throw structuredRetryError;});
    }},
    wait:{
      waitForLeaseRenewal:waitForCancelledLeaseRenewalV1,
      async waitAfterAttempt(input){assert.equal(input.reason,"RETRY_BACKOFF");},
    },
    health:{async recordHealth(event){structuredHealth.push(structuredClone(event));}},
    stop:{stopRequested:()=>false},
    failure_classifier:{classify:()=> "RETRYABLE"},
  });
  const structuredRun=await structuredHost.run({
    scope:SCOPE,
    lease_owner:"host-structured",
    lease_duration_seconds:300,
  });
  assert.equal(structuredRun.stop_reason,"PLANNER_EXHAUSTED");
  const structuredFailure=structuredHealth.find(
    (event)=>event.detail==="RETRYABLE_ATTEMPT_FAILURE",
  );
  assert(structuredFailure,"PHASE3_HOST_STRUCTURED_RETRY_HEALTH_REQUIRED");
  assert.equal(structuredFailure.attempt_kind,"GFS_PARTIAL_PAIR_REHYDRATION");
  assert.equal(structuredFailure.failure_class,"RETRYABLE");
  assert.equal(structuredFailure.failure_stage,"MEMBER_FETCH");
  assert.equal(structuredFailure.failure_token,"MCFT_CAP09_GFS_PGRB2_F041");
  assert.equal(structuredFailure.error_name,"GfsMemberRetryExhaustedError");
  assert.equal(structuredFailure.error_code,"MCFT_CAP09_GFS_MEMBER_RETRY_EXHAUSTED");
  assert.equal(structuredFailure.member_kind,"GFS_PGRB2_FILTER_RESPONSE");
  assert.equal(structuredFailure.lead,41);
  assert.equal(structuredFailure.local_retry_ordinal,1);
  for(const forbidden of ["url","authorization","response_body","cause","headers","request_headers"]){
    assert.equal(
      Object.prototype.hasOwnProperty.call(structuredFailure,forbidden),
      false,
      `PHASE3_HOST_STRUCTURED_RETRY_SECRET_FIELD_FORBIDDEN:${forbidden}`,
    );
  }

  const kinds:EvidenceRuntimeHostAttemptKindV1[]=["KBS_RAW_HOURLY_PUBLICATION_CYCLE","GFS_PARTIAL_PAIR_REHYDRATION","CANONICAL_WORK_ITEM_CYCLE"],executed:EvidenceRuntimeHostAttemptKindV1[]=[];let stop=false;
  const heterogeneousHost=new EvidenceRuntimeHostV1({
    lease:leaseV1(),
    planner:{async nextAttemptPlan(input){const kind=kinds[input.successful_cycle_count];if(!kind)return null;const id="heterogeneous-"+input.successful_cycle_count;return planV1(id,kind,async()=>{executed.push(kind);return resultV1({id,kind,status:"COMPLETED"});});}},
    wait:{waitForLeaseRenewal:waitForCancelledLeaseRenewalV1,async waitAfterAttempt(){if(executed.length===3)stop=true;}},
    health:{async recordHealth(){}},stop:{stopRequested:()=>stop},failure_classifier:{classify:()=> "FATAL"},
  });
  const heterogeneous=await heterogeneousHost.run({scope:SCOPE,lease_owner:"host-A",lease_duration_seconds:300});
  assert.equal(heterogeneous.stop_reason,"STOP_REQUESTED");assert.deepEqual(executed,kinds);assert.equal(heterogeneous.successful_cycle_count,3);

  const fatalHealth:EvidenceRuntimeHostHealthEventV1[]=[];
  const fatalHost=new EvidenceRuntimeHostV1({lease:leaseV1(),planner:{async nextAttemptPlan(){return planV1("fatal","CANONICAL_WORK_ITEM_CYCLE",async()=>{throw new Error("FATAL:identity-corruption");});}},wait:{waitForLeaseRenewal:waitForCancelledLeaseRenewalV1,async waitAfterAttempt(){throw new Error("FATAL_HOST_WAIT_FORBIDDEN");}},health:{async recordHealth(event){fatalHealth.push(structuredClone(event));}},stop:{stopRequested:()=>false},failure_classifier:{classify:()=> "FATAL"}});
  await expectReject(()=>fatalHost.run({scope:SCOPE,lease_owner:"host-fatal",lease_duration_seconds:300}),/FATAL:identity-corruption/);
  assert.deepEqual(fatalHealth.map(e=>[e.status,e.detail]),[["STARTING","HOST_START"],["DEGRADED","FATAL_ATTEMPT_FAILURE"]]);

  let plannerCalls=0;
  const stoppedHost=new EvidenceRuntimeHostV1({lease:leaseV1(),planner:{async nextAttemptPlan(){plannerCalls+=1;throw new Error("STOPPED_PLANNER_FORBIDDEN");}},wait:{waitForLeaseRenewal:waitForCancelledLeaseRenewalV1,async waitAfterAttempt(){throw new Error("STOPPED_WAIT_FORBIDDEN");}},health:{async recordHealth(){}},stop:{stopRequested:()=>true},failure_classifier:{classify:()=> "FATAL"}});
  const stopped=await stoppedHost.run({scope:SCOPE,lease_owner:"host-stop",lease_duration_seconds:300});assert.equal(stopped.stop_reason,"STOP_REQUESTED");assert.equal(plannerCalls,0);

  let notDueWaitCount=0;
  const notDueLeaseTrace:string[]=[];
  const notDueHost=new EvidenceRuntimeHostV1({lease:leaseV1(notDueLeaseTrace),planner:{async nextAttemptPlan(){return {status:"NOT_DUE" as const};}},wait:{waitForLeaseRenewal:waitForCancelledLeaseRenewalV1,async waitAfterAttempt(input){assert.equal(input.reason,"PLANNER_NOT_DUE");notDueWaitCount+=1;}},health:{async recordHealth(){}},stop:{stopRequested:()=>notDueWaitCount>=3},failure_classifier:{classify:()=> "FATAL"}});
  const notDue=await notDueHost.run({scope:SCOPE,lease_owner:"host-not-due",lease_duration_seconds:300});assert.equal(notDue.cycle_attempt_count,0);assert.equal(notDue.not_due_wait_count,3);
  assert.deepEqual(notDueLeaseTrace,["acquire","renew","renew","release"],"PHASE3_HOST_NOT_DUE_OWNER_LEASE_KEEPALIVE_REQUIRED");

  const recoveryTrace:string[]=[];
  const recoveryHealth:EvidenceRuntimeHostHealthEventV1[]=[];
  let recoveryAcquireCount=0,recoveryRenewCount=0,recoveryPlannerCount=0,recoveryWaitCount=0;
  const recoveryLease:EvidenceProducerLeasePortV1={
    async acquireLease(input){
      recoveryTrace.push("acquire");
      recoveryAcquireCount+=1;
      return leaseClaimV1(input.lease_owner,recoveryAcquireCount);
    },
    async renewLease(input){
      recoveryTrace.push("renew");
      recoveryRenewCount+=1;
      if(recoveryRenewCount===1){
        const error=Object.assign(new Error("the database system is in recovery mode"),{code:"57P03"});
        throw error;
      }
      return {...input.claim,heartbeat_at:"2026-08-27T02:00:20.000Z",database_now:"2026-08-27T02:00:20.000Z"};
    },
    async releaseLease(){recoveryTrace.push("release");},
  };
  const recoveryHost=new EvidenceRuntimeHostV1({
    lease:recoveryLease,
    planner:{async nextAttemptPlan(){
      recoveryPlannerCount+=1;
      return recoveryPlannerCount===1?{status:"NOT_DUE" as const}:null;
    }},
    wait:{
      waitForLeaseRenewal:waitForCancelledLeaseRenewalV1,
      async waitAfterAttempt(input){
        if(input.reason==="PLANNER_NOT_DUE")return;
        assert.equal(input.reason,"RETRY_BACKOFF");
        recoveryWaitCount+=1;
      },
    },
    health:{async recordHealth(event){recoveryHealth.push(structuredClone(event));}},
    stop:{stopRequested:()=>false},
    failure_classifier:{classify(error){
      const code=typeof error==="object"&&error!==null&&"code" in error?String((error as {code?:unknown}).code??""):"";
      const message=error instanceof Error?error.message:String(error??"");
      return code==="57P03"||/database system is in recovery mode/i.test(message)?"RETRYABLE":"FATAL";
    }},
  });
  const recoveryRun=await recoveryHost.run({
    scope:SCOPE,
    lease_owner:"host-recovery",
    lease_duration_seconds:300,
  });
  assert.equal(recoveryRun.stop_reason,"PLANNER_EXHAUSTED");
  assert.equal(recoveryRun.retryable_failure_count,1);
  assert.equal(recoveryRun.cycle_attempt_count,0);
  assert.equal(recoveryWaitCount,1);
  assert.equal(recoveryAcquireCount,2,"PHASE3_HOST_COORDINATION_RECOVERY_MUST_REACQUIRE");
  assert.deepEqual(
    recoveryTrace,
    ["acquire","renew","acquire","release"],
    "PHASE3_HOST_COORDINATION_RECOVERY_REACQUIRE_TRACE_REQUIRED",
  );
  const recoveryFailure=recoveryHealth.find((event)=>event.failure_stage==="HOST_COORDINATION");
  assert(recoveryFailure,"PHASE3_HOST_COORDINATION_RECOVERY_HEALTH_REQUIRED");
  assert.equal(recoveryFailure.detail,"RETRYABLE_ATTEMPT_FAILURE");
  assert.equal(recoveryFailure.failure_class,"RETRYABLE");
  assert.equal(recoveryFailure.error_code,"57P03");
  assert.equal(recoveryFailure.attempt_kind,undefined);

  const staleFenceHealth:EvidenceRuntimeHostHealthEventV1[]=[];
  let staleFencePlannerCalls=0;
  const staleFenceHost=new EvidenceRuntimeHostV1({
    lease:{
      async acquireLease(input){return leaseClaimV1(input.lease_owner,1);},
      async renewLease(){throw new Error("PHASE3_EVIDENCE_LEASE_RENEW_STALE_FENCE");},
      async releaseLease(){},
    },
    planner:{async nextAttemptPlan(){
      staleFencePlannerCalls+=1;
      return {status:"NOT_DUE" as const};
    }},
    wait:{
      waitForLeaseRenewal:waitForCancelledLeaseRenewalV1,
      async waitAfterAttempt(input){assert.equal(input.reason,"PLANNER_NOT_DUE");},
    },
    health:{async recordHealth(event){staleFenceHealth.push(structuredClone(event));}},
    stop:{stopRequested:()=>false},
    failure_classifier:{classify(error){
      const message=error instanceof Error?error.message:String(error??"");
      return /database system is in recovery mode/i.test(message)?"RETRYABLE":"FATAL";
    }},
  });
  await expectReject(
    ()=>staleFenceHost.run({scope:SCOPE,lease_owner:"host-stale-fence",lease_duration_seconds:300}),
    /PHASE3_EVIDENCE_LEASE_RENEW_STALE_FENCE/,
  );
  assert.equal(staleFencePlannerCalls,1);
  const staleFenceFailure=staleFenceHealth.find((event)=>event.failure_stage==="HOST_COORDINATION");
  assert(staleFenceFailure,"PHASE3_HOST_COORDINATION_STALE_FENCE_HEALTH_REQUIRED");
  assert.equal(staleFenceFailure.detail,"FATAL_ATTEMPT_FAILURE");
  assert.equal(staleFenceFailure.failure_class,"FATAL");

  let longAttemptRelease:()=>void=()=>{};
  const longAttemptGate=new Promise<void>((resolve)=>{longAttemptRelease=resolve;});
  const longLeaseTrace:string[]=[];
  const longBaseLease=leaseV1(longLeaseTrace);
  let longRenewalCount=0;
  const longLease:EvidenceProducerLeasePortV1={
    acquireLease:(input)=>longBaseLease.acquireLease(input),
    async renewLease(input){
      const claim=await longBaseLease.renewLease(input);
      longRenewalCount+=1;
      if(longRenewalCount===3)longAttemptRelease();
      return claim;
    },
    releaseLease:(input)=>longBaseLease.releaseLease(input),
  };
  let longStopped=false,longWaitCount=0,longVirtualElapsedMs=0;
  const longHealth:EvidenceRuntimeHostHealthEventV1[]=[];
  const longHost=new EvidenceRuntimeHostV1({
    lease:longLease,
    planner:{async nextAttemptPlan(input){if(input.cycle_attempt>=1)return null;return planV1("long-inflight","CANONICAL_WORK_ITEM_CYCLE",async()=>{await longAttemptGate;return resultV1({id:"long-inflight",kind:"CANONICAL_WORK_ITEM_CYCLE",status:"COMPLETED",owner:"host-long"});});}},
    wait:{
      async waitAfterAttempt(input){assert.equal(input.reason,"SUCCESS_CADENCE");longStopped=true;},
      async waitForLeaseRenewal(input){
        if(input.signal.aborted)return "CANCELLED";
        longWaitCount+=1;
        longVirtualElapsedMs+=400;
        if(longWaitCount<=3)return "DUE";
        return await new Promise<"CANCELLED">((resolve)=>input.signal.addEventListener("abort",()=>resolve("CANCELLED"),{once:true}));
      },
    },
    health:{async recordHealth(event){longHealth.push(structuredClone(event));}},
    stop:{stopRequested:()=>longStopped},
    failure_classifier:{classify:()=> "FATAL"},
  });
  const longRun=await longHost.run({scope:SCOPE,lease_owner:"host-long",lease_duration_seconds:1});
  assert.equal(longRun.stop_reason,"STOP_REQUESTED");
  assert.equal(longRenewalCount,3,"PHASE3_HOST_INFLIGHT_OWNER_LEASE_RENEWAL_COUNT_REQUIRED");
  assert.equal(longVirtualElapsedMs>1000,true,"PHASE3_HOST_INFLIGHT_ATTEMPT_MUST_CROSS_ORIGINAL_LEASE_WINDOW");
  assert.deepEqual(longLeaseTrace,["acquire","renew","renew","renew","release"],"PHASE3_HOST_INFLIGHT_OWNER_LEASE_KEEPALIVE_TRACE_REQUIRED");
  assert.equal(longHealth.filter((event)=>event.detail==="ATTEMPT_IN_PROGRESS"&&event.status==="HEALTHY").length,3,"PHASE3_HOST_INFLIGHT_STRUCTURED_HEALTH_KEEPALIVE_REQUIRED");

  let providerFenceStopped=false;
  const providerFenceHealth:EvidenceRuntimeHostHealthEventV1[]=[];
  const providerFenceHost=new EvidenceRuntimeHostV1({
    lease:leaseV1(),
    planner:{async nextAttemptPlan(){return planV1("provider-not-due","CANONICAL_WORK_ITEM_CYCLE",async()=>resultV1({id:"provider-not-due",kind:"CANONICAL_WORK_ITEM_CYCLE",status:"PROVIDER_NOT_DUE",owner:"host-provider-not-due"}));}},
    wait:{waitForLeaseRenewal:waitForCancelledLeaseRenewalV1,async waitAfterAttempt(input){assert.equal(input.reason,"PROVIDER_NOT_DUE");providerFenceStopped=true;}},
    health:{async recordHealth(event){providerFenceHealth.push(structuredClone(event));}},
    stop:{stopRequested:()=>providerFenceStopped},
    failure_classifier:{classify:()=> "FATAL"},
  });
  const providerFenceRun=await providerFenceHost.run({scope:SCOPE,lease_owner:"host-provider-not-due",lease_duration_seconds:300});
  assert.equal(providerFenceRun.successful_cycle_count,0);
  assert.equal(providerFenceRun.not_due_wait_count,1);
  assert.deepEqual(providerFenceHealth.map(e=>[e.status,e.detail]),[["STARTING","HOST_START"],["STANDBY","PROVIDER_NOT_DUE"],["STOPPING","STOP_REQUESTED"]]);

  let cadenceWaitStarted=false,cadenceRenewals=0,cadenceVirtualElapsedMs=0;
  let resolveCadenceRenewals:()=>void=()=>{};
  const cadenceRenewalsReached=new Promise<void>(resolve=>{resolveCadenceRenewals=resolve;});
  const cadenceLeaseTrace:string[]=[],cadenceFenceIdentities:string[]=[];
  const cadenceBaseMs=Date.parse("2026-08-27T02:00:00.000Z");
  let cadenceStop=false,cadenceAttemptCount=0;
  const cadenceLease:EvidenceProducerLeasePortV1={
    async acquireLease(input){cadenceLeaseTrace.push("acquire");return leaseClaimV1(input.lease_owner,1);},
    async renewLease(input){
      cadenceLeaseTrace.push("renew");
      cadenceFenceIdentities.push(input.claim.lease_owner+":"+input.claim.fencing_token.toString());
      assert.equal(input.claim.lease_owner,"host-cadence");
      assert.equal(input.claim.fencing_token,3n);
      if(cadenceWaitStarted){cadenceRenewals+=1;cadenceVirtualElapsedMs+=100_000;}
      const databaseNow=new Date(cadenceBaseMs+cadenceVirtualElapsedMs).toISOString();
      const renewed={...input.claim,heartbeat_at:databaseNow,database_now:databaseNow,expires_at:new Date(Date.parse(databaseNow)+300_000).toISOString()};
      assert(Date.parse(renewed.expires_at)>Date.parse(renewed.database_now));
      if(cadenceRenewals===4)resolveCadenceRenewals();
      return renewed;
    },
    async releaseLease(){cadenceLeaseTrace.push("release");},
  };
  const cadenceHost=new EvidenceRuntimeHostV1({
    lease:cadenceLease,
    planner:{async nextAttemptPlan(input){
      if(input.cycle_attempt>=2)return null;
      const id="cadence-"+String(input.cycle_attempt+1);
      return planV1(id,"CANONICAL_WORK_ITEM_CYCLE",async()=>{
        cadenceAttemptCount+=1;
        return resultV1({id,kind:"CANONICAL_WORK_ITEM_CYCLE",status:"COMPLETED",owner:"host-cadence"});
      });
    }},
    wait:{
      async waitAfterAttempt(input){
        assert.equal(input.reason,"SUCCESS_CADENCE");
        if(input.cycle_attempt===1){
          cadenceWaitStarted=true;
          await withinV1(cadenceRenewalsReached,"PHASE3_HOST_SUCCESS_CADENCE_RENEWAL_TIMEOUT");
          cadenceWaitStarted=false;
        }else cadenceStop=true;
      },
      async waitForLeaseRenewal(input){
        if(input.signal.aborted)return "CANCELLED";
        return "DUE";
      },
    },
    health:{async recordHealth(){}},
    stop:{stopRequested:()=>cadenceStop},
    failure_classifier:{classify:()=>"FATAL"},
  });
  const cadenceRun=await cadenceHost.run({scope:SCOPE,lease_owner:"host-cadence",lease_duration_seconds:300});
  assert.equal(cadenceRun.stop_reason,"STOP_REQUESTED");
  assert.equal(cadenceRun.successful_cycle_count,2);
  assert.equal(cadenceAttemptCount,2,"PHASE3_HOST_SUCCESS_CADENCE_NEXT_ATTEMPT_REQUIRED");
  assert.equal(cadenceRenewals>=4,true,"PHASE3_HOST_SUCCESS_CADENCE_LEASE_RENEWAL_COUNT_REQUIRED");
  assert.equal(cadenceVirtualElapsedMs>300_000,true,"PHASE3_HOST_SUCCESS_CADENCE_MUST_CROSS_ORIGINAL_LEASE_WINDOW");
  assert.deepEqual([...new Set(cadenceFenceIdentities)],["host-cadence:3"],"PHASE3_HOST_SUCCESS_CADENCE_OWNER_FENCE_MUST_REMAIN_STABLE");
  assert.equal(cadenceLeaseTrace[0],"acquire");
  assert.equal(cadenceLeaseTrace[cadenceLeaseTrace.length-1],"release");

  let failedAttemptCompleted=false,failedWaitCancelled=false,failedPlannerCalls=0;
  const failedCadenceHost=new EvidenceRuntimeHostV1({
    lease:{
      async acquireLease(input){return leaseClaimV1(input.lease_owner,1);},
      async renewLease(input){
        if(failedAttemptCompleted)throw new Error("PHASE3_EVIDENCE_LEASE_RENEW_STALE_FENCE");
        return input.claim;
      },
      async releaseLease(){},
    },
    planner:{async nextAttemptPlan(input){
      failedPlannerCalls+=1;
      if(input.cycle_attempt>0)return null;
      return planV1("cadence-renewal-failure","CANONICAL_WORK_ITEM_CYCLE",async()=>{
        failedAttemptCompleted=true;
        return resultV1({id:"cadence-renewal-failure",kind:"CANONICAL_WORK_ITEM_CYCLE",status:"COMPLETED",owner:"host-failed-cadence"});
      });
    }},
    wait:{
      async waitAfterAttempt(input){
        assert.equal(input.reason,"SUCCESS_CADENCE");
        await withinV1(new Promise<void>(resolve=>{
          const onAbort=()=>{failedWaitCancelled=true;resolve();};
          if(input.signal.aborted)onAbort();
          else input.signal.addEventListener("abort",onAbort,{once:true});
        }),"PHASE3_HOST_CADENCE_WAIT_ABORT_TIMEOUT");
      },
      async waitForLeaseRenewal(input){
        if(input.signal.aborted)return "CANCELLED";
        if(failedAttemptCompleted)return "DUE";
        return await new Promise<"CANCELLED">(resolve=>input.signal.addEventListener("abort",()=>resolve("CANCELLED"),{once:true}));
      },
    },
    health:{async recordHealth(){}},
    stop:{stopRequested:()=>false},
    failure_classifier:{classify:()=>"FATAL"},
  });
  await expectReject(
    ()=>failedCadenceHost.run({scope:SCOPE,lease_owner:"host-failed-cadence",lease_duration_seconds:300}),
    /PHASE3_EVIDENCE_LEASE_RENEW_STALE_FENCE/,
  );
  assert.equal(failedWaitCancelled,true,"PHASE3_HOST_CADENCE_RENEWAL_FAILURE_MUST_CANCEL_WAIT");
  assert.equal(failedPlannerCalls,1,"PHASE3_HOST_CADENCE_RENEWAL_FAILURE_MUST_NOT_START_NEXT_ATTEMPT");

  const source=fs.readFileSync(path.resolve("apps/server/src/external_evidence/mcft_cap09_evidence_runtime_host_v1.ts"),"utf8");
  for(const forbidden of ["process.env","setInterval(","setTimeout(","child_process","fetch(","INSERT INTO","UPDATE ","DELETE FROM","EvidenceRuntimeCycleServiceV1","scripts/runtime_acceptance"])assert.equal(source.includes(forbidden),false,"PHASE3_HOST_FORBIDDEN_DEPENDENCY:"+forbidden);
  assert.equal(source.includes("EvidenceRuntimeHostAttemptPlanV1"),true);assert.equal(source.includes("EVIDENCE_PLANE_DURABLE_PROGRESS_SET"),true);
  assert.equal(source.includes("waitForLeaseRenewal"),true,"PHASE3_HOST_INFLIGHT_LEASE_KEEPALIVE_WAIT_REQUIRED");
  assert.equal(source.includes("ATTEMPT_IN_PROGRESS"),true,"PHASE3_HOST_INFLIGHT_STRUCTURED_HEALTH_REQUIRED");
  for(const component of MCFT_CAP09_EVIDENCE_RUNTIME_DURABLE_RESTART_COMPONENTS_V1)assert.equal(source.includes(component),true);

  const proof={schema_version:"geox_mcft_cap09_phase3_evidence_runtime_host_qualification_v1",status:"PASS",retryable_attempt_retried:true,host_coordination_recovery_retryable:true,host_coordination_uncertain_claim_reacquired:true,host_coordination_stale_fence_remains_fatal:true,lease_standby_waited:true,successful_attempt_waited_for_cadence:true,fatal_attempt_fail_closed:true,immediate_stop_skips_planner_and_attempt:true,planner_not_due_waits_without_attempt_or_provider:true,planner_not_due_owner_lease_keepalive_proven:true,inflight_attempt_owner_lease_keepalive_proven:true,inflight_attempt_structured_health_keepalive_proven:true,inflight_attempt_virtual_elapsed_ms:longVirtualElapsedMs,inflight_attempt_exceeded_original_lease_window:longVirtualElapsedMs>1000,success_cadence_owner_lease_keepalive_proven:cadenceRenewals>=4,success_cadence_virtual_elapsed_ms:cadenceVirtualElapsedMs,success_cadence_exceeded_original_lease_window:cadenceVirtualElapsedMs>300_000,success_cadence_second_attempt_started:cadenceAttemptCount===2,cadence_renewal_failure_cancels_wait:failedWaitCancelled,cadence_renewal_failure_prevents_next_attempt:failedPlannerCalls===1,owner_lease_lifecycle_host_managed:true,released_owner_claim_not_exposed_to_process_cleanup:true,provider_not_due_is_nonfailure_standby:true,heterogeneous_attempt_kinds_executed_in_single_host:executed,second_evidence_host_required:false,host_attempt_execution_seam:true,host_direct_cycle_service_dependency:false,provider_direct_call_from_host:false,database_direct_call_from_host:false,durable_restart_authority:run.durable_restart_authority,durable_restart_components:run.durable_restart_components,canonical_gfs_hourly_target_history_in_restart_authority:run.durable_restart_components.includes("CANONICAL_GFS_HOURLY_TARGET_PAIR_HISTORY"),production_activation:false,runtime_tick_cursor_mutation:false,twin_state_mutation:false,formal_v5_armed:false,graduation_effect:false};
  fs.mkdirSync(path.dirname(OUT),{recursive:true});fs.writeFileSync(OUT,JSON.stringify(proof,null,2)+"\n");console.log(JSON.stringify(proof,null,2));
}
main().catch(error=>{fs.mkdirSync(path.dirname(OUT),{recursive:true});fs.writeFileSync(OUT,JSON.stringify({status:"FAIL",error:error instanceof Error?error.message:String(error)},null,2)+"\n");console.error(error);process.exitCode=1;});
