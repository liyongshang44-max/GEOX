// Shared product composition for the existing normal local customer executable.
// Only infrastructure adapters differ; both use the original manager module,
// native Program routes, service lifecycle, journal and workbench.
import {createManagerReferenceOnlyProductTrialCompositionV1} from '../../../apps/server/src/modules/product/manager_reference_only_product_trial_composition_v1.ts';
import {registerManagerPilotModuleV1} from '../../../apps/server/src/modules/product/registerManagerPilotModuleV1.ts';
import {issuer,customerWorkspaceProfile,customerWorkspaceLiveRoute,customerWorkspaceCreateBodyAllowed,customerLocalDeviceDisplay} from './contract.mjs';
export function localCustomerRouteDenialV1({method,path,customer,readPolicy,trial,additionalAllowed}){
 if(method!=='GET'&&path.endsWith('/autonomous-trial')&&!trial)return 'ISOLATED_PRODUCT_TRIAL_NOT_ADMITTED';
 return customerWorkspaceLiveRoute(method,path,customer,readPolicy)||additionalAllowed?.(method,path)?null:'E2E01_ROUTE_OR_SCOPE_DENIED';
}
export function localCustomerCreateAllowedV1(body,customer){return customerWorkspaceCreateBodyAllowed(body,customer);}
// The common customer host assembles a reference lifecycle from a trusted
// environment's independent owner/service grant and current read ports. A
// normal deployment with no such separately verified runtime exposes
// readiness only; it cannot mint the test service identity or journal.
const capabilityScope=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'];
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const genericKinds=x=>Array.isArray(x)&&x.length===1&&x[0]==='IRRIGATION';
const nonExecutionFlags={mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false};
export function composeLocalCustomerAutonomousTrialV1({customer,pool,readPolicy,autonomousProductTrial,referenceRuntime,genericModelRuntime}){
 if(!referenceRuntime&&!genericModelRuntime)return autonomousProductTrial;
 const model=!!genericModelRuntime,runtime=genericModelRuntime??referenceRuntime;
 if(!customer||autonomousProductTrial||referenceRuntime&&genericModelRuntime||runtime.mode!=='TEST_ONLY'||runtime.isolated_database!==true||
    runtime.external_sources_disabled!==true||runtime.production_hold!==true||runtime.physical_execution!==false||
    typeof readPolicy!=='function'||typeof runtime.readGrant!=='function'||
    (model?typeof runtime.prepareModel!=='function'||runtime.continuous_reference!==undefined:referenceRuntime.continuous_reference!==true||typeof referenceRuntime.prepareReader!=='function'))
  throw Error('AUTONOMOUS_CONTINUOUS_REFERENCE_TRUSTED_ISOLATED_PROVIDER_REQUIRED');
 // Independent trusted capability permission complements current manager land
 // and read rights. Neither WRITE_FIELD_PROGRAM nor a SIMULATED Skill is
 // itself a work grant; the separate owner/cap must be present and current.
 const readGrant=()=>{try{
  const p=readPolicy(),fresh=customerWorkspaceProfile(p,customer.subject),g=runtime.readGrant();
  const scope={...fresh.scope,field_id:fresh.field_id},required=['READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','READ_FIELD_GEOMETRY',...(model?['READ_FIELD_RESOURCES']:[])];
  if(p.status!=='ACTIVE'||Date.parse(p.expires_at)<=Date.now()||!required.every(a=>p.field_grants.includes(a))||fresh.field_id!==customer.field_id||
   !Object.keys(customer.scope).every(k=>fresh.scope[k]===customer.scope[k])||!g||g.actor_id!=='fdw_'+customer.subject||
   !Object.keys(scope).every(k=>g.scope?.[k]===scope[k])||g.valid_until_ms>Date.parse(p.expires_at))return null;
  return g;
 }catch{return null;}};
 if(!model)return createManagerReferenceOnlyProductTrialCompositionV1({pool,...nonExecutionFlags,continuous_reference:true,
  readGrant(){const g=readGrant();return g?.continuous_reference===true?g:null;},prepareReader:referenceRuntime.prepareReader,onError:referenceRuntime.onError});
 // Selection here is by independently authorized capability/kind only; the
 // provider consumes the actual Program and its current source/Skill facts.
 // No crop, phase, source ID, modeled stage, interval schedule or quantity
 // is selected from the manager command or the product runtime policy.
 const resolve=(scope,actor_id)=>{
  const g=readGrant(),now=Date.now();
  if(!g||g.mode!=='TEST_ONLY'||g.status!=='ACTIVE'||g.production_hold!==true||g.physical_execution!==false||g.action_authority!==false||
   !capabilityScope.every(k=>id(scope?.[k]))||!capabilityScope.slice(0,4).every(k=>scope[k]===g.scope[k])||g.actor_id!==actor_id||!id(g.owner_ref)||!id(g.generic_model_approval_ref)||g.generic_model_approval_ref===g.owner_ref||
   !genericKinds(g.generic_model_allowed_kinds)||!Number.isFinite(g.generic_model_max_cost)||g.generic_model_max_cost<0||g.generic_model_max_cost>1e12||!['EUR','CNY'].includes(g.generic_model_currency)||
   !Number.isFinite(g.max_model_water_m3)||g.max_model_water_m3<=0||!Number.isSafeInteger(g.max_model_operations)||g.max_model_operations<1||g.max_model_operations>32||
   !Number.isSafeInteger(g.valid_until_ms)||g.valid_until_ms<=now||!Number.isSafeInteger(g.max_runtime_ms)||g.max_runtime_ms<3000||g.max_runtime_ms>24*3600000||
   !Number.isSafeInteger(g.interval_ms)||g.interval_ms<Math.max(5000,Math.ceil(g.max_runtime_ms/3000))||g.interval_ms>60000)return null;
  return {scope:{...scope},actor_id,owner_ref:g.owner_ref,generic_model_approval_ref:g.generic_model_approval_ref,generic_model_allowed_kinds:['IRRIGATION'],generic_model_max_cost:g.generic_model_max_cost,generic_model_currency:g.generic_model_currency,
   valid_until_ms:g.valid_until_ms,max_runtime_ms:g.max_runtime_ms,interval_ms:g.interval_ms,max_model_water_m3:g.max_model_water_m3,max_model_operations:g.max_model_operations,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false};
 };
 return {...nonExecutionFlags,source_lane:'SIMULATED_DEV_ONLY',resolve,
  async prepare(consent,live){
   const current=()=>{const g=resolve(consent.scope,consent.actor_id);return !!g&&live()&&g.owner_ref===consent.owner_ref&&g.generic_model_approval_ref===consent.generic_model_approval_ref&&
    g.generic_model_approval_ref!==consent.approval_ref&&genericKinds(consent.generic_model_allowed_kinds)&&g.generic_model_max_cost===consent.generic_model_max_cost&&g.generic_model_currency===consent.generic_model_currency&&
    g.max_model_water_m3===consent.max_model_water_m3&&g.max_model_operations===consent.max_model_operations&&g.interval_ms===consent.interval_ms&&g.valid_until_ms>=consent.valid_until_ms&&
    g.max_runtime_ms>=consent.valid_until_ms-consent.created_at_ms&&Date.now()<consent.valid_until_ms;};
   if(!current()||consent.test_only!==true||consent.production_hold!==true||consent.physical_execution!==false||
    ['reference_only','continuous_reference','scenario_calendar','multi_cycle_approval_ref','preseason_work_approval_ref','season_work_approval_ref','n_top_work_approval_ref','work_limits','harvest_observation_limit'].some(k=>consent[k]!==undefined))
    throw Error('AUTONOMOUS_GENERIC_MODEL_CONSENT_DENIED');
   const p=await runtime.prepareModel(consent,current);
   if(!current()){await p.close();throw Error('AUTONOMOUS_GENERIC_MODEL_REVOKED');}
   return p;
  }};
}
export function registerManagerLocalCustomerHostV1(app,pool,{customer,readPolicy,subject,identity,grants,autonomousProductTrial,productPorts={}}){
 if(!customer||Object.hasOwn(productPorts,"r2AutonomousProductTrial")||autonomousProductTrial&&(autonomousProductTrial.mode!=='TEST_ONLY'||autonomousProductTrial.isolated_database!==true||autonomousProductTrial.external_sources_disabled!==true||autonomousProductTrial.production_hold!==true))throw Error('AUTONOMOUS_PRODUCT_TRIAL_TRUSTED_ISOLATED_COMPOSITION_REQUIRED');
 return registerManagerPilotModuleV1(app,pool,{...productPorts,identity,issuer,canonicalTenantRef:customer.tenantRef,...grants,customerWorkspaceName:customer.farm_name,
  localDeviceDisplay:a=>customerLocalDeviceDisplay(readPolicy(),subject,a),r2DecisionWorkbench:'TEST_ONLY',r2PassiveFieldWork:'TEST_ONLY',
  ...(autonomousProductTrial?{r2AutonomousProductTrial:autonomousProductTrial}:{})});
}
