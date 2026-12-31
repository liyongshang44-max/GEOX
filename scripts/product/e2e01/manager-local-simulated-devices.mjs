// Explicit isolated device installation and virtual reservoir for the normal
// manager-local host. Uses original native registration, manager connection,
// device Skill readback and existing product-model journal. No field binding,
// plan, science decision, dispatch or physical device is manufactured here.
import Fastify from 'fastify';
import {createHash,randomBytes} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {registerDevicesV1PrimaryRoutes} from '../../../apps/server/src/routes/devices_v1.ts';
import {resolveCurrentDeviceObservationCapabilitiesV1} from '../../../apps/server/src/routes/manager_local_device_observations_v1.ts';
import {appendSkillDefinitionFact,appendSkillBindingFact} from '../../../apps/server/src/domain/skill_registry/facts.ts';
import {SIMULATED_BAND_APPLICATION_READ_CAPABILITY_V1,SIMULATED_RESOURCE_READ_CAPABILITY_V1,createManagerConnectedSimulatedResourcePlanningPortV1,readCurrentSimulatedStockCapabilityV1,readCurrentSimulatedReviewCapabilityV1,readCurrentSimulatedReviewCapabilitiesV1,SIMULATED_REVIEW_SOURCE_READ_CAPABILITY_V1,SIMULATED_REVIEW_SOURCE_ROLES_V1}  from '../../../apps/server/src/services/manager_simulated_device_resource_reader_v1.ts';
import {ingestTelemetryV1} from '../../../apps/server/src/services/telemetry_ingest_service_v1.ts';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {validatePreparedSimulatedMeasureIntegrityV1,validateObservedSimulatedMeasureReceiptIntegrityV1} from '../../../apps/server/src/services/manager_simulated_measure_receipt_v1.ts';
import {validAutonomousClosedHourCycleProofV1,validGenericSowingEffectRefV1,nextGenericAutonomousClosedHourCycleV1,genericModeledDailyDepthV1} from '../../../apps/server/src/services/manager_autonomous_virtual_irrigation_v1.ts';
import {semanticHashV1} from '../../../apps/server/src/domain/twin_runtime/canonical_identity_v1.ts';
import {createIsolatedAutonomousProductJournalV1,validProductModeledWorkLimitsV1,validProductGenericSowingWorkLimitsV1,validGenericModeledHarvestPolicyV1,validGenericCapabilitySetPolicyV1,validGenericModeledIrrigationPolicyV1} from '../../../apps/server/src/domain/program/manager_autonomous_native_checkpoint_store_v1.ts';
const keys=['tenant_id','project_id','group_id','field_id'];
const did=x=>typeof x==='string'&&/^TEST_ONLY-[A-Za-z0-9_.:-]{1,100}$/.test(x);
const validId=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const positive=x=>typeof x==='number'&&Number.isFinite(x)&&x>0;
const nonneg=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const ts=x=>x instanceof Date?x.getTime():typeof x==='string'?Date.parse(x):NaN;
const integer=x=>Number.isSafeInteger(Number(x))&&Number(x)>0?Number(x):null;
const number=x=>typeof x==='number'&&Number.isFinite(x);
const sha=x=>createHash('sha256').update(x).digest('hex');
const scopeMatches=(a,b)=>keys.every(k=>validId(a?.[k])&&a[k]===b?.[k]);
const must=(x,code)=>{if(!x)throw Error(code);};
// One existing native manager connection proposal can consume an exact
// common owner-approved read-only union of independently verified provider
// partitions. This is NOT an installer, work permission or new grant
// authority. Callers must supply the current trusted owner/source readers;
// manager JSON cannot supply either callback. Existing native route repeats
// role/registration/credential/Skill proof and the one atomic binding.
export function composeManagerLocalDeviceConnectionGrantV1({readCommonGrant,readPartGrants,clock=Date.now}){
 if(process.env.NODE_ENV==='production'||typeof readCommonGrant!=='function'||!Array.isArray(readPartGrants)||!readPartGrants.length||readPartGrants.length>32||readPartGrants.some(x=>typeof x!=='function')||typeof clock!=='function')return ()=>null;
 const roles=Object.freeze({SEED_STOCK:'simulated_seed_drill',N_STOCK:'simulated_fertilizer_applicator',P_STOCK:'simulated_phosphorus_applicator',WATER_RESERVOIR:'flow_meter',SEEDBED_PROBE:'soil_probe',ROOTZONE_PROBE:'soil_probe',WEATHER_STATION:'ambient_node'});
 const normalize=g=>{
  const now=clock(),until=Date.parse(g?.valid_until);
  if(!g||!scopeMatches(g,g)||g.status!=='ACTIVE'||g.mode!=='TEST_ONLY'||!validId(g.actor_id)||!did(g.approval_ref)||!Number.isSafeInteger(now)||!Number.isSafeInteger(until)||until<=now||new Date(until).toISOString()!==g.valid_until||!Array.isArray(g.device_ids)||!g.device_ids.length||g.device_ids.length>32||!g.device_ids.every(did)||new Set(g.device_ids).size!==g.device_ids.length||!g.device_roles||Object.keys(g.device_roles).length!==g.device_ids.length)return null;
  const seen=new Set(),assignments={};
  for(const device of g.device_ids){const x=g.device_roles[device];if(!x||Object.keys(x).length!==4||!validId(x.role)||!did(x.installation_actor_id)||!did(x.installation_approval_ref)||seen.has(x.role))return null;
   const template=Object.hasOwn(roles,x.role)?roles[x.role]:Object.hasOwn(SIMULATED_REVIEW_SOURCE_ROLES_V1,x.role)?'simulated_review_source':null;
   if(!template||x.template_code!==template)return null;seen.add(x.role);assignments[device]={role:x.role,template_code:x.template_code,installation_actor_id:x.installation_actor_id,installation_approval_ref:x.installation_approval_ref};
  }
  return {...Object.fromEntries(keys.map(k=>[k,g[k]])),actor_id:g.actor_id,approval_ref:g.approval_ref,status:'ACTIVE',mode:'TEST_ONLY',valid_until:g.valid_until,device_ids:[...g.device_ids].sort(),device_roles:assignments};
 };
 return ()=>{try{
  const common=normalize(readCommonGrant());if(!common)return null;
  const parts=readPartGrants.map(read=>normalize(read()));if(parts.some(x=>!x))return null;
  const ids=[],rolesSeen=new Set();let until=Date.parse(common.valid_until);
  for(const part of parts){if(!scopeMatches(part,common)||part.actor_id!==common.actor_id||part.approval_ref!==common.approval_ref)return null;
   until=Math.min(until,Date.parse(part.valid_until));
   for(const id of part.device_ids){const x=part.device_roles[id];if(ids.includes(id)||rolesSeen.has(x.role)||!isDeepStrictEqual(x,common.device_roles[id]))return null;ids.push(id);rolesSeen.add(x.role);}
  }
  if(!isDeepStrictEqual(ids.sort(),common.device_ids)||until<=clock()||!isDeepStrictEqual(normalize(readCommonGrant()),common)||readPartGrants.some((read,i)=>!isDeepStrictEqual(normalize(read()),parts[i])))return null;
  return {...common,valid_until:new Date(until).toISOString()};
 }catch{return null;}};
}
const docFields=['purpose','status','approval_ref','installation_approval_ref','resource_approval_ref','work_approval_ref','soil_probe_id','reservoir_id','reservoir_capacity_m3','initial_water_m3','pump_flow_m3_h','pump_ready','facility_ref','valve_id','max_area_m2','max_depth_mm','efficiency','water_price_currency','water_price_per_m3','price_ref','max_age_ms'];
const efficiencyFields=['efficiency_approval_ref','efficiency_source_ref','efficiency_issued_at','efficiency_valid_until'];
const reviewDeviceRoles={n_top_stage_id:'N_TOP_STAGE',n_top_sample_id:'N_TOP_SAMPLE',n_top_access_id:'N_TOP_ACCESS',n_top_weather_id:'N_TOP_WEATHER',harvest_kernel_id:'HARVEST_KERNEL',harvest_phenology_id:'HARVEST_PHENOLOGY',harvest_access_id:'HARVEST_ACCESS',harvest_weather_id:'HARVEST_WEATHER',harvest_equipment_id:'HARVEST_EQUIPMENT'};
const harvestReviewDeviceRoles=Object.freeze({
 ...Object.fromEntries(Object.entries(reviewDeviceRoles).filter(([k])=>k.startsWith('harvest_'))),
 harvest_risk_id:'HARVEST_RISK',harvest_calibration_id:'HARVEST_CALIBRATION',harvest_transport_id:'HARVEST_TRANSPORT',harvest_reception_id:'HARVEST_RECEPTION',harvest_drying_id:'HARVEST_DRYING',harvest_storage_id:'HARVEST_STORAGE'
});
// Shared installation is separately approved, not an alternative
// execution consent. Each provider proves its own original source and exact
// installed role partition. A common owner can authorize a read-only subset
// when other scientific sources are unresolved; missing roles never grant
// their operation. This envelope is consumed only from trusted host code.
const commonRoleKinds=Object.freeze({
 SOWING:['SEED_STOCK'],SPRING_BAND_N:['N_STOCK'],P_SIDE_BAND_SYNC:['P_STOCK'],
 IRRIGATION:['ROOTZONE_PROBE','WEATHER_STATION','WATER_RESERVOIR'],IRRIGATION_PHENOLOGY:['IRRIGATION_PHENOLOGY'],
 HARVEST:Object.values(harvestReviewDeviceRoles),HARVEST_A:Object.values(harvestReviewDeviceRoles).map(role=>role==='HARVEST_PHENOLOGY'?'HARVEST_PHENOLOGY_A':role)
});
const exactFields=(v,ks)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
export function validManagerLocalCommonInstallationAdmissionV1(a,now=Date.now()){
 try{
  const c=a?.common_device_installation,w=a?.modeled_work,d=a?.sowing_devices,until=Date.parse(a?.expires_at),flags={status:'ACTIVE',mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,action_authority:false};
  if(!a||a.mode!=='TEST_ONLY'||a.status!=='ACTIVE'||a.reference_only!==false||a.isolated_database!==true||a.external_sources_disabled!==true||a.production_hold!==true||a.physical_execution!==false||!Number.isSafeInteger(now)||!Number.isSafeInteger(until)||until<=now||
   !w?.generic_capability_set_approval_ref||!validGenericCapabilitySetPolicyV1(w)||!validGenericModeledIrrigationPolicyV1(w)||!validGenericModeledHarvestPolicyV1(w)||
   !exactFields(c,['schema','scope','actor_id','owner_ref','capability_set_approval_ref','connection_approval_ref','installation_approval_ref','resource_approval_ref','valid_until_ms','partitions','content_sha256',...Object.keys(flags)])||
   c.schema!=='geox.local-owner-common-native-device-installation.v1'||!Object.entries(flags).every(([k,v])=>c[k]===v)||!exactFields(c.scope,keys)||!scopeMatches(c.scope,c.scope)||!validId(c.actor_id)||c.owner_ref!==a.approval_ref||c.capability_set_approval_ref!==w.generic_capability_set_approval_ref||!Number.isSafeInteger(c.valid_until_ms)||c.valid_until_ms<=now||c.valid_until_ms>until||
   !d||d.approval_ref!==c.connection_approval_ref||d.installation_approval_ref!==c.installation_approval_ref||c.valid_until_ms>d.valid_until_ms||!Array.isArray(c.partitions)||!c.partitions.length||c.partitions.length>32)return false;
  const {content_sha256,...body}=c;if(!/^[a-f0-9]{64}$/.test(content_sha256)||digest(body)!==content_sha256)return false;
  const refs=[a.approval_ref,c.capability_set_approval_ref,c.connection_approval_ref,c.installation_approval_ref,c.resource_approval_ref,d.resource_approval_ref,...(d.spring_band_n?[d.spring_band_n.approval_ref,d.spring_band_n.resource_approval_ref]:[]),...(d.side_band_p?[d.side_band_p.approval_ref,d.side_band_p.resource_approval_ref,d.side_band_p.joint_source_approval_ref]:[]),w.generic_sowing_approval_ref,...[w.generic_spring_band_n_approval_ref,w.generic_joint_side_band_p_approval_ref,w.generic_model_approval_ref,w.generic_harvest_approval_ref,w.generic_harvest_observation_approval_ref,w.generic_harvest_world_ref,w.generic_model_combination_approval_ref].filter(x=>x!==undefined)];
  const ids=[],kinds=new Set(),sourceRefs=new Set();for(const part of c.partitions){
   if(!exactFields(part,['kind','source_approval_ref','source_ref','source_sha256','device_ids'])||!Object.hasOwn(commonRoleKinds,part.kind)||kinds.has(part.kind)||!w.generic_capability_kinds.includes(part.kind==='IRRIGATION_PHENOLOGY'?'IRRIGATION':part.kind==='HARVEST_A'?'HARVEST':part.kind)||!did(part.source_approval_ref)||!validId(part.source_ref)||sourceRefs.has(part.source_ref)||!/^[a-f0-9]{64}$/.test(part.source_sha256)||!Array.isArray(part.device_ids)||part.device_ids.length!==commonRoleKinds[part.kind].length||!part.device_ids.every(did))return false;
   kinds.add(part.kind);sourceRefs.add(part.source_ref);ids.push(...part.device_ids);refs.push(part.source_approval_ref);
   const expected=part.kind==='SOWING'?{id:d.seed_drill_id,approval_ref:d.source_approval_ref,sha:d.seed?.source_original_sha256}:part.kind==='SPRING_BAND_N'?{id:d.spring_band_n?.device_id,approval_ref:d.spring_band_n?.source_approval_ref,sha:d.spring_band_n?.source_original_sha256}:part.kind==='P_SIDE_BAND_SYNC'?{id:d.side_band_p?.device_id,approval_ref:d.side_band_p?.source_approval_ref,sha:d.side_band_p?.source_original_sha256}:null;
   if(expected&&(part.device_ids[0]!==expected.id||part.source_approval_ref!==expected.approval_ref||part.source_sha256!==expected.sha))return false;
  }
  return !(kinds.has('HARVEST')&&kinds.has('HARVEST_A'))&&kinds.has('SOWING')&&(!d.spring_band_n||kinds.has('SPRING_BAND_N'))&&(!d.side_band_p||kinds.has('P_SIDE_BAND_SYNC'))&&ids.length<=32&&new Set(ids).size===ids.length&&refs.every(did)&&new Set(refs).size===refs.length&&ids.every(x=>!refs.includes(x));
 }catch{return false;}
}
export function resolveManagerLocalCommonInstallationV1({admission,profile,readCommonGrant,readPartGrants,readCurrentSnapshot,clock=Date.now}){
 try{
  if(!validManagerLocalCommonInstallationAdmissionV1(admission,clock()))return null;
  if(readCurrentSnapshot!==undefined){
   // The trusted provider must read the original independent grants and
   // sources before/after one synchronous current snapshot, not reuse a
   // previous operation's authority. Revalidate all typed native roles
   // and grants here; no durable cache or new registry.
   if(typeof readCurrentSnapshot!=='function')return null;
   const snapshot=structuredClone(readCurrentSnapshot());
   if(!exactFields(snapshot,['grant','parts'])||!Array.isArray(snapshot.parts))return null;
   readCommonGrant=()=>snapshot.grant;readPartGrants=snapshot.parts.map(part=>()=>part);
  }
  if(typeof readCommonGrant!=='function'||!Array.isArray(readPartGrants)||readPartGrants.length!==admission.common_device_installation.partitions.length||readPartGrants.some(x=>typeof x!=='function'))return null;
  const c=admission.common_device_installation,scope={...profile.scope,field_id:profile.field_id},actor_id='fdw_'+profile.subject,installerActor='TEST_ONLY-device-installer-'+sha(c.installation_approval_ref).slice(0,16);
  if(!scopeMatches(scope,c.scope)||actor_id!==c.actor_id)return null;
  const pinned=[];
  const readers=readPartGrants.map((read,i)=>()=>{const x=read(),expected=c.partitions.find(z=>z.kind===x?.kind);if(!expected||!exactFields(x,['kind','source_approval_ref','source_ref','source_sha256','grant'])||pinned[i]&&!isDeepStrictEqual(x,pinned[i])||x.source_approval_ref!==expected.source_approval_ref||x.source_ref!==expected.source_ref||x.source_sha256!==expected.source_sha256||!isDeepStrictEqual([...x.grant?.device_ids??[]].sort(),[...expected.device_ids].sort()))return null;
   const roles=Object.values(x.grant.device_roles??{}).map(r=>r.role).sort();
   if(!isDeepStrictEqual(roles,[...commonRoleKinds[x.kind]].sort())||!Object.values(x.grant.device_roles).every(r=>r.installation_actor_id===installerActor&&r.installation_approval_ref===c.installation_approval_ref))return null;
   // compose already reads every independent partition twice. Pin a
   // defensive exact copy on its first read instead of a third round.
   if(!pinned[i])pinned[i]=structuredClone(x);
   return x.grant;
  });
  const grant=composeManagerLocalDeviceConnectionGrantV1({readCommonGrant,readPartGrants:readers,clock})();
  if(pinned.length!==c.partitions.length||new Set(pinned.map(x=>x?.kind)).size!==c.partitions.length||!grant||!scopeMatches(grant,scope)||grant.actor_id!==actor_id||grant.approval_ref!==c.connection_approval_ref||Date.parse(grant.valid_until)>c.valid_until_ms)return null;
  const specs=grant.device_ids.map(device_id=>{const a=grant.device_roles[device_id],review=Object.hasOwn(SIMULATED_REVIEW_SOURCE_ROLES_V1,a.role),stock=['SEED_STOCK','N_STOCK','P_STOCK','WATER_RESERVOIR'].includes(a.role);
   return {device_id,display_name:'TEST_ONLY 独立模拟 '+a.role,device_template:a.template_code,assigned_role:a.role,...(review||stock?{role:a.role,review,skill:review?'geox.simulated-review.'+a.role.toLowerCase():a.role==='WATER_RESERVOIR'?resourceSkill:'geox.simulated-resource.'+a.role.toLowerCase()}: {})};
  });
  return {grant,specs,installation_approval_ref:c.installation_approval_ref,resource_approval_ref:c.resource_approval_ref,installerActor};
 }catch{return null;}
}
// Only the independently verified registered harvest provider may compose
// this read-only installation grant with the existing admitted product owner.
// It has no irrigation/preseason/work execution resource lane.
export function validManagerLocalHarvestReviewDeviceAdmissionV1(a,now=Date.now()){
 const w=a?.modeled_work,d=a?.harvest_review_devices,route=a?.harvest_route_source_admission,until=Date.parse(a?.expires_at),roleKeys=Object.keys(harvestReviewDeviceRoles);
 if(!a||a.mode!=='TEST_ONLY'||a.status!=='ACTIVE'||a.reference_only!==false||a.isolated_database!==true||a.external_sources_disabled!==true||a.production_hold!==true||a.physical_execution!==false||
  !Number.isSafeInteger(until)||until<=now||until-now>3600000||!w||w.harvest_crop_code!=='CORN'||w.max_model_water_m3!==0||w.max_model_operations!==0||
  !Number.isSafeInteger(w.generic_harvest_max_operations)||w.generic_harvest_max_operations<1||w.generic_harvest_max_operations>(route===undefined?2:16)||!positive(w.generic_harvest_max_total_kg)||w.generic_harvest_cost_semantics!=='UNKNOWN_TEST_ONLY_NO_FINANCIAL_AUTHORITY'||
  !d||d.purpose!=='FIELD_SIMULATED_HARVEST_REVIEW_DEVICES_TEST_ONLY'||d.status!=='ACTIVE'||Object.keys(d).length!==6||
  !d.devices||Object.keys(d.devices).length!==roleKeys.length||!roleKeys.every(k=>Object.hasOwn(d.devices,k)))return false;
 const refs=[a.approval_ref,w.generic_harvest_approval_ref,w.generic_harvest_observation_approval_ref,w.generic_harvest_world_ref,d.approval_ref,d.installation_approval_ref,d.resource_approval_ref,...roleKeys.map(k=>d.devices[k])];
 // Larger cumulative operation ceilings are already defined by the original
 // generic modeled journal. Only the trusted registered provider forwards
 // this separately verified current route source admission (not manager UI
 // or an owner device form). Its original-byte verification remains there.
 if(route!==undefined){
  const flags={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false},names=['method','review','raw','sowing','weather_archive','thermal','world','run','route'];
  const exact=(v,ks)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
  if(!validGenericModeledHarvestPolicyV1(w)||!Number.isSafeInteger(w.harvest_observation_limit)||w.harvest_observation_limit<w.generic_harvest_max_operations||w.harvest_observation_limit>16||
   !exact(route,['schema','decision','status','workspace_approval_ref','generic_harvest_approval_ref','generic_harvest_observation_approval_ref','generic_harvest_world_ref','approved_at_ms','valid_until_ms','model_original','source_approvals','harvest_review_devices',...Object.keys(flags)])||
   route.schema!=='geox.local-owner-independent-B-harvest-world.v1'||route.decision!=='AUTHORIZE_INDEPENDENT_B_MODEL_SOURCE_TEST_ONLY'||route.status!=='ACTIVE'||!Object.entries(flags).every(([k,v])=>route[k]===v)||
   route.workspace_approval_ref!==a.approval_ref||route.generic_harvest_approval_ref!==w.generic_harvest_approval_ref||route.generic_harvest_observation_approval_ref!==w.generic_harvest_observation_approval_ref||route.generic_harvest_world_ref!==w.generic_harvest_world_ref||
   !Number.isSafeInteger(route.approved_at_ms)||route.approved_at_ms>now||!Number.isSafeInteger(route.valid_until_ms)||route.valid_until_ms<=now||route.valid_until_ms>until||
   !exact(route.model_original,['source_ref','source_sha256'])||!validId(route.model_original.source_ref)||!/^sha256:[a-f0-9]{64}$/.test(route.model_original.source_sha256)||
   !exact(route.source_approvals,names)||!isDeepStrictEqual(route.harvest_review_devices,d))return false;
  refs.push(...Object.values(route.source_approvals));
 }
 return refs.every(did)&&new Set(refs).size===refs.length;
}
// One independently approved seed-stock model; no fertilizer, sensor or
// irrigation is invented for an ordinary generic sowing-only plan.
export function validManagerLocalGenericSowingDeviceAdmissionV1(a,now=Date.now()){
 const d=a?.sowing_devices,w=a?.modeled_work,until=Date.parse(a?.expires_at),x=d?.seed,combined=w?.generic_capability_set_approval_ref!==undefined,band=w?.generic_spring_band_n_approval_ref!==undefined,joint=w?.generic_joint_side_band_p_approval_ref!==undefined,water=w?.generic_model_approval_ref!==undefined,n=d?.spring_band_n,ph=d?.side_band_p,pLimit=w?.work_limits?.find(z=>z.candidate_id==='P_BASE_REFERENCE'),seedLimit=w?.work_limits?.find(z=>z.candidate_id==='SOWING_REFERENCE'),nLimit=w?.work_limits?.find(z=>z.candidate_id==='N_BASE_REFERENCE');
 if(!a||a.mode!=='TEST_ONLY'||a.status!=='ACTIVE'||a.reference_only!==false||a.isolated_database!==true||a.external_sources_disabled!==true||a.production_hold!==true||a.physical_execution!==false||
  !Number.isSafeInteger(until)||until<=now||until-now>(combined?86400000:3600000)||!w||!did(w.generic_sowing_approval_ref)||!validGenericCapabilitySetPolicyV1(w)||
  (water?(!combined||!did(w.generic_capability_set_approval_ref)||!did(w.generic_model_approval_ref)||!validGenericModeledIrrigationPolicyV1(w)||!Number.isSafeInteger(w.max_model_operations)||w.max_model_operations<1||w.max_model_operations>32||!positive(w.max_model_water_m3)):w.max_model_operations!==0||w.max_model_water_m3!==0||combined&&!band&&!joint&&!(w.generic_harvest_approval_ref&&validManagerLocalCommonInstallationAdmissionV1(a,now)))||
  w.generic_harvest_approval_ref!==undefined&&!validManagerLocalCommonInstallationAdmissionV1(a,now)||w.preseason_work_approval_ref!==undefined||w.season_work_approval_ref!==undefined||w.purpose!==undefined||
  !validProductGenericSowingWorkLimitsV1(w.work_limits,band,joint)||!seedLimit||seedLimit.kind!=='SOWING'||seedLimit.quantity_unit!=='SEEDS'||!Number.isSafeInteger(seedLimit.max_quantity)||
  !d||Object.keys(d).length!==9+Number(band)+Number(joint)||d.purpose!=='FIELD_SIMULATED_SOWING_DEVICE_TEST_ONLY'||d.status!=='ACTIVE'||!Number.isSafeInteger(d.valid_until_ms)||d.valid_until_ms<=now||d.valid_until_ms>until||!x||
  Object.keys(x).length!==10||!['lot_code','initial_stock','ready','unit_price','currency','throughput_seeds_per_h','duration_ms','max_age_ms','source_original_sha256','minimum_device_run_ms'].every(k=>Object.hasOwn(x,k))||
  !validId(x.lot_code)||!Number.isSafeInteger(x.initial_stock)||x.initial_stock<0||typeof x.ready!=='boolean'||!nonneg(x.unit_price)||!['EUR','CNY'].includes(x.currency)||x.currency!==seedLimit.currency||
  !positive(x.throughput_seeds_per_h)||x.throughput_seeds_per_h>1e9||!Number.isSafeInteger(x.minimum_device_run_ms)||x.minimum_device_run_ms<100||x.minimum_device_run_ms>300000||
  !Number.isSafeInteger(x.duration_ms)||x.duration_ms<=x.minimum_device_run_ms||x.duration_ms>(joint?900000:600000)||!Number.isSafeInteger(x.max_age_ms)||x.max_age_ms<=x.duration_ms||x.max_age_ms>3600000||!/^([a-f0-9]{64})$/.test(x.source_original_sha256))return false;
 if(band?(!n||!((v,ks)=>Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k)))(n,['device_id','approval_ref','source_approval_ref','resource_approval_ref','source_original_sha256','initial_stock_kg','unit_price','currency','ready','band_depth_cm','band_width_cm','band_spacing_cm','throughput_kg_h','duration_ms','max_age_ms','minimum_device_run_ms'])||!positive(n.initial_stock_kg)||!nonneg(n.unit_price)||n.currency!==nLimit?.currency||typeof n.ready!=='boolean'||![n.band_depth_cm,n.band_width_cm,n.band_spacing_cm,n.throughput_kg_h].every(positive)||n.band_width_cm>n.band_spacing_cm||!Number.isSafeInteger(n.minimum_device_run_ms)||n.minimum_device_run_ms<100||!Number.isSafeInteger(n.duration_ms)||n.duration_ms<=n.minimum_device_run_ms||n.duration_ms>600000||!Number.isSafeInteger(n.max_age_ms)||n.max_age_ms<=n.duration_ms||n.max_age_ms>3600000||!/^([a-f0-9]{64})$/.test(n.source_original_sha256)):n!==undefined)return false;
 if(joint?(!ph||!((v,ks)=>Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k)))(ph,['device_id','approval_ref','source_approval_ref','resource_approval_ref','source_original_sha256','initial_stock_kg','unit_price','currency','ready','band_depth_cm','band_width_cm','band_spacing_cm','band_side_offset_cm','throughput_kg_h','duration_ms','max_age_ms','minimum_device_run_ms','joint_source_approval_ref'])||!nonneg(ph.initial_stock_kg)||!nonneg(ph.unit_price)||ph.currency!==pLimit?.currency||typeof ph.ready!=='boolean'||![ph.band_depth_cm,ph.band_width_cm,ph.band_spacing_cm,ph.band_side_offset_cm,ph.throughput_kg_h].every(positive)||ph.band_width_cm>ph.band_spacing_cm||ph.band_side_offset_cm<=ph.band_width_cm/2||ph.band_side_offset_cm+ph.band_width_cm/2>=ph.band_spacing_cm/2||!Number.isSafeInteger(ph.minimum_device_run_ms)||ph.minimum_device_run_ms<100||!Number.isSafeInteger(ph.duration_ms)||ph.duration_ms<=ph.minimum_device_run_ms||ph.duration_ms>900000||!Number.isSafeInteger(ph.max_age_ms)||ph.max_age_ms<=ph.duration_ms||ph.max_age_ms>3600000||!/^([a-f0-9]{64})$/.test(ph.source_original_sha256)):ph!==undefined)return false;
 const refs=[a.approval_ref,w.generic_sowing_approval_ref,d.approval_ref,d.installation_approval_ref,d.resource_approval_ref,d.source_approval_ref,d.seed_drill_id,...(combined?[w.generic_capability_set_approval_ref]:[]),...(water?[w.generic_model_approval_ref]:[]),...(band?[w.generic_spring_band_n_approval_ref,n.device_id,n.approval_ref,n.source_approval_ref,n.resource_approval_ref]:[]),...(joint?[w.generic_joint_side_band_p_approval_ref,ph.device_id,ph.approval_ref,ph.source_approval_ref,ph.resource_approval_ref,ph.joint_source_approval_ref]:[])];
 return refs.every(did)&&new Set(refs).size===refs.length;
}
const isoTime=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(Date.parse(x)).toISOString()===x;
const validEfficiencyShape=(d,a,now)=>efficiencyFields.every(k=>Object.hasOwn(d,k))&&did(d.efficiency_approval_ref)&&did(d.efficiency_source_ref)&&
 new Set([a.approval_ref,d.approval_ref,d.installation_approval_ref,d.resource_approval_ref,d.work_approval_ref,d.efficiency_approval_ref]).size===6&&
 isoTime(d.efficiency_issued_at)&&isoTime(d.efficiency_valid_until)&&Date.parse(d.efficiency_issued_at)<=now&&Date.parse(d.efficiency_valid_until)>Date.parse(d.efficiency_issued_at)&&Date.parse(d.efficiency_valid_until)<=Date.parse(a.expires_at);
