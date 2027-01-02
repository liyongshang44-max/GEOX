// The same normal host may consume independent typed irrigation and harvest
// ports after actual modeled seed (and coupled P) settlement. This is not a
// worker/executor: it never creates an approval, device binding, candidate,
// scientific source, or claim. Each registered original adapter owns its
// existing typed current proof. Missing current source remains local HOLD.
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as eq} from 'node:util';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
// Native source_ref already seals binding, independent raw facts and original
// admitted windows. The projected row's start moves with wall time; it is a
// live scheduling view, not a new source identity. Preserve exact immutable
// quantities/units and underlying source refs; the original prepare/claim
// still reread current windows and availability before any operation.
export function combinedNativeBandSeedResourceIdentityV1(parts){
 return 'combined-native-band-seed-'+digest(parts.map(x=>[x.source_ref,x.observed_at_ms,x.valid_until_ms,x.rows.map(r=>[r.candidate_id,r.resource_ref,r.quantity_unit,r.available_quantity,r.duration_ms,r.simulated_flow_m3_h??null]).sort((a,b)=>a[0].localeCompare(b[0]))]).sort((a,b)=>a[0].localeCompare(b[0])));
}

// Preserve native harvest exhaustion identity separately from the actual
// composite resource snapshot. A one-lane native harvest read remains its
// original source unchanged; no fabricated union or source rewrite.
export function combineCurrentPlanningResourcesV1(req,parts,now=Date.now()){
 // Only independent pre-sowing projections can lose an expired row.
 // Reject conflicting identities before filtering, even if one has expired.
 if(!parts?.length||!Number.isSafeInteger(now))return null;
 if(parts.some(x=>!x||!eq(x.scope,req.scope)||x.program_fact_id!==req.program_fact_id||
   x.evidence_class!=='TEST_ONLY'||x.source_lane!=='SIMULATED_DEV_ONLY'||x.action_authority!==false||
   x.physical_execution!==false||x.actual_quantity!==null||!Number.isSafeInteger(x.observed_at_ms)||
   !Number.isSafeInteger(x.valid_until_ms)||x.observed_at_ms>now||x.observed_at_ms>=x.valid_until_ms||
   !Array.isArray(x.rows)||x.rows.length!==1||!x.rows[0]?.resource_ref||
   !['SOWING_REFERENCE','N_BASE_REFERENCE','P_BASE_REFERENCE'].includes(x.rows[0].candidate_id)||
   !req.candidate_ids.includes(x.rows[0].candidate_id)))return null;
 const rows=parts.map(x=>x.rows[0]);
 if(new Set(rows.map(x=>x.candidate_id)).size!==rows.length||new Set(rows.map(x=>x.resource_ref)).size!==rows.length)return null;
 return combineCurrentNativeResourceSnapshotsV1(req,parts.filter(x=>now<x.valid_until_ms),now);
}

export function combineCurrentNativeResourceSnapshotsV1(req,parts,now=Date.now()){
 if(!parts?.length||parts.some(x=>!eq(x.scope,req.scope)||x.program_fact_id!==req.program_fact_id||x.action_authority!==false||x.physical_execution!==false||x.actual_quantity!==null||now>=x.valid_until_ms||!Array.isArray(x.rows)))return null;
 const rows=parts.flatMap(x=>x.rows);
 if(new Set(rows.map(x=>x.candidate_id)).size!==rows.length||new Set(rows.map(x=>x.resource_ref)).size!==rows.length)return null;
 const h=parts.find(x=>x.rows.length===1&&x.rows[0].candidate_id==='TEST_ONLY_HARVEST_WORK'&&x.rows[0].quantity_unit==='KG_HARVEST_CAPACITY');
 if(parts.length===1&&h)return structuredClone(h);
 const zero=h&&h.rows[0].available_quantity===0&&h.rows[0].duration_ms===null&&Array.isArray(h.rows[0].windows)&&!h.rows[0].windows.length?h:null;
 // Preserve the native independent seed snapshot for a future forecast
 // reference only; the combined expiry still protects every actual claim.
 const seed=parts.length>1&&parts.find(x=>x.rows.length===1&&x.rows[0].candidate_id==='SOWING_REFERENCE'&&x.rows[0].quantity_unit==='SEEDS'&&x.evidence_class==='TEST_ONLY'&&x.source_lane==='SIMULATED_DEV_ONLY'&&Number.isSafeInteger(x.observed_at_ms)&&x.observed_at_ms<=now&&Number.isSafeInteger(x.valid_until_ms)&&!('native_sowing_resource_snapshot' in x)&&!('native_harvest_resource_snapshot' in x));
 return {scope:req.scope,program_fact_id:req.program_fact_id,source_ref:combinedNativeBandSeedResourceIdentityV1(parts),observed_at_ms:Math.max(...parts.map(x=>x.observed_at_ms)),valid_until_ms:Math.min(...parts.map(x=>x.valid_until_ms)),evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows,...(zero?{native_harvest_resource_snapshot:structuredClone(zero)}:{}),...(seed?{native_sowing_resource_snapshot:structuredClone(seed)}:{})};
}

