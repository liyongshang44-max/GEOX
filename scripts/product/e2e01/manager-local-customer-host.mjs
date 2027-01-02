// Shared product composition for the existing normal local customer executable.
// Only infrastructure adapters differ; both use the original manager module,
// native Program routes, service lifecycle, journal and workbench.
import {isDeepStrictEqual} from 'node:util';
import {createManagerReferenceOnlyProductTrialCompositionV1} from '../../../apps/server/src/modules/product/manager_reference_only_product_trial_composition_v1.ts';
import {validGenericModeledHarvestPolicyV1,genericHarvestPolicyIdentityV1,validGenericModeledIrrigationPolicyV1,validGenericModelCombinationPolicyV1,validProductGenericSowingWorkLimitsV1,validGenericCapabilitySetPolicyV1,genericCapabilitySetIdentityV1} from '../../../apps/server/src/domain/program/manager_autonomous_native_checkpoint_store_v1.ts';
import {readDurableProductConsentStateV1} from '../../../apps/server/src/services/manager_autonomous_product_host_epoch_v1.ts';
import {readCurrentManagerProgramV1} from '../../../apps/server/src/domain/program/manager_field_program_v1.ts';
import {autonomousWorkOriginV1} from '../../../apps/server/src/domain/program/preseason_soil_work_draft_v1.ts';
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
export const genericHarvestFields=['generic_harvest_approval_ref','generic_harvest_observation_approval_ref','generic_harvest_world_ref','generic_harvest_max_operations','generic_harvest_max_total_kg','generic_harvest_cost_semantics','harvest_observation_limit','harvest_crop_code'];
export const hasGenericHarvestPolicy=x=>genericHarvestFields.some(k=>Object.hasOwn(x??{},k));
export const genericIrrigationFields=['generic_model_approval_ref','generic_model_allowed_kinds','generic_model_max_cost','generic_model_currency'];
export const hasGenericSowingPolicy=x=>Object.hasOwn(x??{},'generic_sowing_approval_ref');
export const springBandPolicyFields=['generic_capability_set_approval_ref','generic_capability_kinds','generic_spring_band_n_approval_ref'];
export const jointSideBandPolicyFields=['generic_joint_side_band_p_approval_ref'];
export const genericCombinationFields=['generic_model_combination_approval_ref','generic_model_combination_resource_policy'];
const legacyFields=['reference_only','continuous_reference','manual_work_request_approval_ref','scenario_calendar','multi_cycle_approval_ref','preseason_work_approval_ref','season_work_approval_ref','n_top_work_approval_ref','work_limits'];
export const validLocalGenericHarvestPolicyV1=(g,owner)=>!!g&&validGenericModeledHarvestPolicyV1(g)&&genericHarvestFields.every(k=>Object.hasOwn(g,k))&&
 [g.generic_harvest_approval_ref,g.generic_harvest_observation_approval_ref,g.generic_harvest_world_ref].every(v=>v!==owner&&id(v))&&
 Number.isSafeInteger(g.harvest_observation_limit)&&g.harvest_observation_limit>=g.generic_harvest_max_operations&&g.harvest_observation_limit<=16&&id(g.harvest_crop_code)&&g.max_model_water_m3===0&&g.max_model_operations===0&&
 [...genericIrrigationFields,...legacyFields,'generic_sowing_approval_ref',...springBandPolicyFields,...jointSideBandPolicyFields,...genericCombinationFields].every(k=>g[k]===undefined);