const multiCycleApproved=(a,now)=>{
 const w=a?.modeled_work,d=w?.devices,ref=w?.multi_cycle_approval_ref;
 return w?.max_model_operations===2&&did(ref)&&d&&validEfficiencyShape(d,a,now)&&
  [w.source?.approval_ref,w.science?.approval_ref].every(did)&&
  ![a.approval_ref,d.approval_ref,d.installation_approval_ref,d.resource_approval_ref,d.work_approval_ref,
    d.efficiency_approval_ref,d.efficiency_source_ref,w.source.approval_ref,w.source.installation_ref,w.science.approval_ref].includes(ref);
};
const genericPolicy=v=>did(v?.generic_model_approval_ref)&&Array.isArray(v.generic_model_allowed_kinds)&&v.generic_model_allowed_kinds.length===1&&v.generic_model_allowed_kinds[0]==='IRRIGATION'&&
 nonneg(v.generic_model_max_cost)&&v.generic_model_max_cost<=1e12&&['EUR','CNY'].includes(v.generic_model_currency)&&Number.isSafeInteger(v.max_model_operations)&&v.max_model_operations>=1&&v.max_model_operations<=32&&positive(v.max_model_water_m3)&&v.max_model_water_m3<=10000;
const genericPin=v=>[v.generic_model_approval_ref,v.generic_model_allowed_kinds,v.generic_model_max_cost,v.generic_model_currency];
const genericApproved=(a,now)=>{
 const w=a?.modeled_work,d=w?.devices;
 if(!genericPolicy(w)||Object.hasOwn(w,'purpose')||!d||!validEfficiencyShape(d,a,now)||w.generic_model_currency!==d.water_price_currency)return false;
 const allowed=['generic_model_approval_ref','generic_model_allowed_kinds','generic_model_max_cost','generic_model_currency','max_model_water_m3','max_model_operations','source','science','devices'];
 if(Object.keys(w).some(k=>!allowed.includes(k)))return false;
 const refs=[a.approval_ref,w.generic_model_approval_ref,d.approval_ref,d.installation_approval_ref,d.resource_approval_ref,d.work_approval_ref,d.efficiency_approval_ref,d.efficiency_source_ref,
  ...(w.source?[w.source.approval_ref,...(w.source.installation_ref?[w.source.installation_ref]:[])]:[]),...(w.science?[w.science.approval_ref]:[])];
 return refs.every(did)&&new Set(refs).size===refs.length&&(!w.source||w.source.device_id===d.soil_probe_id)&&(!w.science||w.science.source_approval_ref===w.source?.approval_ref);
};
const source='device_simulator_v1',qualitySkill='sensor_quality_inference_v1',resourceSkill='geox.simulated-resource.water_reservoir';
export function validManagerLocalSimulatedDeviceAdmissionV1(a,now=Date.now()){
 const w=a?.modeled_work,d=w?.devices,until=Date.parse(a?.expires_at),multi=multiCycleApproved(a,now),generic=genericApproved(a,now);
 return !!a&&a.mode==='TEST_ONLY'&&a.status==='ACTIVE'&&a.reference_only===false&&a.isolated_database===true&&a.external_sources_disabled===true&&a.production_hold===true&&a.physical_execution===false&&
  did(a.approval_ref)&&Number.isFinite(until)&&until>now&&until-now<=(generic?24*3600000:multi?3*3600000:3600000)&&
  (generic||w?.generic_model_approval_ref===undefined&&w?.purpose==='LIMITED_SIMULATED_IRRIGATION_TEST_ONLY'&&((w.max_model_operations===1&&!Object.hasOwn(w,'multi_cycle_approval_ref'))||multi)&&positive(w.max_model_water_m3))&&
  !!d&&docFields.every(k=>Object.hasOwn(d,k))&&(Object.keys(d).length===docFields.length||Object.keys(d).length===docFields.length+efficiencyFields.length&&validEfficiencyShape(d,a,now))&&
  d.purpose==='FIELD_SIMULATED_DEVICES_TEST_ONLY'&&d.status==='ACTIVE'&&
  [d.approval_ref,d.installation_approval_ref,d.resource_approval_ref,d.work_approval_ref,d.soil_probe_id,d.reservoir_id,d.price_ref].every(did)&&
  new Set([a.approval_ref,d.approval_ref,d.installation_approval_ref,d.resource_approval_ref,d.work_approval_ref]).size===5&&d.soil_probe_id!==d.reservoir_id&&
  positive(d.reservoir_capacity_m3)&&nonneg(d.initial_water_m3)&&d.initial_water_m3<=d.reservoir_capacity_m3&&positive(d.pump_flow_m3_h)&&d.pump_flow_m3_h<=10000&&
  typeof d.pump_ready==='boolean'&&validId(d.facility_ref)&&validId(d.valve_id)&&positive(d.max_area_m2)&&positive(d.max_depth_mm)&&positive(d.efficiency)&&d.efficiency<=1&&
  ['EUR','CNY'].includes(d.water_price_currency)&&nonneg(d.water_price_per_m3)&&Number.isSafeInteger(d.max_age_ms)&&d.max_age_ms>=30000&&d.max_age_ms<=3600000;
}
// Independent owner-only resource world, never candidate quantities or science.
export function validManagerLocalPreseasonDeviceAdmissionV1(a,now=Date.now()){
 const w=a?.modeled_work,d=w?.devices,until=Date.parse(a?.expires_at);
 if(!a||a.mode!=='TEST_ONLY'||a.status!=='ACTIVE'||a.reference_only!==false||a.isolated_database!==true||a.external_sources_disabled!==true||a.production_hold!==true||a.physical_execution!==false||
    !did(a.approval_ref)||!Number.isSafeInteger(until)||until<=now||until-now>3600000||w?.purpose!=='LIMITED_SIMULATED_PRESEASON_TEST_ONLY'||w.max_model_operations!==0||w.max_model_water_m3!==0||
    !did(w.preseason_work_approval_ref)||!validProductModeledWorkLimitsV1(w.work_limits)||w.work_limits.length!==2||
    !w.work_limits.some(x=>x.kind==='SOWING')||!w.work_limits.some(x=>x.kind==='BASE_FERTILIZATION')||!d||d.purpose!=='FIELD_SIMULATED_PRESEASON_DEVICES_TEST_ONLY'||d.status!=='ACTIVE')return false;
 const required=['purpose','status','approval_ref','installation_approval_ref','resource_approval_ref','soil_probe_id','seed_drill_id','fertilizer_applicator_id','seed','fertilizer'];
 if(Object.keys(d).length!==required.length||!required.every(k=>Object.hasOwn(d,k)))return false;
 const refs=[a.approval_ref,w.preseason_work_approval_ref,d.approval_ref,d.installation_approval_ref,d.resource_approval_ref,d.soil_probe_id,d.seed_drill_id,d.fertilizer_applicator_id];
 if(!refs.every(did)||new Set(refs).size!==refs.length)return false;
 const validStock=(v,seed)=>v&&Object.keys(v).length===6&&['initial_stock','ready','unit_price','currency','duration_ms','max_age_ms'].every(k=>Object.hasOwn(v,k))&&
  nonneg(v.initial_stock)&&(!seed||Number.isSafeInteger(v.initial_stock))&&typeof v.ready==='boolean'&&nonneg(v.unit_price)&&['EUR','CNY'].includes(v.currency)&&
  Number.isSafeInteger(v.duration_ms)&&v.duration_ms>=1000&&v.duration_ms<=600000&&Number.isSafeInteger(v.max_age_ms)&&v.max_age_ms>=30000&&v.max_age_ms<=3600000&&v.duration_ms<v.max_age_ms;
 return validStock(d.seed,true)&&validStock(d.fertilizer,false)&&w.work_limits.every(x=>x.currency===(x.kind==='SOWING'?d.seed.currency:d.fertilizer.currency));
}
// D27 one independently approved season admission. This is a union of the
// existing resource types, not a second inventory or a scientific grant.
export function validManagerLocalSeasonDeviceAdmissionV1(a,now=Date.now()){
 const w=a?.modeled_work,d=w?.devices,until=Date.parse(a?.expires_at),top=w?.n_top_work_approval_ref!==undefined;
 if(!a||a.mode!=='TEST_ONLY'||a.status!=='ACTIVE'||a.reference_only!==false||a.isolated_database!==true||a.external_sources_disabled!==true||a.production_hold!==true||a.physical_execution!==false||
  !did(a.approval_ref)||!Number.isSafeInteger(until)||until<=now||until-now>3*3600000||w?.purpose!=='LIMITED_SIMULATED_SEASON_TEST_ONLY'||w.max_model_operations!==1||!positive(w.max_model_water_m3)||w.multi_cycle_approval_ref!==undefined||
  !validProductModeledWorkLimitsV1(w.work_limits)||w.work_limits.length!==(top?3:2)||!w.work_limits.some(x=>x.kind==='SOWING')||!w.work_limits.some(x=>x.kind==='BASE_FERTILIZATION')||
  !d||d.purpose!=='FIELD_SIMULATED_SEASON_DEVICES_TEST_ONLY'||d.status!=='ACTIVE')return false;
 const review=Object.hasOwn(d,'review_sources')||Object.hasOwn(d,'n_top_replenishment');
 const n=d.n_top_application,topLimit=w.work_limits.find(x=>x.candidate_id==='TEST_ONLY_N_TOP_WORK');
 if(top?(!review||!did(w.n_top_work_approval_ref)||!n||Object.keys(n).length!==3||!Number.isSafeInteger(n.duration_ms)||n.duration_ms<1000||n.duration_ms>600000||n.duration_ms>=d.fertilizer?.max_age_ms||!did(n.approval_ref)||!positive(n.throughput_kg_h)||n.throughput_kg_h>1000000||!topLimit||topLimit.kind!=='TOP_DRESSING_SIMULATION'||topLimit.quantity_unit!=='KG_PRODUCT'||!did(topLimit.engineering_source_ref)):n!==undefined||!!topLimit)return false;
 const required=[...docFields,...efficiencyFields,'seed_drill_id','fertilizer_applicator_id','rootzone_probe_id','weather_station_id','seed','fertilizer',...(review?['review_sources','n_top_replenishment']:[]),...(top?['n_top_application']:[])];
 if(Object.keys(d).length!==required.length||!required.every(k=>Object.hasOwn(d,k))||!validEfficiencyShape(d,a,now))return false;
 const refs=[a.approval_ref,w.preseason_work_approval_ref,w.season_work_approval_ref,d.approval_ref,d.installation_approval_ref,d.resource_approval_ref,d.work_approval_ref,d.efficiency_approval_ref,d.efficiency_source_ref,
  d.soil_probe_id,d.rootzone_probe_id,d.weather_station_id,d.reservoir_id,d.seed_drill_id,d.fertilizer_applicator_id,d.price_ref,
  w.source?.preseason?.approval_ref,w.source?.rootzone?.approval_ref,w.source?.calendar?.approval_ref,w.science?.preseason?.approval_ref,w.science?.season?.approval_ref];
 if(review){
  const r=d.review_sources,t=d.n_top_replenishment,roles=Object.keys(reviewDeviceRoles),fields=['approval_ref','source_ref','delivery_kg','modeled_day_offset','delay_ms'];
  if(!r||Object.keys(r).length!==roles.length+1||!roles.every(k=>Object.hasOwn(r,k))||!t||Object.keys(t).length!==fields.length||!fields.every(k=>Object.hasOwn(t,k))||!positive(t.delivery_kg)||t.delivery_kg>100000000||!Number.isSafeInteger(t.modeled_day_offset)||t.modeled_day_offset<1||t.modeled_day_offset>365||!Number.isSafeInteger(t.delay_ms)||t.delay_ms<1000||t.delay_ms>120000)return false;
  refs.push(r.approval_ref,...roles.map(k=>r[k]),t.approval_ref,t.source_ref,w.source?.calendar?.n_top?.approval_ref,w.source?.calendar?.harvest?.approval_ref,w.nutrition?.approval_ref,w.harvest?.approval_ref);
 }
 if(top)refs.push(w.n_top_work_approval_ref,n.approval_ref,topLimit.engineering_source_ref);
 if(!refs.every(did)||new Set(refs).size!==refs.length||w.source?.preseason?.device_id!==d.soil_probe_id||w.source?.rootzone?.device_id!==d.rootzone_probe_id||w.source?.calendar?.weather_device_id!==d.weather_station_id||w.science?.preseason?.source_approval_ref!==w.source?.preseason?.approval_ref||w.science?.season?.source_approval_ref!==w.source?.rootzone?.approval_ref)return false;
 const validStock=(v,seed)=>v&&Object.keys(v).length===6&&['initial_stock','ready','unit_price','currency','duration_ms','max_age_ms'].every(k=>Object.hasOwn(v,k))&&
  nonneg(v.initial_stock)&&(!seed||Number.isSafeInteger(v.initial_stock))&&typeof v.ready==='boolean'&&nonneg(v.unit_price)&&['EUR','CNY'].includes(v.currency)&&
  Number.isSafeInteger(v.duration_ms)&&v.duration_ms>=1000&&v.duration_ms<=600000&&Number.isSafeInteger(v.max_age_ms)&&v.max_age_ms>=30000&&v.max_age_ms<=3600000&&v.duration_ms<v.max_age_ms;
 return validStock(d.seed,true)&&validStock(d.fertilizer,false)&&w.work_limits.every(x=>x.currency===(x.kind==='SOWING'?d.seed.currency:d.fertilizer.currency))&&
 positive(d.reservoir_capacity_m3)&&nonneg(d.initial_water_m3)&&d.initial_water_m3<=d.reservoir_capacity_m3&&positive(d.pump_flow_m3_h)&&d.pump_flow_m3_h<=10000&&
 typeof d.pump_ready==='boolean'&&validId(d.facility_ref)&&validId(d.valve_id)&&positive(d.max_area_m2)&&positive(d.max_depth_mm)&&positive(d.efficiency)&&d.efficiency<=1&&
 ['EUR','CNY'].includes(d.water_price_currency)&&nonneg(d.water_price_per_m3)&&Number.isSafeInteger(d.max_age_ms)&&d.max_age_ms>=30000&&d.max_age_ms<=3600000;
}
// Pure projection of already committed and validated modeled receipts. One
// N stock across base and top work; no expected/claimed work is consumed.
export function projectManagerLocalModelStockStateV1({item,expected=null,allowPending=false,delivered,stocks,workStocks,exact,application,seasonScope,program_fact_id}){
 const top=!!exact.n_top_work_approval_ref;
   if(item?.work_pending&&!allowPending)return null;
   const receipts=item?.work_receipts??[];
   if(!Array.isArray(receipts)||receipts.length>(top?3:2)||new Set(receipts.map(r=>r.receipt_id)).size!==receipts.length||
      new Set(receipts.map(r=>r.prepared?.candidate_id)).size!==receipts.length||top&&receipts.some((r,i)=>r.prepared?.kind!==['BASE_FERTILIZATION','SOWING','TOP_DRESSING_SIMULATION'][i]||i>0&&r.simulated_observed_at_ms<=receipts[i-1].simulated_observed_at_ms)||expected&&!receipts.some(r=>isDeepStrictEqual(r,expected)))return null;
   if(!nonneg(delivered))return null;
   const stockKey=x=>x.stock_candidate_id??x.candidate_id;
   const desired=new Map(stocks.map(x=>[x.candidate_id,x.spec.initial_stock+(x.role==='N_STOCK'?delivered:0)]));
   for(const r of receipts){
    if(!validateObservedSimulatedMeasureReceiptIntegrityV1(r))return null;
    const q=r.prepared,x=workStocks.find(y=>y.candidate_id===q.candidate_id),l=exact.work_limits.find(y=>y.candidate_id===q.candidate_id);
    if(!x||!l||!scopeMatches(q.scope,seasonScope)||q.scope.season_id!==seasonScope.season_id||q.scope.program_id!==seasonScope.program_id||q.program_fact_id!==program_fact_id||
      q.approval_ref!==exact.approval_ref||q.grant_ref!=='bounded-'+q.candidate_id||q.device_id!==x.device_id||q.resource_ref!==x.resource_ref||
      q.quantity_unit!==x.quantity_unit||q.kind!==x.kind||
      q.kind==='TOP_DRESSING_SIMULATION'&&(!top||q.engineering_qualification?.model_qualification!=='MODEL_N_TOP_WINDOW'||q.engineering_qualification?.real_method_qualification!==false||q.engineering_qualification?.model_work_approval_ref!==exact.n_top_work_approval_ref||q.engineering_qualification?.source_ref!==l.engineering_source_ref||!validId(q.engineering_qualification?.source_event_ref)||q.quantity>application.throughput_kg_h*application.duration_ms/3600000)||
      q.currency!==x.spec.currency||q.unit_price!==x.spec.unit_price||q.quantity>l.max_quantity||q.modeled_cost>l.max_cost||q.valid_until_ms>exact.valid_until_ms)return null;
    const left=desired.get(stockKey(x))-r.simulated_observed_quantity;
    if(!nonneg(left)||(x.unit==='seed'&&!Number.isSafeInteger(left)))return null;
    desired.set(stockKey(x),left);
   }
   return desired;
}
export async function readManagerLocalSimulatedRawV1(pool,scope,device,metric,unique=false,at=null){
   const rows=(await pool.query(`SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE record_json->>'type'='raw_telemetry_v1'
     AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=$2 AND record_json#>>'{payload,metric}'=$3 ${at!==null?'AND occurred_at=$4::timestamptz':''} ORDER BY occurred_at DESC,fact_id DESC LIMIT 2`,[scope.tenant_id,device,metric,...(at!==null?[new Date(at).toISOString()]:[])])).rows;
   return validateManagerLocalSimulatedRawRowsV1(rows,scope,device,metric,unique);
}
function validateManagerLocalSimulatedRawRowsV1(rows,scope,device,metric,unique){
   const r=rows[0],j=r?.record_json,v=j?.payload,t=integer(v?.ts_ms);
   if(!r)return {absent:true,max:0};
   if(!t||(unique&&rows.length!==1)||rows[1]?.record_json?.payload?.ts_ms===t||t>Date.now()||ts(r.occurred_at)!==t||ts(j.occurred_at)!==t||
     j.type!=='raw_telemetry_v1'||j.schema_version!==1||j.entity?.tenant_id!==scope.tenant_id||j.entity?.device_id!==device||r.source!==source||v.source!==source||
     v.metric!==metric||v.source_lane!=='SIMULATED_DEV_ONLY'||v.dev_source!=='DEVICE_SIMULATOR_V1'||v.is_simulated!==true||v.formal_eligible!==false||v.evidence_level!=='DEBUG'||
     v.telemetry_id!==sha([scope.tenant_id,device,metric,t].join('|'))||r.fact_id!=='raw_'+v.telemetry_id)return null;
   return {max:t,ref:r.fact_id,unit:v.unit,value:v.value};
}

