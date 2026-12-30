// Trusted native TEST_ONLY background host entry. It joins the exact internal
// read projection, independently verified service delegation and existing
// virtual runtime. There is no HTTP route, manager login, default environment
// switch, external source bootstrap, or actual execution authority.
import type {GenericHarvestReferenceModeV1} from './manager_autonomous_reference_loop_v1.js';
import {createManagerAutonomousNativeReaderV1} from './manager_autonomous_native_reader_v1.js';
import {nativeAutonomousDispatchAdmissionV1} from './manager_autonomous_native_dispatch_v1.js';
import {createManagerAutonomousNativeRuntimeV1,createManagerAutonomousVirtualRuntimeV1} from './manager_autonomous_virtual_runtime_v1.js';
type ReaderConfig=Parameters<typeof createManagerAutonomousNativeReaderV1>[0];
type RuntimePorts=Parameters<typeof createManagerAutonomousVirtualRuntimeV1>[1];
type LifecyclePorts=Omit<RuntimePorts,'reference'|'onStopped'> & {
 checkpoint:Pick<RuntimePorts['reference'],'readCheckpoint'|'persist'>;
 clock:()=>number;
};
export async function startManagerAutonomousNativeHostV1(config:{
 mode:'TEST_ONLY';production_hold:true;reader:ReaderConfig;
 approval_ref:string;valid_until_ms:number;interval_ms:number;ports:LifecyclePorts;reference_only?:true;continuous_reference?:true;manual_work_request?:true;generic_harvest_reference?:GenericHarvestReferenceModeV1;
 // Trusted product-only TEST_ONLY retained science refresh; no provider or device control.
 refreshRawScience?:()=>Promise<void>;
}){
 if(config.manual_work_request!==undefined&&(config.manual_work_request!==true||config.continuous_reference!==true||config.reference_only!==true||!config.reader.manualRequest)||config.reader.manualRequest&&config.manual_work_request!==true||config.continuous_reference!==undefined&&(config.continuous_reference!==true||config.reference_only!==true||!!config.reader.draftAuthority)||config.mode!=='TEST_ONLY'||config.production_hold!==true||config.approval_ref!==config.reader.authority.approval_ref||config.valid_until_ms>config.reader.authority.valid_until_ms)
  throw Error('AUTONOMOUS_NATIVE_HOST_ADMISSION_REQUIRED');
 const reader=createManagerAutonomousNativeReaderV1(config.reader),scope=reader.scope;
 if(!await reader.grantCurrent())throw Error('AUTONOMOUS_NATIVE_HOST_DELEGATION_NOT_CURRENT');
 // The audience is the existing exact field/season/program; version is pinned
 // separately by the service reader and never replaced with a successor.
 const window={scope:{tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id,
  season_id:scope.season_id,program_id:scope.program_id},approval_ref:config.approval_ref,valid_until_ms:config.valid_until_ms,interval_ms:config.interval_ms,...(config.reference_only?{reference_only:true as const}:{}),...(config.continuous_reference?{continuous_reference:true as const}:{}),...(config.manual_work_request?{manual_work_request:true as const}:{}),...(config.generic_harvest_reference?{generic_harvest_reference:config.generic_harvest_reference}:{}),
  test_only:true as const,production_hold:true as const};
 let resolveClosed!:(r:{reason:string;test_only:true;physical_execution:false;production_hold:true})=>void;
 const closed=new Promise<{reason:string;test_only:true;physical_execution:false;production_hold:true}>(r=>{resolveClosed=r;});
 const runtime=createManagerAutonomousVirtualRuntimeV1(window,{
  reference:{clock:config.ports.clock,grantCurrent:reader.grantCurrent,readSnapshot:async()=>{
   if(config.refreshRawScience){if(!await reader.grantCurrent())throw Error('AUTONOMOUS_NATIVE_HOST_DELEGATION_NOT_CURRENT');await config.refreshRawScience();if(!await reader.grantCurrent())throw Error('AUTONOMOUS_NATIVE_HOST_DELEGATION_NOT_CURRENT');}
   return reader.readSnapshot();
  },...(reader.projectSeasonPlan?{projectSeasonPlan:reader.projectSeasonPlan}:{}),...(reader.materializeReferenceDrafts?{materializeReferenceDrafts:reader.materializeReferenceDrafts}:{}),...config.ports.checkpoint},
  virtual:config.ports.virtual,resolveVirtualInputs:config.ports.resolveVirtualInputs,applyModeledReceipt:config.ports.applyModeledReceipt,
  subscribe:config.ports.subscribe,onOutcome:config.ports.onOutcome,onError:config.ports.onError,processScheduledWork:config.ports.processScheduledWork,
  onStopped(reason){resolveClosed({reason,test_only:true,physical_execution:false,production_hold:true});}
 });
 try{runtime.start();}catch(e){runtime.stop();throw e;}
 return Object.freeze({closed,settled:runtime.settled,reader,async stop(){runtime.stop();await runtime.settled();}});
}