export function localSowingCapabilityMaxRuntimeV1(g){return g?.generic_model_approval_ref&&(!g.generic_harvest_approval_ref||g.generic_model_combination_approval_ref)?24*3600000:3600000;}
export const hasLocalGenericSowingCombinationV1=g=>!!g?.generic_sowing_approval_ref&&!!(g.generic_model_approval_ref||g.generic_harvest_approval_ref);
export function localSowingPolicyKeysV1(g){
 return ['generic_sowing_approval_ref','work_limits','max_model_water_m3','max_model_operations',...(g?.generic_capability_set_approval_ref!==undefined?['generic_capability_set_approval_ref','generic_capability_kinds']:[]),...(g?.generic_spring_band_n_approval_ref!==undefined?['generic_spring_band_n_approval_ref']:[]),...(g?.generic_joint_side_band_p_approval_ref!==undefined?jointSideBandPolicyFields:[]),...(g?.generic_model_approval_ref!==undefined?genericIrrigationFields:[]),...(g?.generic_harvest_approval_ref!==undefined?genericHarvestFields:[]),...(g?.generic_model_combination_approval_ref!==undefined?genericCombinationFields:[])];
}
export function validLocalGenericSowingPolicyV1(g,owner){
 if(!g||!id(g.generic_sowing_approval_ref)||g.generic_sowing_approval_ref===owner||!validGenericCapabilitySetPolicyV1(g)||!validGenericModeledIrrigationPolicyV1(g)||!validGenericModeledHarvestPolicyV1(g)||!validGenericModelCombinationPolicyV1(g)||!validProductGenericSowingWorkLimitsV1(g.work_limits,g.generic_spring_band_n_approval_ref!==undefined,g.generic_joint_side_band_p_approval_ref!==undefined)||legacyFields.filter(k=>k!=='work_limits').some(k=>g[k]!==undefined))return false;
 const water=g.generic_model_approval_ref!==undefined,harvest=g.generic_harvest_approval_ref!==undefined,band=g.generic_spring_band_n_approval_ref!==undefined,joint=g.generic_joint_side_band_p_approval_ref!==undefined,set=g.generic_capability_set_approval_ref!==undefined;
 // The set is authority only, never a phase order or an agronomic prerequisite.
 // Actual current science must establish whether prior N work is needed.
 if((!set&&(band||joint||water||harvest))||set&&g.generic_capability_kinds?.length!==1+Number(band)+Number(joint)+Number(water)+Number(harvest))return false;
 if(water?(!Number.isFinite(g.max_model_water_m3)||g.max_model_water_m3<=0||g.max_model_water_m3>10000||!Number.isSafeInteger(g.max_model_operations)||g.max_model_operations<1||g.max_model_operations>32):g.max_model_water_m3!==0||g.max_model_operations!==0)return false;
 if(harvest?(!genericHarvestFields.every(k=>Object.hasOwn(g,k))||!Number.isSafeInteger(g.harvest_observation_limit)||g.harvest_observation_limit<g.generic_harvest_max_operations||g.harvest_observation_limit>16||!id(g.harvest_crop_code)):genericHarvestFields.some(k=>g[k]!==undefined))return false;
 const permits=[g.generic_sowing_approval_ref,g.generic_capability_set_approval_ref,g.generic_spring_band_n_approval_ref,g.generic_joint_side_band_p_approval_ref,g.generic_model_approval_ref,g.generic_harvest_approval_ref,g.generic_harvest_observation_approval_ref,g.generic_harvest_world_ref,g.generic_model_combination_approval_ref].filter(x=>x!==undefined);
 return permits.every(x=>id(x)&&x!==owner)&&new Set(permits).size===permits.length;
}
export const sowingPolicyCopy=g=>Object.fromEntries(localSowingPolicyKeysV1(g).filter(k=>k!=='max_model_water_m3'&&k!=='max_model_operations').map(k=>[k,structuredClone(g[k])]));
const harvestPolicyCopy=g=>Object.fromEntries(genericHarvestFields.map(k=>[k,g[k]]));