const flags={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false};
const scopeKeys=['tenant_id','project_id','group_id','field_id'];
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x),same=(a,b,k=scopeKeys)=>k.every(v=>typeof a?.[v]==='string'&&a[v]===b?.[v]);
const fn=(x,k)=>typeof x?.[k]==='function',deny=async()=>null,notCurrent=()=>false;
// Trusted current original installation source callbacks; not a manager body,
// raw owner JSON, or a role synthesizer. Asset retains the exact current
// union/subgrant/native actor and original linked DEVICE Skill validation.
export function createManagerLocalRegisteredCommonDeviceProviderV1({readInstallationAdmission,readNativeConnectionGrant,readIndependentPartitionGrant,readIndependentPartitionOriginal,clock=Date.now}={}){
 if(process.env.NODE_ENV==='production'||![readInstallationAdmission,readNativeConnectionGrant,readIndependentPartitionGrant,readIndependentPartitionOriginal,clock].every(x=>typeof x==='function'))throw Error('LOCAL_COMMON_INDEPENDENT_DEVICE_PROVIDER_REQUIRED');
 // The normal host's synchronous readAdmission already calls this exact
 // provider's read() while constructing its combined admission. Capture
 // that exact verified result only inside the current admitted() invocation.
 // A caller returning a clone, old object, different profile/policy or a
 // mutated result must still perform the original full independent reread.
 let inAdmission=null;
 const rawHash=x=>Buffer.isBuffer(x)&&x.length?createHash('sha256').update(x).digest('hex'):null;
 const read=({profile,policy})=>{try{
  const c=readInstallationAdmission({profile,policy:structuredClone(policy)}),sc={...profile.scope,field_id:profile.field_id},{content_sha256,...body}=c??{};
  const current=c?.schema==='geox.local-owner-common-native-device-installation.v1'&&c.status==='ACTIVE'&&c.mode==='TEST_ONLY'&&c.isolated_database===true&&c.external_sources_disabled===true&&c.production_hold===true&&c.physical_execution===false&&c.action_authority===false&&eq(c.scope,sc)&&c.actor_id==='fdw_'+profile.subject&&c.capability_set_approval_ref===policy.generic_capability_set_approval_ref&&Number.isSafeInteger(c.valid_until_ms)&&clock()<c.valid_until_ms&&digest(body)===content_sha256&&Array.isArray(c.partitions)&&!!c.partitions.length&&new Set(c.partitions.map(p=>p.kind)).size===c.partitions.length;
  if(!current)return null;
  if(c.partitions.some(p=>typeof p.source_ref!=='string'||rawHash(readIndependentPartitionOriginal(p.source_ref,p.source_sha256))!==p.source_sha256))return null;
  const result=structuredClone(c);
  if(inAdmission)inAdmission.push({result,pin:structuredClone(result),profile:structuredClone(profile),policy:structuredClone(policy)});
  return result;
 }catch{return null;}};
 const admitted=({profile,readAdmission})=>{try{
  const captures=[],outer=inAdmission;let a;inAdmission=captures;
  try{a=readAdmission();}finally{inAdmission=outer;}
  const exact=captures.find(x=>x.result===a?.common_device_installation&&eq(x.pin,x.result)&&eq(x.profile,profile)&&eq(x.policy,a?.modeled_work));
  const c=exact&&clock()<exact.pin.valid_until_ms?exact.pin:read({profile,policy:a?.modeled_work});
  return c&&c.owner_ref===a.approval_ref&&eq(c,a.common_device_installation)?{a,c}:null;
 }catch{return null;}};
 // One synchronous, bracketed native installation read. No cached source,
 // owner, grant, or expiry survives this invocation. All six original
 // source bytes and their scoped owner admission are reread at both ends;
 // the common grant and each independent partition grant are also reread.
 const readCurrentAdmissionSnapshot=args=>{try{
  const first=admitted(args);if(!first)return null;
  const exactGrants=v=>{
   const context={profile:args.profile,policy:structuredClone(v.a.modeled_work),admission:structuredClone(v.c)};
   const grant=readNativeConnectionGrant(context);if(!grant)return null;
   const parts=v.c.partitions.map(part=>{
    const g=readIndependentPartitionGrant({...context,partition:structuredClone(part)});
    return g&&g.kind===part.kind&&g.source_approval_ref===part.source_approval_ref&&g.source_ref===part.source_ref&&g.source_sha256===part.source_sha256&&eq([...g.grant?.device_ids??[]].sort(),[...part.device_ids].sort())?structuredClone(g):null;
   });
   return parts.some(x=>!x)?null:{grant:structuredClone(grant),parts};
  };
  const pinned=exactGrants(first);if(!pinned)return null;
  const reread=exactGrants(first);if(!reread||!eq(pinned,reread))return null;
  const second=admitted(args);if(!second||!eq(first.a,second.a)||!eq(first.c,second.c)||clock()>=second.c.valid_until_ms)return null;
  // Both reads revalidated all independent originals and grants. Return
  // the exact bracketed admission with its grant snapshot to the original
  // synchronous native installer; not a cached or caller-supplied admission.
  return {admission:structuredClone(second.a),snapshot:pinned};
 }catch{return null;}};
 const readCurrentSnapshot=args=>readCurrentAdmissionSnapshot(args)?.snapshot??null;
 return Object.freeze({...flags,readAdmission:read,readCurrentSnapshot,readCurrentAdmissionSnapshot,readCommonGrant:args=>{try{const v=admitted(args);if(!v)return null;const g=readNativeConnectionGrant({profile:args.profile,policy:structuredClone(v.a.modeled_work),admission:v.c});const again=admitted(args);return g&&again&&eq(v.c,again.c)?structuredClone(g):null;}catch{return null;}},
 readPartGrants:args=>{const first=admitted(args);if(!first)return [];
  return first.c.partitions.map(part=>()=>{try{const v=admitted(args);if(!v||!eq(first.c,v.c))return null;
   const g=readIndependentPartitionGrant({profile:args.profile,policy:structuredClone(v.a.modeled_work),admission:v.c,partition:structuredClone(part)});
   if(!g||g.kind!==part.kind||g.source_approval_ref!==part.source_approval_ref||g.source_ref!==part.source_ref||g.source_sha256!==part.source_sha256||!eq([...g.grant?.device_ids??[]].sort(),[...part.device_ids].sort()))return null;
   const again=admitted(args);return again&&eq(v.c,again.c)?structuredClone(g):null;
  }catch{return null;}});
 }});
}
// Compose the existing native I1 environment and original reservoir Asset
// against the same original active journal. No second install, projected
// consent, private executor, preselected dose or synthetic receipt.
export function createManagerLocalRegisteredSettledIrrigationCapabilityV1({environment,supportsIndependentWaterPolicy,readWaterAdmission}={}){
 if(process.env.NODE_ENV==='production'||environment?.kind!=='IRRIGATION_ENVIRONMENT'||!Object.entries(flags).every(([k,v])=>environment[k]===v)||![environment.supportsPolicy,environment.prepareEnvironment,supportsIndependentWaterPolicy,readWaterAdmission].every(x=>typeof x==='function'))throw Error('LOCAL_SETTLED_IRRIGATION_INDEPENDENT_PROVIDER_REQUIRED');
 const supportsPolicy=({profile,policy})=>{try{return process.env.NODE_ENV!=='production'&&supportsIndependentWaterPolicy({profile,policy:structuredClone(policy)})===true&&environment.supportsPolicy({profile,policy})===true;}catch{return false;}};
 return Object.freeze({...flags,kind:'IRRIGATION',requiresSettledThermalSource:true,...(environment.requiresCurrentThermalForInitialPreparation===true?{requiresCurrentThermalForInitialPreparation:true}:{}),supportsPolicy,async preparePorts(context){
  let env,resource,asset,closed=false;
  const close=async()=>{closed=true;try{await asset?.close?.();}finally{try{await env?.close?.();}finally{await resource?.close?.();}}};
  try{
   const {infrastructure,profile,consent,current,serviceCurrent,readAdmission,installation,readSettledSowingOrigin,readModeledSowingEffectProof,readCurrentSeasonJournal,readCurrentSeasonResources,readCurrentSnapshot,settledThermalSource}=context??{},scope=consent?.scope;
   const live=()=>!closed&&current()===true&&Date.now()<consent.valid_until_ms&&supportsPolicy({profile,policy:readAdmission()?.modeled_work});
   if(!scope||!live()||!settledThermalSource||!await serviceCurrent()||![installation?.prepareWater,readSettledSowingOrigin,readModeledSowingEffectProof,readCurrentSeasonJournal,readCurrentSeasonResources,readCurrentSnapshot].every(x=>typeof x==='function'))return null;
   const journal=readCurrentSeasonJournal();if(!journal||typeof journal.readWaterReceiptState!=='function'||typeof journal.readWorkReceiptState!=='function')return null;
   const waterAdmission=()=>{try{return live()?readWaterAdmission({profile,policy:readAdmission()?.modeled_work,consent:structuredClone(consent),installation}):null;}catch{return null;}};
   const independent=waterAdmission();if(!independent)return null;
   const currentWaterAdmission=()=>{const v=waterAdmission();return v&&eq(v,independent)?v:null;};
   const readCurrentSowingEffectProof=async()=>{const o=await readSettledSowingOrigin(),p=o&&await readModeledSowingEffectProof(o.receipt);return live()&&p&&o.modeled_seed_placement_effect_verified===true&&p.sowing_receipt_id===o.receipt.receipt_id&&p.sowing_effect_ref===o.sowing_effect_ref&&p.sowing_effect_sha256===o.sowing_effect_sha256&&(!consent.generic_joint_side_band_p_approval_ref||o.modeled_p_placement_effect_verified===true)?p:null;};
   if(!await readCurrentSowingEffectProof())return null;
   resource=await installation.prepareWater(consent,live,serviceCurrent,{readWaterAdmission:currentWaterAdmission,journal,readCurrentSowingEffectProof});
   if(!resource||!live()){await close();return null;}
   env=await environment.prepareEnvironment({...context,current:live,resource});
   if(env?.kind!=='IRRIGATION_ENVIRONMENT'||env.status!=='PREPARED_READER_ONLY'||!eq(env.scope,scope)||env.approval_ref!==consent.approval_ref||!env.current()||!live()){await close();return null;}
   const [{prepareManagerLocalSimulatedAssetV1},{createManagerConnectedSimulatedResourcePlanningPortV1}]=await Promise.all([import('../../../apps/server/src/services/manager_local_simulated_asset_v1.ts'),import('../../../apps/server/src/services/manager_simulated_device_resource_reader_v1.ts')]),{program_fact_id,...s}=scope;
   const waterCurrent=()=>live()&&!!currentWaterAdmission()&&env.current()===true;
   asset=prepareManagerLocalSimulatedAssetV1({pool:infrastructure.pool,consent,current:waterCurrent,serviceCurrent,...resource,readCurrentSowingEffectProof,readCurrentSeasonResources,readSnapshot:readCurrentSnapshot,latestObservationRef:env.latestObservationRef,readCycleProof:env.readCycleProof,applyWaterEffect:env.applyWaterEffect,confirmWaterEffect:env.confirmWaterEffect,subscribeRaw:env.subscribeRaw});
   const readSimulatedResourcesInTransaction=async(tx,req)=>{if(!tx?.query||!waterCurrent()||!await serviceCurrent())return null;
    // Original native D19 reads exact raw rows/binding in the caller's tx.
    // Completion journal separately checks prior original settled work/effects.
    const r=createManagerConnectedSimulatedResourcePlanningPortV1({db:tx,scope:s,program_fact_id,actor_id:consent.actor_id,consent_valid_until_ms:consent.valid_until_ms,grantCurrent:async()=>waterCurrent()&&await serviceCurrent(),readConnectionGrant:resource.readConnectionGrant,readResourceAdmission:resource.readResourceAdmission});return r.readSimulatedResources(req);};
   const readCurrentResourcePartition=async()=>{
    const policy=await resource.readPolicy();if(!policy||!waterCurrent()||!await serviceCurrent())return null;
    const b=await installation.readDeviceBinding(policy.device_id);
    if(!b||b.device_id!==policy.device_id||b.role!=='WATER_RESERVOIR'||b.binding_fact_id!==policy.binding_ref||!Number.isSafeInteger(b.field_bound_ts_ms)||!waterCurrent())return null;
    return {resource_ref:policy.resource_ref,facility_ref:policy.facility_ref,device_binding_ref:policy.binding_ref,device_id:policy.device_id,valve_id:policy.valve_id,device_bound_at_ms:b.field_bound_ts_ms,valid_until_ms:policy.valid_until_ms};
   };
   return Object.freeze({...flags,kind:'IRRIGATION',status:'PREPARED_READER_ONLY',scope,approval_ref:consent.approval_ref,current:waterCurrent,sources:env.sources,ports:asset.ports,planning:{...asset.planning,readSimulatedResourcesInTransaction},latestObservationRef:env.latestObservationRef,readCurrentResourcePartition,
    async refresh(){if(!live())return null;await asset.refreshResourceState();return env.refresh();},close});
  }catch{await close();return null;}
 }});
}
// Independent serial resource entitlement; actual proof is from the
// current original checkpoint, original journal and two native footprints.
// It declares only disjoint modeled resource custody, not current science.
export function createManagerLocalRegisteredCapabilityPartitionV1({supportsIndependentPolicy,readCurrentAdmission}={}){
 if(process.env.NODE_ENV==='production'||![supportsIndependentPolicy,readCurrentAdmission].every(x=>typeof x==='function'))throw Error('LOCAL_INDEPENDENT_PARTITION_PROVIDER_REQUIRED');
 const supportsPolicy=({profile,policy})=>{try{return process.env.NODE_ENV!=='production'&&!!policy?.generic_model_approval_ref&&!!policy?.generic_harvest_approval_ref&&id(policy.generic_model_combination_approval_ref)&&policy.generic_model_combination_resource_policy==='SERIAL_EXACT_CURRENT_RESOURCE_PARTITION_TEST_ONLY'&&supportsIndependentPolicy({profile,policy:structuredClone(policy)})===true;}catch{return false;}};
 return Object.freeze({...flags,kind:'SERIAL_RESOURCE_PARTITION',supportsPolicy,async readCurrentPartition({checkpoint:cp,consent:c,profile,infrastructure,current,serviceCurrent,readAdmission,readCurrentSeasonJournal,irrigation,harvest}){
  try{
   const scope=c.scope,policy=readAdmission()?.modeled_work,plan=cp?.plan_review,now=Date.now();
   const admitted=()=>{try{const a=readCurrentAdmission({profile,policy:readAdmission()?.modeled_work,consent:structuredClone(c)}),{content_sha256,...body}=a??{};
    return a&&a.schema==='geox.local-owner-independent-capability-partition.v1'&&a.status==='ACTIVE'&&Object.entries(flags).every(([k,v])=>a[k]===v)&&a.action_authority===false&&a.reference_only===true&&eq(a.scope,scope)&&a.actor_id===c.actor_id&&a.owner_ref===c.owner_ref&&a.consent_ref===c.approval_ref&&a.approval_ref===c.generic_model_combination_approval_ref&&a.resource_policy===c.generic_model_combination_resource_policy&&Number.isSafeInteger(a.valid_until_ms)&&Date.now()<a.valid_until_ms&&a.valid_until_ms<=c.valid_until_ms&&digest(body)===content_sha256?a:null;
   }catch{return null;}};
   const permission=admitted(),live=()=>current()&&Date.now()<c.valid_until_ms&&supportsPolicy({profile,policy:readAdmission()?.modeled_work})&&eq(admitted(),permission)&&irrigation.current()===true&&harvest.current()===true;
   if(!permission||!live()||!await serviceCurrent()||!cp||cp.approval_ref!==c.approval_ref||!same(cp.scope,scope,[...scopeKeys,'season_id','program_id'])||cp.program_fact_id!==scope.program_fact_id||!id(cp.source_event_ref)||!plan||plan.resource_status!=='SIMULATED_RESOURCE_REFERENCE_CURRENT'||!id(plan.resource_source_ref)||!fn(irrigation,'readCurrentResourcePartition')||!fn(harvest,'readCurrentResourcePartition'))return null;
   const journal=readCurrentSeasonJournal();if(!journal||typeof journal.read!=='function')return null;
   const [j,w,h,raw]=await Promise.all([journal.read(),irrigation.readCurrentResourcePartition(),harvest.readCurrentResourcePartition(),infrastructure.readerPool.query('SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE fact_id=$1 LIMIT 2',[cp.source_event_ref])]);
   const z=raw.rows,r=z[0],d=r?.record_json?.payload,e=r?.record_json?.entity,source_observed_at_ms=new Date(r?.occurred_at).getTime();
   if(!j||j.approval_ref!==c.approval_ref||!eq(j.scope,scope)||j.model_pending||j.work_pending||j.harvest_pending||!eq(j.checkpoint,cp)||!w||!h||h.harvest?.world_ref!==c.generic_harvest_world_ref||z.length!==1||!['raw_telemetry_v1','device_observation_v1'].includes(r.record_json?.type)||e?.tenant_id!==scope.tenant_id||!id(e?.device_id)||d?.is_simulated!==true||d.formal_eligible!==false||!Number.isSafeInteger(source_observed_at_ms)||source_observed_at_ms>now)return null;
   const {valid_until_ms:wUntil,...irrigationFootprint}=w,{valid_until_ms:hUntil,harvest:harvestFootprint}=h,irrigationIds=new Set(Object.values(irrigationFootprint).filter(x=>typeof x==='string')),hIds=[harvestFootprint.resource_ref,harvestFootprint.world_ref,...(harvestFootprint.device_bindings??[]).map(x=>x.device_id)];
   if(!Array.isArray(harvestFootprint.device_bindings)||harvestFootprint.device_bindings.length!==5||new Set(harvestFootprint.device_bindings.map(x=>x.device_id)).size!==5||hIds.some(x=>!id(x)||irrigationIds.has(x))||!live()||!await serviceCurrent())return null;
   const valid_until_ms=Math.min(c.valid_until_ms,permission.valid_until_ms,wUntil,hUntil),observed_at_ms=Date.now();
   if(!Number.isSafeInteger(valid_until_ms)||valid_until_ms<=observed_at_ms)return null;
   const body={scope,actor_id:c.actor_id,consent_ref:c.approval_ref,combination_approval_ref:permission.approval_ref,checkpoint_revision:cp.revision,source_event_ref:cp.source_event_ref,source_observed_at_ms,plan_semantic_sha256:plan.semantic_sha256,source_science_sha256:plan.source_science_sha256,resource_source_ref:plan.resource_source_ref,observed_at_ms,valid_until_ms,last_irrigation_receipt_id:j.receipt?.receipt_id??null,last_harvest_receipt_id:j.harvest_observations?.at(-1)?.receipt_id??null,irrigation:irrigationFootprint,harvest:harvestFootprint,semantics:'INDEPENDENT_CURRENT_CAPABILITY_RESOURCE_PARTITION_TEST_ONLY',test_only:true,production_hold:true,physical_execution:false,action_authority:false},content_sha256=digest(body),fact_id='capability-partition-'+content_sha256,record={type:'simulated_capability_resource_partition_v1',payload:{...body,content_sha256}};
   await infrastructure.writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING',[fact_id,new Date(observed_at_ms).toISOString(),'test-only/independent-capability-resource-partition/v1',JSON.stringify(record)]);
   const back=(await infrastructure.readerPool.query('SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE fact_id=$1 LIMIT 2',[fact_id])).rows;
   return back.length===1&&back[0].source==='test-only/independent-capability-resource-partition/v1'&&new Date(back[0].occurred_at).getTime()===observed_at_ms&&eq(back[0].record_json,record)&&Date.now()<valid_until_ms&&live()&&await serviceCurrent()?{fact_id,content_sha256}:null;
  }catch{return null;}
 }});
}
const requiredKinds=p=>[...(p?.generic_model_approval_ref?['IRRIGATION']:[]),...(p?.generic_harvest_approval_ref?['HARVEST']:[])];
const registration=(registry,kind,profile,policy)=>{try{const r=registry?.[kind];return r?.kind===kind&&Object.entries(flags).every(([k,v])=>r[k]===v)&&fn(r,'supportsPolicy')&&fn(r,'preparePorts')&&r.supportsPolicy({profile,policy:structuredClone(policy)})===true;}catch{return false;}};
const thermalRegistration=(registry,profile,policy)=>{try{const r=registry?.SETTLED_THERMAL;return r?.kind==='SETTLED_THERMAL'&&Object.entries(flags).every(([k,v])=>r[k]===v)&&fn(r,'supportsPolicy')&&fn(r,'prepareSource')&&r.supportsPolicy({profile,policy:structuredClone(policy)})===true;}catch{return false;}};
export function registeredPostSowingCapabilityAdmissionV1(registry,{profile,policy}){const kinds=requiredKinds(policy);return kinds.every(kind=>registration(registry,kind,profile,policy))&&(!kinds.some(k=>registry[k].requiresSettledThermalSource===true)||thermalRegistration(registry,profile,policy));}
const thermalInput=x=>x?.kind==='SETTLED_THERMAL'&&x.status==='PREPARED_READER_ONLY'&&Object.entries(flags).every(([k,v])=>x[k]===v)&&['current','refresh','close','readCurrentSettledThermalHistory','assertCurrentSettledThermalHistory'].every(k=>fn(x,k));
const validIrrigation=x=>x?.kind==='IRRIGATION'&&x.status==='PREPARED_READER_ONLY'&&Object.entries(flags).every(([k,v])=>x[k]===v)&&fn(x,'current')&&fn(x,'refresh')&&fn(x,'close')&&fn(x,'latestObservationRef')&&x.planning?.mode==='TEST_ONLY'&&fn(x.planning,'readSimulatedResources')&&
 x.sources?.mode==='TEST_ONLY'&&x.sources.retained_only===true&&fn(x.sources.basis,'select')&&fn(x.sources.basis,'retained')&&fn(x.sources,'assertCurrent')&&fn(x.sources,'readProductionScienceInputsInTransaction')&&
 fn(x.ports,'resolveVirtualInputs')&&fn(x.ports,'applyModeledReceipt')&&fn(x.ports,'confirmModeledReceiptEffect')&&fn(x.ports.virtual,'grantCurrent');