type NativeRuntimePorts=Parameters<typeof createManagerAutonomousNativeRuntimeV1>[1];
type NativeLifecyclePorts=Omit<NativeRuntimePorts,'reference'|'onStopped'>&{
 checkpoint:Pick<NativeRuntimePorts['reference'],'readCheckpoint'|'persist'>;clock:()=>number;
};
// Separate private composition protects existing isolated virtual host behavior.
// Both use the same reference reader and driver, but the native one never
// falls back to a pure modeled receipt if original B-Line evidence is absent.
export async function startManagerAutonomousNativeDispatchHostV1(config:{
 mode:'TEST_ONLY';production_hold:true;reader:ReaderConfig;approval_ref:string;valid_until_ms:number;interval_ms:number;ports:NativeLifecyclePorts;
}){
 if(!nativeAutonomousDispatchAdmissionV1()||config.mode!=='TEST_ONLY'||config.production_hold!==true||config.approval_ref!==config.reader.authority.approval_ref||config.valid_until_ms>config.reader.authority.valid_until_ms)
  throw Error('AUTONOMOUS_NATIVE_DISPATCH_HOST_ADMISSION_REQUIRED');
 const reader=createManagerAutonomousNativeReaderV1(config.reader),scope=reader.scope;
 if(!await reader.grantCurrent())throw Error('AUTONOMOUS_NATIVE_HOST_DELEGATION_NOT_CURRENT');
 const window={scope:{tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id,season_id:scope.season_id,program_id:scope.program_id},approval_ref:config.approval_ref,valid_until_ms:config.valid_until_ms,interval_ms:config.interval_ms,test_only:true as const,production_hold:true as const};
 let resolveClosed!:(r:{reason:string;test_only:true;physical_execution:false;production_hold:true})=>void;
 const closed=new Promise<{reason:string;test_only:true;physical_execution:false;production_hold:true}>(r=>{resolveClosed=r;});
 const driver=createManagerAutonomousNativeRuntimeV1(window,{reference:{clock:config.ports.clock,grantCurrent:reader.grantCurrent,readSnapshot:reader.readSnapshot,...(reader.projectSeasonPlan?{projectSeasonPlan:reader.projectSeasonPlan}:{}),...(reader.materializeReferenceDrafts?{materializeReferenceDrafts:reader.materializeReferenceDrafts}:{}),...config.ports.checkpoint},
  native:config.ports.native,applyNativeReceipt:config.ports.applyNativeReceipt,subscribe:config.ports.subscribe,onOutcome:config.ports.onOutcome,onError:config.ports.onError,
  onStopped(reason){resolveClosed({reason,test_only:true,physical_execution:false,production_hold:true});}});
 try{driver.start();}catch(e){driver.stop();throw e;}
 return Object.freeze({closed,settled:driver.settled,reader,async stop(){driver.stop();await driver.settled();}});
}
