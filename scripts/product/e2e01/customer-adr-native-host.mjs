// Single trusted TEST_ONLY lifecycle for the existing manager, native
// checkpoint, reviewer listener and separately derived FDW gateway. No
// configuration-driven imports, grants, bootstrap, source access or new routes.
import {isDeepStrictEqual} from 'node:util';
import {createCustomerAdrNativeRouteGuardV1} from './customer-adr-local-admission.mjs';
import {createCustomerAdrNativeCompositionV1,createCustomerAdrReviewerIdentityV1} from './customer-adr-native-composition.mjs';

const fail=code=>Object.assign(Error(code),{code});
const requireFn=(...x)=>x.every(f=>typeof f==='function');
export async function startCustomerAdrNativeHostV1({
 testOnly,config,profile,readConfig,readPolicy,statePath,nativeAuthority,openRuntime,
 listenReviewer,resolveGrant,resolveReviewedSelection,reviewerIdentity,managerPrincipal,
 tokenOperationPolicies,prepareGateway,startManager,startGateway,clock=Date.now,
 admittedIrrigation,deereEquipmentDirectory,registeredDeviceDiscovery,executionEvidenceReader,sourceBindings,customerAdrReviewSource,mcftDisplay,seasonThermalHistory
}={}){
 if(testOnly!==true||!requireFn(readConfig,readPolicy,openRuntime,listenReviewer,resolveGrant,resolveReviewedSelection,prepareGateway,startManager,startGateway,clock)||
    typeof statePath!=='string'||!statePath.startsWith('/')||!profile||
    managerPrincipal?.type!=='USER'||managerPrincipal.organizationId!==profile.organizationRef.id||
    managerPrincipal.tenantId!==profile.scope.tenant_id||!(tokenOperationPolicies instanceof Map)||
    reviewerIdentity?.issuer!==profile.tenantRef.issuer||
    (nativeAuthority?.assertRouteAdmission!==undefined&&typeof nativeAuthority.assertRouteAdmission!=='function')||
    reviewerIdentity?.managerPrincipalId!==managerPrincipal.principalId||
    reviewerIdentity?.organizationId!==managerPrincipal.organizationId||
    reviewerIdentity?.tenantId!==managerPrincipal.tenantId||
    !isDeepStrictEqual(reviewerIdentity?.canonicalTenantRef,profile.tenantRef))
  throw fail('CUSTOMER_ADR_HOST_TRUSTED_SCOPE_REQUIRED');
 // The fixed launcher composition can construct optional readers from explicit
 // live sources; it is not a configuration-driven import. Keep the existing
 // direct trusted-port path for other embedders; never mix or override it.
 if(sourceBindings!==undefined||config?.r2DeereEquipmentDirectory!==undefined){
  if([admittedIrrigation,deereEquipmentDirectory,executionEvidenceReader,seasonThermalHistory].some(x=>x!==undefined)||sourceBindings?.mcft!==undefined&&mcftDisplay!==undefined)
   throw fail('CUSTOMER_ADR_HOST_OPTIONAL_SOURCE_AMBIGUOUS');
  const {composeCustomerNativeReadPortsV1}=await import('./customer-native-read-ports.mjs');
  let fixedMcftDisplay;
  ({admittedIrrigation,deereEquipmentDirectory,executionEvidenceReader,seasonThermalHistory,mcftDisplay:fixedMcftDisplay}=composeCustomerNativeReadPortsV1({testOnly,config,profile,readConfig,readPolicy,sourceBindings,clock}));
  if(fixedMcftDisplay!==undefined)mcftDisplay=fixedMcftDisplay;
 }
 // Only trusted, independently composed read ports are forwarded. Config
 // may express an existing opt-in, but never constructs a reader or grants
 // access. Source-specific readers revalidate their live authority on use.
 if(admittedIrrigation!==undefined&&(admittedIrrigation?.testOnly!==true||!requireFn(admittedIrrigation.select,admittedIrrigation.readInputs)||
    (admittedIrrigation.retained!==undefined&&typeof admittedIrrigation.retained!=='function')))
  throw fail('CUSTOMER_ADR_HOST_IRRIGATION_READER_REQUIRED');
 if(deereEquipmentDirectory!==undefined&&(deereEquipmentDirectory?.mode!=='TEST_ONLY'||!requireFn(deereEquipmentDirectory.read)))
  throw fail('CUSTOMER_ADR_HOST_DEERE_READER_REQUIRED');
 if(registeredDeviceDiscovery!==undefined&&(registeredDeviceDiscovery?.mode!=='TEST_ONLY'||!requireFn(registeredDeviceDiscovery.read)))
  throw fail('CUSTOMER_ADR_HOST_REGISTERED_DEVICE_DISCOVERY_READER_REQUIRED');
 // The optional historical source reader is an independent retained-only
 // trusted port (direct or from fixed sourceBindings), never an implied land permission.
 if(seasonThermalHistory!==undefined&&(seasonThermalHistory?.mode!=='TEST_ONLY'||!requireFn(seasonThermalHistory.read,seasonThermalHistory.assertCurrent)))
  throw fail('CUSTOMER_ADR_HOST_THERMAL_HISTORY_READER_REQUIRED');
 if((config?.r2ExecutionEvidence!==undefined||executionEvidenceReader!==undefined)&&
    (config?.r2ExecutionEvidence!=='TEST_ONLY'||!requireFn(executionEvidenceReader?.resolveDisplay,executionEvidenceReader?.resolveExecutionCase)))
  throw fail('CUSTOMER_ADR_HOST_EXECUTION_READER_REQUIRED');
 if(mcftDisplay!==undefined){
  const {admitCustomerMcftDisplayV1}=await import('./customer-mcft-display.mjs');
  admitCustomerMcftDisplayV1(mcftDisplay);
 }
 const guard=createCustomerAdrNativeRouteGuardV1({config,profile,readConfig,readPolicy,clock});
 const verifyReviewerCredential=createCustomerAdrReviewerIdentityV1({...reviewerIdentity,clock});
 let expectedReviewerGateway;
 const reviewerBindingCurrent=()=>{try{return expectedReviewerGateway&&guard.assertRouteAdmission(guard.route)&&isDeepStrictEqual(readConfig()?.r2CustomerAdrReviewerGateway,expectedReviewerGateway);}catch{return false;}};
 const resolveReviewerCredential=async credential=>{if(!reviewerBindingCurrent())return null;const result=await verifyReviewerCredential(credential);return reviewerBindingCurrent()?result:null;};
 let runtime,composition,reviewer,manager,gateway,closed=false,settled=false;
 let closeReason='USER_STOP',resolveClosed;
 const whenClosed=new Promise(resolve=>{resolveClosed=resolve;});
 // Do not await shutdown from a listener callback; startup could still be
 // awaiting a trusted callback. Every newly returned resource is immediately
 // closed if an earlier owned resource has already stopped.
 const cleanup=async()=>{
  const errors=[];
  if(gateway){const g=gateway;gateway=undefined;try{await g.stop();}catch{errors.push('GATEWAY_STOP');}}
  if(manager){const m=manager;manager=undefined;try{const result=await m.stop();if(result?.status==='HOLD_FORMAL_STOP_RECONCILIATION_REQUIRED')errors.push('MANAGER_STOP');}catch{errors.push('MANAGER_STOP');}}
  if(composition){const c=composition;composition=undefined;try{c.close();}catch{errors.push('RUNTIME_STOP');}runtime=undefined;}
  else if(runtime){const r=runtime;runtime=undefined;try{r.close();}catch{errors.push('RUNTIME_STOP');}}
  if(reviewer?.listening){try{reviewer.close();reviewer.closeIdleConnections?.();}catch{errors.push('REVIEWER_STOP');}}
  if(settled)resolveClosed(Object.freeze({reason:closeReason,cleanupErrors:errors}));
 };
 let chain=Promise.resolve();
 const close=reason=>{if(!closed){closed=true;closeReason=reason??'USER_STOP';} chain=chain.then(cleanup);return chain;};
 const ensure=()=>{if(closed||!guard.assertRouteAdmission(guard.route))throw fail('CUSTOMER_ADR_HOST_ROUTE_NOT_CURRENT');};
 const watch=(handle,why)=>{
  if(!handle||typeof handle.stop!=='function'||!handle.closed||typeof handle.closed.then!=='function')
   throw fail('CUSTOMER_ADR_HOST_LIFECYCLE_REQUIRED');
  Promise.resolve(handle.closed).then(()=>void close(why),()=>void close(why));
 };
 try{
  ensure();
  runtime=openRuntime({testOnly:true,statePath,route:guard.route,clock,
   authority:{...nativeAuthority,assertRouteAdmission:route=>guard.assertRouteAdmission(route)&&(nativeAuthority?.assertRouteAdmission===undefined||nativeAuthority.assertRouteAdmission(route)===true)}});
  composition=createCustomerAdrNativeCompositionV1({runtime,resolveGrant,resolveReviewedSelection,organizationId:profile.organizationRef.id});
  reviewer=await listenReviewer({runtime,managerPrincipal,tokenOperationPolicies,resolveReviewerCredential,clock});
  if(!reviewer?.listening||typeof reviewer.once!=='function')throw fail('CUSTOMER_ADR_HOST_REVIEWER_UNAVAILABLE');
  reviewer.once('close',()=>void close('REVIEWER_CLOSED'));
  const address=reviewer.address();
  if(address?.address!=='127.0.0.1'||!Number.isInteger(address.port)||address.port<1||address.port>65535)
   throw fail('CUSTOMER_ADR_HOST_REVIEWER_LOOPBACK_REQUIRED');
  const reviewerGateway=Object.freeze({mode:'TEST_ONLY',origin:'http://127.0.0.1:'+address.port,route_approval_ref:guard.route.approvalRef});
  expectedReviewerGateway=reviewerGateway;ensure();
  // The trusted preparer must produce a separate immutable candidate gateway;
  // the live owner config must not be broadened by the caller or listener.
  const prepared=await prepareGateway(reviewerGateway);
  ensure();
  if(!isDeepStrictEqual(readConfig()?.r2CustomerAdrReviewerGateway,reviewerGateway))
   throw fail('CUSTOMER_ADR_HOST_REVIEWER_CONFIG_NOT_CURRENT');
  // Explicit allowlist, no dynamic imports or ability to override ADR.
  const managerReaders={...(admittedIrrigation===undefined?{}:{admittedIrrigation}),
   ...(deereEquipmentDirectory===undefined?{}:{deereEquipmentDirectory}),
   ...(registeredDeviceDiscovery===undefined?{}:{registeredDeviceDiscovery}),
   ...(executionEvidenceReader===undefined?{}:{executionEvidenceReader}),...(mcftDisplay===undefined?{}:{mcftDisplay}),...(seasonThermalHistory===undefined?{}:{seasonThermalHistory})};
  if(executionEvidenceReader!==undefined&&readConfig()?.r2ExecutionEvidence!=='TEST_ONLY')
   throw fail('CUSTOMER_ADR_HOST_EXECUTION_READER_REQUIRED');
  // This is a separately admitted review, not inferred from PDF custody.
  manager=await startManager({customerAdrNativeComposition:composition,...managerReaders,
   ...(customerAdrReviewSource===undefined?{}:{customerAdrReviewSource})});
  watch(manager,'MANAGER_CLOSED');ensure();
  if(!isDeepStrictEqual(readConfig()?.r2CustomerAdrReviewerGateway,reviewerGateway))throw fail('CUSTOMER_ADR_HOST_REVIEWER_CONFIG_NOT_CURRENT');
  gateway=await startGateway({prepared,reviewerGateway});
  watch(gateway,'GATEWAY_CLOSED');ensure();
  if(!reviewerBindingCurrent())throw fail('CUSTOMER_ADR_HOST_REVIEWER_CONFIG_NOT_CURRENT');
  settled=true;
  return Object.freeze({mode:'TEST_ONLY',reviewerGateway,closed:whenClosed,stop:()=>close('USER_STOP')});
 }catch(error){settled=true;await close('STARTUP_FAILED');throw error;}
}
