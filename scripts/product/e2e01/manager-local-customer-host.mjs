// Shared product composition for the existing normal local customer executable.
// Only infrastructure adapters differ; both use the original manager module,
// native Program routes, service lifecycle, journal and workbench.
import {registerManagerPilotModuleV1} from '../../../apps/server/src/modules/product/registerManagerPilotModuleV1.ts';
import {issuer,customerWorkspaceLiveRoute,customerWorkspaceCreateBodyAllowed,customerLocalDeviceDisplay} from './contract.mjs';
export function localCustomerRouteDenialV1({method,path,customer,readPolicy,trial,additionalAllowed}){
 if(path.endsWith('/autonomous-trial')&&!trial)return 'ISOLATED_PRODUCT_TRIAL_NOT_ADMITTED';
 return customerWorkspaceLiveRoute(method,path,customer,readPolicy)||additionalAllowed?.(method,path)?null:'E2E01_ROUTE_OR_SCOPE_DENIED';
}
export function localCustomerCreateAllowedV1(body,customer){return customerWorkspaceCreateBodyAllowed(body,customer);}
export function registerManagerLocalCustomerHostV1(app,pool,{customer,readPolicy,subject,identity,grants,autonomousProductTrial,productPorts={}}){
 if(!customer||Object.hasOwn(productPorts,"r2AutonomousProductTrial")||autonomousProductTrial&&(autonomousProductTrial.mode!=='TEST_ONLY'||autonomousProductTrial.isolated_database!==true||autonomousProductTrial.external_sources_disabled!==true||autonomousProductTrial.production_hold!==true))throw Error('AUTONOMOUS_PRODUCT_TRIAL_TRUSTED_ISOLATED_COMPOSITION_REQUIRED');
 return registerManagerPilotModuleV1(app,pool,{...productPorts,identity,issuer,canonicalTenantRef:customer.tenantRef,...grants,customerWorkspaceName:customer.farm_name,
  localDeviceDisplay:a=>customerLocalDeviceDisplay(readPolicy(),subject,a),r2DecisionWorkbench:'TEST_ONLY',r2PassiveFieldWork:'TEST_ONLY',
  ...(autonomousProductTrial?{r2AutonomousProductTrial:autonomousProductTrial}:{})});
}