// Only this composition issues a callback that ends in the exact runtime's
// independently current full grant read. Never infer this proof from a
// caller-supplied callback, and never retain a resolved grant across calls.
const exactComposedModelCurrent=new WeakMap();
export function currentLocalComposedModelGrantV1(runtime,current,readGrant){
 return current()&&(exactComposedModelCurrent.get(current)===runtime||!!readGrant());
}
// A single existing work note can only be a recovery candidate. It is
// never an authorization; the controller validates the retained checkpoint
// and then re-verifies live independent effect before reopening the loop.
export function settledManualRecoveryWorkIdV1(rows,c){
 const s=c.scope,row=rows[0],p=row?.record_json?.payload,o=autonomousWorkOriginV1.safeParse(p?.autonomous_creation),d=p?.work_draft;
 if(rows.length!==1||row?.source!=='manager/field-program/production-measure/v1'||row.record_json?.type!=='field_program_note_v1'||!id(row.fact_id)||p?.note_id!==row.fact_id||p?.season_id!==s.season_id||!capabilityScope.slice(0,4).every(k=>p?.[k]===s[k])||p?.program_id!==s.program_id||d?.work_id!==row.fact_id||d?.program_fact_id!==s.program_fact_id||!isDeepStrictEqual(d?.autonomous_creation,p?.autonomous_creation)||!o.success||o.data.approval_ref!==c.manual_work_request_approval_ref||o.data.program_fact_id!==s.program_fact_id||o.data.candidate_id!=='SOWING_REFERENCE'||o.data.manual_request?.quantity_unit!=='SEEDS'||!o.data.manual_request.release)return null;
 return row.fact_id;
}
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
  const scope={...fresh.scope,field_id:fresh.field_id},required=['READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','READ_FIELD_GEOMETRY',...(model?['READ_FIELD_RESOURCES']:[]),...(!model&&g?.manual_work_request_approval_ref?['READ_FIELD_WORK_RECORD','WRITE_FIELD_WORK_RECORD']:[])];
  if(p.status!=='ACTIVE'||Date.parse(p.expires_at)<=Date.now()||!required.every(a=>p.field_grants.includes(a))||fresh.field_id!==customer.field_id||
   !Object.keys(customer.scope).every(k=>fresh.scope[k]===customer.scope[k])||!g||g.actor_id!=='fdw_'+customer.subject||
   !Object.keys(scope).every(k=>g.scope?.[k]===scope[k])||g.valid_until_ms>Date.parse(p.expires_at))return null;
  return g;
 }catch{return null;}};
 if(!model){
  const reference=createManagerReferenceOnlyProductTrialCompositionV1({pool,...nonExecutionFlags,continuous_reference:true,
   readGrant(){const g=readGrant();return g?.continuous_reference===true?g:null;},prepareReader:referenceRuntime.prepareReader,onError:referenceRuntime.onError});
  // A current read-only reference has no device or human work to replay.
  // Restore only the existing durable consent through the original epoch.
  // A manual-eligible plan may resume with no note, or with exactly one
  // settled independent sowing effect later checked by the original reader.
  return {...reference,recovery:{list:()=>listRecovery(reference.resolve,true),prepare:(c,live)=>reference.prepare(c,live)}};
 }
 // Selection here is by independently authorized capability/kind only; the
 // provider consumes the actual Program and its current source/Skill facts.
 // No crop, phase, source ID, modeled stage, interval schedule or quantity
 // is selected from the manager command or the product runtime policy.
 const resolve=(scope,actor_id)=>{
  const g=readGrant(),now=Date.now();
  if(!g||g.mode!=='TEST_ONLY'||g.status!=='ACTIVE'||g.production_hold!==true||g.physical_execution!==false||g.action_authority!==false||
   !capabilityScope.every(k=>id(scope?.[k]))||!capabilityScope.slice(0,4).every(k=>scope[k]===g.scope[k])||g.actor_id!==actor_id||!id(g.owner_ref)||
   !Number.isSafeInteger(g.valid_until_ms)||g.valid_until_ms<=now||!Number.isSafeInteger(g.max_runtime_ms)||g.max_runtime_ms<3000||
   !Number.isSafeInteger(g.interval_ms)||g.interval_ms<Math.max(5000,Math.ceil(g.max_runtime_ms/3000))||g.interval_ms>60000)return null;
  const harvest=hasGenericHarvestPolicy(g),sowing=hasGenericSowingPolicy(g);
  if(sowing?!validLocalGenericSowingPolicyV1(g,g.owner_ref)||g.max_runtime_ms>localSowingCapabilityMaxRuntimeV1(g):harvest?!validLocalGenericHarvestPolicyV1(g,g.owner_ref)||g.max_runtime_ms>3600000:
    [...legacyFields,...genericHarvestFields,...springBandPolicyFields,...jointSideBandPolicyFields].some(k=>g[k]!==undefined)||!id(g.generic_model_approval_ref)||g.generic_model_approval_ref===g.owner_ref||
    !genericKinds(g.generic_model_allowed_kinds)||!Number.isFinite(g.generic_model_max_cost)||g.generic_model_max_cost<0||g.generic_model_max_cost>1e12||!['EUR','CNY'].includes(g.generic_model_currency)||
    !Number.isFinite(g.max_model_water_m3)||g.max_model_water_m3<=0||!Number.isSafeInteger(g.max_model_operations)||g.max_model_operations<1||g.max_model_operations>32||g.max_runtime_ms>24*3600000)return null;
  return {scope:{...scope},actor_id,owner_ref:g.owner_ref,...(sowing?sowingPolicyCopy(g):harvest?harvestPolicyCopy(g):{generic_model_approval_ref:g.generic_model_approval_ref,generic_model_allowed_kinds:['IRRIGATION'],generic_model_max_cost:g.generic_model_max_cost,generic_model_currency:g.generic_model_currency}),
   valid_until_ms:g.valid_until_ms,max_runtime_ms:g.max_runtime_ms,interval_ms:g.interval_ms,max_model_water_m3:g.max_model_water_m3,max_model_operations:g.max_model_operations,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false};
 };
 async function prepare(consent,live){
   const harvest=hasGenericHarvestPolicy(consent),sowing=hasGenericSowingPolicy(consent);
   const current=()=>{if(!live())return false;const g=resolve(consent.scope,consent.actor_id);return !!g&&g.owner_ref===consent.owner_ref&&harvest===hasGenericHarvestPolicy(g)&&sowing===hasGenericSowingPolicy(g)&&
    (sowing?validLocalGenericSowingPolicyV1(consent,consent.owner_ref)&&isDeepStrictEqual(sowingPolicyCopy(g),sowingPolicyCopy(consent))&&[g.generic_sowing_approval_ref,g.generic_capability_set_approval_ref,g.generic_spring_band_n_approval_ref,g.generic_joint_side_band_p_approval_ref,g.generic_model_approval_ref,g.generic_harvest_approval_ref,g.generic_harvest_observation_approval_ref,g.generic_harvest_world_ref,g.generic_model_combination_approval_ref].every(x=>x!==consent.approval_ref):harvest?validLocalGenericHarvestPolicyV1(consent,consent.owner_ref)&&[consent.generic_harvest_approval_ref,consent.generic_harvest_observation_approval_ref,consent.generic_harvest_world_ref].every(x=>x!==consent.approval_ref)&&JSON.stringify(genericHarvestPolicyIdentityV1(g))===JSON.stringify(genericHarvestPolicyIdentityV1(consent))&&g.harvest_observation_limit===consent.harvest_observation_limit&&g.harvest_crop_code===consent.harvest_crop_code:
     g.generic_model_approval_ref===consent.generic_model_approval_ref&&g.generic_model_approval_ref!==consent.approval_ref&&genericKinds(consent.generic_model_allowed_kinds)&&g.generic_model_max_cost===consent.generic_model_max_cost&&g.generic_model_currency===consent.generic_model_currency)&&
    g.max_model_water_m3===consent.max_model_water_m3&&g.max_model_operations===consent.max_model_operations&&g.interval_ms===consent.interval_ms&&g.valid_until_ms>=consent.valid_until_ms&&
    g.max_runtime_ms>=consent.valid_until_ms-consent.created_at_ms&&Date.now()<consent.valid_until_ms;};
   exactComposedModelCurrent.set(current,runtime);
   if(!current()||consent.test_only!==true||consent.production_hold!==true||consent.physical_execution!==false||legacyFields.some(k=>(!sowing||k!=='work_limits')&&consent[k]!==undefined))
    throw Error('AUTONOMOUS_GENERIC_MODEL_CONSENT_DENIED');
   const p=await runtime.prepareModel(consent,current);
   if(!current()||harvest!==!!p.harvestModel||sowing&&(!p.reader?.planning||!p.fieldWork||!!consent.generic_spring_band_n_approval_ref!==!!p.reader.planning.readModeledSpringBandNQualification||!!consent.generic_joint_side_band_p_approval_ref!==!!p.reader.planning.readCurrentCoupledSowingRelease||p.reader.draftAuthority||p.reader.manualRequest||p.currentSeasonScience||p.scenarioScience||p.harvestObservation||p.refreshRawScience)||harvest&&(!p.reader?.planning||p.reader.draftAuthority||!sowing&&p.fieldWork||p.harvestObservation||p.refreshRawScience)){await p.close();throw Error('AUTONOMOUS_GENERIC_MODEL_REVOKED_OR_ADAPTER_MISMATCH');}
   return p;
 }
 // The existing isolated host already owns a separate current owner grant.
 // Discover only its own field/actor's retained CONSENT, never a new consent
 // or a manager-supplied recovery scope. The original controller still
 // validates current authorization, journal state and acquires its epoch.
 // Discover admitted sowing or harvest hosts. The controller permits
 // takeover only with a retained checkpoint and no prior activity until
 // independent device state reconstruction has been established.
 async function listRecovery(resolveCurrent,referenceOnly=false){
  const g=readGrant();if(!g||(referenceOnly?g.continuous_reference!==true||g.purpose!=='CURRENT_FIELD_PLAN_REFERENCE_ONLY_TEST_ONLY':!g.generic_harvest_approval_ref&&!g.generic_sowing_approval_ref)||!pool?.connect||g.status!=='ACTIVE'||g.mode!=='TEST_ONLY'||g.production_hold!==true||g.physical_execution!==false||g.action_authority!==false||!Number.isSafeInteger(g.valid_until_ms)||Date.now()>=g.valid_until_ms)return [];
  const fieldKeys=capabilityScope.slice(0,4),field=Object.fromEntries(fieldKeys.map(k=>[k,g.scope[k]]));
  if(!fieldKeys.every(k=>id(field[k]))||!id(g.actor_id)||!id(g.owner_ref))return [];
  let db;
  try{
   db=await pool.connect();await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
   const now=Date.now(),rows=(await db.query(`SELECT record_json FROM public.facts
    WHERE source='fop/autonomous/product-consent/test-only/v1' AND record_json->>'type'='fop_autonomous_product_consent_test_only_v1'
    AND record_json#>>'{payload,event}'='CONSENT' AND ${fieldKeys.map((k,i)=>"record_json#>>'{payload,"+k+"}'=$"+(i+1)).join(' AND ')}
    AND record_json#>>'{payload,body,consent,actor_id}'=$5
    AND record_json#>>'{payload,body,consent,owner_ref}'=$6
    AND (record_json#>>'{payload,body,consent,valid_until_ms}')::numeric>$7 LIMIT 17`,[...fieldKeys.map(k=>field[k]),g.actor_id,g.owner_ref,now])).rows;
   if(rows.length>=17)throw Error('RECOVERY_SCOPE_LIMIT');
   const active=[];
   for(const row of rows){
    const c=row.record_json?.payload?.body?.consent,s=c?.scope;
    if(!capabilityScope.every(k=>id(s?.[k]))||!fieldKeys.every(k=>s[k]===field[k])||c.actor_id!==g.actor_id||c.owner_ref!==g.owner_ref||!id(c.approval_ref)||!Number.isSafeInteger(c.valid_until_ms))throw Error('RECOVERY_SCOPE_INVALID');
    // Exclude stopped/expired originals. Integrity and the exact same actor
    // are checked by the original durable consent reader, not by the list.
    const saved=await readDurableProductConsentStateV1(db,{scope:s,approval_ref:c.approval_ref,actor_id:c.actor_id,valid_until_ms:c.valid_until_ms,now_ms:Date.now()});
    if(!isDeepStrictEqual(saved.consent,c))throw Error('RECOVERY_GRANT_OR_CONSENT_CHANGED');
    if(saved.status==='TERMINAL')continue;
    if(saved.status!=='ACTIVE'||!resolveCurrent(s,c.actor_id)||referenceOnly&&(c.reference_only!==true||c.continuous_reference!==true||c.manual_work_request_approval_ref!==g.manual_work_request_approval_ref||c.max_model_water_m3!==0||c.max_model_operations!==0))throw Error('RECOVERY_GRANT_OR_CONSENT_CHANGED');
    active.push(c);
   }
   if(active.length!==1){await db.query('COMMIT');return [];}
   const c=active[0],s=c.scope;let manual_work_id;
   if(referenceOnly&&c.manual_work_request_approval_ref!==undefined){
    // The two original work-note lanes are counted before and after epoch
    // takeover. Only one exact current, independently requested sowing note
    // may be considered; its durable completion and live effect are still
    // required by the controller. Unknown/multiple/other notes remain held.
    const prior=(await db.query(`SELECT fact_id,source,record_json FROM public.facts
      WHERE source IN ('manager/field-program/production-measure/v1','manager/field-program/soil-work/v1')
      AND ${fieldKeys.map((k,i)=>"record_json#>>'{payload,"+k+"}'=$"+(i+1)).join(' AND ')}
      AND record_json#>>'{payload,program_id}'=$5 LIMIT 2`,[...fieldKeys.map(k=>s[k]),s.program_id])).rows;
    if(prior.length){
     manual_work_id=settledManualRecoveryWorkIdV1(prior,c);
     if(!manual_work_id){await db.query('COMMIT');return [];}
    }
   }
   // Read the original native program with the verified internal field scope;
   // no human token or synthetic manager grant is constructed.
   const p=await readCurrentManagerProgramV1(db,field,s.program_id);
   const season=(await db.query("SELECT status FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3",[s.tenant_id,s.field_id,s.season_id])).rows;
   const current=p.source==='manager/field-program/v1'&&p.fact_id===s.program_fact_id&&p.payload.season_id===s.season_id&&['DRAFT','ACTIVE'].includes(p.payload.status)&&(!c.generic_harvest_approval_ref||p.payload.crop_code===c.harvest_crop_code)&&season.length===1&&['PLANNED','ACTIVE'].includes(season[0].status);
   await db.query('COMMIT');
   return current&&isDeepStrictEqual(readGrant(),g)&&Date.now()<c.valid_until_ms&&resolveCurrent(s,c.actor_id)?[{scope:s,actor_id:c.actor_id,...(manual_work_id?{manual_work_id}:{})}]:[];
  }catch{await db?.query('ROLLBACK').catch(()=>{});return [];}finally{db?.release();}
 }
 return {...nonExecutionFlags,source_lane:'SIMULATED_DEV_ONLY',resolve,prepare,recovery:{list:()=>listRecovery(resolve),prepare:(c,live)=>prepare(c,live)}};
}
export function registerManagerLocalCustomerHostV1(app,pool,{customer,readPolicy,subject,identity,grants,autonomousProductTrial,productPorts={}}){
 if(!customer||Object.hasOwn(productPorts,"r2AutonomousProductTrial")||autonomousProductTrial&&(autonomousProductTrial.mode!=='TEST_ONLY'||autonomousProductTrial.isolated_database!==true||autonomousProductTrial.external_sources_disabled!==true||autonomousProductTrial.production_hold!==true))throw Error('AUTONOMOUS_PRODUCT_TRIAL_TRUSTED_ISOLATED_COMPOSITION_REQUIRED');
 if(productPorts.registeredDeviceDiscovery!==undefined&&(autonomousProductTrial||productPorts.registeredDeviceDiscovery?.mode!=='TEST_ONLY'||typeof productPorts.registeredDeviceDiscovery.read!=='function'))throw Error('REGISTERED_DEVICE_DISCOVERY_TRUSTED_TEST_ONLY_COMPOSITION_REQUIRED');
 return registerManagerPilotModuleV1(app,pool,{...productPorts,identity,issuer,canonicalTenantRef:customer.tenantRef,...grants,customerWorkspaceName:customer.farm_name,
  localDeviceDisplay:a=>customerLocalDeviceDisplay(readPolicy(),subject,a),r2DecisionWorkbench:'TEST_ONLY',r2PassiveFieldWork:'TEST_ONLY',
  ...(autonomousProductTrial?{r2AutonomousProductTrial:autonomousProductTrial}:{})});
}
