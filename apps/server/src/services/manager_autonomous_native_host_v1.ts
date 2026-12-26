// Trusted native TEST_ONLY background host entry. It joins the exact internal
// read projection, independently verified service delegation and existing
// virtual runtime. There is no HTTP route, manager login, default environment
// switch, external source bootstrap, or actual execution authority.
import {createManagerAutonomousNativeReaderV1} from './manager_autonomous_native_reader_v1.js';
import {createManagerAutonomousVirtualRuntimeV1} from './manager_autonomous_virtual_runtime_v1.js';
type ReaderConfig=Parameters<typeof createManagerAutonomousNativeReaderV1>[0];
type RuntimePorts=Parameters<typeof createManagerAutonomousVirtualRuntimeV1>[1];
type LifecyclePorts=Omit<RuntimePorts,'reference'|'onStopped'> & {
 checkpoint:Pick<RuntimePorts['reference'],'readCheckpoint'|'persist'>;
 clock:()=>number;
};
export async function startManagerAutonomousNativeHostV1(config:{
 mode:'TEST_ONLY';production_hold:true;reader:ReaderConfig;
 approval_ref:string;valid_until_ms:number;interval_ms:number;ports:LifecyclePorts;
}){
 if(config.mode!=='TEST_ONLY'||config.production_hold!==true||config.approval_ref!==config.reader.authority.approval_ref||config.valid_until_ms>config.reader.authority.valid_until_ms)
  throw Error('AUTONOMOUS_NATIVE_HOST_ADMISSION_REQUIRED');
 const reader=createManagerAutonomousNativeReaderV1(config.reader),scope=reader.scope;
 if(!await reader.grantCurrent())throw Error('AUTONOMOUS_NATIVE_HOST_DELEGATION_NOT_CURRENT');
 // The audience is the existing exact field/season/program; version is pinned
 // separately by the service reader and never replaced with a successor.
 const window={scope:{tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id,
  season_id:scope.season_id,program_id:scope.program_id},approval_ref:config.approval_ref,valid_until_ms:config.valid_until_ms,interval_ms:config.interval_ms,
  test_only:true as const,production_hold:true as const};
 let resolveClosed!:(r:{reason:string;test_only:true;physical_execution:false;production_hold:true})=>void;
 const closed=new Promise<{reason:string;test_only:true;physical_execution:false;production_hold:true}>(r=>{resolveClosed=r;});
 const runtime=createManagerAutonomousVirtualRuntimeV1(window,{
  reference:{clock:config.ports.clock,grantCurrent:reader.grantCurrent,readSnapshot:reader.readSnapshot,...config.ports.checkpoint},
  virtual:config.ports.virtual,resolveVirtualInputs:config.ports.resolveVirtualInputs,applyModeledReceipt:config.ports.applyModeledReceipt,
  subscribe:config.ports.subscribe,onOutcome:config.ports.onOutcome,onError:config.ports.onError,
  onStopped(reason){resolveClosed({reason,test_only:true,physical_execution:false,production_hold:true});}
 });
 try{runtime.start();}catch(e){runtime.stop();throw e;}
 return Object.freeze({closed,settled:runtime.settled,reader,async stop(){runtime.stop();await runtime.settled();}});
}