// One fresh statement, exact same per-metric two-row ordering and original
// integrity check. No result cache; each invocation re-reads all selected raw
// observations, including ties, in one consistent SQL statement snapshot.
export async function readManagerLocalSimulatedRawBatchV1(pool,scope,device,metrics,unique=false,at=null){
 if(!Array.isArray(metrics)||!metrics.length||metrics.length>64||new Set(metrics).size!==metrics.length||metrics.some(m=>typeof m!=='string'||!m.length))return null;
 const rows=(await pool.query(`SELECT requested.metric, raw.fact_id,raw.source,raw.record_json,raw.occurred_at FROM unnest($3::text[]) WITH ORDINALITY AS requested(metric,ord)
   CROSS JOIN LATERAL (SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE record_json->>'type'='raw_telemetry_v1'
     AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=$2 AND record_json#>>'{payload,metric}'=requested.metric ${at!==null?'AND occurred_at=$4::timestamptz':''}
     ORDER BY occurred_at DESC,fact_id DESC LIMIT 2) raw ORDER BY requested.ord,raw.occurred_at DESC,raw.fact_id DESC`,[scope.tenant_id,device,metrics,...(at!==null?[new Date(at).toISOString()]:[])])).rows;
 const groups=new Map(metrics.map(m=>[m,[]]));for(const row of rows){const g=groups.get(row.metric);if(!g||g.length>=2)return null;g.push(row);}
 return metrics.map(m=>validateManagerLocalSimulatedRawRowsV1(groups.get(m),scope,device,m,unique));
}