const validHarvest=x=>x?.kind==='HARVEST'&&x.status==='PREPARED_READER_ONLY'&&Object.entries(flags).every(([k,v])=>x[k]===v)&&fn(x,'current')&&fn(x,'refresh')&&fn(x,'close')&&fn(x,'latestObservationRef')&&x.planning?.mode==='TEST_ONLY'&&fn(x.planning,'readSimulatedResources')&&
 ['readCurrentQualifications','readCurrentSelection','runClaim','emitCommittedRaw','observationCurrent'].every(k=>fn(x.harvestModel,k))&&['grantCurrent','windowCurrent','stateCurrent','runCurrent'].every(k=>fn(x.harvestModel.current,k))&&Array.isArray(x.harvestModel.observation?.bindings)&&x.harvestModel.observation.bindings.length>0&&!!x.harvestModel.observation.db;
// One original, independently verified sowing-settlement result per invocation.
// The normal host supplies its freshly read seed proof with that exact origin;
// legacy registrations still perform the independent seed read below. This
// is not a cross-invocation cache, nor a substitute for the final P/current
// checks or the native raw fact/identity checks in the downstream consumers.
export async function readPostSowingHistoricalSettlementV1({consent,live,serviceCurrent,readSettledSowingOrigin,readSettledSowingOriginWithProof,readModeledSowingEffectProof,readModeledJointPEffectCurrent}){
 if(!live())return null;
 const paired=typeof readSettledSowingOriginWithProof==='function';
 const exact=paired?await readSettledSowingOriginWithProof():null;
 const v=paired?exact?.origin:await readSettledSowingOrigin(),scope=consent.scope;
 if(!v||v.test_only!==true||v.physical_execution!==false||v.modeled_seed_placement_effect_verified!==true||!v.receipt?.prepared||v.receipt.prepared.program_fact_id!==scope.program_fact_id||v.receipt.prepared.approval_ref!==consent.approval_ref||consent.generic_joint_side_band_p_approval_ref&&v.modeled_p_placement_effect_verified!==true||!await serviceCurrent())return null;
 const seed=paired?exact?.proof:await readModeledSowingEffectProof(v.receipt);
 if(!seed||seed.sowing_receipt_id!==v.receipt.receipt_id||seed.sowing_effect_ref!==v.sowing_effect_ref||seed.sowing_effect_sha256!==v.sowing_effect_sha256||paired&&seed.sowing_effect_retained_at_ms!==v.sowing_effect_retained_at_ms||consent.generic_joint_side_band_p_approval_ref&&await readModeledJointPEffectCurrent(v.receipt)!==true||!live())return null;
 return {origin:v,receipt:v.receipt,proof:seed};
}
export function createManagerLocalPostSowingCapabilityPortsV1({registry,infrastructure,profile,consent,current,serviceCurrent,readPolicy,readAdmission,installation,service,readSettledSowingOrigin,readSettledSowingOriginWithProof,readCurrentProgram,readCurrentThermalIdentity,readCurrentHarvestIdentity,readCurrentPhenologyCropIdentity,readCurrentSnapshot,readCurrentSeasonJournal,readCurrentSeasonResources,readModeledSowingEffectProof,readModeledJointPEffectCurrent}){
 const scope=consent.scope,required=requiredKinds(consent),pool=infrastructure.readerPool,workers={},attempted={},closedKinds=new Set();let closed=false,settled=null,settledCurrent=false,originReader=null,thermal=null,thermalAttempt=0,latest=null,running=null,announcedIrrigationReady=null;
 const live=()=>!closed&&current()&&Date.now()<consent.valid_until_ms;
 const thermalLive=()=>{try{return !!thermal&&settledCurrent&&live()&&thermalRegistration(registry,profile,readAdmission()?.modeled_work)&&thermal.current()===true;}catch{return false;}};
 const thermalView=Object.freeze({readCurrentSettledThermalHistory:(...args)=>thermalLive()?thermal.readCurrentSettledThermalHistory(...args):deny(),assertCurrentSettledThermalHistory:(...args)=>thermalLive()&&thermal.assertCurrentSettledThermalHistory(...args)===true});
 // No absent worker can supply authority, resources, source or work.
 // Fail closed before expensive full current proof reads when there is
 // not even a prepared/settled worker; every actual worker still rechecks
 // all existing original current scope/owner/source gates.
 const active=k=>{try{return !!workers[k]&&settledCurrent&&!!settled&&live()&&registration(registry,k,profile,readAdmission()?.modeled_work)&&(!registry[k].requiresSettledThermalSource||thermalLive())&&workers[k].current()===true?workers[k]:null;}catch{return null;}};
 const settledNow=()=>!!settled&&live();
 // Seed history must remain independent of any pending harvest-only grant.
 const historicalSettlement=()=>readPostSowingHistoricalSettlementV1({consent,live,serviceCurrent,readSettledSowingOrigin,readSettledSowingOriginWithProof,readModeledSowingEffectProof,readModeledJointPEffectCurrent});
 const historicalCurrent=async()=>(await historicalSettlement())?.origin??null;
 const readCurrentSowingSettlement=async()=>{const x=await historicalSettlement();return x&&live()?{receipt:structuredClone(x.receipt),proof:structuredClone(x.proof)}:null;};
 async function refreshThermal(){
  if(!live()||!settledCurrent||!thermalRegistration(registry,profile,readAdmission()?.modeled_work))return;
  if(!thermal&&Date.now()-thermalAttempt>=15000){thermalAttempt=Date.now();let x;try{
    x=await registry.SETTLED_THERMAL.prepareSource({infrastructure,profile,consent:structuredClone(consent),current:live,serviceCurrent,readPolicy,readAdmission,installation,service,readCurrentProgram,readCurrentThermalIdentity,readCurrentHarvestIdentity,readCurrentPhenologyCropIdentity,readCurrentSnapshot,readCurrentSeasonJournal,readCurrentOriginalHarvestOrigin:(...a)=>originReader?.(...a)??deny(),readCurrentSowingReceipt:async()=>(await historicalCurrent())?.receipt??null,readCurrentSowingSettlement,readModeledSowingEffectProof,readModeledJointPEffectCurrent});
    if(!thermalInput(x)||!eq(x.scope,scope)||x.approval_ref!==consent.approval_ref||!live()||!await historicalCurrent()){await x?.close?.();return;}
    thermal=x;
   }catch{await x?.close?.();return;}}
  if(thermalLive())return await thermal.refresh();
 }
 const readCurrentCompositeResourceSnapshot=async(tx,sc,cp)=>{
  if(tx!==undefined&&!tx?.query||!live()||!settledCurrent||!eq(sc,scope)||cp?.approval_ref!==consent.approval_ref||cp.program_fact_id!==scope.program_fact_id||!Array.isArray(cp.plan_review?.lines))return null;
  const candidateIds=cp.plan_review.lines.map(x=>x.candidate_id),req={scope:Object.fromEntries(Object.entries(scope).filter(([k])=>k!=='program_fact_id')),program_fact_id:scope.program_fact_id,candidate_ids:candidateIds};
  const parts=[];for(const k of required){const id=k==='IRRIGATION'?'IRRIGATION_REVIEW':'TEST_ONLY_HARVEST_WORK';if(!candidateIds.includes(id))continue;const a=active(k);if(!a||tx!==undefined&&typeof a.planning.readSimulatedResourcesInTransaction!=='function')return null;
   const r=tx===undefined?await a.planning.readSimulatedResources({...req,candidate_ids:[id]}):await a.planning.readSimulatedResourcesInTransaction(tx,{...req,candidate_ids:[id]});if(!r)return null;parts.push(r);
  }
  if(!live()||!settledCurrent)return null;return combineCurrentNativeResourceSnapshotsV1(req,parts);
 };
 const assertCompleteCurrentScope=async(tx,cp,x,endpoint)=>{try{const r=registry?.COMPLETION_SCOPE;if(tx!==undefined&&!tx?.query||!live()||!settledCurrent||r?.kind!=='INDEPENDENT_COMPLETE_MODELED_SCOPE'||!Object.entries(flags).every(([k,v])=>r[k]===v)||!fn(r,'supportsPolicy')||!fn(r,'assertCurrentScope')||r.supportsPolicy({profile,policy:structuredClone(readAdmission()?.modeled_work)})!==true)return false;return await r.assertCurrentScope({tx,checkpoint:cp,exhaustion:x,endpoint,consent:structuredClone(consent),profile,readerPool:pool,readCurrentOriginalHarvestOrigin:(...a)=>originReader?.(...a)??deny(),readCurrentModeledCropEndpoint:(...a)=>active('HARVEST')?.readCurrentModeledCropEndpoint?.(...a)??deny()})===true&&live();}catch{return false;}};
 async function activate(kind){
  if(!required.includes(kind)||!settledNow()||workers[kind]||closedKinds.has(kind)||!registration(registry,kind,profile,readAdmission()?.modeled_work)||registry[kind].requiresSettledThermalSource===true&&!thermalLive())return null;
  if(attempted[kind]&&Date.now()-attempted[kind]<15000)return null;attempted[kind]=Date.now();
  const p=registry[kind];let x;
  try{
   x=await p.preparePorts({infrastructure,profile,consent:structuredClone(consent),current:live,serviceCurrent,readPolicy,readAdmission,installation,service,readCurrentProgram,readCurrentThermalIdentity,readCurrentHarvestIdentity,readCurrentPhenologyCropIdentity,readCurrentSnapshot,readCurrentSeasonJournal,readCurrentSeasonResources,readCurrentCompositeResourceSnapshot,assertCompleteCurrentScope,readCurrentOriginalHarvestOrigin:(...a)=>originReader?.(...a)??deny(),settledThermalSource:thermalLive()?thermalView:null,readSettledSowingOrigin:kind==='HARVEST'?((...a)=>originReader?.(...a)??deny()):historicalCurrent,readCurrentSowingReceipt:async()=>(await historicalCurrent())?.receipt??null,readModeledSowingEffectProof,readModeledJointPEffectCurrent});
   if(!(kind==='IRRIGATION'?validIrrigation(x):validHarvest(x))||!eq(x.scope,scope)||x.approval_ref!==consent.approval_ref||!live()||!await historicalCurrent()){await x?.close?.();return null;}
   workers[kind]=x;if(kind==='HARVEST'&&originReader)x.harvestModel.bindCurrentSettledSowingOriginReader?.(originReader);
   return x;
  }catch{await x?.close?.();return null;}
 }
 const exactObservation=async ref=>{
  if(!id(ref)||!live()||typeof installation.readDeviceBinding!=='function')return null;
  const read=async id=>(await pool.query('SELECT fact_id,occurred_at,record_json FROM public.facts WHERE fact_id=$1 LIMIT 2',[id])).rows;
  const z=await read(ref),r=z[0],j=r?.record_json,p=j?.payload,e=j?.entity,at=new Date(r?.occurred_at).getTime(),h=v=>createHash('sha256').update(v).digest('hex');
  if(z.length!==1||r.fact_id!==ref||e?.tenant_id!==scope.tenant_id||!id(e.device_id)||p?.is_simulated!==true||p.formal_eligible!==false||!Number.isSafeInteger(at)||at<=0||at>Date.now())return null;
  const b=await installation.readDeviceBinding(e.device_id);if(!b||b.device_id!==e.device_id||!Number.isSafeInteger(b.field_bound_ts_ms)||b.field_bound_ts_ms>at)return null;
  // Original raw telemetry identifies tenant/device (not field). Resolve the
  // current exact admitted device binding to this host's field scope instead
  // of dropping every raw harvest trigger or fabricating a field on the row.
  const rawOk=(q,ts,metric,unit,value)=>{const d=q?.record_json?.payload,re=q?.record_json?.entity,hash=h([scope.tenant_id,e.device_id,metric,ts].join('|'));
   return q?.fact_id==='raw_'+hash&&q.record_json.type==='raw_telemetry_v1'&&re?.tenant_id===scope.tenant_id&&re.device_id===e.device_id&&new Date(q.occurred_at).getTime()===ts&&d?.telemetry_id===hash&&d.ts_ms===ts&&d.metric===metric&&d.unit===unit&&d.value===value&&d.is_simulated===true&&d.formal_eligible===false&&d.source_lane==='SIMULATED_DEV_ONLY';};
  if(j.type==='raw_telemetry_v1'){if(!rawOk(r,at,p.metric,p.unit,p.value))return null;}
  else if(j.type==='device_observation_v1'){
   if(!same(e,scope)||p.observed_at_ts_ms!==at||p.dev_source!=='DEVICE_SIMULATOR_V1'||typeof p.source_fact_id!=='string'||ref!=='obs_'+h([scope.tenant_id,scope.field_id,e.device_id,p.metric,at,p.source_fact_id].join('|')))return null;
   const rr=await read(p.source_fact_id);if(rr.length!==1||!rawOk(rr[0],at,p.metric,p.unit,p.value))return null;
  }else return null;
  return live()&&eq(b,await installation.readDeviceBinding(e.device_id))?{ref,at}:null;
 };
 let tickTraceSeq=0;
 async function tick(onIrrigationReady){
  const trace=!!settled,seq=++tickTraceSeq,wall=Date.now(),begin=performance.now(),phases={};let last=begin,result='HOLD';const mark=k=>{const at=performance.now();phases[k]=Math.floor(at-last);last=at;};
  if(trace)try{console.log('LOCAL_MCFT_THERMAL_HOST_START '+JSON.stringify({program_fact_id:scope.program_fact_id,seq,started_at_ms:wall,test_only:true}));}catch{}
  try{
  const v=await historicalCurrent();mark('historical_current');
  if(!v){settledCurrent=false;latest=null;announcedIrrigationReady=null;return null;}
  // Original settled effect cannot be silently substituted with another
  // receipt/source or reproduced after a worker's uncertain outcome.
  if(settled&&(!eq(v.receipt,settled.receipt)||v.sowing_effect_ref!==settled.sowing_effect_ref)){settledCurrent=false;latest=null;announcedIrrigationReady=null;return null;}
  settled=v;settledCurrent=true;
  let thermalRefreshResult;try{thermalRefreshResult=await refreshThermal();}catch{/* independently current model weather missing */}mark('thermal_refresh');
  let found=[];
  for(const k of required){
   // This existing I1 environment cannot prepare a new irrigation worker
   // from an explicitly missing current thermal snapshot. Keep the normal
   // next tick live without consuming its activation retry interval. Existing
   // workers (including HARVEST whose initial prepare only requires the
   // thermal interface) and other independent lanes still run unchanged.
   if(k==='IRRIGATION'&&!workers[k]&&registry[k]?.requiresCurrentThermalForInitialPreparation===true&&thermalRefreshResult===null)continue;
   try{const x=workers[k]??await activate(k);if(!x||!live())continue;
    // The freshly completed thermal refresh belongs to this host tick.
    // Only the harvest producer may use the same exact current snapshot
    // to defer irrelevant preparation; no qualification or work authority.
    const result=await (k==='HARVEST'?x.refresh(thermalRefreshResult):x.refresh()),a=active(k),e=a&&await exactObservation(await a.latestObservationRef());if(e)found.push(e);
    // A valid irrigation source becoming scientifically ready is an
    // independent event on the original observation. Do not wait for a
    // different harvest worker, or require a new sensor fact when the
    // already-present observation first acquires current science.
    if(k==='IRRIGATION'){
     const ready=e&&active(k)&&result?.status==='SCIENTIFIC_CONTEXT_CURRENT_REFERENCE_ONLY'&&result.program_fact_id===scope.program_fact_id&&id(result.world_source_ref)&&typeof result.logical_time==='string'&&result.stageKc?.logical_time===result.logical_time&&result.stageKc.program_fact_id===scope.program_fact_id&&same(result.stageKc.scope,scope)&&/^sha256:[a-f0-9]{64}$/.test(result.stageKc.crop_water_use_sha256??'');
     const report=status=>{try{
      if(result?.status==='SCIENTIFIC_CONTEXT_CURRENT_REFERENCE_ONLY')console.log('LOCAL_I1_CONTEXT_RESULT',
       JSON.stringify({program_fact_id:scope.program_fact_id,logical_time:result.logical_time,status,fresh:null,
        observed_at_ms:Date.now(),test_only:true,action_authority:false}));
     }catch{/* diagnostic only */}};
     if(!ready){announcedIrrigationReady=null;report(e?'READY_BINDING_REJECTED':'READY_OBSERVATION_UNAVAILABLE');continue;}
     const pin=digest([e.ref,result.logical_time,result.world_source_ref,result.stageKc.crop_water_use_sha256,result.single_facility_refill_support_admitted===true]);
     if(pin!==announcedIrrigationReady&&typeof onIrrigationReady==='function'&&live()){
      latest=e;announcedIrrigationReady=pin;onIrrigationReady(e.ref,pin);report('READY_CALLBACK_INVOKED');
     }else report(pin===announcedIrrigationReady?'READY_UNCHANGED':'READY_CALLBACK_UNAVAILABLE');
    }
   }catch{if(k==='IRRIGATION')announcedIrrigationReady=null;/* independent current source unavailable; no action permission */}
  }
  mark('workers');found.sort((a,b)=>b.at-a.at);latest=found[0]??null;result='RETURNED';
  return latest?.ref??null;
  }finally{if(trace)try{console.log('LOCAL_MCFT_THERMAL_HOST_END '+JSON.stringify({program_fact_id:scope.program_fact_id,seq,started_at_ms:wall,observed_at_ms:Date.now(),elapsed_ms:Math.ceil(performance.now()-begin),phases,result,test_only:true}));}catch{}}
 }
 const refresh=onIrrigationReady=>running??(running=tick(onIrrigationReady).finally(()=>{running=null;}));
 // Deliberately empty native bindings when the independently registered
 // harvest worker has no current source. No fake installation or model world.
 const harvestModel={
  bindCurrentSettledSowingOriginReader(r){originReader=typeof r==='function'?r:null;active('HARVEST')?.harvestModel.bindCurrentSettledSowingOriginReader?.(r);},
  seasonCompletionEvidence:{readCurrent:(...a)=>active('HARVEST')?.harvestModel.seasonCompletionEvidence?.readCurrent(...a)??deny(),assertCurrent:(...a)=>active('HARVEST')?.harvestModel.seasonCompletionEvidence?.assertCurrent(...a)??Promise.resolve(false),
   readCurrentCompositeResourceSnapshot:(...a)=>readCurrentCompositeResourceSnapshot(...a),
   // Preserve the independent worker's optional operating scope. Its
   // configured presence remains visible on source/owner withdrawal; only
   // the original active worker may read or assert a current voucher.
   get operatingVoucher(){return workers.HARVEST?.harvestModel.seasonCompletionEvidence?.operatingVoucher?{readCurrent:(...a)=>active('HARVEST')?.harvestModel.seasonCompletionEvidence?.operatingVoucher?.readCurrent(...a)??deny(),assertCurrent:(...a)=>active('HARVEST')?.harvestModel.seasonCompletionEvidence?.operatingVoucher?.assertCurrent(...a)??Promise.resolve(false)}:undefined;}},
  readCurrentHarvestCompletionState:(...a)=>active('HARVEST')?.harvestModel.readCurrentHarvestCompletionState?.(...a)??deny(),
  readCurrentQualificationBlockedByImmaturity:(...a)=>active('HARVEST')?.harvestModel.readCurrentQualificationBlockedByImmaturity?.(...a)??Promise.resolve(false),
  readCurrentQualifications:(...a)=>active('HARVEST')?.harvestModel.readCurrentQualifications(...a)??Promise.resolve([]),
  readCurrentSelection:(...a)=>active('HARVEST')?.harvestModel.readCurrentSelection(...a)??deny(),
  current:{grantCurrent:()=>active('HARVEST')?.harvestModel.current.grantCurrent()===true,windowCurrent:(...a)=>active('HARVEST')?.harvestModel.current.windowCurrent(...a)??Promise.resolve(false),stateCurrent:(...a)=>active('HARVEST')?.harvestModel.current.stateCurrent(...a)??Promise.resolve(false),runCurrent:(...a)=>active('HARVEST')?.harvestModel.current.runCurrent(...a)??Promise.resolve(false),minimumExecutionBudgetMs:(...a)=>active('HARVEST')?.harvestModel.current.minimumExecutionBudgetMs?.(...a)??deny()},
  observationCurrent:()=>active('HARVEST')?.harvestModel.observationCurrent()===true,
  runClaim:(...a)=>active('HARVEST')?.harvestModel.runClaim(...a)??deny(),
  emitCommittedRaw:(...a)=>active('HARVEST')?.harvestModel.emitCommittedRaw(...a)??deny(),
  get observation(){return active('HARVEST')?.harvestModel.observation??{db:pool,bindings:[]};}
 };
 const irrigationPorts={virtual:{clock:Date.now,grantCurrent:(...a)=>active('IRRIGATION')?.ports.virtual.grantCurrent(...a)??Promise.resolve(false)},resolveVirtualInputs:(...a)=>active('IRRIGATION')?.ports.resolveVirtualInputs(...a)??deny(),applyModeledReceipt:async(...a)=>{const w=active('IRRIGATION');if(!w)throw Error('INDEPENDENT_IRRIGATION_SOURCE_UNAVAILABLE');return w.ports.applyModeledReceipt(...a);},confirmModeledReceiptEffect:(...a)=>active('IRRIGATION')?.ports.confirmModeledReceiptEffect(...a)??Promise.resolve(false)};
 // Partition evidence stays a separate registered proof from both actual
 // present typed worker ports. Never infer non-overlap from device names.
 const capabilityCombination={readCurrentPartition:async cp=>{const w=active('IRRIGATION'),h=active('HARVEST');const part=registry?.PARTITION;if(!w||!h||!live()||part?.kind!=='SERIAL_RESOURCE_PARTITION'||!Object.entries(flags).every(([k,v])=>part[k]===v)||!fn(part,'supportsPolicy')||part.supportsPolicy({profile,policy:structuredClone(readAdmission()?.modeled_work)})!==true||!fn(part,'readCurrentPartition'))return null;return await part.readCurrentPartition({checkpoint:cp,consent:structuredClone(consent),profile,infrastructure,current:live,serviceCurrent,readAdmission,readCurrentSeasonJournal,irrigation:w,harvest:h})??null;}};
 async function readResources(req){
  if(!settledCurrent||!settled||!Array.isArray(req?.candidate_ids)||!req.candidate_ids.length)return [];
  // The existing typed workers only supply their own candidate. Do not
  // trigger unrelated resource discovery/authority reads for a candidate
  // the plan did not request. Active typed lanes still receive the exact
  // original request and strict multi-lane reconciliation remains below.
  const requested=required.filter(k=>req.candidate_ids.includes(k==='IRRIGATION'?'IRRIGATION_REVIEW':'TEST_ONLY_HARVEST_WORK'));
  const reads=requested.map(async k=>{const a=active(k);if(!a)return null;try{return await a.planning.readSimulatedResources(req);}catch{return null;}}),parts=(await Promise.all(reads)).filter(Boolean);
  if(!live()||!settledCurrent)return [];
  // A slower independent read may outlive another lane's source. Do not
  // discard an unrelated current resource in the planning projection; the
  // expired lane has no row/quantity, never zero or permission to execute.
  // Conflicting/malformed scope, authority or row identity still denies the
  // entire composite. Strict completion/claim rereads stay unchanged.
  if(parts.some(x=>!eq(x.scope,req.scope)||x.program_fact_id!==req.program_fact_id||x.action_authority!==false||x.physical_execution!==false||x.actual_quantity!==null||!Array.isArray(x.rows)))return parts;
  const rows=parts.flatMap(x=>x.rows);
  if(new Set(rows.map(x=>x.candidate_id)).size!==rows.length||new Set(rows.map(x=>x.resource_ref)).size!==rows.length)return parts;
  const now=Date.now();return parts.filter(x=>!Number.isSafeInteger(x.valid_until_ms)||!Number.isSafeInteger(x.observed_at_ms)||x.observed_at_ms>x.valid_until_ms||now<x.valid_until_ms);
 }
 return {refresh,settled: settledNow,latestObservationRef:()=>settledNow()?latest?.ref??null:null,readResources,currentWaterSources:()=>active('IRRIGATION')?.sources??null,harvestModel:required.includes('HARVEST')?harvestModel:undefined,irrigationPorts:required.includes('IRRIGATION')?irrigationPorts:undefined,capabilityCombination:consent.generic_model_combination_approval_ref?capabilityCombination:undefined,
  close:async()=>{closed=true;latest=null;if(running)await running;for(const k of required){closedKinds.add(k);await workers[k]?.close?.();}await thermal?.close?.();}};
}
