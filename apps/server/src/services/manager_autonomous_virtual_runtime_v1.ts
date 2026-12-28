// TEST_ONLY orchestration for a virtual farm. The source adapter emits real
// normalized simulator observation references. This reuses the original
// reference coordinator and pure model; does not dispatch an actual Task,
// create a formal B-Line receipt, or write actual operating facts.
import {createManagerAutonomousReferenceLoopV1,type AutonomousReferenceCheckpointV1} from './manager_autonomous_reference_loop_v1.js';
import {runAutonomousNativeDispatchV1,type NativeDispatchPortsV1,type NativeDispatchOutcomeV1} from './manager_autonomous_native_dispatch_v1.js';
import {runAutonomousVirtualIrrigationV1,type AutonomousVirtualIrrigationReceiptV1} from './manager_autonomous_virtual_irrigation_v1.js';
type Window=Parameters<typeof createManagerAutonomousReferenceLoopV1>[0];
type LoopPorts=Parameters<typeof createManagerAutonomousReferenceLoopV1>[1];
type Bound=Parameters<typeof runAutonomousVirtualIrrigationV1>[1];
type Grant=Parameters<typeof runAutonomousVirtualIrrigationV1>[2];
type ExecutionPorts=Parameters<typeof runAutonomousVirtualIrrigationV1>[3];
type Outcome=Awaited<ReturnType<typeof runAutonomousVirtualIrrigationV1>>;
type RuntimePorts={
 reference:LoopPorts;
 virtual:ExecutionPorts;
 // Only the explicitly authorized scenario grant may set the dose. This
 // resolver must return live synthetic resource evidence and current preview.
 resolveVirtualInputs:(checkpoint:AutonomousReferenceCheckpointV1)=>Promise<{bound:Bound;grant:Grant}|null>;
 // Idempotent virtual-world application; consumes modeled receipt once and
 // returns the subsequent normalized simulated observation reference.
 applyModeledReceipt:(receipt:AutonomousVirtualIrrigationReceiptV1)=>Promise<string|null>;
 // Isolation-only event subscription; no browser activation or control port.
 subscribe:(notify:(observationRef:string)=>void)=>()=>void;
 onOutcome:(outcome:Outcome)=>void;
 onError:(error:unknown)=>void;
 // Explicit product TEST_ONLY callback consumes the same persisted plan
 // checkpoint before water review. Never installed in the native dispatch lane.
 processScheduledWork?:(checkpoint:AutonomousReferenceCheckpointV1,isOpen:()=>boolean)=>Promise<{handled:boolean;followup:string|null}>;
 onStopped?:(reason:string)=>void;
};
const validRef=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(v);
type DriverPorts=Pick<RuntimePorts,'reference'|'subscribe'|'onError'|'onStopped'|'processScheduledWork'>&{
 handleReview:(decision:AutonomousReferenceCheckpointV1,isOpen:()=>boolean)=>Promise<string|null>;
};
function createReferenceDriver(window:Window,ports:DriverPorts){
 const w=structuredClone(window),loop=createManagerAutonomousReferenceLoopV1(w,ports.reference);
 let started=false,closed=false,recoverPending=true,timer:ReturnType<typeof setInterval>|undefined,unsubscribe:(()=>void)|undefined;
 let queue=Promise.resolve(),pending=new Set<string>();
 const halt=(reason="USER_STOP")=>{if(closed)return;closed=true;loop.stop();if(timer)clearInterval(timer);try{unsubscribe?.();}finally{ports.onStopped?.(reason);}};
 const handle=async(ref?:string)=>{
  if(closed)return;
  let decision=await loop.tick(ref);
  // A service restart after persistence but before virtual application can
  // revisit the same checkpoint. The model port claim returns the exact
  // existing record or holds unknown outcomes; no second virtual consumption.
  const recover=recoverPending;recoverPending=false;
  if(!decision&&recover){
   const saved=await ports.reference.readCheckpoint();
   // The subscription may synchronously announce the retained observation
   // before the first timer tick. An exact duplicate is the same recovery
   // boundary, not a new event; do not consume the one boot replay opportunity
   // without reconciling its saved checkpoint. Different events never replay it.
   if(saved?.state==='REVIEW_REQUIRED'&&(ref===undefined||ref===saved.source_event_ref)&&saved.test_only&&saved.production_hold&&saved.physical_execution===false&&!saved.action_authority&&
      Object.keys(w.scope).every(k=>saved.scope[k as keyof typeof w.scope]===w.scope[k as keyof typeof w.scope])&&
      saved.approval_ref===w.approval_ref&&ports.reference.clock()<w.valid_until_ms&&await ports.reference.grantCurrent())decision=saved;
  }
  if(!decision||closed)return;
  if(decision.state==='STOPPED'){halt(decision.reason);return;}
  if(ports.processScheduledWork&&await ports.reference.grantCurrent()&&!closed){
   const work=await ports.processScheduledWork(decision,()=>!closed);
   if(work.handled){
    if(work.followup!==null&&!closed){if(!validRef(work.followup))throw Error('VIRTUAL_FOLLOWUP_REF_INVALID');enqueue(work.followup);}
    return;
   }
  }
  if(decision.state!=='REVIEW_REQUIRED'||decision.reason!=='IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED')return;
  if(!await ports.reference.grantCurrent()||closed)return;
  const followup=await ports.handleReview(decision,()=>!closed);
  if(followup!==null&&!closed){if(!validRef(followup))throw Error('VIRTUAL_FOLLOWUP_REF_INVALID');enqueue(followup);}

 };
 const enqueue=(ref?:string)=>{
  if(closed)return;
  const key=ref??'__timer__';
  if(ref!==undefined&&!validRef(ref)){halt('VIRTUAL_SOURCE_EVENT_INVALID');ports.onError(Error('VIRTUAL_SOURCE_EVENT_INVALID'));return;}
  if(pending.has(key))return;
  if(pending.size>=128){halt('VIRTUAL_EVENT_BACKLOG_LIMIT');ports.onError(Error('VIRTUAL_EVENT_BACKLOG_LIMIT'));return;}
  pending.add(key);
  queue=queue.then(()=>handle(ref)).catch(e=>{halt('VIRTUAL_RUNTIME_FAULT');ports.onError(e);}).finally(()=>pending.delete(key));
 };
 return {
  start(){
   if(started||closed)throw Error('VIRTUAL_RUNTIME_ALREADY_STARTED_OR_STOPPED');
   started=true;unsubscribe=ports.subscribe(ref=>enqueue(ref));
   timer=setInterval(()=>enqueue(),w.interval_ms);enqueue();
  },
  stop:()=>halt(),
  async settled(){let previous:Promise<void>;do{previous=queue;await previous;}while(previous!==queue);},
 };
}