// Independent logistics schedule, anchored to the original modeled sowing
// admission and actual retained day event. No science result/dose or FOP
// shortage flag enters the delivery decision.
export function projectManagerLocalModelDeliveryWindowV1(history,current,delivery,now){
 const a=history?.admissions,sown=a?.filter(x=>x.kind==='SOWING_RECEIPT')??[],last=a?.at(-1),first=a?.find(x=>x.modeled_day===current?.modeled_day);
 if(!Number.isSafeInteger(now)||!history||!current||history.calendar_sha256!==current.calendar_sha256||sown.length!==1||!last||last.modeled_day!==current.modeled_day||
    !first||first.wall_observed_at_ms!==current.actual_wall_observed_at_ms||sown[0].modeled_day!==current.modeled_sowing_day||last.wall_observed_at_ms>now||!Number.isSafeInteger(delivery?.modeled_day_offset)||!Number.isSafeInteger(delivery?.delay_ms))return null;
 const target=new Date(Date.parse(sown[0].modeled_day+'T00:00:00.000Z')+delivery.modeled_day_offset*86400000).toISOString().slice(0,10);
 if(current.modeled_day<target)return {due:false,target_modeled_day:target};
 const anchor=a.find(x=>x.modeled_day>=target);
 if(!anchor||!Number.isSafeInteger(anchor.wall_observed_at_ms)||anchor.wall_observed_at_ms>now)return null;
 return {due:now>=anchor.wall_observed_at_ms+delivery.delay_ms,target_modeled_day:target,anchor_wall_ms:anchor.wall_observed_at_ms};
}
// Pure scoped composition of explicitly approved efficiency and current native
// resource evidence. The callbacks are independently verified by the host;
// this read does not mint a new registry/fact or make a scientific decision.
export function createManagerLocalSingleFacilitySupportV1({consent,readAdmission,readBinding,readResources,resource_ref,current,clock=Date.now}){
 const c=structuredClone(consent),p=c.scope,{program_fact_id,...planScope}=p;
 let cached=null,version=0;
 const clear=()=>{version++;cached=null;};
 const active=()=>{const a=readAdmission(),d=a?.modeled_work?.devices,now=clock();return current()&&(c.season_work_approval_ref?validManagerLocalSeasonDeviceAdmissionV1(a,now)&&a.modeled_work.season_work_approval_ref===c.season_work_approval_ref&&a.modeled_work.preseason_work_approval_ref===c.preseason_work_approval_ref:validManagerLocalSimulatedDeviceAdmissionV1(a,now))&&
   d&&isDeepStrictEqual(genericPin(a.modeled_work),genericPin(c))&&a.modeled_work.max_model_operations===c.max_model_operations&&a.modeled_work.multi_cycle_approval_ref===c.multi_cycle_approval_ref&&validEfficiencyShape(d,a,now)&&d.efficiency>=0.01&&a.approval_ref===c.owner_ref&&now<c.valid_until_ms&&now<Date.parse(d.efficiency_valid_until)?{a,d}:null;};
 const requestKey=req=>{
  const a=active(),s=req?.scope,x=req?.program,t=Date.parse(req?.decision_cutoff),l=Date.parse(req?.logical_time);
  if(!a||!s||Object.keys(s).length!==6||!scopeMatches(s,p)||s.season_id!==p.season_id||!validId(s.zone_id)||s.zone_id!==(c.season_work_approval_ref?a.a.modeled_work.source?.rootzone?.zone_id:a.a.modeled_work.source?.zone_id)||
    x?.fact_id!==program_fact_id||x.source!=='manager/field-program/v1'||!scopeMatches(x.payload,p)||x.payload.season_id!==p.season_id||x.payload.program_id!==p.program_id||
    !isoTime(req.logical_time)||!isoTime(req.decision_cutoff)||l>t||t>clock()||t<Date.parse(a.d.efficiency_issued_at)||t>=Date.parse(a.d.efficiency_valid_until))return null;
  return {scope:structuredClone(s),program_fact_id,logical_time:req.logical_time};
 };
 async function readSingleFacilitySupport(req){
  const key=requestKey(req),a=active(),generation=++version;cached=null;
  if(!key||!a)return null;
  try{
   const d=a.d,b=await readBinding(d.reservoir_id);
   if(!b||b.device_id!==d.reservoir_id||b.template_code!=='flow_meter'||!validId(b.binding_fact_id)||!/^([a-f0-9]{64})$/.test(b.native_binding_sha256??''))return null;
   const r=await readResources({scope:planScope,program_fact_id,candidate_ids:['IRRIGATION_REVIEW']});
   const rows=r?.rows?.filter(x=>x.candidate_id==='IRRIGATION_REVIEW'&&x.resource_ref===resource_ref&&x.quantity_unit==='M3_GROSS');
   const now=clock(),row=rows?.[0],window=row?.windows?.find(w=>w.start_ms<=now&&w.end_ms>now);
   if(!r||!scopeMatches(r.scope,p)||r.scope.season_id!==p.season_id||r.scope.program_id!==p.program_id||r.program_fact_id!==program_fact_id||
      r.evidence_class!=='TEST_ONLY'||r.source_lane!=='SIMULATED_DEV_ONLY'||r.actual_quantity!==null||r.physical_execution!==false||r.action_authority!==false||
      !validId(r.source_ref)||!Number.isSafeInteger(r.observed_at_ms)||r.observed_at_ms>now||!Number.isSafeInteger(r.valid_until_ms)||r.valid_until_ms<=now||
      rows.length!==1||!positive(row.available_quantity)||!positive(row.simulated_flow_m3_h)||!window)return null;
   const expiry=Math.min(c.valid_until_ms,Date.parse(a.a.expires_at),Date.parse(d.efficiency_valid_until),r.valid_until_ms,window.end_ms);
   if(expiry<=Math.max(now,Date.parse(req.decision_cutoff)))return null;
   // Immutable real native binding/registration/credential/Skill fact refs
   // and the independently declared synthetic efficiency source are hashed;
   // current raw availability remains a separate verified resource constraint.
   const body={semantics:'INDEPENDENT_SINGLE_FACILITY_EFFICIENCY_TEST_ONLY',fact_id:b.binding_fact_id,scope:key.scope,program_fact_id,approval_ref:d.efficiency_approval_ref,
    facility_ref:d.facility_ref,device_binding_ref:b.binding_fact_id,device_binding_sha256:digest({native_binding_sha256:b.native_binding_sha256,efficiency_approval_ref:d.efficiency_approval_ref,efficiency_source_ref:d.efficiency_source_ref}),
    efficiency:d.efficiency,issued_at:d.efficiency_issued_at,valid_until:new Date(expiry).toISOString(),test_only:true,production_hold:true,physical_execution:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED'};
   const record={...body,content_sha256:digest(body)},after=await readBinding(d.reservoir_id);
   if(version!==generation||!isDeepStrictEqual(after,b)||!isDeepStrictEqual(active(),a)||!isDeepStrictEqual(requestKey(req),key)||clock()>=expiry)return null;
   cached={record:structuredClone(record),key,request:structuredClone(req)};return record;
  }catch{return null;}
 }
 function assertSingleFacilitySupportCurrent(record,req){
  try{return !!cached&&!!active()&&isDeepStrictEqual(record,cached.record)&&isDeepStrictEqual(requestKey(req),cached.key)&&clock()<Date.parse(cached.record.valid_until);}catch{return false;}
 }
 async function readCurrentSingleFacilitySupport(){
  const req=cached?.request;if(!req)return null;
  return readSingleFacilitySupport({...req,decision_cutoff:new Date(clock()).toISOString()});
 }
 return Object.freeze({readSingleFacilitySupport,assertSingleFacilitySupportCurrent,readCurrentSingleFacilitySupport,invalidate:clear});
}
// Absolute virtual state, reconstructed only from the original validated
// product journal. A second receipt must be distinct, later, under the
// exact independently approved two-cycle scope. No incremental deduction.
export function projectManagerLocalSimulatedReservoirStateV1({item,consent:c,devices:d,resource_ref,binding_ref,expected=null,nTopEffectCurrent=false,sowingEffectProof=null}){
 const max=c.max_model_operations??1,multi=max===2&&did(c.multi_cycle_approval_ref),generic=c.generic_model_approval_ref!==undefined,common=generic&&c.generic_capability_set_approval_ref!==undefined;
 if(common&&(!validGenericCapabilitySetPolicyV1(c)||!validProductGenericSowingWorkLimitsV1(c.work_limits,c.generic_spring_band_n_approval_ref!==undefined,c.generic_joint_side_band_p_approval_ref!==undefined)||!item||typeof item.water_claim_pending!=='boolean'||typeof item.work_pending!=='boolean'||typeof item.harvest_pending!=='boolean'||!Array.isArray(item.water_effect_pending_receipt_ids)||item.water_claim_pending||item.work_pending||item.harvest_pending||
  item.water_effect_pending_receipt_ids.some(x=>!validId(x))||new Set(item.water_effect_pending_receipt_ids).size!==item.water_effect_pending_receipt_ids.length||
  item.water_effect_pending_receipt_ids.length>0&&(!expected||item.water_effect_pending_receipt_ids.length!==1||item.water_effect_pending_receipt_ids[0]!==expected.receipt_id)))return null;
 if(generic&&(!genericPolicy(c)||c.generic_model_approval_ref===c.owner_ref||c.generic_model_approval_ref===c.approval_ref||c.multi_cycle_approval_ref!==undefined||c.season_work_approval_ref!==undefined||c.preseason_work_approval_ref!==undefined||c.scenario_calendar||!common&&c.work_limits?.length||c.generic_model_currency!==d.water_price_currency))return null;
 if(max!==1&&!multi&&!generic||!common&&item?.model_pending)return null;
 const receipts=item?.receipts??(item?.receipt?[item.receipt]:[]);
 if(!Array.isArray(receipts)||receipts.length>max||expected&&!receipts.some(r=>r.receipt_id===expected.receipt_id&&isDeepStrictEqual(r,expected)))return null;
 if(common&&(item.water_effect_pending_receipt_ids.some(id=>!receipts.some(r=>r.receipt_id===id))||receipts.length&&(!sowingEffectProof||receipts.some(r=>!validGenericSowingEffectRefV1(r.generic_sowing_effect_proof,r.cycle_proof)||!isDeepStrictEqual(r.generic_sowing_effect_proof,sowingEffectProof)))))return null;
 if(receipts.some(r=>r.approval_ref!==c.approval_ref||r.grant_ref!==d.work_approval_ref||r.resource_ref!==resource_ref||
   r.simulation?.declared_test_binding?.device_id!==d.reservoir_id||!nonneg(r.cost?.modeled_water_m3)))return null;
 if(multi||generic){
  if(item&&(!scopeMatches(item.scope,c.scope)||item.scope.season_id!==c.scope.season_id||item.scope.program_id!==c.scope.program_id||item.scope.program_fact_id!==c.scope.program_fact_id||
     item.approval_ref!==c.approval_ref||item.valid_until_ms!==c.valid_until_ms||item.test_only!==true||item.physical_execution!==false))return null;
  // An opt-in multi-cycle journal must expose *all* receipts, not just latest.
  if(item&&(multi||max>1)&&!Array.isArray(item.receipts))return null;
  if(generic&&item?.receipt&&!isDeepStrictEqual(item.receipt,receipts.at(-1)))return null;
  if(new Set(receipts.map(r=>r.receipt_id)).size!==receipts.length||new Set(receipts.map(r=>r.source_event_ref)).size!==receipts.length)return null;
  let previousEnd=c.created_at_ms,previousReceipt=null,cost=0;
  const firstHour=Math.floor(c.created_at_ms/3600000)*3600000+3600000;
  for(const r of receipts){
   const m=r.simulation,sel=r.model_selection,proof=r.cycle_proof,start=m?.virtual_execution_time?.start_ts,end=m?.virtual_execution_time?.end_ts,win=m?.approved_window;
   if(!validId(r.source_event_ref)||r.receipt_id!=='sim-'+sha(JSON.stringify([[...keys,'season_id','program_id'].map(k=>c.scope[k]),c.approval_ref,d.work_approval_ref,c.scope.program_fact_id,r.source_event_ref]))||
     !scopeMatches(r.scope,c.scope)||r.scope.season_id!==c.scope.season_id||r.scope.program_id!==c.scope.program_id||r.program_fact_id!==c.scope.program_fact_id||
     r.test_only!==true||r.production_hold!==true||r.physical_execution!==false||r.native_receipt!==false||r.formal_eligible!==false||r.actual_consumption!==false||
     r.cost.actual_cost!==null||!positive(r.cost.modeled_water_m3)||m.status!=='SIMULATED_MODEL_RESULT_TEST_ONLY'||m.physical_execution!==false||m.production!==false||m.actual_metered_volume_l!==null||
     m.declared_test_binding.ref!==binding_ref||m.declared_test_binding.valve_id!==d.valve_id||m.application_efficiency!==d.efficiency||
     !sel||sel.semantics!=='BOUNDED_SINGLE_FACILITY_MODELED_OPERATION_NOT_PRESCRIPTION'||sel.facility_ref!==d.facility_ref||sel.efficiency_approval_ref!==d.efficiency_approval_ref||sel.device_binding_ref!==binding_ref||
     sel.test_only!==true||sel.production_hold!==true||sel.physical_execution!==false||sel.action_authority!==false||
     !proof||proof.source_event_ref!==r.source_event_ref||!isoTime(proof.logical_time)||(!generic&&Date.parse(proof.logical_time)!==firstHour+(previousReceipt?3600000:0))||
     ![proof.source_ref,proof.state_record_ref,proof.forecast_record_ref].every(validId)||
     !/^(sha256:)?[a-f0-9]{64}$/.test(proof.state_record_hash)||!/^(sha256:)?[a-f0-9]{64}$/.test(proof.forecast_record_hash)||
     proof.previous_effect_receipt_id!==(previousReceipt?.receipt_id??null)||
     (previousReceipt&&['source_ref','state_record_ref','state_record_hash','forecast_record_ref','forecast_record_hash'].some(k=>proof[k]===previousReceipt.cycle_proof[k]))||
     !Number.isSafeInteger(start)||!Number.isSafeInteger(end)||!Number.isSafeInteger(win?.start_ts)||!Number.isSafeInteger(win?.end_ts)||
     start<Date.parse(proof.logical_time)||start<previousEnd||win.start_ts<previousEnd||start<win.start_ts||end<=start||end>win.end_ts||win.end_ts>c.valid_until_ms)return null;
   if(generic){
    const prior=receipts.slice(0,receipts.indexOf(r)),depth=m.approved_depth_mm,area=m.virtual_coverage?.area_m2,flow=m.declared_test_binding?.flow_lpm,seconds=depth*area/flow*60;
    if(r.generic_model_approval_ref!==c.generic_model_approval_ref||r.sowing_transition_proof!==undefined||r.cost.currency!==c.generic_model_currency||r.cost.unit_price_per_m3!==d.water_price_per_m3||r.cost.price_ref!==d.price_ref||
     !nonneg(r.cost.modeled_total)||r.cost.modeled_total!==Math.round(r.cost.modeled_water_m3*d.water_price_per_m3*100)/100||
     !validAutonomousClosedHourCycleProofV1(proof,r.source_event_ref,win.start_ts)||Date.parse(proof.logical_time)<c.created_at_ms||!nextGenericAutonomousClosedHourCycleV1(proof,prior)||
     !positive(depth)||!positive(area)||area>d.max_area_m2||!positive(flow)||!positive(seconds)||m.depth_basis!=='GROSS_APPLIED'||m.simulated_duration_sec!==seconds||
     m.declared_test_binding.flow_lpm!==d.pump_flow_m3_h*1000/60||m.virtual_coverage.ref!==resource_ref||m.gross_target_l!==depth*area||
     end-start!==Math.ceil(seconds*1000)||Math.abs(r.cost.modeled_water_m3*1000-m.simulated_calculated_volume_l)>1e-7||
     Math.abs(m.simulated_calculated_volume_l-depth*area)>1e-7||sel.selected_gross_depth_mm!==depth||!positive(sel.plan_daily_limit_mm)||
     genericModeledDailyDepthV1(proof,prior)+depth>sel.plan_daily_limit_mm+1e-7||depth>d.max_depth_mm)return null;
    cost+=r.cost.modeled_total;if(cost>c.generic_model_max_cost+1e-7)return null;
   }
   previousEnd=end;previousReceipt=r;
  }
 }
 if(c.season_work_approval_ref&&receipts.length){
  const work=item?.work_receipts,base=work?.[0],sow=work?.[1],r=receipts[0];
  const top=work?.[2],q=top?.prepared?.engineering_qualification,topLimit=c.work_limits?.find(x=>x.candidate_id==='TEST_ONLY_N_TOP_WORK');
  const completedTop=did(c.n_top_work_approval_ref)&&nTopEffectCurrent===true&&work?.length===3&&top?.prepared?.kind==='TOP_DRESSING_SIMULATION'&&
   top.prepared.candidate_id==='TEST_ONLY_N_TOP_WORK'&&topLimit?.kind==='TOP_DRESSING_SIMULATION'&&topLimit.quantity_unit==='KG_PRODUCT'&&top.prepared.quantity_unit===topLimit.quantity_unit&&
   top.prepared.grant_ref==='bounded-TEST_ONLY_N_TOP_WORK'&&top.prepared.currency===topLimit.currency&&top.prepared.quantity<=topLimit.max_quantity&&top.prepared.modeled_cost<=topLimit.max_cost&&q?.source_ref===topLimit.engineering_source_ref&&top.prepared.approval_ref===c.approval_ref&&scopeMatches(top.prepared.scope,c.scope)&&
   top.prepared.scope.season_id===c.scope.season_id&&top.prepared.scope.program_id===c.scope.program_id&&top.prepared.program_fact_id===c.scope.program_fact_id&&
   q?.model_qualification==='MODEL_N_TOP_WINDOW'&&q.real_method_qualification===false&&q.model_work_approval_ref===c.n_top_work_approval_ref&&
   top.simulated_observed_at_ms>sow?.simulated_observed_at_ms&&validateObservedSimulatedMeasureReceiptIntegrityV1(top);
  if(max!==1||!c.preseason_work_approval_ref||!Array.isArray(work)||work.length!==2&&!completedTop||base.prepared?.kind!=='BASE_FERTILIZATION'||sow.prepared?.kind!=='SOWING'||
   !validateObservedSimulatedMeasureReceiptIntegrityV1(base)||!validateObservedSimulatedMeasureReceiptIntegrityV1(sow)||r.sowing_transition_proof?.sowing_receipt_id!==sow.receipt_id||
   r.cycle_proof?.source_event_ref!==r.source_event_ref||r.cycle_proof?.previous_effect_receipt_id!==null||r.sowing_transition_proof?.sowing_effect_retained_at_ms<sow.simulated_observed_at_ms)return null;
 }
 const used=receipts.reduce((sum,r)=>sum+r.cost.modeled_water_m3,0),water=d.initial_water_m3-used;
 if(!nonneg(water)||water>d.reservoir_capacity_m3||((multi||generic)&&used>c.max_model_water_m3+1e-7))return null;
 return {tank_volume:water,pump_flow:d.pump_flow_m3_h,pump_ready:d.pump_ready?1:0};
}
// A current total alone cannot prove completion of a prior modeled effect.
// Read the original receipt commit and an actual complete reservoir sample
// between that commit and the separately retained soil-effect claim. No new
// fact/receipt is written or inferred from the model output.
export async function verifyManagerLocalGenericReservoirEffectV1({pool,consent:c,devices:d,resource_ref,binding:b,item,receipt:r,zone_id,sowingEffectProof=null}){
 try{
  const receipts=item?.receipts??(item?.receipt?[item.receipt]:[]),i=receipts.findIndex(x=>x.receipt_id===r.receipt_id&&isDeepStrictEqual(x,r));
  if(!genericPolicy(c)||!validId(zone_id)||!b||b.device_id!==d.reservoir_id||i<0||!projectManagerLocalSimulatedReservoirStateV1({item,consent:c,devices:d,resource_ref,binding_ref:b.binding_fact_id,expected:r,sowingEffectProof}))return false;
  const prefix=receipts.slice(0,i+1),target=projectManagerLocalSimulatedReservoirStateV1({item:{...item,receipts:prefix,receipt:r},consent:c,devices:d,resource_ref,binding_ref:b.binding_fact_id,expected:r,sowingEffectProof});
  if(!target)return false;
  const s=c.scope,scopeKeys=[...keys,'season_id','program_id','program_fact_id'];
  const rows=(await pool.query(`SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1'
   AND record_json->>'type'='fop_autonomous_product_model_test_only_v1' AND record_json#>>'{payload,kind}'='RECEIPT' AND record_json#>>'{payload,body,event,receipt,receipt_id}'=$1 LIMIT 2`,[r.receipt_id])).rows,m=rows[0],p=m?.record_json?.payload,body=p?.body,commit=ts(m?.occurred_at);
  const fact='fop_product_model_'+digest([scopeKeys.map(k=>s[k]),c.approval_ref,'RECEIPT',(c.max_model_operations??1)===1?0:r.receipt_id]);
  if(rows.length!==1||m.fact_id!==fact||!Number.isSafeInteger(commit)||commit>Date.now()||!body||p.body_sha256!==digest(body)||
    !scopeKeys.every(k=>p[k]===s[k]&&body.scope?.[k]===s[k])||p.approval_ref!==c.approval_ref||body.approval_ref!==c.approval_ref||
    body.test_only!==true||body.physical_execution!==false||body.action_authority!==false||body.event?.kind!=='RECEIPT'||!isDeepStrictEqual(body.event.receipt,r))return false;
  const effects=(await pool.query(`SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source='test-only/independent-source-effect/v1' AND record_json#>>'{payload,receipt_id}'=$1 LIMIT 3`,[r.receipt_id])).rows;
  const claim=effects.find(x=>x.record_json?.type==='simulated_environment_effect_claim_v1'),result=effects.find(x=>x.record_json?.type==='simulated_environment_effect_result_v1'),cp=claim?.record_json?.payload,rp=result?.record_json?.payload,claimedAt=ts(claim?.occurred_at);
  if(effects.length!==2||!cp||!rp||!scopeKeys.every(k=>cp.scope?.[k]===s[k]&&rp.scope?.[k]===s[k])||cp.scope.zone_id!==zone_id||rp.scope.zone_id!==zone_id||cp.receipt_fact_id!==fact||cp.receipt_sha256!==semanticHashV1(r)||
   cp.test_only!==true||cp.production_hold!==true||cp.physical_execution!==false||cp.synthetic_effect_semantics!=='SIMULATED_EFFECTIVE_WATER_STORAGE_NOT_REAL_FIELD_RESPONSE'||
   !Number.isSafeInteger(claimedAt)||claimedAt<commit||claimedAt>ts(result.occurred_at)||ts(result.occurred_at)>Date.now())return false;
  const {observation_receipt,...resultClaim}=rp,ack=Date.parse(observation_receipt?.actual_commit_ack_at);
  if(!Number.isSafeInteger(ack)||ack<claimedAt||ack>ts(result.occurred_at)||!isDeepStrictEqual(resultClaim,cp)||claim.fact_id!=='test-effect-'+semanticHashV1({scope:cp.scope,receipt:r.receipt_id}).slice(7,39)||result.fact_id!==claim.fact_id+'-result')return false;
  const rawRows=(await pool.query(`SELECT occurred_at FROM public.facts WHERE source=$1 AND record_json->>'type'='raw_telemetry_v1'
   AND record_json#>>'{entity,tenant_id}'=$2 AND record_json#>>'{entity,device_id}'=$3 AND record_json#>>'{payload,metric}'='tank_volume'
   AND occurred_at >= $4::timestamptz AND occurred_at <= $5::timestamptz ORDER BY occurred_at LIMIT 65`,[source,s.tenant_id,d.reservoir_id,new Date(commit).toISOString(),new Date(claimedAt).toISOString()])).rows;
  if(rawRows.length>64)return false;
  for(const row of rawRows){
   const at=ts(row.occurred_at);
   if(!Number.isSafeInteger(at)||at<commit||at>claimedAt||at<=b.field_bound_ts_ms||at<b.admitted_since_ms)continue;
   let valid=true;
   for(const [metric,unit] of Object.entries({tank_volume:'m3',pump_flow:'m3/h',pump_ready:'bool'})){
    const raw=await readManagerLocalSimulatedRawV1(pool,s,d.reservoir_id,metric,true,at);
    if(!raw||raw.absent||raw.max!==at||raw.unit!==unit||!number(raw.value)||Math.abs(raw.value-target[metric])>1e-9){valid=false;break;}
   }
   if(valid)return true;
  }
  return false;
 }catch{return false;}
}
async function verifyDeviceDb(pool){
 const q=(await pool.query(`SELECT current_database() AS db,current_user::text AS role,session_user::text AS session_role,
 host(inet_server_addr()) AS ip,inet_server_port() AS port,
 NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls) AS safe
 FROM pg_roles WHERE rolname=current_user`)).rows;
 return q.length===1&&q[0].db==='geox_pv02_i1_test'&&q[0].ip==='127.0.0.1'&&q[0].port===55480&&q[0].role===q[0].session_role&&q[0].safe===true?q[0].role:null;
}
// Current scoped SQL snapshot only; callers must verify every native row
// against independent installation/binding identity and current owner grant.
// No credential secrets, write operations, authorities or durable cache.
async function readCurrentNativeBindingRowsV1(client,scope,ids,skills){
 if(!scopeMatches(scope,scope)||!Array.isArray(ids)||!ids.length||ids.length>32||!ids.every(validId)||new Set(ids).size!==ids.length||!Array.isArray(skills)||skills.length!==ids.length||!skills.every(validId)||typeof client?.query!=='function')return null;
  const rows=(await client.query(`SELECT d.device_id,
   (SELECT COALESCE(jsonb_agg(to_jsonb(z)),'[]'::jsonb) FROM
    (SELECT field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=d.device_id LIMIT 2) z) AS bounds,
   (SELECT COALESCE(jsonb_agg(to_jsonb(z) ORDER BY z.occurred_at DESC),'[]'::jsonb) FROM
    (SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE record_json->>'type'='device_bound_to_field_v1'
     AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=d.device_id ORDER BY occurred_at DESC LIMIT 2) z) AS history,
   r.registrations,
   (SELECT COALESCE(jsonb_agg(to_jsonb(z) ORDER BY z.occurred_at DESC),'[]'::jsonb) FROM
    (SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE record_json->>'type' IN ('device_credential_issued_v1','device_credential_revoked_v1')
     AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=d.device_id AND record_json#>>'{payload,credential_id}'=r.registrations->0->>'credential_id'
     ORDER BY occurred_at DESC LIMIT 2) z) AS credentials,
   (SELECT COALESCE(jsonb_agg(to_jsonb(z)),'[]'::jsonb) FROM
    (SELECT fact_id,source,record_json FROM public.facts WHERE record_json#>>'{payload,tenant_id}'=$1 AND record_json#>>'{payload,project_id}'=$2 AND record_json#>>'{payload,group_id}'=$3
     AND record_json#>>'{payload,skill_id}'=d.skill_id AND record_json->>'type'='skill_definition_v1' ORDER BY occurred_at DESC LIMIT 2) z) AS definitions,
   (SELECT COALESCE(jsonb_agg(to_jsonb(z)),'[]'::jsonb) FROM
    (SELECT fact_id,source,record_json FROM public.facts WHERE record_json#>>'{payload,tenant_id}'=$1 AND record_json#>>'{payload,project_id}'=$2 AND record_json#>>'{payload,group_id}'=$3
     AND record_json#>>'{payload,skill_id}'=d.skill_id AND record_json#>>'{payload,bind_target}'=d.device_id AND record_json->>'type'='skill_binding_v1' ORDER BY occurred_at DESC LIMIT 2) z) AS bindings
   FROM unnest($4::text[],$5::text[]) AS d(device_id,skill_id)
   CROSS JOIN LATERAL(SELECT COALESCE(jsonb_agg(to_jsonb(z) ORDER BY z.occurred_at DESC),'[]'::jsonb) AS registrations FROM
    (SELECT f.fact_id,f.occurred_at,f.record_json,c.credential_id,c.issued_ts_ms FROM public.facts f
     JOIN public.device_index_v1 i ON i.tenant_id=$1 AND i.device_id=d.device_id
     JOIN public.device_credential_index_v1 c ON c.tenant_id=i.tenant_id AND c.device_id=i.device_id AND c.credential_id=i.last_credential_id
     WHERE f.source='control' AND f.record_json->>'type'='device_registered_v1' AND f.record_json#>>'{entity,tenant_id}'=$1 AND f.record_json#>>'{entity,device_id}'=d.device_id
     AND i.device_mode='simulator' AND i.last_credential_status='ACTIVE' AND c.status='ACTIVE' AND c.revoked_ts_ms IS NULL ORDER BY f.occurred_at DESC LIMIT 2) z) r`,[scope.tenant_id,scope.project_id,scope.group_id,ids,skills])).rows;
  if(rows.length!==ids.length||new Set(rows.map(r=>r.device_id)).size!==ids.length||rows.some(r=>!ids.includes(r.device_id)))return null;
  return rows;
}
export async function readCurrentNativeHarvestReviewBindingRowsV1(client,scope,ids,skills){
  const rows=await readCurrentNativeBindingRowsV1(client,scope,ids,skills);if(!rows)return null;
  const capabilities=await readCurrentSimulatedReviewCapabilitiesV1(client,scope,ids);
  if(!capabilities||capabilities.length!==ids.length)return null;
 return {rows,capabilities};
}
// Shared native proof reader, used by the original isolated installer.
// Explicit trusted installation pins, no registration/binding or permission
// changes; the original resolver validates every current fact at each read.
export function createNativeSimulatedDeviceBindingReaderV1({pool,scope,actor_id,d,installerActor,specs,installedResources,deviceIds,qualityDef,preseason=false,season=false,harvestReview=false,sowingOnly=false,shared=false,active,readConnectionGrant,readCurrentBindingGrant}){
 // One original shared grant is pinned only for the lifetime of this
 // READ operation. The original installer callback already proves all
 // independent current owner/partition sources. External legacy callers
 // must provide both their independent active and exact grant checks.
 const currentSharedGrant=()=>{try{
  const g=typeof readCurrentBindingGrant==='function'?readCurrentBindingGrant():active()?readConnectionGrant():null;
  return g&&scopeMatches(g,scope)&&g.actor_id===actor_id&&g.approval_ref===d.approval_ref&&g.status==='ACTIVE'&&g.mode==='TEST_ONLY'&&Date.parse(g.valid_until)>Date.now()&&Array.isArray(g.device_ids)&&g.device_ids.length===deviceIds.length&&new Set(g.device_ids).size===deviceIds.length&&deviceIds.every(id=>g.device_ids.includes(id))&&g.device_roles&&Object.keys(g.device_roles).length===deviceIds.length&&specs.every(spec=>{const role=g.device_roles[spec.device_id];return role?.role===spec.assigned_role&&role.template_code===spec.device_template&&role.installation_actor_id===installerActor&&role.installation_approval_ref===d.installation_approval_ref;})?structuredClone(g):null;
 }catch{return null;}};
 const currentSharedGrantMatches=before=>{const now=currentSharedGrant();return !!now&&isDeepStrictEqual(now,before)&&Date.parse(now.valid_until)>Date.now();};
 const resolveBinding=async(client,device,retained,pinnedGrant)=>{
  const grant=pinnedGrant??readConnectionGrant();if(!grant?.device_ids.includes(device))return null;
  const bound=retained?retained.bounds:(await client.query('SELECT field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2 LIMIT 2',[scope.tenant_id,device])).rows;
  const b=bound[0],bt=integer(b?.bound_ts_ms);if(bound.length!==1||b.field_id!==scope.field_id||!bt||bt>=Date.now())return null;
  const bindingId='bind_'+sha(['device_bound_to_field_v1',scope.tenant_id,device,scope.field_id].join('|'));
  const history=retained?retained.history:(await client.query(`SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE record_json->>'type'='device_bound_to_field_v1'
    AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=$2 ORDER BY occurred_at DESC LIMIT 2`,[scope.tenant_id,device])).rows;
  const h=history[0],p=h?.record_json?.payload,e=h?.record_json?.entity;
  if(history.length!==1||h.fact_id!==bindingId||h.source!=='control'||ts(h.occurred_at)!==bt||e?.field_id!==scope.field_id||p?.bound_ts_ms!==bt||
    p.actor_id!==actor_id||p.approval_ref!==d.approval_ref||p.source_lane!=='SIMULATED_DEV_ONLY'||p.test_only!==true||p.action_authority!==false)return null;
  const rr=retained?retained.registrations:(await client.query(`SELECT f.fact_id,f.occurred_at,f.record_json,c.credential_id,c.issued_ts_ms FROM public.facts f
     JOIN public.device_index_v1 i ON i.tenant_id=$1 AND i.device_id=$2
     JOIN public.device_credential_index_v1 c ON c.tenant_id=i.tenant_id AND c.device_id=i.device_id AND c.credential_id=i.last_credential_id
     WHERE f.source='control' AND f.record_json->>'type'='device_registered_v1' AND f.record_json#>>'{entity,tenant_id}'=$1 AND f.record_json#>>'{entity,device_id}'=$2
     AND i.device_mode='simulator' AND i.last_credential_status='ACTIVE' AND c.status='ACTIVE' AND c.revoked_ts_ms IS NULL ORDER BY f.occurred_at DESC LIMIT 2`,[scope.tenant_id,device])).rows;
  const reg=rr[0],issued=integer(reg?.issued_ts_ms),template=specs.find(x=>x.device_id===device)?.device_template;
  const rp=reg?.record_json?.payload;
  if(rr.length!==1||!validId(reg.fact_id)||!validId(reg.credential_id)||!issued||rp?.device_mode!=='simulator'||rp.device_template!==template||rp.actor_id!==installerActor||rp.token_id!==d.installation_approval_ref)return null;
  const cr=retained?retained.credentials:(await client.query(`SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE record_json->>'type' IN ('device_credential_issued_v1','device_credential_revoked_v1')
    AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=$2 AND record_json#>>'{payload,credential_id}'=$3 ORDER BY occurred_at DESC LIMIT 2`,[scope.tenant_id,device,reg.credential_id])).rows;
  const cred=cr[0],cp=cred?.record_json?.payload;
  if(cr.length!==1||cred.source!=='control'||cred.record_json.type!=='device_credential_issued_v1'||cp?.status!=='ACTIVE'||cp.issued_ts_ms!==issued||ts(cred.occurred_at)!==issued||
    cp.actor_id!==installerActor||cp.token_id!==d.installation_approval_ref)return null;
  const stock=(shared&&['SEED_STOCK','N_STOCK','P_STOCK'].includes(specs.find(x=>x.device_id===device)?.role)||(preseason||season||sowingOnly)&&[d.seed_drill_id,d.fertilizer_applicator_id,d.spring_band_n?.device_id,d.side_band_p?.device_id].includes(device))?await readCurrentSimulatedStockCapabilityV1(client,scope,device):null;
  const review=template==='simulated_review_source'?(retained?retained.capability:await readCurrentSimulatedReviewCapabilityV1(client,scope,device)):null;
  const caps=stock?[stock]:review?[review]:await resolveCurrentDeviceObservationCapabilitiesV1(client,scope,[device],[{device_id:device,bound_ts_ms:Math.max(bt,issued),device_mode:'simulator'}],'SIMULATED_TEST_ONLY',true);
  const cap=caps[0];
  if(caps.length!==1||cap.template_code!==template||cap.registration_fact_id!==reg.fact_id||
    (review&&review.role!==specs.find(x=>x.device_id===device)?.role)||(!stock&&!review&&!cap.skill_refs.some(x=>x.skill_id===qualitySkill&&x.definition_fact_id===qualityDef.fact_id)))return null;
  // Native resource Skill and its current binding independently retained.
  let resourceProof=null;
  const installedResource=installedResources.get(device);
  if(installedResource){
   const latest=retained?retained.definitions:(await client.query(`SELECT fact_id,source,record_json FROM public.facts WHERE record_json#>>'{payload,tenant_id}'=$1
     AND record_json#>>'{payload,project_id}'=$2 AND record_json#>>'{payload,group_id}'=$3 AND record_json#>>'{payload,skill_id}'=$4
     AND record_json->>'type'='skill_definition_v1' ORDER BY occurred_at DESC LIMIT 2`,[scope.tenant_id,scope.project_id,scope.group_id,installedResource.skill])).rows;
   const bind=retained?retained.bindings:(await client.query(`SELECT fact_id,source,record_json FROM public.facts WHERE record_json#>>'{payload,tenant_id}'=$1
     AND record_json#>>'{payload,project_id}'=$2 AND record_json#>>'{payload,group_id}'=$3 AND record_json#>>'{payload,skill_id}'=$4
     AND record_json#>>'{payload,bind_target}'=$5 AND record_json->>'type'='skill_binding_v1' ORDER BY occurred_at DESC LIMIT 2`,[scope.tenant_id,scope.project_id,scope.group_id,installedResource.skill,device])).rows;
   if(latest.length!==1||latest[0].fact_id!==installedResource.def.fact_id||latest[0].source!=='api/skill_registry/v1'||bind.length!==1||bind[0].fact_id!==installedResource.binding.fact_id||
     bind[0].source!=='api/skill_registry/v1'||bind[0].record_json.payload.status!=='ACTIVE')return null;
   resourceProof={definition_fact_id:latest[0].fact_id,binding_fact_id:bind[0].fact_id};
  }
  if(!pinnedGrant&&!active())return null;
  const native_binding_sha256=digest({binding_fact_id:h.fact_id,binding_record:h.record_json,registration_fact_id:reg.fact_id,credential_fact_id:cred.fact_id,issued_ts_ms:issued,skill_refs:cap.skill_refs,resource_skill:resourceProof});
  return {device_id:device,field_bound_ts_ms:bt,registration_fact_id:reg.fact_id,template_code:template,skill_refs:cap.skill_refs,binding_fact_id:bindingId,admitted_since_ms:cap.admitted_since_ms,...(shared?{role:specs.find(x=>x.device_id===device)?.assigned_role}:review?{role:review.role}:sowingOnly&&stock?{role:stock.role}:{}),...(shared||resourceProof?{native_binding_sha256}: {})};
 };
 const readDeviceBinding=async(device=d.soil_probe_id,tx)=>{
  if(shared){
   if(!deviceIds.includes(device))return null;
   // Shared stock reads already have an exact bounded native batch resolver.
   // Route one stock ID through that same two-snapshot validation, instead
   // of repeating six independent SQL round trips per stock snapshot. Do
   // not use a review capability or fall back on any failed native fact.
   const spec=specs.find(x=>x.device_id===device);
   if(spec&&['SEED_STOCK','N_STOCK','P_STOCK'].includes(spec.role)&&spec.role===spec.assigned_role&&validId(installedResources.get(device)?.skill)){
    const one=await readDeviceBindings([device],tx);return one?.length===1?one[0]:null;
   }
   const grant=currentSharedGrant();if(!grant||!grant.device_ids.includes(device))return null;
   let client;
   try{
    if(tx!==undefined){if(typeof tx?.query!=='function')return null;const proof=await resolveBinding(tx,device,undefined,grant);return proof&&currentSharedGrantMatches(grant)?proof:null;}
    client=await pool.connect();await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const first=await resolveBinding(client,device,undefined,grant);await client.query('COMMIT');
    if(!first)return null;
    const current=await resolveBinding(client,device,undefined,grant);
    return current&&isDeepStrictEqual(current,first)&&currentSharedGrantMatches(grant)?first:null;
   }catch{await client?.query('ROLLBACK').catch(()=>{});return null;}finally{client?.release();}
  }
  if(!active())return null;let client;
  // The existing native writer owns the supplied transaction. Read the
  // exact current binding/Skill/credential there; never start a nested tx.
  if(tx!==undefined){try{return (shared||harvestReview||sowingOnly)&&typeof tx?.query==='function'&&active()?await resolveBinding(tx,device):null;}catch{return null;}}
  try{
   client=await pool.connect();await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
   const first=await resolveBinding(client,device);await client.query('COMMIT');
   if(!first||!active())return null;
   const current=await resolveBinding(client,device);
   return current&&isDeepStrictEqual(current,first)&&active()?first:null;
  }catch{await client?.query('ROLLBACK').catch(()=>{});return null;}finally{client?.release();}
 };
 // Same original native binding validator; no fabricated rows or
 // cross-tick cache. Per-device bounded SQL queries are collected in one
 // actual statement, plus the original DEVICE role batch (two statements).
 const resolveBindingBatch=async(client,ids,pinnedGrant)=>{
  if(!(harvestReview||shared)||!pinnedGrant&&!active()||!Array.isArray(ids)||!ids.length||ids.length>deviceIds.length||new Set(ids).size!==ids.length||!ids.every(id=>deviceIds.includes(id)))return null;
  const skills=ids.map(id=>installedResources.get(id)?.skill);
  if(!skills.every(validId))return null;
  // The same exact common grant brackets an all-stock shared read. The
  // native row envelopes share a bounded statement, but each stock role
  // still passes the original independent stock capability/Skill resolver.
  // No stock is represented by the review-only capability batch.
  const stockOnly=shared&&ids.every(id=>{const spec=specs.find(x=>x.device_id===id);return !!spec&&['SEED_STOCK','N_STOCK','P_STOCK'].includes(spec.role)&&spec.role===spec.assigned_role;});
  const snapshot=stockOnly?await readCurrentNativeBindingRowsV1(client,scope,ids,skills).then(rows=>rows?{rows,capabilities:[]}:null):await readCurrentNativeHarvestReviewBindingRowsV1(client,scope,ids,skills);
  if(!snapshot||!pinnedGrant&&!active())return null;
  const {rows,capabilities}=snapshot;
  const result=[];
  for(const device of ids){
   const retained=rows.find(r=>r.device_id===device),capability=capabilities.find(r=>r.device_id===device);
   if(!retained||!stockOnly&&!capability||!['bounds','history','registrations','credentials','definitions','bindings'].every(k=>Array.isArray(retained[k])))return null;
   const proof=await resolveBinding(client,device,{...retained,capability},pinnedGrant);
   if(!proof)return null;result.push(proof);
  }
  return pinnedGrant||active()?result:null;
 };
 const readDeviceBindings=async(ids,tx)=>{
  if(shared){
   if(!Array.isArray(ids)||!ids.length||ids.length>deviceIds.length||new Set(ids).size!==ids.length||!ids.every(id=>deviceIds.includes(id)))return null;
   const grant=currentSharedGrant();if(!grant||!ids.every(id=>grant.device_ids.includes(id)))return null;
   let client;
   try{
    if(tx!==undefined){if(typeof tx?.query!=='function')return null;const proof=await resolveBindingBatch(tx,ids,grant);return proof&&currentSharedGrantMatches(grant)?proof:null;}
    client=await pool.connect();await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const first=await resolveBindingBatch(client,ids,grant);await client.query('COMMIT');
    if(!first)return null;
    const current=await resolveBindingBatch(client,ids,grant);
    return current&&isDeepStrictEqual(current,first)&&currentSharedGrantMatches(grant)?first:null;
   }catch{await client?.query('ROLLBACK').catch(()=>{});return null;}finally{client?.release();}
  }
  if(!(harvestReview||shared)||!active())return null;let client;
  try{
   if(tx!==undefined)return typeof tx?.query==='function'?await resolveBindingBatch(tx,ids):null;
   client=await pool.connect();await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
   const first=await resolveBindingBatch(client,ids);await client.query('COMMIT');
   if(!first||!active())return null;
   const current=await resolveBindingBatch(client,ids);
   return current&&isDeepStrictEqual(current,first)&&active()?first:null;
  }catch{await client?.query('ROLLBACK').catch(()=>{});return null;}finally{client?.release();}
 };
 return Object.freeze({readDeviceBinding,readDeviceBindings});
}
export function prepareManagerLocalPreseasonDevicesV1(config){return prepareManagerLocalSimulatedDevicesV1({...config,preseason:true});}
export function prepareManagerLocalSeasonDevicesV1(config){return prepareManagerLocalSimulatedDevicesV1({...config,season:true});}
export function prepareManagerLocalHarvestReviewDevicesV1(config){return prepareManagerLocalSimulatedDevicesV1({...config,preseason:false,season:false,harvestReview:true});}
export function prepareManagerLocalSowingDevicesV1(config){return prepareManagerLocalSimulatedDevicesV1({...config,preseason:false,season:false,harvestReview:false,sowingOnly:true});}
// Same synchronous call only: the trusted existing provider supplies the
// two independently bracketed source/grant reads and exact owner admission.
// The typed installation resolver and original initial identity still apply.
// This never accepts a bare cached grant or omits the final original reread.
export function currentManagerLocalCommonInstallationStateV1({initial,initialPlan,profile,readCurrentAdmissionSnapshot,clock=Date.now}){
 try{
  if(typeof readCurrentAdmissionSnapshot!=='function')return false;
  const pair=readCurrentAdmissionSnapshot();
  if(!exactFields(pair,['admission','snapshot'])||!isDeepStrictEqual(pair.admission,initial)||!validManagerLocalGenericSowingDeviceAdmissionV1(pair.admission,clock()))return false;
  const plan=resolveManagerLocalCommonInstallationV1({admission:pair.admission,profile,readCurrentSnapshot:()=>pair.snapshot,clock});
  return !!plan&&isDeepStrictEqual(plan,initialPlan);
 }catch{return false;}
}
export function prepareManagerLocalCommonDevicesV1({pool,writerPool,installationPool,profile,readAdmission,readCommonGrant,readPartGrants,readCurrentSnapshot,readCurrentAdmissionSnapshot}){
 return prepareManagerLocalSimulatedDevicesV1({pool,writerPool,installationPool,profile,readAdmission,sharedInstallation:{readCommonGrant,readPartGrants,readCurrentSnapshot,readCurrentAdmissionSnapshot}});
}
export async function prepareManagerLocalSimulatedDevicesV1({pool,writerPool,installationPool,profile,readAdmission,preseason=false,season=false,harvestReview=false,sowingOnly=false,sharedInstallation=null}){
 must(process.env.NODE_ENV!=='production'&&[pool,writerPool,installationPool].every(p=>typeof p?.query==='function'&&typeof p?.connect==='function')&&
  pool!==writerPool&&pool!==installationPool&&writerPool!==installationPool&&typeof readAdmission==='function','ISOLATED_SIMULATED_DEVICES_REQUIRED');
 const initial=structuredClone(readAdmission()),shared=sharedInstallation!==null,scope={...profile.scope,field_id:profile.field_id},actor_id='fdw_'+profile.subject;
 const sharedRead=a=>shared?resolveManagerLocalCommonInstallationV1({admission:a,profile,...sharedInstallation}):null,sharedPlan=sharedRead(initial);
 must(!shared||!preseason&&!season&&!harvestReview&&!sowingOnly&&!!sharedPlan,'ISOLATED_COMMON_SIMULATED_DEVICE_INSTALLATION_NOT_ADMITTED');
 const d=shared?{...initial.sowing_devices,approval_ref:sharedPlan.grant.approval_ref,installation_approval_ref:sharedPlan.installation_approval_ref,resource_approval_ref:sharedPlan.resource_approval_ref}:harvestReview?initial?.harvest_review_devices:sowingOnly?initial?.sowing_devices:initial?.modeled_work?.devices;
 const validAdmission=shared?a=>validManagerLocalGenericSowingDeviceAdmissionV1(a)&&isDeepStrictEqual(sharedRead(a),sharedPlan):harvestReview?validManagerLocalHarvestReviewDeviceAdmissionV1:sowingOnly?a=>a.common_device_installation===undefined&&validManagerLocalGenericSowingDeviceAdmissionV1(a):season?validManagerLocalSeasonDeviceAdmissionV1:preseason?validManagerLocalPreseasonDeviceAdmissionV1:validManagerLocalSimulatedDeviceAdmissionV1;
 must(validAdmission(initial)&&scopeMatches(scope,scope)&&validId(actor_id),'ISOLATED_SIMULATED_DEVICE_INSTALLATION_NOT_ADMITTED');
 const until=shared?Date.parse(sharedPlan.grant.valid_until):harvestReview&&initial.harvest_route_source_admission?Math.min(Date.parse(initial.expires_at),initial.harvest_route_source_admission.valid_until_ms):sowingOnly?Math.min(Date.parse(initial.expires_at),d.valid_until_ms):Date.parse(initial.expires_at),installerActor='TEST_ONLY-device-installer-'+sha(d.installation_approval_ref).slice(0,16);
 let closed=false,activeConsent=null;
 const active=()=>{try{
  if(closed)return false;
  if(shared&&typeof sharedInstallation.readCurrentAdmissionSnapshot==='function')return currentManagerLocalCommonInstallationStateV1({initial,initialPlan:sharedPlan,profile,readCurrentAdmissionSnapshot:sharedInstallation.readCurrentAdmissionSnapshot})&&!closed;
  const a=readAdmission();return !closed&&validAdmission(a)&&isDeepStrictEqual(a,initial);
 }catch{return false;}};
 const startupAt=Date.now(),startupStage=(stage,completed,total)=>{if(shared)console.log('TEST_ONLY_COMMON_NATIVE_INSTALLATION_PROGRESS',JSON.stringify({stage,completed,total,at_ms:Date.now(),elapsed_ms:Date.now()-startupAt}));};
 startupStage('SQL_ROLE_BOUNDARY',0,3);
 const roles=await Promise.all([verifyDeviceDb(pool),verifyDeviceDb(writerPool),verifyDeviceDb(installationPool)]);
 must(isDeepStrictEqual(roles,['geox_i1_isolated_manager_v1','geox_runtime_v1','geox_i1_isolated_installation_v1'])&&active(),'ISOLATED_DEVICE_SQL_ROLE_BOUNDARY_REQUIRED');
 must(!process.env.GEOX_TOKENS_JSON&&!process.env.GEOX_TOKENS_FILE&&!process.env.GEOX_TOKEN_SSOT_PATH&&(!process.env.GEOX_RUNTIME_ENV||['test','development'].includes(process.env.GEOX_RUNTIME_ENV)),'ISOLATED_DEVICE_INSTALLER_TOKEN_SOURCE_CONFLICT');
 startupStage('SQL_ROLE_BOUNDARY',3,3);
 const definitions=async skill=>(await installationPool.query(`SELECT fact_id,source,record_json FROM public.facts
 WHERE record_json->>'type'='skill_definition_v1' AND record_json#>>'{payload,tenant_id}'=$1 AND record_json#>>'{payload,project_id}'=$2
 AND record_json#>>'{payload,group_id}'=$3 AND record_json#>>'{payload,skill_id}'=$4 ORDER BY occurred_at DESC LIMIT 2`,[scope.tenant_id,scope.project_id,scope.group_id,skill])).rows;
 const triple=Object.fromEntries(keys.slice(0,3).map(k=>[k,scope[k]]));
 const specs=shared?sharedPlan.specs:harvestReview?Object.entries(harvestReviewDeviceRoles).map(([key,role])=>({device_id:d.devices[key],display_name:'TEST_ONLY 独立模拟 '+role,device_template:'simulated_review_source',role,review:true,skill:'geox.simulated-review.'+role.toLowerCase()})):sowingOnly?[{device_id:d.seed_drill_id,display_name:'TEST_ONLY 独立模拟播种机',device_template:'simulated_seed_drill',role:'SEED_STOCK',skill:'geox.simulated-resource.seed_stock'},...(d.spring_band_n?[{device_id:d.spring_band_n.device_id,display_name:'TEST_ONLY 独立模拟春季条带施肥机',device_template:'simulated_fertilizer_applicator',role:'N_STOCK',skill:'geox.simulated-resource.n_stock'}]:[]),...(d.side_band_p?[{device_id:d.side_band_p.device_id,display_name:'TEST_ONLY 独立模拟播种同步侧条带磷肥机',device_template:'simulated_phosphorus_applicator',role:'P_STOCK',skill:'geox.simulated-resource.p_stock'}]:[])]:[{device_id:d.soil_probe_id,display_name:'TEST_ONLY 独立模拟土壤探针',device_template:'soil_probe'},...((preseason||season)?[
  {device_id:d.seed_drill_id,display_name:'TEST_ONLY 独立模拟播种机',device_template:'simulated_seed_drill',role:'SEED_STOCK',skill:'geox.simulated-resource.seed_stock'},
  {device_id:d.fertilizer_applicator_id,display_name:'TEST_ONLY 独立模拟施肥机',device_template:'simulated_fertilizer_applicator',role:'N_STOCK',skill:'geox.simulated-resource.n_stock'}
 ]:[]),...(!preseason?[{device_id:d.reservoir_id,display_name:'TEST_ONLY 独立模拟供水设备',device_template:'flow_meter',role:'WATER_RESERVOIR',skill:resourceSkill}]:[]),...(season?[
  {device_id:d.rootzone_probe_id,display_name:'TEST_ONLY 独立模拟根区探针',device_template:'soil_probe'},
  {device_id:d.weather_station_id,display_name:'TEST_ONLY 独立模拟气象站',device_template:'ambient_node'}
 ]:[]),...(season&&d.review_sources?Object.entries(reviewDeviceRoles).map(([key,role])=>({device_id:d.review_sources[key],display_name:'TEST_ONLY 独立模拟 '+role,device_template:'simulated_review_source',role,review:true,skill:'geox.simulated-review.'+role.toLowerCase()})):[])];
 const needsQuality=shared?specs.some(x=>['soil_probe','ambient_node','flow_meter'].includes(x.device_template)):!harvestReview&&!sowingOnly;
 const deviceIds=specs.map(x=>x.device_id),resourceSpecs=specs.filter(x=>x.role),installedResources=new Map();
 const installed=await installationPool.query('SELECT device_id FROM public.device_index_v1 WHERE tenant_id=$1 AND device_id=ANY($2::text[])',[scope.tenant_id,deviceIds]);
 let qualityDef;
 const resumable=sowingOnly||shared;
 const pinId='isolated-device-installation-'+sha(scope.tenant_id);
 const readInstallation=async()=> (await installationPool.query('SELECT source,record_json FROM public.facts WHERE fact_id=$1',[pinId])).rows[0];
 const pin=resumable?await readInstallation():null;
 const identity=sha(JSON.stringify([scope,actor_id,d,specs]));
 if(pin){
  const proof=pin.record_json?.payload;
  must(active()&&pin.source===pinId&&pin.record_json.type==='isolated_device_installation_v1'&&proof?.identity===identity&&
   installed.rows.length===specs.length&&proof.resources.length===resourceSpecs.length,'ISOLATED_INSTALLATION_MISMATCH');
  const definition=async(skill,id)=>{
   const rows=await definitions(skill);
   must(rows.length===1&&rows[0].source==='api/skill_registry/v1'&&rows[0].fact_id===id&&rows[0].record_json.payload.status==='ACTIVE','ISOLATED_DEFINITION_MISMATCH');
   return {fact_id:id};
  };
  qualityDef=needsQuality?await definition(qualitySkill,proof.quality):null;
  for(const x of resourceSpecs){
   const r=proof.resources.find(v=>v.device===x.device_id);
   const def=await definition(x.skill,r?.definition);
   const rows=(await installationPool.query(`SELECT fact_id,source,record_json FROM public.facts WHERE record_json->>'type'='skill_binding_v1'
    AND record_json#>>'{payload,tenant_id}'=$1 AND record_json#>>'{payload,project_id}'=$2 AND record_json#>>'{payload,group_id}'=$3
    AND record_json#>>'{payload,skill_id}'=$4 AND record_json#>>'{payload,bind_target}'=$5 LIMIT 2`,[scope.tenant_id,scope.project_id,scope.group_id,x.skill,x.device_id])).rows;
   must(rows.length===1&&rows[0].source==='api/skill_registry/v1'&&rows[0].fact_id===r.binding&&rows[0].record_json.payload.status==='ACTIVE','ISOLATED_BINDING_MISMATCH');
   installedResources.set(x.device_id,{def,skill:x.skill,binding:{fact_id:r.binding}});
  }
  must(active(),'ISOLATED_DEVICE_INSTALLATION_REVOKED');
 }else{
 must(!installed.rows.length&&(!(sowingOnly||shared)||!d.spring_band_n||!(await definitions('geox.simulated-band.spring')).length)&&(!(sowingOnly||shared)||!d.side_band_p||!(await definitions('geox.simulated-band.side')).length)&&(!needsQuality||!(await definitions(qualitySkill)).length)&&!(await Promise.all(resourceSpecs.map(x=>definitions(x.skill)))).some(x=>x.length)&&active(),'ISOLATED_DEVICE_INSTALLATION_NOT_FRESH');
 // Independent reviewed Skill installation. Same original registry write
 // contract, no generic manager Skill registration or control capability.
 // The built-in native device template binds the existing quality Skill.
 // No measurement support/calibration/field equivalence is granted here.
 const definitionTotal=Number(needsQuality)+resourceSpecs.length+Number((sowingOnly||shared)&&!!d.spring_band_n)+Number((sowingOnly||shared)&&!!d.side_band_p);let definitionCount=0;
 startupStage('SKILL_DEFINITIONS',definitionCount,definitionTotal);
 qualityDef=!needsQuality?null:await appendSkillDefinitionFact(installationPool,{...triple,skill_id:qualitySkill,version:'v1',display_name:'TEST_ONLY existing sensor quality observation Skill',category:'OBSERVABILITY',status:'ACTIVE',scope_type:'TENANT',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',
  input_schema_digest:sha('existing-observation-physical-quality-v1'),output_schema_digest:sha('existing-observation-quality-v1'),enabled:true,capabilities:['sensor_quality_inference_v1']});
 if(qualityDef)startupStage('SKILL_DEFINITIONS',++definitionCount,definitionTotal);
 must(active(),'ISOLATED_DEVICE_INSTALLATION_REVOKED');
 for(const x of resourceSpecs){
  must(active(),'ISOLATED_DEVICE_INSTALLATION_REVOKED');
  const def=await appendSkillDefinitionFact(installationPool,{...triple,skill_id:x.skill,version:'v1',display_name:'TEST_ONLY existing synthetic '+(x.review?'review source':'resource')+' Skill '+x.role,category:'DEVICE',status:'ACTIVE',scope_type:'TENANT',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',
   input_schema_digest:sha(x.review?'TEST_ONLY-raw-review-source-v1':'TEST_ONLY-raw-resource-v1'),output_schema_digest:sha(x.review?'TEST_ONLY-review-observation-v1':'TEST_ONLY-available-resource-v1'),enabled:true,capabilities:[x.review?SIMULATED_REVIEW_SOURCE_READ_CAPABILITY_V1:SIMULATED_RESOURCE_READ_CAPABILITY_V1],binding_conditions:{[x.review?'simulated_review_source_read_v1':'simulated_resource_read_v1']:{adapter:'DEVICE_SIMULATOR_V1',role:x.role}}});
  installedResources.set(x.device_id,{def,skill:x.skill});startupStage('SKILL_DEFINITIONS',++definitionCount,definitionTotal);
 }
 if((sowingOnly||shared)&&d.spring_band_n){
  must(active(),'ISOLATED_DEVICE_INSTALLATION_REVOKED');
  await appendSkillDefinitionFact(installationPool,{...triple,skill_id:'geox.simulated-band.spring',version:'v1',display_name:'TEST_ONLY independent model spring band geometry',category:'DEVICE',status:'ACTIVE',scope_type:'TENANT',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',input_schema_digest:sha('TEST_ONLY-band-geometry-v1'),output_schema_digest:sha('TEST_ONLY-band-model-v1'),enabled:true,capabilities:[SIMULATED_BAND_APPLICATION_READ_CAPABILITY_V1],binding_conditions:{simulated_band_application_read_v1:{adapter:'DEVICE_SIMULATOR_V1',placement:'SPRING_BANDED_MODEL'}}});
  startupStage('SKILL_DEFINITIONS',++definitionCount,definitionTotal);
 }
 if((sowingOnly||shared)&&d.side_band_p){
  must(active(),'ISOLATED_DEVICE_INSTALLATION_REVOKED');
  await appendSkillDefinitionFact(installationPool,{...triple,skill_id:'geox.simulated-band.side',version:'v1',display_name:'TEST_ONLY independent model side band geometry',category:'DEVICE',status:'ACTIVE',scope_type:'TENANT',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',input_schema_digest:sha('TEST_ONLY-side-band-geometry-v1'),output_schema_digest:sha('TEST_ONLY-side-band-model-v1'),enabled:true,capabilities:[SIMULATED_BAND_APPLICATION_READ_CAPABILITY_V1],binding_conditions:{simulated_band_application_read_v1:{adapter:'DEVICE_SIMULATOR_V1',placement:'SIDE_BANDED_MODEL'}}});
  startupStage('SKILL_DEFINITIONS',++definitionCount,definitionTotal);
 }
 // A private, unlistened native installer app; no operator route/token in
 // the normal manager host. No access to an existing credential file.
 must(active()&&!process.env.GEOX_TOKENS_JSON&&!process.env.GEOX_TOKENS_FILE&&!process.env.GEOX_TOKEN_SSOT_PATH&&
  (!process.env.GEOX_RUNTIME_ENV||['test','development'].includes(process.env.GEOX_RUNTIME_ENV)),'ISOLATED_DEVICE_INSTALLER_TOKEN_SOURCE_CONFLICT');
 const installer=Fastify({logger:false}),token=randomBytes(32).toString('hex');
 try{
  process.env.GEOX_TOKENS_JSON=JSON.stringify({version:'ao_act_tokens_v0',tokens:[{...triple,token,token_id:d.installation_approval_ref,actor_id:installerActor,role:'admin',scopes:['devices.write','devices.read','skill.definition.write','skill.binding.write'],revoked:false}]});
  registerDevicesV1PrimaryRoutes(installer,installationPool);
  let registeredCount=0;startupStage('NATIVE_DEVICE_REGISTRATION',registeredCount,specs.length);
  for(const {device_id,display_name,device_template} of specs){
   must(active(),'ISOLATED_DEVICE_INSTALLATION_REVOKED');
   const r=await installer.inject({method:'POST',url:'/api/v1/devices/onboarding/register',headers:{authorization:'Bearer '+token},payload:{device_id,display_name,device_template,device_mode:'simulator'}});
   must(r.statusCode===200&&r.json().device_id===device_id,'NATIVE_SIMULATED_DEVICE_INSTALLATION_FAILED_'+r.statusCode);
   startupStage('NATIVE_DEVICE_REGISTRATION',++registeredCount,specs.length);
   // Native simulator credential is intentionally not exposed/exported.
   must(active(),'ISOLATED_DEVICE_INSTALLATION_REVOKED');
  }
 }finally{delete process.env.GEOX_TOKENS_JSON;await installer.close();}
 const bindingTotal=definitionTotal-Number(needsQuality);let bindingCount=0;startupStage('NATIVE_SKILL_BINDINGS',bindingCount,bindingTotal);
 for(const x of resourceSpecs){
  must(active(),'ISOLATED_DEVICE_INSTALLATION_REVOKED');
  const bound=await appendSkillBindingFact(installationPool,{...triple,skill_id:x.skill,version:'v1',category:'DEVICE',status:'ACTIVE',scope_type:'DEVICE',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',bind_target:x.device_id,changed_by_actor_id:installerActor,changed_by_token_id:d.installation_approval_ref,change_reason:'Independent owner approved isolated resource installer: '+d.resource_approval_ref});
  installedResources.get(x.device_id).binding=bound;startupStage('NATIVE_SKILL_BINDINGS',++bindingCount,bindingTotal);
 }
 if((sowingOnly||shared)&&d.spring_band_n){
  must(active(),'ISOLATED_DEVICE_INSTALLATION_REVOKED');
  await appendSkillBindingFact(installationPool,{...triple,skill_id:'geox.simulated-band.spring',version:'v1',category:'DEVICE',status:'ACTIVE',scope_type:'DEVICE',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',bind_target:d.spring_band_n.device_id,changed_by_actor_id:installerActor,changed_by_token_id:d.installation_approval_ref,change_reason:'Independent owner approved virtual spring band source: '+d.spring_band_n.source_approval_ref});
  startupStage('NATIVE_SKILL_BINDINGS',++bindingCount,bindingTotal);
 }
 if((sowingOnly||shared)&&d.side_band_p){
  must(active(),'ISOLATED_DEVICE_INSTALLATION_REVOKED');
  await appendSkillBindingFact(installationPool,{...triple,skill_id:'geox.simulated-band.side',version:'v1',category:'DEVICE',status:'ACTIVE',scope_type:'DEVICE',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',bind_target:d.side_band_p.device_id,changed_by_actor_id:installerActor,changed_by_token_id:d.installation_approval_ref,change_reason:'Independent owner approved virtual side band source: '+d.side_band_p.source_approval_ref});
  startupStage('NATIVE_SKILL_BINDINGS',++bindingCount,bindingTotal);
 }
 const none=await installationPool.query('SELECT device_id FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=ANY($2::text[])',[scope.tenant_id,deviceIds]);
 must(!none.rows.length&&active(),'ISOLATED_DEVICE_INSTALLATION_MUST_REMAIN_UNBOUND');
 startupStage('READBACK_UNBOUND_VERIFIED',specs.length,specs.length);
 if(resumable){
  const resources=Array.from(installedResources,([device,v])=>({device,definition:v.def.fact_id,binding:v.binding.fact_id}));
  await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,clock_timestamp(),$2,$3::jsonb)',
   [pinId,pinId,JSON.stringify({type:'isolated_device_installation_v1',payload:{identity,quality:qualityDef?.fact_id??null,resources}})]);
 }
 }
 const installedDeviceConfig=d;
 const readConnectionGrant=()=>active()?shared?structuredClone(sharedPlan.grant):{...scope,actor_id,status:'ACTIVE',mode:'TEST_ONLY',approval_ref:d.approval_ref,valid_until:harvestReview&&initial.harvest_route_source_admission||sowingOnly?new Date(until).toISOString():initial.expires_at,device_ids:deviceIds,device_roles:Object.fromEntries(specs.map(x=>[x.device_id,{
  role:x.role??(x.device_id===d.weather_station_id?'WEATHER_STATION':x.device_id===d.rootzone_probe_id||!preseason&&!season?'ROOTZONE_PROBE':'SEEDBED_PROBE'),
  template_code:x.device_template,installation_actor_id:installerActor,installation_approval_ref:d.installation_approval_ref
 }]))}:null;
 const simulatedDeviceConnection=Object.freeze({mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,
  resolveGrant(a){return a?.actor_id===actor_id&&a.action==='READ_FIELD_RESOURCES'&&scopeMatches(a,scope)&&a.valid_until_ms>Date.now()?readConnectionGrant():null;}});
 // Read-only exact native installation/current connection references. Grant
 // and active credential independently rechecked; no binding is written.
 const {readDeviceBinding,readDeviceBindings}=createNativeSimulatedDeviceBindingReaderV1({pool,scope,actor_id,d,installerActor,specs,installedResources,deviceIds,qualityDef,preseason,season,harvestReview,sowingOnly,shared,active,readConnectionGrant,...(shared?{readCurrentBindingGrant:readConnectionGrant}:{})});
 if(shared||harvestReview||sowingOnly)return Object.freeze({simulatedDeviceConnection,device_ids:Object.freeze([...deviceIds]),readConnectionGrant,readDeviceBinding,...(harvestReview||shared?{readDeviceBindings}:{}),...(shared?{prepareWater:prepare}:{}),close(){closed=true;}});
 // Original native device/Skill/connection path; quantities and ordering
 // belong only to the current scientific plan and FOP.
 async function preparePreseason(consent,current,serviceCurrent,fieldSource,sharedJournal){
  const exact=structuredClone(consent),p=exact.scope,w=initial.modeled_work;
  must(typeof current==='function'&&current()&&active()&&scopeMatches(p,scope)&&validId(p.season_id)&&validId(p.program_id)&&validId(p.program_fact_id)&&
   exact.actor_id===actor_id&&exact.owner_ref===initial.approval_ref&&exact.test_only===true&&exact.production_hold===true&&exact.physical_execution===false&&
   exact.reference_only!==true&&(season?exact.max_model_operations===1&&exact.max_model_water_m3===w.max_model_water_m3&&exact.season_work_approval_ref===w.season_work_approval_ref&&!!exact.scenario_calendar&&typeof fieldSource?.recordRawEvent==='function'&&(!d.n_top_replenishment||typeof fieldSource?.readCurrentModeledDay==='function'):exact.max_model_operations===0&&exact.max_model_water_m3===0)&&exact.preseason_work_approval_ref===w.preseason_work_approval_ref&&exact.n_top_work_approval_ref===w.n_top_work_approval_ref&&(!w.n_top_work_approval_ref||typeof fieldSource?.assertNTopSourceCurrent==='function')&&
   isDeepStrictEqual(exact.work_limits,w.work_limits)&&typeof serviceCurrent==='function'&&typeof fieldSource?.assertSourceCurrent==='function'&&
   Number.isSafeInteger(exact.valid_until_ms)&&exact.valid_until_ms<=until&&exact.valid_until_ms>Date.now(),'ISOLATED_PRESEASON_DEVICE_CONSENT_DENIED');
  must(activeConsent===null||activeConsent===exact.approval_ref,'ISOLATED_DEVICE_WORLD_NEW_CONSENT_REQUIRED');activeConsent=exact.approval_ref;
  let finished=false,serial=Promise.resolve();
  const top=season&&!!exact.n_top_work_approval_ref,application=top?d.n_top_application:null;
  const live=()=>!finished&&active()&&current()&&Date.now()<exact.valid_until_ms;
  const authorized=async()=>live()&&await serviceCurrent()&&live();
  const {program_fact_id,...seasonScope}=p;
  const stocks=[
   {role:'SEED_STOCK',candidate_id:'SOWING_REFERENCE',kind:'SOWING',device_id:d.seed_drill_id,unit:'seed',quantity_unit:'SEEDS',spec:d.seed},
   {role:'N_STOCK',candidate_id:'N_BASE_REFERENCE',kind:'BASE_FERTILIZATION',device_id:d.fertilizer_applicator_id,unit:'kg',quantity_unit:'KG_PRODUCT',spec:d.fertilizer}
  ].map(x=>({...x,resource_ref:'TEST_ONLY-stock-'+sha(d.resource_approval_ref+'|'+x.role).slice(0,24)}));
  const fertilizer=stocks.find(x=>x.role==='N_STOCK');
  const workStocks=[...stocks,...(top?[{...fertilizer,candidate_id:'TEST_ONLY_N_TOP_WORK',kind:'TOP_DRESSING_SIMULATION',stock_candidate_id:fertilizer.candidate_id}]:[])];
  const stockKey=x=>x.stock_candidate_id??x.candidate_id;
  const readResourceAdmission=()=>live()?{actor_id,admission:{scope:seasonScope,program_fact_id,source,valid_until_ms:exact.valid_until_ms,
   roles:{...Object.fromEntries(stocks.map(x=>[x.role,{resource_ref:x.resource_ref,max_age_ms:x.spec.max_age_ms,duration_ms:x.spec.duration_ms,windows:[{start_ms:exact.created_at_ms,end_ms:exact.valid_until_ms}]}])),...(season?{WATER_RESERVOIR:{resource_ref:'TEST_ONLY-reservoir-resource-'+sha(d.resource_approval_ref).slice(0,24),max_age_ms:d.max_age_ms,windows:[{start_ms:exact.created_at_ms,end_ms:exact.valid_until_ms}]}}:{})},
   readCurrentDeviceIds:()=>live()?[...stocks.map(x=>x.device_id),...(season?[d.reservoir_id]:[])]:null}}:null;
  const nativePlanning=createManagerConnectedSimulatedResourcePlanningPortV1({db:pool,scope:seasonScope,program_fact_id,actor_id,consent_valid_until_ms:exact.valid_until_ms,grantCurrent:authorized,readConnectionGrant,readResourceAdmission});
  // Existing actual N_STOCK resource. The optional modeled work view is a
  // second candidate reference to that SAME stock, not another inventory.
  // Native reader still owns identity, current original resource and units.
  const planning={...nativePlanning,async readSimulatedResources(request){
   const alias=request.candidate_ids.includes('TEST_ONLY_N_TOP_WORK'),reference=request.candidate_ids.includes('N_TOP_REFERENCE');
   if(alias&&!top)return null;
   if(!top||!alias&&!reference)return nativePlanning.readSimulatedResources(request);
   if(!await authorized())return null;
   const ids=[...new Set(request.candidate_ids.map(x=>x==='TEST_ONLY_N_TOP_WORK'?'N_TOP_REFERENCE':x))];
   const nativeRequest={...request,candidate_ids:ids};
   const r=await nativePlanning.readSimulatedResources(nativeRequest),n=r?.rows.filter(x=>x.candidate_id==='N_TOP_REFERENCE');
   const b=await readDeviceBinding(fertilizer.device_id),flow=await raw(fertilizer,'application_throughput'),duration=await raw(fertilizer,'application_duration'),stock=await raw(fertilizer,'stock_quantity');
   if(!r||n?.length!==1||n[0].resource_ref!==fertilizer.resource_ref||n[0].quantity_unit!=='KG_PRODUCT'||!b||!flow||flow.absent||!duration||duration.absent||!stock||stock.absent||
    flow.max!==stock.max||duration.max!==flow.max||flow.max<=b.field_bound_ts_ms||flow.max<b.admitted_since_ms||Date.now()-flow.max>=fertilizer.spec.max_age_ms||
    flow.unit!=='kg/h'||flow.value!==application.throughput_kg_h||duration.unit!=='ms'||duration.value!==application.duration_ms||stock.unit!=='kg'||stock.value!==n[0].available_quantity||
    n[0].duration_ms!==fertilizer.spec.duration_ms||!await authorized())return null;
   const again=await nativePlanning.readSimulatedResources(nativeRequest);
   if(!again||again.source_ref!==r.source_ref||!isDeepStrictEqual(await raw(fertilizer,'application_throughput'),flow)||!isDeepStrictEqual(await raw(fertilizer,'application_duration'),duration)||!isDeepStrictEqual(await readDeviceBinding(fertilizer.device_id),b)||!await authorized())return null;
   const row=again.rows.find(x=>x.candidate_id==='N_TOP_REFERENCE');
   if(!row||row.resource_ref!==fertilizer.resource_ref||row.available_quantity!==stock.value||Date.now()>=Math.min(again.valid_until_ms,flow.max+fertilizer.spec.max_age_ms))return null;
   const currentProof=digest([application.approval_ref,flow.ref,flow.value,flow.unit,flow.max,duration.ref,duration.value,duration.unit,b.binding_fact_id]);
   const topRow={...row,duration_ms:duration.value,simulated_throughput_kg_h:flow.value,simulated_throughput_source_sha256:currentProof};
   return {...again,source_ref:'sim-device-resource-'+digest([again.source_ref,currentProof]),
    valid_until_ms:Math.min(again.valid_until_ms,flow.max+fertilizer.spec.max_age_ms),rows:[...again.rows.filter(x=>x.candidate_id!=='N_TOP_REFERENCE'),
     ...(reference?[topRow]:[]),...(alias?[{...topRow,candidate_id:'TEST_ONLY_N_TOP_WORK'}]:[])]};
  }};
  const bindings=workStocks.map(x=>({scope:seasonScope,program_fact_id,candidate_id:x.candidate_id,kind:x.kind,resource_ref:x.resource_ref,device_id:x.device_id,source,max_age_ms:x.spec.max_age_ms,
   capability_metric:'ready',price_metric:'unit_price',currency:x.spec.currency,receipt_token_metric:'receipt_token',receipt_quantity_metric:'receipt_quantity'}));
  const journal=sharedJournal??createIsolatedAutonomousProductJournalV1({pool,scope:p,actor_id,approval_ref:exact.approval_ref,valid_until_ms:exact.valid_until_ms,max_model_water_m3:0,max_model_operations:0,
   preseason_work_approval_ref:exact.preseason_work_approval_ref,work_limits:exact.work_limits,require_product_consent_journal:true,grantCurrent:live,clock:Date.now,
   mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true});
  const readJournal=async()=>await authorized()?(season?journal.readWorkReceiptState({scope:p,actor_id}):journal.readPort.read({scope:p,actor_id})):null;
  const state=async(item,expected=null,allowPending=false)=>{
   const delivered=await readDelivery();
   return projectManagerLocalModelStockStateV1({item,expected,allowPending,delivered,stocks,workStocks,exact,application,seasonScope,program_fact_id});
  };
  const metrics=x=>[['stock_quantity',x.unit],['ready','bool'],['unit_price',x.spec.currency+'/'+x.unit],...(top&&x.role==='N_STOCK'?[['application_throughput','kg/h'],['application_duration','ms']]:[])];
  const raw=(x,metric,unique=false,at=null)=>readManagerLocalSimulatedRawV1(pool,scope,x.device_id,metric,unique,at);
  const target=(x,quantity)=>({stock_quantity:quantity,ready:x.spec.ready?1:0,unit_price:x.spec.unit_price,...(top&&x.role==='N_STOCK'?{application_throughput:application.throughput_kg_h,application_duration:application.duration_ms}:{})});
  const latestStock=async(x,b,quantity,after=0)=>{
   let first=null,max=0,ok=true;const desired=target(x,quantity);
   for(const [m,u] of metrics(x)){
    const r=await raw(x,m);if(!r)return null;max=Math.max(max,r.max);
    if(r.absent||r.max<=b.field_bound_ts_ms||r.max<b.admitted_since_ms||r.max<after||r.unit!==u||!number(r.value)||r.value!==desired[m])ok=false;
    if(first===null)first=r.max;else if(first!==r.max)ok=false;
   }
   return {first,max,ok};
  };
  const ingest=async(x,metric,unit,value,when)=>ingestTelemetryV1(writerPool,{tenant_id:scope.tenant_id,device_id:x.device_id,metric,value,unit,ts_ms:when},
   {source,...triple,field_id:scope.field_id,quality_flags:['OK','SIMULATED_DEV_ONLY'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'});
  const nowAfter=async(t)=>{let n=Date.now();if(n<=t){await new Promise(r=>setTimeout(r,2));n=Date.now();}return n>t?n:null;};
  // Exactly one independent synthetic logistics delivery. The raw source
  // fact, not its scheduled quantity or a forecast, changes available stock.
  // On uncertainty hold; never emit another delivery for the same authority.
  const delivery=season?d.n_top_replenishment:null,deliveryDevice=stocks.find(x=>x.role==='N_STOCK');
  let deliveryProof=null;
  const normalizedDeliveryRef=async(x,qty)=>{
   const ref='obs_'+sha([scope.tenant_id,scope.field_id,x.device_id,'stock_delivery_quantity',qty.max,qty.ref].join('|'));
   const rows=(await pool.query('SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE fact_id=$1 LIMIT 2',[ref])).rows,j=rows[0]?.record_json,v=j?.payload;
   return rows.length===1&&rows[0].source==='simulator'&&ts(rows[0].occurred_at)===qty.max&&j?.type==='device_observation_v1'&&scopeMatches(j.entity,scope)&&j.entity.device_id===x.device_id&&
    v?.source_fact_id===qty.ref&&v.metric==='stock_delivery_quantity'&&v.unit==='kg'&&v.value===qty.value&&v.observed_at_ts_ms===qty.max&&v.source_lane==='SIMULATED_DEV_ONLY'&&v.dev_source==='DEVICE_SIMULATOR_V1'&&v.is_simulated===true&&v.formal_eligible===false&&v.evidence_level==='DEBUG'?ref:null;
  };
  async function readDelivery(){
   if(!delivery)return 0;
   if(!await authorized())return null;
   const x=deliveryDevice,token=await raw(x,'stock_delivery_token',true),qty=await raw(x,'stock_delivery_quantity',true);
   if(!token||!qty)return null;
   if(token.absent&&qty.absent)return deliveryProof?null:0;
   const b=await readDeviceBinding(x.device_id);
   if(token.absent||qty.absent||!b||token.max!==qty.max||token.max<=b.field_bound_ts_ms||token.max<b.admitted_since_ms||token.unit!=='id'||qty.unit!=='kg'||token.value!==delivery.source_ref||qty.value!==delivery.delivery_kg||!number(qty.value))return null;
   const ref=await normalizedDeliveryRef(x,qty);if(!ref||!await authorized())return null;
   const pin={token,qty,ref,binding:b.binding_fact_id};
   if(deliveryProof)return isDeepStrictEqual(deliveryProof.pin,pin)?qty.value:null;
   const h=await journal.readCalendarHistory(),matches=h?.admissions.filter(a=>a.kind==='OBSERVATION'&&a.device_id===x.device_id&&a.source_event_ref===ref&&a.primary_raw_fact_id===qty.ref&&a.wall_observed_at_ms===qty.max)??[];
   const a=matches[0],sown=h?.admissions.filter(x=>x.kind==='SOWING_RECEIPT')??[];
   if(matches.length!==1||sown.length!==1||a.device_bound_at_ms!==b.field_bound_ts_ms||!a.raw_refs.includes(token.ref+':'+digest([token.value,token.unit,token.max]))||!a.raw_refs.includes(qty.ref+':'+digest([qty.value,qty.unit,qty.max])))return null;
   const day=new Date(Date.parse(sown[0].modeled_day+'T00:00:00.000Z')+delivery.modeled_day_offset*86400000).toISOString().slice(0,10);
   const anchor=h.admissions.find(v=>v.modeled_day>=day);
   if(!anchor||a.modeled_day<day||a.wall_observed_at_ms<anchor.wall_observed_at_ms+delivery.delay_ms||!await authorized())return null;
   deliveryProof={pin,admission_sha256:a.admission_sha256};
   console.log(JSON.stringify({event:'D28_N_TOP_INDEPENDENT_DELIVERY_RETAINED',approval_ref:delivery.approval_ref,source_ref:delivery.source_ref,device_id:x.device_id,delivery_kg:qty.value,raw_quantity_fact_id:qty.ref,modeled_day:a.modeled_day,actual_observed_at_ms:qty.max,actual_quantity:null,test_only:true,physical_execution:false}));
   return qty.value;
  }
  async function maybeDeliver(item){
   if(!delivery)return true;
   const already=await readDelivery();if(already===null)return false;if(already>0)return true;
   if(item?.work_pending||!item?.work_receipts?.some(r=>r.prepared?.kind==='SOWING'))return true;
   const currentDay=await fieldSource.readCurrentModeledDay();if(!currentDay||currentDay.complete_daily_count<delivery.modeled_day_offset)return true;
   const history=await journal.readCalendarHistory(),window=projectManagerLocalModelDeliveryWindowV1(history,currentDay,delivery,Date.now());
   if(!window?.due)return true;
   const x=deliveryDevice,b=await readDeviceBinding(x.device_id);
   if(!b||!await authorized())return false;
   const token=await raw(x,'stock_delivery_token',true),qty=await raw(x,'stock_delivery_quantity',true);
   if(!token?.absent||!qty?.absent)return false;
   const when=await nowAfter(Math.max(b.field_bound_ts_ms,b.admitted_since_ms,history.admissions.at(-1).wall_observed_at_ms));
   if(!when||!isDeepStrictEqual(await readDeviceBinding(x.device_id),b)||!await authorized())return false;
   try{await ingest(x,'stock_delivery_token','id',delivery.source_ref,when);}catch(e){if(e?.message!=='DEVICE_OBSERVATION_VALUE_NOT_NUMERIC')throw e;}
   if(!await authorized()||!isDeepStrictEqual(await readDeviceBinding(x.device_id),b))return false;
   const q=await ingest(x,'stock_delivery_quantity','kg',delivery.delivery_kg,when);
   const retained=await raw(x,'stock_delivery_quantity',true),ref=retained&&await normalizedDeliveryRef(x,retained);
   if(!ref||retained.ref!==q.raw.fact_id||!await authorized())return false;
   const t='raw_'+sha([scope.tenant_id,x.device_id,'stock_delivery_token',when].join('|'));
   const annotated=await fieldSource.recordRawEvent({device_id:x.device_id,wall_observed_at_ms:when,source_event_ref:ref,primary_raw_fact_id:retained.ref,raw_fact_ids:[t,retained.ref],kind:'OBSERVATION'});
   return !!annotated&&await authorized();
  }
  async function publish(item,expected=null){
   if(!await authorized())return false;
   const desired=await state(item,expected);if(!desired)return false;
   for(const x of stocks){
    const b=await readDeviceBinding(x.device_id);
    if(!b){if(expected?.prepared?.device_id===x.device_id)return false;continue;}
    const quantity=desired.get(x.candidate_id),after=Math.max(0,...(item?.work_receipts??[]).filter(r=>r.prepared.device_id===x.device_id&&r.prepared.resource_ref===x.resource_ref).map(r=>r.simulated_observed_at_ms));
    // Never overwrite a prior raw receipt with initial stock if the original
    // durable journal cannot presently account for that device's latest token.
    if(top&&!after){const token=await raw(x,'receipt_token'),qty=await raw(x,'receipt_quantity');if(!token?.absent||!qty?.absent)return false;}
    const before=await latestStock(x,b,quantity,after);if(!before)return false;
    if(before.ok&&Date.now()-before.first<Math.floor(x.spec.max_age_ms/2))continue;
    const when=await nowAfter(Math.max(before.max,b.field_bound_ts_ms,b.admitted_since_ms,after));if(!when||!await authorized())return false;
    const values=target(x,quantity);
    for(const [metric,unit] of metrics(x)){
     if(!isDeepStrictEqual(await readDeviceBinding(x.device_id),b)||!await authorized())return false;
     await ingest(x,metric,unit,values[metric],when);
    }
    const verified=await latestStock(x,b,quantity,after);
    if(!verified?.ok||verified.first!==when||!isDeepStrictEqual(await readDeviceBinding(x.device_id),b)||!await authorized())return false;
    console.log(JSON.stringify({event:'ISOLATED_SIMULATED_PRESEASON_STOCK_OBSERVED',device_id:x.device_id,role:x.role,source_lane:'SIMULATED_DEV_ONLY',receipt_effect:expected?.prepared?.device_id===x.device_id,raw_timestamp_ms:when,remaining_quantity:quantity,unit:x.unit,actual_quantity:null,physical_execution:false}));
    if(x.role==='N_STOCK'&&deliveryProof)console.log(JSON.stringify({event:'D28_N_TOP_STOCK_AFTER_DELIVERY',device_id:x.device_id,raw_stock_fact_id:'raw_'+sha([scope.tenant_id,x.device_id,'stock_quantity',when].join('|')),remaining_stock_kg:quantity,delivery_source_ref:delivery.source_ref,delivery_kg:deliveryProof.pin.qty.value,actual_quantity:null,test_only:true,physical_execution:false}));
   }
   return await authorized();
  }
  async function feedbackRef(x,when,input,quantity,bound,expectedRefs=null){
   const historical=top&&x.role==='N_STOCK';
   const token=await raw(x,'receipt_token',historical,historical?when:null),qty=await raw(x,'receipt_quantity',historical,historical?when:null);
   if(!token||!qty||token.max!==when||qty.max!==when||token.unit!=='sha256'||qty.unit!==x.unit||token.value!==input||qty.value!==quantity||when<=bound.field_bound_ts_ms||when<bound.admitted_since_ms)return null;
   if(expectedRefs&&!isDeepStrictEqual(expectedRefs,[token.ref+':'+digest([token.value,token.unit,token.max]),qty.ref+':'+digest([qty.value,qty.unit,qty.max])]))return null;
   const ref='obs_'+sha([scope.tenant_id,scope.field_id,x.device_id,'receipt_quantity',when,qty.ref].join('|')),r=(await pool.query('SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE fact_id=$1 LIMIT 2',[ref])).rows;
   const j=r[0]?.record_json,v=j?.payload;
   return r.length===1&&r[0].source==='simulator'&&ts(r[0].occurred_at)===when&&j.type==='device_observation_v1'&&scopeMatches(j.entity,scope)&&j.entity.device_id===x.device_id&&
    v.source_fact_id===qty.ref&&v.metric==='receipt_quantity'&&v.unit===x.unit&&v.value===quantity&&v.observed_at_ts_ms===when&&v.source_lane==='SIMULATED_DEV_ONLY'&&v.dev_source==='DEVICE_SIMULATOR_V1'&&v.is_simulated===true&&v.formal_eligible===false&&v.evidence_level==='DEBUG'&&await authorized()?ref:null;
  }
  async function emit(work){
   if(!validatePreparedSimulatedMeasureIntegrityV1(work)||!await authorized()||!await fieldSource.assertSourceCurrent(work.source_event_ref))return null;
   const x=workStocks.find(y=>y.candidate_id===work.candidate_id),l=exact.work_limits.find(y=>y.candidate_id===work.candidate_id),item=await readJournal(),cp=item?.checkpoint;
   if(!x||!l||!item?.work_pending||cp?.source_event_ref!==work.source_event_ref||cp.plan_review?.semantic_sha256!==work.plan_semantic_sha256||
    work.approval_ref!==exact.approval_ref||work.grant_ref!=='bounded-'+work.candidate_id||work.program_fact_id!==program_fact_id||
    !scopeMatches(work.scope,seasonScope)||work.scope.season_id!==seasonScope.season_id||work.scope.program_id!==seasonScope.program_id||
    work.kind!==x.kind||work.resource_ref!==x.resource_ref||work.device_id!==x.device_id||work.quantity_unit!==x.quantity_unit||work.currency!==x.spec.currency||
    work.unit_price!==x.spec.unit_price||work.quantity>l.max_quantity||work.modeled_cost>l.max_cost||work.valid_until_ms<=Date.now()||!x.spec.ready)return null;
   if(work.kind==='TOP_DRESSING_SIMULATION'){
    const lq=cp.plan_review.lines.find(y=>y.candidate_id===work.candidate_id),q=work.engineering_qualification,prior=item.work_receipts;
    if(!top||!Array.isArray(prior)||prior.length!==2||prior[0].prepared?.kind!=='BASE_FERTILIZATION'||prior[1].prepared?.kind!=='SOWING'||
     !lq||lq.required_quantity!==work.quantity||!isDeepStrictEqual(lq.engineering_qualification,q)||q?.model_qualification!=='MODEL_N_TOP_WINDOW'||q.real_method_qualification!==false||
     q.model_work_approval_ref!==exact.n_top_work_approval_ref||q.source_ref!==l.engineering_source_ref||!validId(q.source_event_ref)||!await fieldSource.assertNTopSourceCurrent(q.source_event_ref)||
     !await verifyEffect(prior[0])||!await verifyEffect(prior[1])||!await authorized())return null;
   }
   const b=await readDeviceBinding(x.device_id),r=await planning.readSimulatedResources({scope:seasonScope,program_fact_id,candidate_ids:cp.plan_review.lines.map(y=>y.candidate_id)});
   const rr=r?.rows?.find(y=>y.candidate_id===x.candidate_id);
   if(!b||b.field_bound_ts_ms!==work.device_bound_at_ms||!r||r.source_ref!==work.resource_source_ref||!rr||rr.resource_ref!==x.resource_ref||rr.quantity_unit!==x.quantity_unit||!number(rr.available_quantity)||rr.available_quantity<work.quantity||work.kind==='TOP_DRESSING_SIMULATION'&&(!positive(rr.simulated_throughput_kg_h)||rr.duration_ms!==application.duration_ms||work.quantity>rr.simulated_throughput_kg_h*rr.duration_ms/3600000)||!await authorized())return null;
   const priorToken=await raw(x,'receipt_token'),priorQty=await raw(x,'receipt_quantity');
   if(!priorToken||!priorQty)return null;
   if(!priorToken.absent||!priorQty.absent){
    if(season){
     // Second application on the same physical-model device is allowed only
     // after the sole prior native base token/quantity was durably verified.
     // No unknown/partial raw outcome or reused token can produce another.
     const prior=item.work_receipts?.find(y=>y.prepared?.kind==='BASE_FERTILIZATION');
     if(!top||work.kind!=='TOP_DRESSING_SIMULATION'||!prior||priorToken.max!==priorQty.max||priorToken.max!==prior.simulated_observed_at_ms||
       priorToken.value!==prior.input_sha256||priorQty.value!==prior.simulated_observed_quantity||priorToken.unit!=='sha256'||priorQty.unit!==x.unit||
       !await feedbackRef(x,prior.simulated_observed_at_ms,prior.input_sha256,prior.simulated_observed_quantity,b,prior.simulated_receipt_refs))return null;
    }else{
    // A partial or conflicting previous receipt is an unknown outcome.
    return priorToken.max===priorQty.max&&priorToken.max>=work.prepared_at_ms?feedbackRef(x,priorToken.max,work.input_sha256,work.quantity,b):null;
    }
   }
   const actualTopCurrent=async()=>{
    if(work.kind!=='TOP_DRESSING_SIMULATION')return true;
    const flow=await raw(x,'application_throughput'),duration=await raw(x,'application_duration'),stock=await raw(x,'stock_quantity');
    if(!flow||flow.absent||!duration||duration.absent||!stock||stock.absent||flow.max!==duration.max||flow.max!==stock.max||
       flow.max<=b.field_bound_ts_ms||flow.max<b.admitted_since_ms||Date.now()-flow.max>=x.spec.max_age_ms||
       flow.unit!=='kg/h'||duration.unit!=='ms'||flow.value!==application.throughput_kg_h||duration.value!==application.duration_ms||
       stock.unit!=='kg'||stock.value!==rr.available_quantity||digest([application.approval_ref,flow.ref,flow.value,flow.unit,flow.max,duration.ref,duration.value,duration.unit,b.binding_fact_id])!==rr.simulated_throughput_source_sha256)return false;
    return await fieldSource.assertNTopSourceCurrent(work.engineering_qualification.source_event_ref)&&await authorized()&&Date.now()<work.valid_until_ms;
   };
   const when=await nowAfter(Math.max(b.field_bound_ts_ms,b.admitted_since_ms,work.prepared_at_ms,priorToken.max,priorQty.max));
   if(!when||when>=work.valid_until_ms||!isDeepStrictEqual(await readDeviceBinding(x.device_id),b)||!await authorized()||!await fieldSource.assertSourceCurrent(work.source_event_ref)||!await actualTopCurrent())return null;
   try{await ingest(x,'receipt_token','sha256',work.input_sha256,when);}catch(e){if(e?.message!=='DEVICE_OBSERVATION_VALUE_NOT_NUMERIC')throw e;}
   if(!await authorized()||!isDeepStrictEqual(await readDeviceBinding(x.device_id),b)||!await fieldSource.assertSourceCurrent(work.source_event_ref)||!await actualTopCurrent())return null;
   const quantity=await ingest(x,'receipt_quantity',x.unit,work.quantity,when);
   const ref=await feedbackRef(x,when,work.input_sha256,work.quantity,b);
   if(!ref)return null;
   // Top receipt raw bytes must be retained *before* original verifier and
   // durable finish. Queue calendar metadata only afterwards: a pending
   // raw annotation would invalidate the current independently checked
   // phenotype/trigger while the original verifier is still running.
   if(season&&work.kind!=='TOP_DRESSING_SIMULATION'){
    const tokenRef='raw_'+sha([scope.tenant_id,x.device_id,'receipt_token',when].join('|'));
    const rawRef=quantity.raw.fact_id;
    const annotated=await fieldSource.recordRawEvent({device_id:x.device_id,wall_observed_at_ms:when,source_event_ref:ref,primary_raw_fact_id:rawRef,raw_fact_ids:[tokenRef,rawRef],kind:work.kind==='SOWING'?'SOWING_RECEIPT':'OBSERVATION'});
    if(!annotated||!await authorized())return null;
   }
   return ref;
  }
  async function topCalendarReceipt(receipt,x,b,ref,annotate=false){
   if(receipt.prepared.kind!=='TOP_DRESSING_SIMULATION')return true;
   if(!top||!await authorized()||!ref||!x||!b)return false;
   const q=receipt.prepared.engineering_qualification,when=receipt.simulated_observed_at_ms;
   if(!q||!validId(q.review_ref)||!Array.isArray(receipt.simulated_receipt_refs)||receipt.simulated_receipt_refs.length!==2)return false;
   const [tokenRef,qtyRef]=receipt.simulated_receipt_refs.map(v=>v.split(':')[0]);
   const verify=async()=>{
    const h=await journal.readCalendarHistory(),matches=h?.admissions.filter(a=>a.source_event_ref===ref||a.primary_raw_fact_id===qtyRef)??[];
    if(!h||h.calendar_sha256!==q.calendar_sha256)return {valid:false,matched:true};
    if(matches.length===0)return {valid:false,matched:false};
    const a=matches[0];
    return {matched:true,valid:matches.length===1&&a.kind==='OBSERVATION'&&a.device_id===x.device_id&&a.source_event_ref===ref&&a.primary_raw_fact_id===qtyRef&&
     a.wall_observed_at_ms===when&&a.modeled_day===q.modeled_day&&a.device_bound_at_ms===b.field_bound_ts_ms&&receipt.simulated_receipt_refs.every(v=>a.raw_refs.includes(v))};
   };
   const before=await verify();if(before.matched)return before.valid;
   if(!annotate||!await authorized())return false;
   // Only after exact retained WORK_RECEIPT; actual timestamp and raw
   // token/quantity are read back, never manufactured or advanced.
   if(!await fieldSource.recordRawEvent({device_id:x.device_id,wall_observed_at_ms:when,source_event_ref:ref,primary_raw_fact_id:qtyRef,raw_fact_ids:[tokenRef,qtyRef],kind:'OBSERVATION',expected_modeled_day:q.modeled_day}))return false;
   return (await verify()).valid&&await authorized();
  }
  async function verifyEffect(receipt){
   if(!validateObservedSimulatedMeasureReceiptIntegrityV1(receipt)||!await authorized())return null;
   const item=await readJournal(),desired=await state(item,receipt,true),x=workStocks.find(y=>y.candidate_id===receipt.prepared.candidate_id),b=x&&await readDeviceBinding(x.device_id);
   if(!desired||!x||!b||b.field_bound_ts_ms!==receipt.prepared.device_bound_at_ms)return null;
   const ref=await feedbackRef(x,receipt.simulated_observed_at_ms,receipt.input_sha256,receipt.simulated_observed_quantity,b,receipt.simulated_receipt_refs);
   const latestReceiptAt=Math.max(receipt.simulated_observed_at_ms,...(item.work_receipts??[]).filter(r=>r.prepared.device_id===x.device_id&&r.prepared.resource_ref===x.resource_ref).map(r=>r.simulated_observed_at_ms));
   const latest=await latestStock(x,b,desired.get(stockKey(x)),latestReceiptAt);
   if(!ref||!latest?.ok||Date.now()-latest.first>=x.spec.max_age_ms||!isDeepStrictEqual(await readDeviceBinding(x.device_id),b)||!await authorized()||!await topCalendarReceipt(receipt,x,b,ref))return null;
   return ref;
  }
  const run=fn=>{const next=serial.then(fn);serial=next.catch(()=>{});return next.catch(()=>null);};
  const fieldWork={
   ports:{db:pool,bindings,readResources:planning.readSimulatedResources},
   assertSourceCurrent:async ref=>await authorized()&&await fieldSource.assertSourceCurrent(ref)&&await authorized(),
   emitModeledDeviceReceipt:work=>run(()=>emit(work)),
   applyModeledReceipt:receipt=>run(async()=>{const prior=await verifyEffect(receipt);if(prior)return prior;
    const item=await readJournal(),x=workStocks.find(y=>y.candidate_id===receipt.prepared.candidate_id);
    if(!await state(item,receipt))return null;
    let topProof=null,topBinding=null;
    if(receipt.prepared.kind==='TOP_DRESSING_SIMULATION'){
     topBinding=x&&await readDeviceBinding(x.device_id);
     if(!topBinding||topBinding.field_bound_ts_ms!==receipt.prepared.device_bound_at_ms)return null;
     topProof=await feedbackRef(x,receipt.simulated_observed_at_ms,receipt.input_sha256,receipt.simulated_observed_quantity,topBinding,receipt.simulated_receipt_refs);
     if(!topProof||!await authorized())return null;
    }
    if(!await publish(item,receipt))return null;
    if(topProof&&!await topCalendarReceipt(receipt,x,topBinding,topProof,true))return null;
    const ref=await verifyEffect(receipt);
    if(ref&&x){const stock=await raw(x,'stock_quantity');if(stock)console.log(JSON.stringify({event:receipt.prepared.kind==='TOP_DRESSING_SIMULATION'?'D30_N_TOP_RESOURCE_EFFECT_RETAINED':'D26_PRESEASON_RESOURCE_EFFECT_RETAINED',receipt_id:receipt.receipt_id,device_id:x.device_id,raw_stock_fact_id:stock.ref,remaining_stock:stock.value,quantity_event_ref:ref,unit:x.unit,test_only:true,physical_execution:false}));}
    return ref;
   }),
   confirmModeledReceiptEffect:async receipt=>!!await verifyEffect(receipt),
  };
  return Object.freeze({planning,fieldWork,refreshResourceState:()=>run(async()=>{if(!await authorized())return null;const item=await readJournal();if(!await maybeDeliver(item))return null;return publish(item);}),async close(){finished=true;await serial;}});
 }
 async function prepare(consent,current,serviceCurrent,fieldSource){
  if(preseason)return preparePreseason(consent,current,serviceCurrent,fieldSource);
  const exact=structuredClone(consent),p=exact.scope,generic=exact.generic_model_approval_ref!==undefined,readWater=shared?fieldSource?.readWaterAdmission:null;
  const independentWater=shared&&typeof readWater==='function'?structuredClone(readWater()):shared?null:initial,d=shared?independentWater?.modeled_work?.devices:installedDeviceConfig;
  const readSowing=shared?fieldSource?.readCurrentSowingEffectProof:null,actualJournal=shared?fieldSource?.journal:null;
  // Shared native registration is not a water permit. The independently
  // admitted original water provider remains exactly validated, separately
  // from the full original FOP consent and its source/work bounds.
  const waterPart=shared?initial.common_device_installation.partitions.find(x=>x.kind==='IRRIGATION'):null;
  const sharedWaterCurrent=()=>{try{return !shared||!!independentWater&&!!waterPart&&waterPart.source_approval_ref===independentWater.modeled_work?.source?.approval_ref&&waterPart.source_sha256===digest(independentWater)&&validManagerLocalSimulatedDeviceAdmissionV1(independentWater)&&isDeepStrictEqual(readWater(),independentWater)&&independentWater.approval_ref===initial.approval_ref&&isDeepStrictEqual(genericPin(independentWater.modeled_work),genericPin(initial.modeled_work))&&independentWater.modeled_work.max_model_water_m3===initial.modeled_work.max_model_water_m3&&independentWater.modeled_work.max_model_operations===initial.modeled_work.max_model_operations&&![initial.common_device_installation.resource_approval_ref,...initial.common_device_installation.partitions.filter(x=>x.kind!=='IRRIGATION').map(x=>x.source_approval_ref),initial.sowing_devices.resource_approval_ref,initial.sowing_devices.spring_band_n?.resource_approval_ref,initial.sowing_devices.side_band_p?.resource_approval_ref,...[initial.modeled_work.generic_sowing_approval_ref,initial.modeled_work.generic_spring_band_n_approval_ref,initial.modeled_work.generic_joint_side_band_p_approval_ref,initial.modeled_work.generic_harvest_approval_ref].filter(Boolean)].some(ref=>[d.resource_approval_ref,d.work_approval_ref,d.efficiency_approval_ref,independentWater.modeled_work.science?.approval_ref].includes(ref)&&ref!==undefined)&&d.approval_ref===sharedPlan.grant.approval_ref&&d.installation_approval_ref===sharedPlan.installation_approval_ref&&sharedPlan.grant.device_roles[d.soil_probe_id]?.role==='ROOTZONE_PROBE'&&sharedPlan.grant.device_roles[d.reservoir_id]?.role==='WATER_RESERVOIR'&&Object.values(sharedPlan.grant.device_roles).some(x=>x.role==='WEATHER_STATION')&&exact.valid_until_ms<=Date.parse(independentWater.expires_at);}catch{return false;}};
  const currentSowingEffect=async()=>{try{const r=await readSowing();return r&&Object.keys(r).sort().join(',')==='sowing_effect_ref,sowing_effect_retained_at_ms,sowing_effect_sha256,sowing_receipt_id'&&validId(r.sowing_receipt_id)&&validId(r.sowing_effect_ref)&&/^(sha256:)?[a-f0-9]{64}$/.test(r.sowing_effect_sha256)&&Number.isSafeInteger(r.sowing_effect_retained_at_ms)&&r.sowing_effect_retained_at_ms>=exact.created_at_ms&&r.sowing_effect_retained_at_ms<=Date.now()?r:null;}catch{return null;}};
  const allCaps=['generic_capability_set_approval_ref','generic_capability_kinds','generic_sowing_approval_ref','generic_spring_band_n_approval_ref','generic_joint_side_band_p_approval_ref','generic_harvest_approval_ref','generic_harvest_observation_approval_ref','generic_harvest_world_ref','generic_harvest_max_operations','generic_harvest_max_total_kg','generic_harvest_cost_semantics','generic_model_combination_approval_ref','generic_model_combination_resource_policy','harvest_observation_limit','harvest_crop_code','work_limits'];
  must(!shared||generic&&validGenericCapabilitySetPolicyV1(exact)&&allCaps.every(k=>isDeepStrictEqual(exact[k],initial.modeled_work[k]))&&typeof readSowing==='function'&&typeof actualJournal?.readWaterReceiptState==='function'&&sharedWaterCurrent(),'ISOLATED_COMMON_WATER_SOURCE_NOT_ADMITTED');
  must(typeof current==='function'&&current()&&active()&&scopeMatches(p,scope)&&validId(p.season_id)&&validId(p.program_id)&&validId(p.program_fact_id)&&
   exact.actor_id===actor_id&&exact.owner_ref===initial.approval_ref&&exact.test_only===true&&exact.production_hold===true&&exact.physical_execution===false&&
   exact.reference_only!==true&&isDeepStrictEqual(genericPin(exact),genericPin(initial.modeled_work))&&(!generic||genericPolicy(exact)&&genericApproved(independentWater,Date.now())&&exact.generic_model_approval_ref!==exact.approval_ref)&&(!season||exact.season_work_approval_ref===initial.modeled_work.season_work_approval_ref&&exact.preseason_work_approval_ref===initial.modeled_work.preseason_work_approval_ref&&exact.n_top_work_approval_ref===initial.modeled_work.n_top_work_approval_ref&&isDeepStrictEqual(exact.work_limits,initial.modeled_work.work_limits)&&!!exact.scenario_calendar)&&exact.max_model_operations===initial.modeled_work.max_model_operations&&exact.multi_cycle_approval_ref===initial.modeled_work.multi_cycle_approval_ref&&exact.max_model_water_m3===initial.modeled_work.max_model_water_m3&&Number.isSafeInteger(exact.valid_until_ms)&&exact.valid_until_ms<=until&&exact.valid_until_ms>Date.now(),
   'ISOLATED_DEVICE_WORLD_CONSENT_DENIED');
  must(activeConsent===null||activeConsent===exact.approval_ref,'ISOLATED_DEVICE_WORLD_NEW_CONSENT_REQUIRED');activeConsent=exact.approval_ref;
  let finished=false,serial=Promise.resolve();
  const live=()=>!finished&&active()&&sharedWaterCurrent()&&current()&&Date.now()<exact.valid_until_ms;
  const {program_fact_id,...seasonScope}=p;
  const resource_ref='TEST_ONLY-reservoir-resource-'+sha(d.resource_approval_ref).slice(0,24);
  // Full verified prior-work effects are an operation precondition. The
  // ordinary reservoir policy read below must not repeat the same large
  // calendar + stock journal verification for each internal D19 read.
  // The Asset selector/revalidator requires this independently on every
  // operation grant check, in addition to FOP's combinedSowing guard.
  const assertSeasonWorkEffectsCurrent=async()=>{
   if(!season||!live()||!await serviceCurrent())return false;
   const item=await journal.readWorkReceiptState({scope:p,actor_id}),receipts=item?.work_receipts;
   if(item?.work_pending||!Array.isArray(receipts)||(receipts.length!==2&&!(exact.n_top_work_approval_ref&&receipts.length===3&&receipts[2].prepared?.kind==='TOP_DRESSING_SIMULATION'))||receipts[0].prepared?.kind!=='BASE_FERTILIZATION'||receipts[1].prepared?.kind!=='SOWING')return false;
   for(const r of receipts)if(!await stockLane.fieldWork.confirmModeledReceiptEffect(r))return false;
   return live()&&await serviceCurrent()&&live();
  };
  const readPolicy=async()=>{
   if(!live()||shared&&!await currentSowingEffect())return null;
   const b=await readDeviceBinding(d.reservoir_id);if(!b||!live())return null;
   return {purpose:'FIELD_SIMULATED_IRRIGATION_TEST_ONLY',status:'ACTIVE',scope,actor_id,owner_ref:initial.approval_ref,grant_ref:d.work_approval_ref,
    valid_until_ms:exact.valid_until_ms,device_id:d.reservoir_id,resource_ref,binding_ref:b.binding_fact_id,valve_id:d.valve_id,facility_ref:d.facility_ref,max_area_m2:d.max_area_m2,max_depth_mm:d.max_depth_mm,
    efficiency:d.efficiency,water_price_currency:d.water_price_currency,water_price_per_m3:d.water_price_per_m3,price_ref:d.price_ref,test_only:true,production_hold:true,physical_execution:false,action_authority:false};
  };
  const readResourceAdmission=()=>live()?{actor_id,admission:{scope:seasonScope,program_fact_id,source,valid_until_ms:exact.valid_until_ms,
   roles:{WATER_RESERVOIR:{resource_ref,max_age_ms:d.max_age_ms,windows:[{start_ms:exact.created_at_ms,end_ms:exact.valid_until_ms}]}},
   readCurrentDeviceIds:()=>live()?[d.reservoir_id]:null}}:null;
  const facilityPlanning=createManagerConnectedSimulatedResourcePlanningPortV1({db:pool,scope:seasonScope,program_fact_id,actor_id,consent_valid_until_ms:exact.valid_until_ms,
   grantCurrent:async()=>live()&&typeof serviceCurrent==='function'&&await serviceCurrent(),readConnectionGrant,readResourceAdmission});
  const facility=createManagerLocalSingleFacilitySupportV1({consent:exact,readAdmission:()=>active()&&sharedWaterCurrent()?independentWater:null,readBinding:readDeviceBinding,readResources:facilityPlanning.readSimulatedResources,resource_ref,current:live});
  // Read-only existing journal; producer never claims or writes a model
  // receipt. Absolute simulated stock derives from already committed model
  // receipts. No mutation or separate persistence subsystem is introduced.
  const journal=shared?actualJournal:createIsolatedAutonomousProductJournalV1({pool,scope:p,actor_id,approval_ref:exact.approval_ref,valid_until_ms:exact.valid_until_ms,max_model_water_m3:exact.max_model_water_m3,max_model_operations:exact.max_model_operations,...(generic?{generic_model_approval_ref:exact.generic_model_approval_ref,generic_model_allowed_kinds:exact.generic_model_allowed_kinds,generic_model_max_cost:exact.generic_model_max_cost,generic_model_currency:exact.generic_model_currency,interval_ms:exact.interval_ms,scenario_not_before_ms:exact.created_at_ms}:{}),...(exact.multi_cycle_approval_ref?{multi_cycle_approval_ref:exact.multi_cycle_approval_ref,interval_ms:exact.interval_ms,scenario_not_before_ms:exact.created_at_ms}:{}),...(season?{season_work_approval_ref:exact.season_work_approval_ref,preseason_work_approval_ref:exact.preseason_work_approval_ref,...(exact.n_top_work_approval_ref?{n_top_work_approval_ref:exact.n_top_work_approval_ref}:{}),work_limits:exact.work_limits,scenario_calendar:exact.scenario_calendar,scenario_not_before_ms:exact.created_at_ms,interval_ms:exact.interval_ms}:{}),
   require_product_consent_journal:true,grantCurrent:live,clock:Date.now,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true});
  const currentWaterJournal=()=>shared?journal.readWaterReceiptState({scope:p,actor_id}):journal.readPort.read({scope:p,actor_id});
  const stockLane=season?await preparePreseason(exact,current,serviceCurrent,fieldSource,journal):null;
  const state=async(bound,expected=null)=>{
   if(!live()||!bound)return null;const item=await currentWaterJournal(),sowingEffectProof=shared?await currentSowingEffect():null;
   // Unknown journal read after an earlier raw publication must never
   // reset absolute stock to its initial owner value.
   if(shared&&!item)return null;
   if(generic&&!item){const raw=await readManagerLocalSimulatedRawV1(pool,scope,d.reservoir_id,'tank_volume');if(!raw?.absent)return null;}
   const needsTopEffect=season&&!!exact.n_top_work_approval_ref&&(item?.receipts?.length||item?.receipt)&&item?.work_receipts?.length===3;
   const nTopEffectCurrent=!!needsTopEffect&&await assertSeasonWorkEffectsCurrent();
   const desired=projectManagerLocalSimulatedReservoirStateV1({item,consent:exact,devices:d,resource_ref,binding_ref:bound.binding_fact_id,expected,nTopEffectCurrent,sowingEffectProof});
   return live()?desired:null;
  };
  const metricUnits={tank_volume:'m3',pump_flow:'m3/h',pump_ready:'bool'};
  const latestRaw=async(bound,target)=>{
   let max=0,ok=true,first=null;
   for(const [metric,unit] of Object.entries(metricUnits)){
    const rows=(await pool.query(`SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE record_json->>'type'='raw_telemetry_v1'
      AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=$2 AND record_json#>>'{payload,metric}'=$3 ORDER BY occurred_at DESC,fact_id DESC LIMIT 2`,[scope.tenant_id,d.reservoir_id,metric])).rows;
    const r=rows[0],j=r?.record_json,v=j?.payload,t=integer(v?.ts_ms);max=Math.max(max,t??0);
    if(!t||!r||rows[1]?.record_json?.payload?.ts_ms===t||t<=bound.field_bound_ts_ms||t<bound.admitted_since_ms||t>Date.now()||ts(r.occurred_at)!==t||
      j.type!=='raw_telemetry_v1'||j.schema_version!==1||j.entity?.tenant_id!==scope.tenant_id||j.entity?.device_id!==d.reservoir_id||
      r.source!==source||v.source!==source||v.metric!==metric||v.unit!==unit||v.source_lane!=='SIMULATED_DEV_ONLY'||v.dev_source!=='DEVICE_SIMULATOR_V1'||v.is_simulated!==true||v.formal_eligible!==false||v.evidence_level!=='DEBUG'||
      v.telemetry_id!==sha([scope.tenant_id,d.reservoir_id,metric,t].join('|'))||r.fact_id!=='raw_'+v.telemetry_id||!number(v.value)||Math.abs(v.value-target[metric])>1e-9)ok=false;
    if(first===null)first=t;else if(first!==t)ok=false;
   }
   return {max,ok,first};
  };
  async function publish(expected=null){
   if(!live())return false;
   const bound=await readDeviceBinding(d.reservoir_id),desired=await state(bound,expected);
   if(!bound||!desired||!live())return false;
   const before=await latestRaw(bound,desired);
   if(before.ok&&Date.now()-before.first<Math.floor(d.max_age_ms/2))return live();
   // Actual wall time; no manufactured future observation or timestamp
   // alias. A partially interrupted sample is safely superseded by an
   // absolute state recomputed from the immutable original journal.
   if(before.max>Date.now())return false;
   let when=Date.now();if(when<=Math.max(before.max,bound.field_bound_ts_ms,bound.admitted_since_ms)){await new Promise(done=>setTimeout(done,2));when=Date.now();}
   if(when<=Math.max(before.max,bound.field_bound_ts_ms,bound.admitted_since_ms)||!live())return false;
   facility.invalidate();
   for(const [metric,unit] of Object.entries(metricUnits)){
    const still=await readDeviceBinding(d.reservoir_id);if(!live()||!still||!isDeepStrictEqual(still,bound))return false;
    await ingestTelemetryV1(writerPool,{tenant_id:scope.tenant_id,device_id:d.reservoir_id,metric,value:desired[metric],unit,ts_ms:when},
      {source,...triple,field_id:scope.field_id,quality_flags:['OK','SIMULATED_DEV_ONLY'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'});
   }
   const verified=await latestRaw(bound,desired),after=await readDeviceBinding(d.reservoir_id);
   if(!verified.ok||verified.first!==when||!after||!isDeepStrictEqual(after,bound)||!live())return false;
   console.log(JSON.stringify({event:'ISOLATED_SIMULATED_RESERVOIR_OBSERVED',source_lane:'SIMULATED_DEV_ONLY',receipt_effect:expected!==null,raw_timestamp_ms:when,tank_volume_m3:desired.tank_volume,pump_flow_m3_h:desired.pump_flow,pump_ready:desired.pump_ready,actual_quantity:null,physical_execution:false}));
   return true;
  }
  const run=expected=>{
   const next=serial.then(()=>publish(expected));serial=next.catch(()=>{});return next.catch(()=>false);
  };
  const confirmResourceEffect=async receipt=>{
   if(!generic||!live()||typeof serviceCurrent!=='function'||!await serviceCurrent())return false;
   const bound=await readDeviceBinding(d.reservoir_id),item=await currentWaterJournal(),sowingEffectProof=shared?await currentSowingEffect():null;
   if(!bound||!item||!live())return false;
   const desired=projectManagerLocalSimulatedReservoirStateV1({item,consent:exact,devices:d,resource_ref,binding_ref:bound.binding_fact_id,expected:receipt,sowingEffectProof});
   if(!desired)return false;
   const currentRaw=await latestRaw(bound,desired);
   return currentRaw.ok&&Date.now()-currentRaw.first<d.max_age_ms&&await verifyManagerLocalGenericReservoirEffectV1({pool,consent:exact,devices:d,resource_ref,binding:bound,item,receipt,zone_id:independentWater.modeled_work.source?.zone_id,sowingEffectProof})&&
    isDeepStrictEqual(await readDeviceBinding(d.reservoir_id),bound)&&await serviceCurrent()&&live();
  };
  return Object.freeze({...(stockLane?{planning:stockLane.planning,fieldWork:stockLane.fieldWork,assertSeasonWorkEffectsCurrent}:{}),readPolicy,readResourceAdmission,readConnectionGrant,readSingleFacilitySupport:facility.readSingleFacilitySupport,assertSingleFacilitySupportCurrent:facility.assertSingleFacilitySupportCurrent,readCurrentSingleFacilitySupport:facility.readCurrentSingleFacilitySupport,
   refreshResourceState:async()=>{if(stockLane)await stockLane.refreshResourceState();return run(null);},applyResourceEffect:receipt=>receipt?.test_only===true&&receipt.physical_execution===false&&receipt.native_receipt===false&&receipt.formal_eligible===false&&receipt.actual_consumption===false&&receipt.cost?.actual_cost===null?run(receipt):Promise.resolve(false),
   ...(generic?{confirmResourceEffect}:{}),async close(){finished=true;facility.invalidate();await serial;await stockLane?.close();}});
 }
 console.log(JSON.stringify({event:'PASS_ISOLATED_NATIVE_SIMULATED_DEVICE_INSTALLATION',registered:deviceIds.length,bound:0,resource_skill:true,quality_skill:true,production:false,manager_operator_scope:false}));
 return Object.freeze({simulatedDeviceConnection,readConnectionGrant,readDeviceBinding,prepare,close(){closed=true;}});
}