export function createManagerAutonomousVirtualRuntimeV1(window:Window,ports:RuntimePorts){
 return createReferenceDriver(window,{reference:ports.reference,subscribe:ports.subscribe,onError:ports.onError,onStopped:ports.onStopped,processScheduledWork:ports.processScheduledWork,
  async handleReview(decision,isOpen){
   const selected=await ports.resolveVirtualInputs(decision);
   if(!selected||!isOpen()||!await ports.reference.grantCurrent())return null;
   const result=await runAutonomousVirtualIrrigationV1(decision,selected.bound,selected.grant,{...ports.virtual,grantCurrent:async (grant,check)=>isOpen()&&await ports.virtual.grantCurrent(grant,check)});
   ports.onOutcome(result);
   if(result.status==='HOLD'||!isOpen()||!await ports.reference.grantCurrent())return null;
   return ports.applyModeledReceipt(result.receipt);
  }
 });
}

type NativeRuntimePorts=Pick<RuntimePorts,'reference'|'subscribe'|'onError'|'onStopped'>&{
 native:NativeDispatchPortsV1;
 // Apply only the verified original native operating receipt in the isolated
 // virtual landscape, then emit a durable normalized next observation.
 applyNativeReceipt:(outcome:Exclude<NativeDispatchOutcomeV1,{status:'HOLD'}>)=>Promise<string|null>;
 onOutcome:(outcome:NativeDispatchOutcomeV1)=>void;
};
export function createManagerAutonomousNativeRuntimeV1(window:Window,ports:NativeRuntimePorts){
 return createReferenceDriver(window,{reference:ports.reference,subscribe:ports.subscribe,onError:ports.onError,onStopped:ports.onStopped,
  async handleReview(decision,isOpen){
   const result=await runAutonomousNativeDispatchV1(decision,{...ports.native,grantCurrent:async grant=>isOpen()&&await ports.reference.grantCurrent()&&await ports.native.grantCurrent(grant)});
   ports.onOutcome(result);
   if(result.status==='HOLD'||!isOpen()||!await ports.reference.grantCurrent())return null;
   return ports.applyNativeReceipt(result);
  }
 });
}
