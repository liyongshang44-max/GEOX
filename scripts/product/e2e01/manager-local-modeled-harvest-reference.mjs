// Normal-host, read-only preharvest reference admission. The modeled world
// permit is not third-party source rights and cannot replace original bytes.
// While the original source is missing, this adapter has no READY branch.
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {simulatedScenarioCalendarDigestV1} from '../../../apps/server/src/services/manager_simulated_scenario_calendar_v1.ts';
import {NL_GRAIN_MAIZE_TECHNICAL_HARVEST_SOURCE_V1 as sourceManifest,NL_GRAIN_MAIZE_TECHNICAL_HARVEST_SOURCE_SHA256_V1 as sourceDigest} from '../../../apps/server/src/services/manager_simulated_harvest_reference_v1.ts';
import {SIMULATED_PREHARVEST_RAW_ROLE_METRICS_V1 as roles} from '../../../apps/server/src/services/manager_simulated_harvest_raw_binding_v1.ts';

const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'];
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x);
const same=(a,b,ks=keys)=>ks.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const ms=x=>Number.isSafeInteger(x)&&x>=0;
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED'};
const safe=x=>Object.entries(flags).every(([k,v])=>x?.[k]===v);
const hold=reason=>({status:'HOLD',reason,...flags});

export function prepareManagerLocalModeledHarvestReferenceV1({scope:suppliedScope,consent,calendar,readAdmission,readHarvestSourceAdmission,assertHarvestSourceAdmissionCurrent,readCurrentProgram,clock=Date.now,grantCurrent}={}){
 const scope=structuredClone(suppliedScope),model=structuredClone(consent),c=structuredClone(calendar);
 if(process.env.NODE_ENV==='production'||process.env.MCFT_I1_TEST_ONLY!=='1'||!same(scope,scope)||
  !same(model?.scope,scope)||!id(model?.actor_id)||!id(model?.approval_ref)||!id(model?.owner_ref)||model.reference_only===true||model.test_only!==true||model.production_hold!==true||model.physical_execution!==false||
  !id(model.season_work_approval_ref)||!ms(model.created_at_ms)||!ms(model.valid_until_ms)||model.created_at_ms>=model.valid_until_ms||
  !same(c?.scope,scope,keys.slice(0,6))||c.program_fact_id!==scope.program_fact_id||c.crop_code!=='CORN'||
  ![readAdmission,readHarvestSourceAdmission,assertHarvestSourceAdmissionCurrent,readCurrentProgram,clock,grantCurrent].every(f=>typeof f==='function'))
  throw Error('HARVEST_ISOLATED_REFERENCE_HOST_REQUIRED');
 const calendarHash=simulatedScenarioCalendarDigestV1(c);
 let closed=false;
 function owner(){
  if(closed||grantCurrent()!==true)return null;
  const p=structuredClone(readAdmission()),now=clock(),w=p?.world;
  if(!ms(now)||now<model.created_at_ms||now>=model.valid_until_ms||!same(p?.scope,scope)||p.actor_id!==model.actor_id||
   p.schema!=='geox.local-owner-harvest-reference.v1'||p.decision!=='AUTHORIZE_ISOLATED_PREHARVEST_REFERENCE_ONLY'||p.status!=='ACTIVE'||!safe(p)||
   !id(p.approval_ref)||!id(p.source_approval_ref)||p.approval_ref===p.source_approval_ref||
   [model.approval_ref,model.owner_ref,model.season_work_approval_ref,model.preseason_work_approval_ref].includes(p.approval_ref)||
   [model.approval_ref,model.owner_ref,model.season_work_approval_ref,model.preseason_work_approval_ref].includes(p.source_approval_ref)||
   !ms(p.approved_at_ms)||!ms(p.valid_until_ms)||p.approved_at_ms>now||p.valid_until_ms<=now||
   !w||w.region!=='NL'||w.crop_code!=='CORN'||w.product_type!=='GRAIN_MAIZE'||w.source_manifest_sha256!==sourceDigest)return null;
  return p;
 }
 function sourceCurrent(s,p,now){
  if(!s||!same(s.scope,scope)||s.approval_ref!==p.source_approval_ref||s.mode!=='TEST_ONLY'||s.source_lane!=='SIMULATED_DEV_ONLY'||
   s.production_hold!==true||s.physical_execution!==false||!ms(s.approved_at_ms)||!ms(s.valid_until_ms)||s.approved_at_ms>now||s.valid_until_ms<=now||
   s.kernel_support?.representative!==true||s.kernel_support?.direct_measurement!==true||s.kernel_support?.postharvest!==false||
   s.phenology_support?.representative!==true||s.phenology_support?.direct_observation!==true||s.phenology_support?.postharvest!==false||
   s.kernel_device_id!==s.devices?.kernel||s.phenology_device_id!==s.devices?.phenology)return false;
  const names=Object.keys(roles),ds=names.map(role=>s.devices?.[role]);
  if(!ds.every(id)||new Set(ds).size!==names.length)return false;
  return names.every(role=>{
   const b=c.bindings.filter(b=>roles[role].every(([metric,unit])=>b.observations.some(o=>o.metric===metric&&o.unit===unit)));
   return b.length===1&&b[0].device_id===s.devices[role];
  });
 }
 async function readReference(){
  try{
   const p=owner();if(!p)return hold('HARVEST_REFERENCE_OWNER_ADMISSION_NOT_CURRENT');
   const pin=digest(p),s=structuredClone(await readHarvestSourceAdmission()),now=clock();
   if(!sourceCurrent(s,p,now)||await assertHarvestSourceAdmissionCurrent(s)!==true)return hold('HARVEST_RAW_SUPPORT_ADMISSION_NOT_CURRENT');
   const program=await readCurrentProgram();
   if(program?.source!=='manager/field-program/v1'||program.fact_id!==scope.program_fact_id||
    !same(program.payload,scope,keys.slice(0,6))||program.payload.crop_code!=='CORN'||
    program.payload.targets?.yield_target_basis?.product_type!=='GRAIN_MAIZE')return hold('HARVEST_CURRENT_PROGRAM_OR_PRODUCT_CHANGED');
   const current=owner(),latest=clock();
   if(!current||digest(current)!==pin||!sourceCurrent(s,current,latest)||await assertHarvestSourceAdmissionCurrent(s)!==true||
    !owner()||digest(owner())!==pin||simulatedScenarioCalendarDigestV1(c)!==calendarHash)return hold('HARVEST_REFERENCE_ADMISSION_CHANGED');
   // The current immutable manifest expressly lacks original source bytes;
   // an owner-supplied reference/hash is never independent rights verification.
   // Do not construct SimulatedHarvestSourceAdmissionV1 or support from null
   // provenance, nor upgrade a test-world permission to a provider's rights.
   const w=p.world;
   if(w.source_original_ref!==null||w.source_content_sha256!==null||w.rights_evidence_ref!==null||w.rights_evidence_sha256!==null)
    return hold('HARVEST_UNVERIFIED_SOURCE_PROVENANCE_DENIED');
   if(sourceManifest.source_content_sha256===null)
    return hold('HARVEST_SOURCE_ORIGINAL_OR_RIGHTS_NOT_ESTABLISHED');
   // Future lawful originals require a separate verified evidence admission;
   // even changing the manifest cannot make this read-only adapter grant it.
   return hold('HARVEST_SOURCE_INDEPENDENT_RIGHTS_VERIFICATION_REQUIRED');
  }catch{return hold('HARVEST_REFERENCE_ADMISSION_READ_FAILED');}
 }
 return {readReference,close(){closed=true;}};
}

// Generic normal-host provider seam, entirely independent of the old NL
// scenario. Source/identity/world readers are separate current admissions;
// the normal product selects a candidate and owns all claims/effect custody.
import {createHash} from 'node:crypto';
import {projectManitobaSimulatedHarvestWindowV1,verifyManitobaHarvestOriginalsV1,MANITOBA_HARVEST_RAW_ROLE_METRICS_V1,MANITOBA_GRAIN_HARVEST_SOURCE_DIGEST_V1} from '../../../apps/server/src/services/manager_simulated_manitoba_harvest_window_v1.ts';
import {validateObservedSimulatedMeasureReceiptIntegrityV1} from '../../../apps/server/src/services/manager_simulated_measure_receipt_v1.ts';
import {validateSimulatedHarvestDeviceEffectV1,prepareSimulatedHarvestDeviceEffectV1} from '../../../apps/server/src/services/manager_simulated_harvest_device_effect_v1.ts';
import {validateSimulatedHarvestObservationIntegrityV1} from '../../../apps/server/src/services/manager_simulated_harvest_observation_v1.ts';
import {validEngineeringWorkQualificationV1} from '../../../apps/server/src/domain/program/manager_autonomous_season_plan_v1.ts';
import {ingestTelemetryV1} from '../../../apps/server/src/services/telemetry_ingest_service_v1.ts';
const mflags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false};
const same6=(a,b)=>same(a,b,keys.slice(0,6));
const sha=s=>createHash('sha256').update(s).digest('hex');
const isHash=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const goodFlags=x=>Object.entries(mflags).every(([k,v])=>x?.[k]===v);
const signOk=x=>{if(!x)return false;const {content_sha256,...body}=x;return isHash(content_sha256)&&digest(body)===content_sha256;};
const signed=x=>({...x,content_sha256:digest(x)});
const whole=x=>Number.isSafeInteger(x)&&x>=0;
const queryBinding=async(db,s,device_id)=>{const q=await db.query('SELECT field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2 LIMIT 2',[s.tenant_id,device_id]);const r=q.rows[0];return q.rows.length===1&&r.field_id===s.field_id&&(typeof r.bound_ts_ms==='number'||typeof r.bound_ts_ms==='string'&&/^\d+$/.test(r.bound_ts_ms))&&whole(Number(r.bound_ts_ms))?{tenant_id:s.tenant_id,field_id:s.field_id,device_id,bound_at_ms:Number(r.bound_ts_ms)}:null;};
// Verify the existing product-native record identity and hash. This is a
// read side only, not a replacement journal or a synthetic planting receipt.
async function readExistingJournalEvent(db,scope,kind,eventPath,ref){
 const query=`SELECT fact_id,source,record_json FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json->>'type'='fop_autonomous_product_model_test_only_v1' AND ${keys.map((k,j)=>`record_json#>>'{payload,${k}}'=$${j+1}`).join(' AND ')} AND record_json#>>'{payload,kind}'=$8 AND record_json#>>'{payload,body,event,${eventPath}}'=$9 LIMIT 2`;
 const rows=(await db.query(query,[...keys.map(k=>scope[k]),kind,ref])).rows;
 if(rows.length!==1)return null;const r=rows[0],p=r.record_json?.payload,b=p?.body,e=b?.event;
 if(!same(p,scope)||!same(b?.scope,scope)||!id(p.approval_ref)||b.approval_ref!==p.approval_ref||b.test_only!==true||b.action_authority!==false||b.physical_execution!==false||p.kind!==kind||e?.kind!==kind||p.body_sha256!==digest(b))return null;
 const suffix=kind==='WORK_RECEIPT'?e.receipt?.receipt_id:kind==='HARVEST_MODEL_EFFECT'?e.effect?.claim_ref:null;
 if(!suffix||r.fact_id!=='fop_product_model_'+digest([keys.map(k=>scope[k]),p.approval_ref,kind,suffix]))return null;
 return {event:e,approval_ref:p.approval_ref};
}
// Read the original durable same-consent model lineage. Never promote a
// returned capacity or an unresolved model claim into a completed batch.
export async function readRegisteredBHarvestJournalV1(db,{scope,consent,initial_state,clock=Date.now}){
 try{
  const events=await db.query(`SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json->>'type'='fop_autonomous_product_model_test_only_v1' AND ${keys.map((k,j)=>`record_json#>>'{payload,${k}}'=$${j+1}`).join(' AND ')} AND record_json#>>'{payload,kind}' IN ('HARVEST_MODEL_CLAIM','HARVEST_MODEL_EFFECT','HARVEST_OBSERVATION','WORK_CLAIM','WORK_RECEIPT','CLAIM','RECEIPT') LIMIT $8`,[...keys.map(k=>scope[k]),3*consent.generic_harvest_max_operations+1]);
  if(events.rows.length>3*consent.generic_harvest_max_operations||!signOk(initial_state)||!goodFlags(initial_state)||initial_state.revision!==0||!same6(initial_state.scope,scope)||initial_state.program_fact_id!==scope.program_fact_id||!same(scope,consent.scope)||initial_state.world_ref!==consent.generic_harvest_world_ref)return null;
  const decoded=events.rows.map(r=>{const p=r.record_json?.payload,b=p?.body,e=b?.event,k=e?.kind;
   const ref=k==='HARVEST_MODEL_CLAIM'?e.model?.claim?.claim_ref:k==='HARVEST_MODEL_EFFECT'?e.effect?.claim_ref:k==='HARVEST_OBSERVATION'?e.receipt?.receipt_id:null;
   if(!ref||!same(p,scope)||!same(b?.scope,scope)||p.approval_ref!==consent.approval_ref||b.approval_ref!==consent.approval_ref||p.body_sha256!==digest(b)||p.kind!==k||b.test_only!==true||b.action_authority!==false||b.physical_execution!==false||r.fact_id!=='fop_product_model_'+digest([keys.map(k=>scope[k]),consent.approval_ref,k,ref]))throw Error('B_ORIGINAL_JOURNAL_LINEAGE');return e;});
  const claims=decoded.filter(e=>e.kind==='HARVEST_MODEL_CLAIM').map(e=>e.model).sort((a,b)=>a.before_state.revision-b.before_state.revision),
    effects=decoded.filter(e=>e.kind==='HARVEST_MODEL_EFFECT'),observations=decoded.filter(e=>e.kind==='HARVEST_OBSERVATION');
  let state=initial_state,used=0;const batches=[];let pending=false;
  if(new Set(claims.map(c=>c.claim.claim_ref)).size!==claims.length||new Set(claims.map(c=>c.source_event_ref)).size!==claims.length||new Set(effects.map(e=>e.effect.claim_ref)).size!==effects.length||new Set(observations.map(o=>o.model_claim_ref)).size!==observations.length)return null;
  for(const model of claims){
   const c=model.claim,effectRow=effects.find(e=>e.effect.claim_ref===c.claim_ref),observation=observations.find(o=>o.model_claim_ref===c.claim_ref);
   if(pending||!signOk(c)||!goodFlags(c)||!same6(c.scope,scope)||c.program_fact_id!==scope.program_fact_id||c.approval_ref!==consent.approval_ref||model.work_approval_ref!==consent.generic_harvest_approval_ref||model.observation_approval_ref!==consent.generic_harvest_observation_approval_ref||c.world_ref!==consent.generic_harvest_world_ref||c.before_state_sha256!==state.content_sha256||digest(model.before_state)!==digest(state)||!whole(c.max_transfer_kg)||used+c.max_transfer_kg>consent.generic_harvest_max_total_kg||c.started_at_ms>clock())return null;
   if(!effectRow){if(observation)return null;pending=true;continue;}
   const {effect,run}=effectRow,projected=prepareSimulatedHarvestDeviceEffectV1({state,claim:c,window:model.window,run},{grantCurrent:()=>true,windowCurrent:()=>true,claimCurrent:()=>true,stateCurrent:()=>true,runCurrent:()=>true,readCommittedEffect:()=>null});
   if(projected.status!=='SIMULATED_HARVEST_EFFECT_PREPARED'||digest(projected.effect)!==digest(effect)||!validateSimulatedHarvestDeviceEffectV1(effect)||effect.observed_at_ms>clock())return null;
   if(!observation){pending=true;continue;}
   const o=observation.receipt;
   if(!validateSimulatedHarvestObservationIntegrityV1(o)||!same6(o.scope,scope)||o.program_fact_id!==scope.program_fact_id||observation.effect_sha256!==effect.content_sha256||o.batch_ref!==effect.batch_ref||o.device_id!==effect.device_id||o.simulated_grain_mass_kg!==effect.simulated_grain_mass_kg||o.simulated_moisture_pct!==effect.simulated_grain_moisture_pct||o.simulated_observed_at_ms!==effect.observed_at_ms||o.modeled_revenue!==null)return null;
   state=effect.after_state;used+=o.simulated_grain_mass_kg;batches.push({model,effect,receipt:o});
  }
  if(effects.some(e=>!claims.some(c=>c.claim.claim_ref===e.effect.claim_ref))||observations.length!==batches.length||used>consent.generic_harvest_max_total_kg||claims.length>consent.generic_harvest_max_operations)return null;
  return {state,batches,pending,used_kg:used,operation_count:claims.length};
 }catch{return null;}
}
// Await one IN-FLIGHT model device operation. Node timers may wake before
// their requested wall interval (observed 99ms for 100ms). Never round or
// backdate an observation: both actual wall and monotonic clocks must have
// reached the independent source minimum. A current grant/deadline failure
// is terminal for this attempt and never starts another device operation.
export async function waitRegisteredBRouteDeviceElapsedV1({minimum_ms,until,clock=Date.now,monotonic=()=>performance.now(),grantCurrent,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))}){
 const started=clock(),monoStart=monotonic();
 if(!whole(minimum_ms)||minimum_ms<=0||!whole(until)||!whole(started)||!Number.isFinite(monoStart)||typeof grantCurrent!=='function')return {status:'HOLD',reason:'ROUTE_DEVICE_TIME_INPUT_INVALID'};
 while(true){
  const wall=clock(),mono=monotonic(),elapsed=wall-started,monoElapsed=mono-monoStart;
  if(!whole(wall)||!Number.isFinite(mono)||elapsed<0||monoElapsed<0)return {status:'HOLD',reason:'ROUTE_DEVICE_CLOCK_NOT_MONOTONIC'};
  if(grantCurrent()!==true||wall>=until||monoElapsed>=until-started)return {status:'HOLD',reason:'ROUTE_DEVICE_GRANT_OR_WINDOW_ENDED',elapsed_ms:elapsed};
  if(elapsed>=minimum_ms&&monoElapsed>=minimum_ms)return {status:'OBSERVED',device_started_at_ms:started,observed_at_ms:wall};
  const remaining=Math.max(1,Math.ceil(minimum_ms-elapsed),Math.ceil(minimum_ms-monoElapsed));
  if(wall+remaining>=until||monoElapsed+remaining>=until-started)return {status:'HOLD',reason:'ROUTE_DEVICE_WINDOW_INSUFFICIENT',elapsed_ms:elapsed};
  await sleep(remaining);
 }
}
// The independent custody device model runs only against a completed exact
// original batch and current source/device proof. Each stage is observed
// after its own actual elapsed interval and retained once. It never edits
// the original canonical effect state or increases a harvest cap.
export async function retainRegisteredBHarvestRouteBatchV1(batch,{m,a,r,consent,devices,readChain,resolveBindings,assertRouteCurrent,bindingPin,readerPool,writerPool,clock,live,until,routeAttempts}){
   const stageKinds=['TRANSPORT_RECEIVED','DRYING_FINISHED','STORAGE_RECEIVED'];
   const routeId=(b,k)=>'modeled-harvest-route-'+digest([consent.scope,consent.approval_ref,m.world_ref,b.effect.batch_ref,k]);
   const routeState=(q=0)=>({transport_wet_kg:q,wet_receiving_wet_kg:0,dryer_dry_pending_kg:0,stored_dry_kg:0,water_removed_kg:0,reservation_wet_kg:q});
   const routeSource='test-only/independent-harvest-route-observation/v1';const routeHold=(kind,reason,elapsed_ms=null,required_ms=null)=>{console.log('REGISTERED_B_HARVEST_ROUTE_HOLD',JSON.stringify({test_only:true,kind,reason,elapsed_ms,required_ms,physical_execution:false}));return false;};

    if(!m.route_model||!a.source_approvals.route||!live())return routeHold(null,'INDEPENDENT_ROUTE_GRANT_NOT_CURRENT');
    const {effect:e,receipt:o}=batch;if(!validateSimulatedHarvestDeviceEffectV1(e)||!validateSimulatedHarvestObservationIntegrityV1(o)||!same6(e.scope,consent.scope)||!same6(o.scope,consent.scope)||e.program_fact_id!==consent.scope.program_fact_id||o.program_fact_id!==consent.scope.program_fact_id||e.world_ref!==m.world_ref||o.batch_ref!==e.batch_ref||o.simulated_grain_mass_kg!==e.simulated_grain_mass_kg)return routeHold(null,'ORIGINAL_BATCH_SCOPE_OR_EFFECT_INVALID');const wet=e.simulated_grain_mass_kg,moist=e.simulated_grain_moisture_pct,target=m.route_model.target_moisture_pct;
    const solid=wet*(100-moist)/100,dry=moist<=target?wet:Math.floor(solid*100/(100-target));
    // Integer kg source model can represent the physical conservation only
    // where rounded mass remains at least the independent dry solids. Else
    // the route result is unknown; do not invent a quality/loss value.
    if(!whole(dry)||dry<=0||dry>wet||dry<solid||!whole(wet-dry)||wet>m.initial_state.transport_free_kg||wet>m.initial_state.wet_receiving_unreserved_kg||wet>m.initial_state.dryer_unreserved_kg||dry>m.initial_state.dry_storage_unreserved_kg)return routeHold(null,'INDEPENDENT_ROUTE_MASS_OR_CAPACITY_NOT_REPRESENTABLE');
    let prev=null,before=routeState(wet);
    for(const [j,kind] of stageKinds.entries()){
     const id=routeId(batch,kind),device_id=[devices.transport,devices.drying,devices.storage][j],minimum_device_duration_ms=m.route_model.durations_ms[kind],mass_kg=j===0?wet:dry,input_mass_kg=j===2?dry:wet;
     const after=j===0?{...routeState(),wet_receiving_wet_kg:wet,reservation_wet_kg:wet}:j===1?{...routeState(),dryer_dry_pending_kg:dry,water_removed_kg:wet-dry,reservation_wet_kg:wet}:{...routeState(),stored_dry_kg:dry,water_removed_kg:wet-dry};
     const bindings=await resolveBindings(readerPool),binding=bindings?.find(b=>b.device_id===device_id);
     if(!binding||digest(bindings)!==bindingPin||!live())return routeHold(kind,'CURRENT_NATIVE_ROUTE_BINDING_NOT_ESTABLISHED');
     const base={...mflags,scope:consent.scope,consent_ref:consent.approval_ref,approval_ref:a.source_approvals.route,world_ref:m.world_ref,batch_ref:e.batch_ref,receipt_id:o.receipt_id,effect_sha256:e.content_sha256,kind,device_id,mass_kg,quantity_unit:'kg',native_binding_sha256:binding.native_binding_sha256,source_original_sha256:r.source_sha256,previous_stage_ref:prev?.fact_id??null,previous_stage_sha256:prev?.payload.content_sha256??null,before_state:before,after_state:after,minimum_device_duration_ms,input_mass_kg,water_removed_kg:j===1?wet-dry:null};
     const read=async()=>{const rows=(await readerPool.query('SELECT source,record_json,occurred_at FROM public.facts WHERE fact_id=$1 LIMIT 2',[id])).rows;if(!rows.length)return null;const rr=rows[0],p=rr.record_json?.payload,{content_sha256,device_started_at_ms,observed_at_ms,...rest}=p??{};
      return rows.length===1&&rr.source===routeSource&&rr.record_json?.type==='modeled_harvest_route_observation_v1'&&signOk(p)&&digest(rest)===digest(base)&&whole(device_started_at_ms)&&whole(observed_at_ms)&&device_started_at_ms>=(prev?.payload.observed_at_ms??e.observed_at_ms)&&observed_at_ms-device_started_at_ms>=minimum_device_duration_ms&&observed_at_ms<until&&observed_at_ms<=clock()&&new Date(rr.occurred_at).getTime()===observed_at_ms?{fact_id:id,payload:p}:false;};
     let retained=await read();
     if(retained===false)return routeHold(kind,'RETAINED_ROUTE_OBSERVATION_CONFLICT');
     if(!retained){
      if(routeAttempts.has(id)||!await assertRouteCurrent(readerPool)||clock()+minimum_device_duration_ms>=until||!live())return routeHold(kind,'PRE_DEVICE_ROUTE_GRANT_OR_TIME_OR_ATTEMPT_NOT_CURRENT');
      const chain=await readChain(readerPool);if(!chain||chain.pending||!chain.batches.some(b=>b.effect.content_sha256===e.content_sha256&&b.receipt.receipt_id===o.receipt_id))return routeHold(kind,'PRE_DEVICE_ORIGINAL_BATCH_NOT_CURRENT');
      routeAttempts.add(id);const timed=await waitRegisteredBRouteDeviceElapsedV1({minimum_ms:minimum_device_duration_ms,until,clock,grantCurrent:live});
      if(timed.status!=='OBSERVED')return routeHold(kind,timed.reason,timed.elapsed_ms??null,minimum_device_duration_ms);const {device_started_at_ms,observed_at_ms}=timed;
      if(observed_at_ms-device_started_at_ms<minimum_device_duration_ms||observed_at_ms>=until||!live()||!await assertRouteCurrent(readerPool)||clock()>=until)return routeHold(kind,'POST_DEVICE_CURRENT_ROUTE_OR_WINDOW_CHANGED',observed_at_ms-device_started_at_ms,minimum_device_duration_ms);
      const currentChain=await readChain(readerPool);if(!currentChain||currentChain.pending||!currentChain.batches.some(b=>b.effect.content_sha256===e.content_sha256&&b.receipt.receipt_id===o.receipt_id)||!live())return routeHold(kind,'POST_DEVICE_ORIGINAL_BATCH_NOT_CURRENT');
      const payload=signed({...base,device_started_at_ms,observed_at_ms});
      await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING',[id,iso(observed_at_ms),routeSource,JSON.stringify({type:'modeled_harvest_route_observation_v1',payload})]);
      retained=await read();if(!retained||digest(retained.payload)!==digest(payload))return routeHold(kind,'ROUTE_OBSERVATION_READBACK_NOT_EXACT');
      console.log('REGISTERED_B_HARVEST_ROUTE_OBSERVED',JSON.stringify({test_only:true,kind,elapsed_ms:observed_at_ms-device_started_at_ms,mass_kg,physical_execution:false}));
     }
     prev=retained;before=after;
    }return live();
   }
// Next source event comes from an actual native raw storage observation,
// not from the prior claim ID or its proposed quantity. The caller must
// independently verify the completed original previous batch first.
export async function advanceRegisteredBHarvestWorldObservationV1(state,{worldState,prepared,devices,m,readerPool,resolveBindings,emit,clock,live,assertSourceCurrent,readChain,assertRouteComplete}){
    if(!live()||!prepared||state.revision!==worldState.revision+1)return false;const chain=await readChain(readerPool);if(!chain||chain.pending||digest(chain.state)!==digest(state)||digest(chain.batches.at(-1)?.effect.before_state)!==digest(worldState)||await assertRouteComplete(readerPool,chain)!==true)return false;
    const d=devices.storage,bindings=await resolveBindings(readerPool),binding=bindings?.find(b=>b.device_id===d),timestamp=clock(),old=prepared.history.admissions.at(-1);
    if(!binding||digest(bindings)!==prepared.binding_pin||timestamp<=old.wall_observed_at_ms||!live())return false;
    const metrics=MANITOBA_HARVEST_RAW_ROLE_METRICS_V1.storage,values=[state.dry_storage_unreserved_kg,m.raw_role_values.storage[1]],ids=[];
    for(const [j,[metric,unit]] of metrics.entries())ids.push(await emit(d,metric,unit,values[j],timestamp));
    const roleBinding=prepared.calendar.bindings.find(b=>b.device_id===d);if(!roleBinding)return false;ids.push(await emit(d,roleBinding.modeled_day_metric,'ISO_DATE',m.logical_day,timestamp),await emit(d,roleBinding.calendar_sha256_metric,'sha256',simulatedScenarioCalendarDigestV1(prepared.calendar),timestamp));
    const rows=(await readerPool.query('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[ids])).rows;
    const admitted=admitSimulatedScenarioObservationV1({calendar:prepared.calendar,expected_calendar_sha256:simulatedScenarioCalendarDigestV1(prepared.calendar),window:prepared.window,wall_now_ms:clock(),grant_current:live(),as_of_modeled_day:m.logical_day,prior:prepared.history,event:{source_event_ref:ids[0],primary_raw_fact_id:ids[0],device_id:d,modeled_day:m.logical_day,wall_observed_at_ms:timestamp,binding:{tenant_id:prepared.calendar.scope.tenant_id,field_id:prepared.calendar.scope.field_id,device_id:d,bound_at_ms:binding.field_bound_ts_ms},rows,kind:'OBSERVATION'}});
    if(admitted.status!=='ADMITTED'||!live()||!await assertSourceCurrent(readerPool,prepared)||digest(await readChain(readerPool))!==digest(chain))return false;
    const nextEvidence={...prepared,history:admitted.history};
    console.log('REGISTERED_B_HARVEST_WORLD_ADVANCED',JSON.stringify({test_only:true,revision:state.revision,remaining_standing_wet_kg:state.recoverable_standing_wet_kg,source_event_ref:ids[0],physical_execution:false}));return {evidence:nextEvidence,state:structuredClone(state)};
   }
async function readRegisteredBCheckpoint(db,scope,consent_ref){
 const rows=(await db.query(`SELECT fact_id,record_json FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json->>'type'='fop_autonomous_product_model_test_only_v1' AND ${keys.map((k,j)=>`record_json#>>'{payload,${k}}'=$${j+1}`).join(' AND ')} AND record_json#>>'{payload,approval_ref}'=$8 AND record_json#>>'{payload,kind}'='CHECKPOINT' ORDER BY (record_json#>>'{payload,body,event,revision}')::bigint DESC LIMIT 1`,[...keys.map(k=>scope[k]),consent_ref])).rows;
 const r=rows[0],p=r?.record_json?.payload,b=p?.body,e=b?.event;
 if(rows.length!==1||!same(p,scope)||!same(b?.scope,scope)||p.approval_ref!==consent_ref||b.approval_ref!==consent_ref||p.body_sha256!==digest(b)||e?.kind!=='CHECKPOINT'||e.revision!==e.checkpoint?.revision||r.fact_id!=='fop_product_model_'+digest([keys.map(k=>scope[k]),consent_ref,'CHECKPOINT',e.revision]))return null;
 return e.checkpoint;
}
export async function prepareManagerLocalGenericHarvestProviderV1(config){
 const {readerPool,writerPool,consent,current,readCurrentIdentity,readCurrentEvidence,readRetainedOriginals,readWorldState,readObservationPermit,runDevice,readCurrentRun,assertSourceCurrent,readExternalObservedThermal,assertExternalObservedThermalCurrent,readCurrentSourceBundle,readIndependentRunDurationMs,readCurrentHarvestAllowance,readCurrentHarvestCompletionState,seasonCompletionEvidence}=config??{},clock=config?.clock??Date.now;
 const s=structuredClone(consent?.scope),{program_fact_id,...scope}=s??{};
 if(process.env.NODE_ENV==='production'||process.env.MCFT_I1_TEST_ONLY!=='1'||!same(s,s)||consent.test_only!==true||consent.production_hold!==true||consent.physical_execution!==false||consent.harvest_crop_code!=='CORN'||!id(consent.actor_id)||!id(consent.owner_ref)||!id(consent.approval_ref)||!id(consent.generic_harvest_approval_ref)||!id(consent.generic_harvest_observation_approval_ref)||!id(consent.generic_harvest_world_ref)||new Set([consent.approval_ref,consent.owner_ref,consent.generic_harvest_approval_ref,consent.generic_harvest_observation_approval_ref]).size!==4||!whole(consent.generic_harvest_max_total_kg)||consent.generic_harvest_max_total_kg<=0||!readerPool||!writerPool||![current,readCurrentIdentity,readCurrentEvidence,readRetainedOriginals,readWorldState,readObservationPermit,runDevice,readCurrentRun,assertSourceCurrent].every(f=>typeof f==='function'))throw Error('GENERIC_HARVEST_INDEPENDENT_HOST_REQUIRED');
 // Same role verification as existing modeled calendar source; test-only
 // transport can be injected only by an explicitly isolated host. No writer
 // is created by a manager/browser command.
 const checkRoles=async()=>{const sql="SELECT current_database() db,session_user::text sr,current_user::text cr,rolsuper,has_schema_privilege(current_user,'public','CREATE') ddl,has_table_privilege(current_user,'public.facts','INSERT') writing FROM pg_roles WHERE rolname=current_user",[w,r]=(await Promise.all([writerPool.query(sql),readerPool.query(sql)])).map(q=>q.rows[0]);return w?.db==='geox_pv02_i1_test'&&w.sr==='geox_runtime_v1'&&w.cr===w.sr&&w.rolsuper===false&&w.ddl===false&&w.writing===true&&r?.db===w.db&&r.sr==='geox_i1_isolated_reader_v1'&&r.cr===r.sr&&r.rolsuper===false&&r.ddl===false&&r.writing===false;};
 if(!await checkRoles())throw Error('GENERIC_HARVEST_DEDICATED_ROLES_REQUIRED');
 let closed=false,pin=null,listener=null,lastAnnounced=null,sourceHighMs=0,stateHighMs=0;
 const live=()=>!closed&&current()===true&&whole(clock())&&clock()>=consent.created_at_ms&&clock()<consent.valid_until_ms;
 const obs=structuredClone(readObservationPermit());
 const validObs=p=>!!p&&goodFlags(p)&&p.status==='ACTIVE'&&p.purpose==='GENERIC_MODELED_HARVEST_OBSERVATION_TEST_ONLY'&&same(p.scope,s)&&p.actor_id===consent.actor_id&&p.approval_ref===consent.generic_harvest_observation_approval_ref&&p.world_ref===consent.generic_harvest_world_ref&&id(p.device_id)&&typeof p.source==='string'&&p.source.length>0&&p.source.length<=256&&whole(p.approved_at_ms)&&p.approved_at_ms<=clock()&&whole(p.valid_until_ms)&&clock()<p.valid_until_ms&&whole(p.max_age_ms)&&p.max_age_ms>0&&p.max_age_ms<=86400000;
 if(!validObs(obs))throw Error('GENERIC_HARVEST_OBSERVATION_ADMISSION_REQUIRED');
 const observationCurrent=()=>{try{return live()&&validObs(obs)&&digest(readObservationPermit())===digest(obs);}catch{return false;}};
 const observation={db:readerPool,bindings:validObs(obs)?[{scope,program_fact_id,crop_code:'CORN',device_id:obs.device_id,source:obs.source,max_age_ms:obs.max_age_ms,mass_metric:'grain_mass',moisture_metric:'grain_moisture',batch_token_metric:'batch_token'}]:[]};
 async function readInputs(db,expected){
  if(!observationCurrent())return null;const bundle=typeof readCurrentSourceBundle==='function'?await readCurrentSourceBundle(db):null;
  if(typeof readCurrentSourceBundle==='function'&&!bundle)return null;const identity=bundle?bundle.identity:await readCurrentIdentity(db,s);
  if(!identity||!same6(identity.scope,scope)||identity.program_fact_id!==program_fact_id||identity.region!=='CA-MB'||identity.crop_code!=='CORN'||identity.product_type!=='GRAIN_MAIZE')return null;
  const e=bundle?bundle.evidence:await readCurrentEvidence(db,identity),now=clock();
  if(!e||!e.history?.admissions?.length||e.permit?.source_digest!==MANITOBA_GRAIN_HARVEST_SOURCE_DIGEST_V1||[consent.approval_ref,consent.owner_ref,consent.generic_harvest_approval_ref,obs.approval_ref].includes(e.permit.approval_ref)||[consent.approval_ref,consent.owner_ref,consent.generic_harvest_approval_ref,obs.approval_ref].includes(e.window?.approval_ref)||(!bundle&&await assertSourceCurrent(db,e)!==true)||!observationCurrent())return null;
  // Explicit trusted B-origin lane. No historical calendar receipt or
  // product work row is fabricated; current model observations retain the
  // original admission contract. The old prior work-receipt lane is unchanged.
  const sow=e.history.admissions.filter(a=>a.kind==='SOWING_RECEIPT'),external=e.origin_mode==='EXTERNAL_OBSERVED_B';
  if(e.external_origin!==undefined||e.origin_mode!==undefined&&!external||bundle&&!external)return null;
  if(external){
   if(sow.length!==0||typeof readExternalObservedThermal!=='function'||typeof assertExternalObservedThermalCurrent!=='function')return null;
   // Two origin stories for this exact Program cannot silently substitute.
   const prior=await db.query(`SELECT fact_id FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json->>'type'='fop_autonomous_product_model_test_only_v1' AND ${keys.map((k,j)=>`record_json#>>'{payload,${k}}'=$${j+1}`).join(' AND ')} AND record_json#>>'{payload,kind}'='WORK_RECEIPT' AND record_json#>>'{payload,body,event,receipt,prepared,kind}'='SOWING' LIMIT 1`,keys.map(k=>s[k]));
   if(prior.rows.length)return null;
  }else{
   if(sow.length!==1)return null;
   const planted=await readExistingJournalEvent(db,s,'WORK_RECEIPT','receipt,receipt_id',sow[0].sowing_receipt_id),r=planted?.event?.receipt;
   if(!r||!validateObservedSimulatedMeasureReceiptIntegrityV1(r)||r.prepared.kind!=='SOWING'||!same6(r.prepared.scope,scope)||r.prepared.program_fact_id!==program_fact_id||planted.approval_ref!==sow[0].approval_ref||r.prepared.approval_ref!==sow[0].approval_ref||r.prepared.device_id!==sow[0].device_id||r.simulated_observed_at_ms!==sow[0].wall_observed_at_ms||!r.simulated_receipt_refs.every(v=>sow[0].raw_refs.includes(v)))return null;
  }
  const latest=e.history.admissions.at(-1),day=latest.modeled_day,ids=new Set((sow[0]?.raw_refs??[]).map(x=>x.split(':')[0]));
  for(const a of e.history.admissions.filter(a=>a.modeled_day===day))for(const ref of a.raw_refs)ids.add(ref.split(':')[0]);
  const rows=(await db.query('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[[...ids]])).rows;
  if(rows.length!==ids.size)return null;
  for(const ref of sow[0]?.raw_refs??[]){const row=rows.find(x=>x.fact_id===ref.split(':')[0]),p=row?.record_json?.payload;if(!p||ref!==row.fact_id+':'+digest([p.value,p.unit,p.ts_ms]))return null;}
  const bindings=[],latestChecks=[];
  const deviceIds=Object.keys(MANITOBA_HARVEST_RAW_ROLE_METRICS_V1).map(role=>e.permit.devices?.[role]);
  if(!deviceIds.every(id)||new Set(deviceIds).size!==deviceIds.length)return null;
  const boundRows=(await db.query('SELECT device_id,field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=ANY($2::text[])',[scope.tenant_id,deviceIds])).rows;
  if(boundRows.length!==deviceIds.length)return null;
  for(const [role,metrics] of Object.entries(MANITOBA_HARVEST_RAW_ROLE_METRICS_V1)){
   const d=e.permit.devices[role],match=boundRows.filter(r=>r.device_id===d),r=match[0];
   if(match.length!==1||r.field_id!==scope.field_id||!(typeof r.bound_ts_ms==='number'||typeof r.bound_ts_ms==='string'&&/^\d+$/.test(r.bound_ts_ms))||!whole(Number(r.bound_ts_ms))||Number(r.bound_ts_ms)>now)return null;
   bindings.push({tenant_id:scope.tenant_id,field_id:scope.field_id,device_id:d,bound_at_ms:Number(r.bound_ts_ms)});
   const a=e.history.admissions.filter(x=>x.device_id===d&&x.modeled_day===day&&x.primary_metric===metrics[0][0]).at(-1);
   if(!a)return null;for(const [metric] of metrics)latestChecks.push({d,metric,a});
  }
  // Same latest/second row semantics as the per-metric query, with a single
  // statement snapshot for the entire independent current raw set.
  const latestRows=(await db.query(`WITH wanted AS (SELECT * FROM unnest($2::text[],$3::text[]) AS w(device_id,metric)), ranked AS (
   SELECT f.fact_id,f.record_json,w.device_id,w.metric,row_number() OVER (PARTITION BY w.device_id,w.metric ORDER BY f.occurred_at DESC,f.fact_id DESC) AS rn
   FROM wanted w JOIN public.facts f ON f.record_json#>>'{entity,device_id}'=w.device_id AND f.record_json#>>'{payload,metric}'=w.metric
   WHERE f.record_json->>'type'='raw_telemetry_v1' AND f.record_json#>>'{entity,tenant_id}'=$1)
   SELECT fact_id,record_json,device_id,metric,rn FROM ranked WHERE rn<=2`,[scope.tenant_id,latestChecks.map(x=>x.d),latestChecks.map(x=>x.metric)])).rows;
  for(const {d,metric,a} of latestChecks){const matching=latestRows.filter(r=>r.device_id===d&&r.metric===metric),first=matching.find(r=>Number(r.rn)===1),second=matching.find(r=>Number(r.rn)===2);
   if(!a.raw_refs.some(r=>r.startsWith(first?.fact_id+':'))||second?.record_json?.payload?.ts_ms===a.wall_observed_at_ms)return null;}
  if(obs.device_id!==e.permit.devices.equipment||!observationCurrent()||!bundle&&await assertSourceCurrent(db,e)!==true)return null;
  let external_origin,asOf=expected?.wall_as_of_ms??now;
  if(external){try{
   const thermal=bundle?bundle.thermal:await readExternalObservedThermal(db,identity);
   if(!thermal?.source?.external_observed_sowing||!observationCurrent())return null;
   asOf=expected?.wall_as_of_ms??clock();const thermal_input={...thermal,as_of:new Date(asOf).toISOString()};
   if(!bundle&&await assertExternalObservedThermalCurrent(db,thermal_input)!==true||!observationCurrent())return null;
   external_origin={semantics:'EXTERNAL_OBSERVED_B_ORIGIN_TEST_ONLY',thermal_input};
  }catch{return null;}}
  return {sourceEvidence:e,bundle,input:{...e,calendar:e.calendar,history:e.history,window:e.window,permit:e.permit,current_identity:identity,now_ms:asOf,rows,bindings,...(external_origin?{external_origin}:{})}};
 }
 async function sourceProof(db,expected){
  const loaded=await readInputs(db,expected);if(!loaded)return null;const {input:i,sourceEvidence,bundle}=loaded;
  const originals=await readRetainedOriginals();if(!originals||!verifyManitobaHarvestOriginalsV1(originals))return null;
  const w=projectManitobaSimulatedHarvestWindowV1(i,{verifyOriginals:()=>verifyManitobaHarvestOriginalsV1(originals),permitCurrent:()=>observationCurrent(),identityCurrent:()=>observationCurrent(),grantCurrent:observationCurrent,rawCurrent:()=>observationCurrent(),...(i.external_origin?{externalOriginCurrent:o=>observationCurrent()&&digest(o)===digest(i.external_origin)}:{})});
  if(w.status!=='TEST_ONLY_CONDITIONAL_HARVEST_WINDOW'||clock()>=w.valid_until_ms||!observationCurrent()||expected&&digest(w)!==digest(expected))return null;
  if(bundle){const final=await readCurrentSourceBundle(db);if(!final||digest(final)!==digest(bundle)||!observationCurrent())return null;}
  else{if(await assertSourceCurrent(db,sourceEvidence)!==true)return null;if(i.external_origin)try{if(await assertExternalObservedThermalCurrent(db,i.external_origin.thermal_input)!==true)return null;}catch{return null;}}
  return {w,i,source_event_ref:i.history.admissions.at(-1).source_event_ref};
 }
 // Conservative engineering admission from this exact current provider's
 // measured proof latency, not the field's capacity or a new science rule.
 // Each source/state check still reads current evidence; only timing maxima
 // survive across calls under this consent. No replay if a claim is unknown.
 async function source(db,expected){const t=performance.now();try{return await sourceProof(db,expected);}finally{sourceHighMs=Math.max(sourceHighMs,Math.ceil(performance.now()-t));}}
 async function world(db){const t=performance.now();try{return await readWorldState(db,s,consent.generic_harvest_world_ref);}finally{stateHighMs=Math.max(stateHighMs,Math.ceil(performance.now()-t));}}
 const timingEnabled=typeof readIndependentRunDurationMs==='function';
 function executionBudget(w,v){
  if(!timingEnabled||!observationCurrent()||sourceHighMs<=0||stateHighMs<=0)return null;
  const runMs=readIndependentRunDurationMs(w,v),proofMs=sourceHighMs+stateHighMs;
  if(!whole(runMs)||runMs<=0||!whole(proofMs)||proofMs<=0)return null;
  // Full post-claim pipeline: one pin proof, two independent model-device
  // evidence checks, and three effect transaction source/state/run checks,
  // plus durable journal/service/host IO. Conservatively reserve twelve
  // measured source+state proof intervals and a fixed 5s IO margin.
  const budget=runMs+12*proofMs+5000;
  return whole(budget)?{runMs,proofMs,budget}:null;
 }
 const timingHold=(phase,reason,remaining_ms=null,required_ms=null)=>{if(timingEnabled)console.log('REGISTERED_B_HARVEST_HOLD',JSON.stringify({test_only:true,phase,reason,remaining_ms,required_ms}));return null;};
 function validState(v,w){return !!v&&signOk(v)&&goodFlags(v)&&same6(v.scope,scope)&&v.program_fact_id===program_fact_id&&v.world_ref===consent.generic_harvest_world_ref&&v.device_id===w.equipment_device_id&&v.transport_id===w.transport_device_id&&v.wet_receiving_id===w.wet_receiving_device_id&&v.dryer_id===w.dryer_device_id&&v.dry_storage_id===w.dry_storage_device_id&&isHash(v.world_initial_source_sha256)&&v.semantics==='INDEPENDENT_VIRTUAL_RECOVERABLE_STANDING_GRAIN_STOCK_NOT_YIELD_FORECAST'&&whole(v.revision)&&whole(v.observed_at_ms)&&v.observed_at_ms<=clock()&&whole(v.valid_until_ms)&&clock()<v.valid_until_ms&&v.combine_ready===true&&Number.isFinite(v.combine_throughput_kg_per_hour)&&v.combine_throughput_kg_per_hour>0&&[v.recoverable_standing_wet_kg,v.transport_free_kg,v.transport_loaded_kg,v.wet_receiving_unreserved_kg,v.dryer_unreserved_kg,v.dry_storage_unreserved_kg,v.downstream_reserved_kg].every(whole)&&v.transport_free_kg<=w.transport_capacity_kg&&v.wet_receiving_unreserved_kg<=w.wet_receiving_capacity_kg&&v.dryer_unreserved_kg<=w.dryer_capacity_kg&&Number.isFinite(v.simulated_grain_moisture_pct)&&v.simulated_grain_moisture_pct>=0&&Number.isFinite(v.simulated_moisture_uncertainty_pct)&&v.simulated_moisture_uncertainty_pct>=0&&v.simulated_grain_moisture_pct+v.simulated_moisture_uncertainty_pct<=w.moisture_upper_bound_pct;}
 async function select(){
  try{const a=await source(readerPool),now=clock();if(!a)return null;const {w,i,source_event_ref}=a,v=await world(readerPool);if(!validState(v,w)||!observationCurrent())return null;
   const until=Math.min(consent.valid_until_ms,obs.valid_until_ms,w.valid_until_ms,v.valid_until_ms),duration=until-now;
   const allowance=typeof readCurrentHarvestAllowance==='function'?await readCurrentHarvestAllowance(readerPool,v):{remaining_kg:consent.generic_harvest_max_total_kg,remaining_ops:consent.generic_harvest_max_operations};if(!allowance||!whole(allowance.remaining_kg)||!whole(allowance.remaining_ops)||allowance.remaining_kg<=0||allowance.remaining_ops<=0)return null;
   const capacity=Math.floor(Math.min(consent.generic_harvest_max_total_kg,allowance.remaining_kg,v.recoverable_standing_wet_kg,v.transport_free_kg,v.wet_receiving_unreserved_kg,v.dryer_unreserved_kg,v.dry_storage_unreserved_kg,w.wet_route_capacity_kg,v.combine_throughput_kg_per_hour*Math.floor(duration/2)/3600000));
   if(duration<=0||capacity<=0||!whole(capacity)||!observationCurrent())return null;
   const body={scope,program_fact_id,candidate_id:'TEST_ONLY_HARVEST_WORK',kind:'HARVEST_SIMULATION',quantity:capacity,quantity_unit:'KG_HARVEST_CAPACITY',source_ref:'manitoba-'+w.source_digest,source_version:'OPENMB-1-0',review_ref:i.permit.independent_review_ref,evidence_sha256:w.result_sha256,approved_at_ms:now,valid_until_ms:until,window:{start_ms:now,end_ms:until},qualification:'ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC',model_qualification:'MODEL_HARVEST_WINDOW',real_method_qualification:false,source_event_ref,model_work_approval_ref:consent.generic_harvest_approval_ref,harvest_window_sha256:w.result_sha256,harvest_state_sha256:v.content_sha256,harvest_world_ref:v.world_ref,test_only:true,production_hold:true,physical_execution:false,action_authority:false};
   const q={...body,contract_sha256:digest(body)};if(!validEngineeringWorkQualificationV1(q,scope,program_fact_id,now))return null;return {source_event_ref,window:w,before_state:v,q};
  }catch{return null;}
 }
 let refreshing=null;
 async function refresh(){if(refreshing)return refreshing;refreshing=(async()=>{const prior=pin;if(prior&&await pinCurrent(readerPool,prior))return prior;const a=await select();if(!a){pin=null;return null;}pin=a;if(a.source_event_ref!==lastAnnounced&&listener){lastAnnounced=a.source_event_ref;listener(a.source_event_ref);}return a;})();try{return await refreshing;}finally{refreshing=null;}}
 const pinCurrent=async(db,a)=>!!a&&clock()<a.q.valid_until_ms&&observationCurrent()&&!!await source(db,a.window)&&digest(await world(db))===digest(a.before_state)&&observationCurrent();
 const harvestModel={observation,observationCurrent,...(typeof readCurrentHarvestCompletionState==='function'?{readCurrentHarvestCompletionState,...(seasonCompletionEvidence?{seasonCompletionEvidence}:{})}:{}),current:{grantCurrent:observationCurrent,
  ...(timingEnabled?{async minimumExecutionBudgetMs(_tx,w,v){const a=pin;if(!a||digest(w)!==digest(a.window)||digest(v)!==digest(a.before_state)||!observationCurrent())return null;const timing=executionBudget(w,v);if(!timing)return timingHold('PRECLAIM','INDEPENDENT_RUN_TIMING_NOT_CURRENT');return timing.budget;}}:{}),
  async windowCurrent(tx,w){return observationCurrent()&&!!await source(tx,w);},async stateCurrent(tx,state){const v=await world(tx);return observationCurrent()&&digest(v)===digest(state);},async runCurrent(tx,run){return observationCurrent()&&signOk(run)&&goodFlags(run)&&same6(run.scope,scope)&&run.program_fact_id===program_fact_id&&digest(await readCurrentRun(tx,s,run.claim_sha256))===digest(run);}},
  async readCurrentQualifications(sc,p){if(!same6(sc,scope)||p!==program_fact_id)return [];const p0=pin;if(p0&&await pinCurrent(readerPool,p0))return [p0.q];const fresh=await refresh();return fresh&&clock()<fresh.q.valid_until_ms&&observationCurrent()?[fresh.q]:[];},
  async readCurrentSelection(cp){const a=pin,q=cp?.plan_review?.lines?.find(l=>l.candidate_id==='TEST_ONLY_HARVEST_WORK')?.engineering_qualification;if(!a||!same6(cp?.scope,scope)||cp.program_fact_id!==program_fact_id||cp.approval_ref!==consent.approval_ref||cp.source_event_ref!==a?.source_event_ref||q?.contract_sha256!==a.q.contract_sha256||!await pinCurrent(readerPool,a))return null;return {source_event_ref:a.source_event_ref,window:a.window,before_state:a.before_state};},
  async runClaim(claim){if(!pin||!await pinCurrent(readerPool,pin))return timingHold('AFTER_CLAIM','CURRENT_SOURCE_OR_WORLD_PROOF_NOT_ESTABLISHED');if(!signOk(claim)||!goodFlags(claim)||!same6(claim.scope,scope)||claim.program_fact_id!==program_fact_id||claim.approval_ref!==consent.approval_ref||claim.world_ref!==consent.generic_harvest_world_ref||claim.window_sha256!==pin.window.result_sha256||claim.before_state_sha256!==pin.before_state.content_sha256||claim.started_at_ms>clock()||clock()>=claim.latest_finish_ms)return timingHold('AFTER_CLAIM','CLAIM_INTEGRITY_OR_TIME_WINDOW_INVALID');
   if(timingEnabled){const t=executionBudget(pin.window,pin.before_state);if(!t||clock()+t.runMs>=claim.latest_finish_ms)return timingHold('AFTER_CLAIM','INDEPENDENT_RUN_WINDOW_INSUFFICIENT',claim.latest_finish_ms-clock(),t?.runMs??null);}
   const run=await runDevice(structuredClone(claim));if(!run||timingEnabled&&(!whole(run.device_started_at_ms)||run.device_started_at_ms<claim.started_at_ms||run.device_started_at_ms>=run.completed_at_ms)||run.claim_sha256!==claim.content_sha256||run.device_id!==claim.device_id||run.started_at_ms!==claim.started_at_ms||run.completed_at_ms>clock()||run.completed_at_ms<=run.started_at_ms||run.completed_at_ms>=claim.latest_finish_ms||!await harvestModel.current.runCurrent(readerPool,run))return timingHold('AFTER_CLAIM','INDEPENDENT_DEVICE_RUN_UNRESOLVED');return run;},
  async emitCommittedRaw(raw){
   if(!observationCurrent()||!raw||raw.status!=='SIMULATED_HARVEST_RAW_READY'||raw.device_id!==obs.device_id||!id(raw.batch_ref)||!isHash(raw.effect_sha256)||!whole(raw.observed_at_ms)||raw.observed_at_ms>clock())return null;
   // Read the actual previously committed effect, not a callback's asserted
   // mass. Exact original event ID, scope, approval and effect integrity.
   const saved=await readExistingJournalEvent(readerPool,s,'HARVEST_MODEL_EFFECT','effect,content_sha256',raw.effect_sha256),e=saved?.event?.effect;
   if(!e||saved.approval_ref!==consent.approval_ref||!validateSimulatedHarvestDeviceEffectV1(e)||e.batch_ref!==raw.batch_ref||e.device_id!==raw.device_id||e.observed_at_ms!==raw.observed_at_ms||digest(raw.metrics)!==digest([{metric:'batch_token',unit:'batch_ref',value:e.batch_ref},{metric:'grain_mass',unit:'kg',value:e.simulated_grain_mass_kg},{metric:'grain_moisture',unit:'pct',value:e.simulated_grain_moisture_pct}]))return null;
   const b=await queryBinding(readerPool,scope,raw.device_id);if(!b||b.bound_at_ms>raw.observed_at_ms||!observationCurrent())return null;let followup=null;
   for(const metric of raw.metrics){if(!observationCurrent())return null;const req={tenant_id:scope.tenant_id,device_id:raw.device_id,...metric,ts_ms:raw.observed_at_ms};let out;try{out=await ingestTelemetryV1(writerPool,req,{source:obs.source,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id,quality_flags:['OK'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'});}catch(err){if(metric.metric!=='batch_token'||err?.message!=='DEVICE_OBSERVATION_VALUE_NOT_NUMERIC')throw err;}
    const id='raw_'+sha([scope.tenant_id,raw.device_id,metric.metric,raw.observed_at_ms].join('|')),rows=(await readerPool.query('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=$1',[id])).rows,p=rows[0]?.record_json?.payload;if(rows.length!==1||rows[0].source!==obs.source||p?.value!==metric.value||p.metric!==metric.metric||p.unit!==metric.unit||p.ts_ms!==raw.observed_at_ms||p.source_lane!=='SIMULATED_DEV_ONLY'||p.formal_eligible!==false)return null;followup=out?.observation?.fact_id??id;
   }return observationCurrent()?followup:null;
  }};
 const planning={mode:'TEST_ONLY',async readSimulatedResources(req){const a=pin;if(!same6(req.scope,scope)||req.program_fact_id!==program_fact_id||!req.candidate_ids.includes('TEST_ONLY_HARVEST_WORK'))return null;
  if(typeof readCurrentHarvestCompletionState==='function'){const x=await readCurrentHarvestCompletionState(scope,program_fact_id);if(x)return {scope,program_fact_id,source_ref:x.resource_source_ref,observed_at_ms:x.observed_at_ms,valid_until_ms:x.valid_until_ms,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows:[{candidate_id:'TEST_ONLY_HARVEST_WORK',resource_ref:x.world_ref,quantity_unit:'KG_HARVEST_CAPACITY',available_quantity:0,duration_ms:null,windows:[]}]};}
  if(!a||!await pinCurrent(readerPool,a))return null;
  const capacityDuration=Math.ceil(a.q.quantity/a.before_state.combine_throughput_kg_per_hour*3600000),t=executionBudget(a.window,a.before_state);
  if(timingEnabled&&!t)return timingHold('PLANNING','INDEPENDENT_RUN_TIMING_NOT_CURRENT');
  // Include the pre-claim current source/selection/transaction checks in
  // the existing proposed resource window. Its end remains capped by the
  // original source/current consent; do not change the capacity quantity.
  const duration=t?Math.max(capacityDuration,t.budget+6*t.proofMs+5000):capacityDuration;
  if(t&&clock()+duration>=a.q.valid_until_ms)return timingHold('PLANNING','ORIGINAL_AUTHORIZED_WINDOW_INSUFFICIENT',a.q.valid_until_ms-clock(),duration);
  return {scope,program_fact_id,source_ref:'harvest-resource-'+a.before_state.content_sha256,observed_at_ms:a.before_state.observed_at_ms,valid_until_ms:a.q.valid_until_ms,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows:[{candidate_id:'TEST_ONLY_HARVEST_WORK',resource_ref:a.before_state.world_ref,quantity_unit:'KG_HARVEST_CAPACITY',available_quantity:a.q.quantity,duration_ms:duration,windows:[a.q.window]}]};}};
 // Subscription announces only a currently retained source event; timer is
 // an ordinary readiness check, never an operation or stage trigger.
 let timer=null,busy=false;return {harvestModel,planning,refresh,subscribe(notify){if(listener||closed)throw Error('GENERIC_HARVEST_SOURCE_SUBSCRIPTION_INVALID');listener=notify;const tick=async()=>{if(busy||closed)return;busy=true;try{if(typeof readCurrentHarvestCompletionState==='function'){const x=await readCurrentHarvestCompletionState(scope,program_fact_id);if(x){if(lastAnnounced!==x.source_event_ref){lastAnnounced=x.source_event_ref;listener?.(x.source_event_ref);}return;}}if(!pin||!await pinCurrent(readerPool,pin))await refresh();else if(lastAnnounced!==pin.source_event_ref){lastAnnounced=pin.source_event_ref;listener?.(pin.source_event_ref);}}finally{busy=false;}};timer=setInterval(()=>void tick().catch(()=>{}),Math.max(5000,consent.interval_ms));void tick().catch(()=>{});return ()=>{clearInterval(timer);listener=null;};},close(){closed=true;clearInterval(timer);listener=null;pin=null;}};
}

// Explicit independent TEST_ONLY B-world provider registration. This is the
// normal host's existing trusted in-process port, never a browser JSON mode.
// The independent model source supplies its *own* retained external event,
// daily extrema, current raw facts and standing stock. No Plan target, uptake
// science, maturity/stage result, work order or harvest quantity is accepted.
import {createCustomerAdmittedThermalHistoryV1} from './customer-admitted-thermal-history.mjs';
import {validManagerPolygonV1} from '../../../apps/server/src/domain/field/manager_polygon_v1.ts';
import {resolveFieldRegionHintV1} from '../../../apps/server/src/services/field_region_hint_v1.ts';
import {localDate,dateValue} from '../../../apps/server/src/domain/program/manager_corn_thermal_adapter_v1.ts';
import {admitSimulatedScenarioObservationV1} from '../../../apps/server/src/services/manager_simulated_scenario_calendar_v1.ts';
import {readCurrentManagerProgramV1} from '../../../apps/server/src/domain/program/manager_field_program_v1.ts';
import {currentManagerCropSkillV1} from '../../../apps/server/src/domain/program/manager_crop_skill_v1.ts';
import {cropThermalReferencesChangedV1,CROP_THERMAL_METHOD_V1} from '../../../packages/crop-skills/src/index.ts';
import {readManagerSeasonProductionInputsV1} from '../../../apps/server/src/routes/manager_production_inputs_v1.ts';
import {projectGeoxProductionEvidenceV1} from '../../../apps/server/src/domain/agronomy/production-evidence-v1.mjs';
import {selectManagerThermalCultivarIdentityV1} from '../../../apps/server/src/domain/program/manager_season_thermal_progress_v1.ts';
const registrationFlags={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false};
const sourceFlags={...mflags,native_receipt:false};
const roleNames={kernel:'HARVEST_KERNEL',phenology:'HARVEST_PHENOLOGY',access:'HARVEST_ACCESS',weather:'HARVEST_WEATHER',equipment:'HARVEST_EQUIPMENT',risk:'HARVEST_RISK',calibration:'HARVEST_CALIBRATION',transport:'HARVEST_TRANSPORT',reception:'HARVEST_RECEPTION',drying:'HARVEST_DRYING',storage:'HARVEST_STORAGE'};
const roleId=(role)=>'harvest_'+role+'_id';
const exact=(x,ks)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const instant=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const iso=n=>new Date(n).toISOString();
const positive=x=>typeof x==='number'&&Number.isFinite(x)&&x>0;
const sourceIds=x=>typeof x==='string'&&/^TEST_ONLY-[A-Za-z0-9_.:-]{1,100}$/.test(x);
const sourceRefValid=r=>exact(r,['source_ref','source_sha256'])&&id(r.source_ref)&&typeof r.source_sha256==='string'&&/^sha256:[a-f0-9]{64}$/.test(r.source_sha256);
// Owner source admission and original bytes are separate from the ordinary
// generic harvest consent. Strict shape prevents a target/yield/receipt or a
// manager's field notes being smuggled in as source data.
export function readRegisteredBModelSourceV1({readIndependentSourceAdmission,readSourceOriginal,owner,policy,clock=Date.now}){
 try{
  const a=structuredClone(readIndependentSourceAdmission()),now=clock(),r=a?.harvest_review_devices,refs=a?.source_approvals;
  const route=Object.hasOwn(refs??{},'route'),names=['method','review','raw','sowing','weather_archive','thermal','world','run',...(route?['route']:[])];
  if(!exact(a,['schema','decision','status','workspace_approval_ref','generic_harvest_approval_ref','generic_harvest_observation_approval_ref','generic_harvest_world_ref','approved_at_ms','valid_until_ms','model_original','source_approvals','harvest_review_devices',...Object.keys(registrationFlags)])||a.schema!=='geox.local-owner-independent-B-harvest-world.v1'||a.decision!=='AUTHORIZE_INDEPENDENT_B_MODEL_SOURCE_TEST_ONLY'||a.status!=='ACTIVE'||!Object.entries(registrationFlags).every(([k,v])=>a[k]===v)||!owner||owner.status!=='ACTIVE'||owner.reference_only!==false||!Object.entries(registrationFlags).filter(([k])=>k!=='source_lane').every(([k,v])=>owner[k]===v)||digest(owner.modeled_work)!==digest(policy)||owner.approval_ref!==a.workspace_approval_ref||a.generic_harvest_approval_ref!==policy?.generic_harvest_approval_ref||a.generic_harvest_observation_approval_ref!==policy?.generic_harvest_observation_approval_ref||a.generic_harvest_world_ref!==policy?.generic_harvest_world_ref||(!route?policy.generic_harvest_max_operations!==1:!whole(policy.generic_harvest_max_operations)||policy.generic_harvest_max_operations<1||policy.generic_harvest_max_operations>16)||!whole(a.approved_at_ms)||a.approved_at_ms>now||!whole(a.valid_until_ms)||a.valid_until_ms<=now||a.valid_until_ms>Date.parse(owner.expires_at)||!sourceRefValid(a.model_original)||!exact(refs,names)||!exact(r,['purpose','status','approval_ref','installation_approval_ref','resource_approval_ref','devices'])||r.purpose!=='FIELD_SIMULATED_HARVEST_REVIEW_DEVICES_TEST_ONLY'||r.status!=='ACTIVE'||!exact(r.devices,Object.keys(roleNames).map(roleId)))return null;
  const ids=[a.workspace_approval_ref,a.generic_harvest_approval_ref,a.generic_harvest_observation_approval_ref,a.generic_harvest_world_ref,...Object.values(refs),r.approval_ref,r.installation_approval_ref,r.resource_approval_ref,...Object.values(r.devices)];
  if(!ids.every(sourceIds)||new Set(ids).size!==ids.length)return null;
  const bytes=readSourceOriginal(a.model_original.source_sha256.slice(7));if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>1024*1024||sha(bytes)!==a.model_original.source_sha256.slice(7))return null;
  const m=JSON.parse(bytes.toString('utf8')),day=localDate(now,'America/Winnipeg');
  if(!exact(m,['schema','semantics','source_data_class','world_ref','geometry','region','crop_code','product_type','cultivar_id','season_start','season_end','logical_day','local_time_zone','external_sowing_event','daily_extrema','virtual_cultivar_policy','raw_role_values','initial_state','device_run_ms',...(route?['route_model']:[]),...Object.keys(sourceFlags)])||!Object.entries(sourceFlags).every(([k,v])=>m[k]===v)||m.schema!=='geox.independent-virtual-B-harvest-world.v1'||m.semantics!=='INDEPENDENT_EXTERNAL_MODEL_FACTS_NOT_PRODUCTION_OR_PREDICTION'||m.source_data_class!=='VIRTUAL_EXTERNAL_DEVICE_TEST_ONLY'||m.world_ref!==a.generic_harvest_world_ref||m.region!=='CA-MB'||m.crop_code!=='CORN'||m.product_type!=='GRAIN_MAIZE'||!id(m.cultivar_id)||!validManagerPolygonV1(m.geometry)||resolveFieldRegionHintV1(m.geometry)?.country_code!=='CA'||m.local_time_zone!=='America/Winnipeg'||m.logical_day!==day||m.season_start>day||m.season_end<day||dateValue(m.season_start)>dateValue(m.season_end))return null;
  const e=m.external_sowing_event,p=m.virtual_cultivar_policy,s=m.initial_state;
  if(!exact(e,['event_id','operation_kind','result_status','coverage_semantics','event_time_semantics','execution_start','execution_end','observed_at','available_at'])||!id(e.event_id)||e.operation_kind!=='SOWING'||e.result_status!=='COMPLETED'||e.coverage_semantics!=='VIRTUAL_DEVICE_OBSERVED_CURRENT_BOUNDARY_COMPLETION'||e.event_time_semantics!=='SIMULATED_MODEL_LOGICAL_TIME_NOT_ACTUAL_FIELD_TIME'||![e.execution_start,e.execution_end,e.observed_at,e.available_at].every(instant)||e.execution_start>=e.execution_end||e.execution_end>e.observed_at||e.observed_at>e.available_at||Date.parse(e.available_at)>now||localDate(Date.parse(e.execution_start),m.local_time_zone)<m.season_start||localDate(Date.parse(e.execution_end),m.local_time_zone)>=day||!exact(p,['semantics','maturity_gdu','conservative_r5_reference_min_remaining_gdu'])||p.semantics!=='INDEPENDENT_VIRTUAL_CULTIVAR_POLICY_TEST_ONLY_NOT_AGRONOMIC'||!positive(p.maturity_gdu)||!positive(p.conservative_r5_reference_min_remaining_gdu)||p.conservative_r5_reference_min_remaining_gdu>p.maturity_gdu)return null;
  const start=localDate(Date.parse(e.execution_start),m.local_time_zone),n=(dateValue(day)-dateValue(start))/86400000;
  if(!Number.isSafeInteger(n)||n<1||n>732||!Array.isArray(m.daily_extrema)||m.daily_extrema.length!==n||m.daily_extrema.some((d,i)=>!exact(d,['local_date','coverage','min_temp_f','max_temp_f'])||d.local_date!==iso(dateValue(start)+i*86400000).slice(0,10)||d.coverage!=='COMPLETE'||!Number.isFinite(d.min_temp_f)||!Number.isFinite(d.max_temp_f)||d.min_temp_f>d.max_temp_f)||!exact(m.raw_role_values,Object.keys(MANITOBA_HARVEST_RAW_ROLE_METRICS_V1)))return null;
  for(const [role,metrics] of Object.entries(MANITOBA_HARVEST_RAW_ROLE_METRICS_V1)){const v=m.raw_role_values[role];if(!Array.isArray(v)||v.length!==metrics.length||v.some((x)=>!['string','boolean','number'].includes(typeof x)||typeof x==='number'&&!Number.isFinite(x)))return null;}
  if(!exact(s,['recoverable_standing_wet_kg','simulated_grain_moisture_pct','simulated_moisture_uncertainty_pct','combine_throughput_kg_per_hour','transport_free_kg','transport_loaded_kg','wet_receiving_unreserved_kg','dryer_unreserved_kg','dry_storage_unreserved_kg','downstream_reserved_kg','combine_ready'])||![s.recoverable_standing_wet_kg,s.transport_free_kg,s.transport_loaded_kg,s.wet_receiving_unreserved_kg,s.dryer_unreserved_kg,s.dry_storage_unreserved_kg,s.downstream_reserved_kg].every(whole)||!Number.isFinite(s.simulated_grain_moisture_pct)||!Number.isFinite(s.simulated_moisture_uncertainty_pct)||s.simulated_grain_moisture_pct<0||s.simulated_grain_moisture_pct>100||s.simulated_moisture_uncertainty_pct<0||!positive(s.combine_throughput_kg_per_hour)||typeof s.combine_ready!=='boolean'||!whole(m.device_run_ms)||m.device_run_ms<100||m.device_run_ms>300000)return null;
  if(route){const d=m.route_model;
   if(!exact(d,['semantics','durations_ms','target_moisture_pct'])||d.semantics!=='INDEPENDENT_VIRTUAL_REMAINING_HARVEST_ROUTE_MODEL_TEST_ONLY'||!exact(d.durations_ms,['TRANSPORT_RECEIVED','DRYING_FINISHED','STORAGE_RECEIVED'])||!Object.values(d.durations_ms).every(v=>whole(v)&&v>=100&&v<=300000)||!Number.isFinite(d.target_moisture_pct)||d.target_moisture_pct<0||d.target_moisture_pct>15||d.target_moisture_pct!==m.raw_role_values.drying[2]||s.transport_loaded_kg!==0||s.downstream_reserved_kg!==0)return null;
  }
  return {a,m,source_sha256:a.model_original.source_sha256.slice(7),admission_sha256:digest(a)};
 }catch{return null;}
}
// Explicit trusted registration; no default host/CLI registration or new
// endpoint. Installation uses the original native manager connection port.
export function createManagerLocalRegisteredBHarvestProviderV1({readProductOwnerAdmission,readIndependentSourceAdmission,readSourceOriginal,readRetainedOriginals,clock=Date.now}={}){
 if(process.env.NODE_ENV==='production'||![readProductOwnerAdmission,readIndependentSourceAdmission,readSourceOriginal,readRetainedOriginals,clock].every(f=>typeof f==='function'))throw Error('REGISTERED_B_OWNER_SOURCE_REQUIRED');
 let ownerRead=readProductOwnerAdmission,installed,profilePin,sourcePin=null,closed=false;
 const active=(profile,policy)=>{const owner=ownerRead?.(),r=readRegisteredBModelSourceV1({readIndependentSourceAdmission,readSourceOriginal,owner,policy,clock});return !closed&&r&&(!sourcePin||r.admission_sha256===sourcePin.admission_sha256&&r.source_sha256===sourcePin.source_sha256)&&(!profilePin||digest(profile.scope)===digest(profilePin.scope)&&profile.field_id===profilePin.field_id&&profile.subject===profilePin.subject)?r:null;};
 const registration={...registrationFlags,origin_mode:'EXTERNAL_OBSERVED_B',grantCurrent({profile,policy,readAdmission}){return !!active(profile,policy);},
  async prepareInstallation({infrastructure,profile,readPolicy,readAdmission}){
   if(installed||closed||typeof readAdmission!=='function'||digest(readAdmission())!==digest(readProductOwnerAdmission()))throw Error('REGISTERED_B_INSTALLATION_NOT_FRESH');ownerRead=readAdmission;profilePin=structuredClone(profile);const owner=ownerRead(),r=active(profile,owner?.modeled_work);if(!r)throw Error('REGISTERED_B_SOURCE_NOT_ADMITTED');sourcePin=r;
   const {prepareManagerLocalHarvestReviewDevicesV1}=await import('./manager-local-simulated-devices.mjs');
   installed=await prepareManagerLocalHarvestReviewDevicesV1({...infrastructure,profile,readAdmission:()=>{const a=ownerRead(),src=active(profile,a?.modeled_work);return src?{...a,harvest_review_devices:src.a.harvest_review_devices,...(src.m.route_model?{harvest_route_source_admission:src.a}:{})}:null;}});
   if(!installed||!active(profile,ownerRead()?.modeled_work))throw Error('REGISTERED_B_INSTALLATION_NOT_CURRENT');return {...installed,device_ids:Object.values(r.a.harvest_review_devices.devices)};
  },
  async preparePorts({infrastructure,profile,consent,current,readPolicy,readCurrentProgram,readCurrentThermalIdentity,installation,service}){
   const {readerPool,writerPool}=infrastructure,r=active(profile,ownerRead()?.modeled_work),{program_fact_id,...scope}=consent.scope;
   if(!r||!installed||!installation||typeof installation.readDeviceBinding!=='function'||typeof service?.reader?.getCredential!=='function'||typeof service?.reader?.authority?.authorize!=='function'||typeof readPolicy!=='function'||!current())throw Error('REGISTERED_B_SOURCE_HOST_NOT_CURRENT');
   const {a,m}=r,devices=Object.fromEntries(Object.keys(roleNames).map(role=>[role,a.harvest_review_devices.devices[roleId(role)]])),until=Math.min(consent.valid_until_ms,a.valid_until_ms),actor_id=consent.actor_id;
   let released=false,prepared=null,sourceBusy=false,timer=null,thermalRow=null,thermalInput=null,worldState=null,initialWorldState=null,lastHold=null;const originals=new Map(),runRefs=new Set(),routeAttempts=new Set();
   const live=()=>!released&&current()===true&&clock()<until&&!!active(profile,ownerRead()?.modeled_work);
   const authority=service.reader.authority,credential=service.reader.getCredential,serviceToken=await credential();
   const programAuth=await authority.authorize(serviceToken,scope.field_id,'READ_FIELD_PROGRAM'),seedAuth=await authority.authorize(serviceToken,scope.field_id,'READ_PRODUCTION_INPUTS');
   const content=(ref,obj)=>{const b=Buffer.from(JSON.stringify(obj)),h=sha(b);originals.set(h,b);return {source_ref:ref,source_sha256:'sha256:'+h};};
   const geometry=async(db)=>{const q=await db.query('SELECT p.polygon_geojson_json,p.updated_ts_ms FROM public.field_index_v1 f JOIN public.field_polygon_v1 p ON p.tenant_id=f.tenant_id AND p.field_id=f.field_id WHERE f.tenant_id=$1 AND f.project_id=$2 AND f.group_id=$3 AND f.field_id=$4',[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id]);const b=q.rows[0],g=typeof b?.polygon_geojson_json==='string'?JSON.parse(b.polygon_geojson_json):b?.polygon_geojson_json,v=String(b?.updated_ts_ms);return q.rows.length===1&&validManagerPolygonV1(g)&&digest(g)===digest(m.geometry)&&/^\d+$/.test(v)?{boundary_version:v,boundary_sha256:digest({geometry:g,updated_ts_ms:v})}:null;};
   // Same trusted saved Program/seed identity, with exact source scope; no
   // comparison to target yield or manually declared planting chronology.
   const checkProgram=async(db,expected)=>{try{
    authority.assertCurrent(programAuth,scope.field_id,'READ_FIELD_PROGRAM');authority.assertCurrent(seedAuth,scope.field_id,'READ_PRODUCTION_INPUTS');
    const g=await geometry(db);if(!g||!live())return null;
    const program=await readCurrentManagerProgramV1(db,programAuth,scope.program_id),p=program?.payload;
    if(program?.fact_id!==program_fact_id||program.source!=='manager/field-program/v1'||!p||!same6(p,scope)||p.crop_code!==m.crop_code||p.targets?.yield_target_basis&&p.targets.yield_target_basis.product_type!==m.product_type||p.status!=='DRAFT')return null;
    const se=(await db.query('SELECT crop,status,start_date::text AS start_date,end_date::text AS end_date FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3',[scope.tenant_id,scope.field_id,scope.season_id])).rows;if(se.length!==1||se[0].status!=='ACTIVE'||se[0].crop!==m.crop_code||se[0].start_date!==m.season_start||se[0].end_date!==m.season_end)return null;
    const skill=await currentManagerCropSkillV1(db,programAuth,p.crop_code);if(!skill||!skill.products?.some(x=>x.product_type===m.product_type)||skill.thermal_method_id!==CROP_THERMAL_METHOD_V1||cropThermalReferencesChangedV1(skill,p.crop_skill_snapshot,p.crop_code))return null;
    const item=await readManagerSeasonProductionInputsV1(db,seedAuth,scope.season_id),fieldScope=Object.fromEntries(keys.slice(0,4).map(k=>[k,scope[k]])),evidence=projectGeoxProductionEvidenceV1({program,decision_cutoff:iso(clock()),mode:'CAPTURE',seasonal:{scope:fieldScope,fact_id:item.current?.fact_id??null,item}}),seed=selectManagerThermalCultivarIdentityV1(program,evidence);
    if(seed.status!=='IDENTITY_ONLY'||seed.cultivar_id!==m.cultivar_id||!live())return null;authority.assertCurrent(programAuth,scope.field_id,'READ_FIELD_PROGRAM');authority.assertCurrent(seedAuth,scope.field_id,'READ_PRODUCTION_INPUTS');
    const i={scope,program_fact_id,region:m.region,crop_code:m.crop_code,product_type:m.product_type,cultivar_id:m.cultivar_id,...g};return expected&&digest(expected)!==digest(i)?null:i;}catch{return null;}};
   const resolveBindings=async(db)=>{const result=[],batch=typeof installation.readDeviceBindings==='function'?await installation.readDeviceBindings(Object.values(devices),db===readerPool?undefined:db):undefined;if(batch!==undefined&&(!Array.isArray(batch)||batch.length!==Object.keys(devices).length))return null;for(const [role,d] of Object.entries(devices)){const b=batch?batch.find(x=>x.device_id===d):await installation.readDeviceBinding(d,db===readerPool?undefined:db);if(!b||b.device_id!==d||b.role!==roleNames[role]||!whole(b.field_bound_ts_ms)||!whole(b.admitted_since_ms)||b.field_bound_ts_ms>=clock()||!isHash(b.native_binding_sha256)||!live())return null;result.push(b);}return result;};
   let admittedIdentity=null,geometryAuth=null,thermalReader=null;
   const currentIdentity=async(db)=>{if(!admittedIdentity||!live())return null;return checkProgram(db,admittedIdentity);};
   // Existing retained source reader sees actual source bytes from this
   // independent source adapter. Current original source admission remains
   // separately required, including exact current native Plan/boundary.
   const createThermal=async(i,p)=>{
    const t={tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id,season_id:scope.season_id,program_fact_id,boundary_version:i.boundary_version,boundary_sha256:i.boundary_sha256},ss={...t,program_id:scope.program_id};
    const common={...sourceFlags,semantics:'EXTERNAL_OBSERVED',source_data_class:'VIRTUAL_EXTERNAL_DEVICE_TEST_ONLY',scope:ss,crop_code:m.crop_code,cultivar_id:m.cultivar_id,region_id:m.region,local_time_zone:m.local_time_zone,source_lane:'SIMULATED_DEV_ONLY'};
    const event={...common,schema:'geox.virtual-external-sowing-event.v1',provider_id:'independent-virtual-external-seeder',source_approval_ref:a.source_approvals.sowing,...m.external_sowing_event};
    const at=iso(clock()),archive={...common,schema:'geox.virtual-external-daily-extrema.v1',provider_id:'independent-virtual-weather-archive',source_approval_ref:a.source_approvals.weather_archive,sowing_event_id:event.event_id,history_semantics:'FIELD_BOUND_HISTORICAL_LOCAL_DAY_EXTREMA_F',days:m.daily_extrema,observed_at:at,available_at:at};
    const observation_ref=content('B-model-source-'+r.source_sha256+'-event',event),archive_ref=content('B-model-source-'+r.source_sha256+'-archive',archive);
    const admission={...sourceFlags,schema:'geox.external-observed-sowing-admission.v1',semantics:'EXTERNAL_OBSERVED',source_data_class:'VIRTUAL_EXTERNAL_DEVICE_TEST_ONLY',scope:ss,provider_id:event.provider_id,source_approval_ref:event.source_approval_ref,archive_provider_id:archive.provider_id,archive_approval_ref:archive.source_approval_ref,observation_ref,archive_ref,valid_from:at,valid_until:iso(until)};
    const refs=(name,obj)=>content('B-model-source-'+name, {source_sha256:r.source_sha256,...obj});
    const raw={scope:t,approval_ref:a.source_approvals.thermal,history_semantics:archive.history_semantics,available_at:at,valid_until:iso(until),local_time_zone:m.local_time_zone,days:m.daily_extrema,history_ref:archive_ref,external_observed_sowing_admission:admission,cultivar_stage_policy:{cultivar_id:m.cultivar_id,policy:{maturity_gdu:m.virtual_cultivar_policy.maturity_gdu,conservative_r5_reference_min_remaining_gdu:m.virtual_cultivar_policy.conservative_r5_reference_min_remaining_gdu},...refs('policy',{policy:m.virtual_cultivar_policy})},stage_qualification:{semantics:'EXACT_FIELD_REGION_CULTIVAR_THERMAL_POLICY',zone_id:'TEST_ONLY-B-virtual-zone',region_id:m.region,crop_code:m.crop_code,cultivar_id:m.cultivar_id,boundary_sha256:i.boundary_sha256,method_id:'CORN_BASE50_DAILY_EXTREMA_CAP86_FLOOR50_V1',stage_system:'CORN_RESIDUAL_TO_MATURITY_MODEL_V1',region_ref:refs('region',{region:m.region}),cultivar_identity_ref:refs('identity',{cultivar:m.cultivar_id}),method_ref:refs('method',{policy:m.virtual_cultivar_policy.semantics}),uncertainty_ref:refs('history',{archive_ref}),available_at:at,valid_from:at,valid_until:iso(until)}};
    thermalRow={scope:t,mode:'TEST_ONLY',actor_id,mapping_version:'fdw-local-mapping-v1',approval_ref:raw.approval_ref,context_sha256:content('B-thermal-context',raw).source_sha256.slice(7),valid_from:at,valid_until:iso(until)};
    thermalReader=createCustomerAdmittedThermalHistoryV1({testOnly:true,subject:profile.subject,readPolicy,readAdmissions:()=>live()?[thermalRow]:[],readContext:h=>originals.get(h),assertAuthority:g=>{try{authority.assertCurrent(g,scope.field_id,'READ_FIELD_GEOMETRY');return live();}catch{return false;}},assertCurrentAdmission:()=>live(),assertExternalObservedSowingCurrent:(g,sc,ad,ev,ar)=>live()&&digest(sc)===digest(t)&&digest(ad)===digest(admission)&&digest(ev)===digest(event)&&digest(ar)===digest(archive),clock});
    const token=await credential();geometryAuth=await authority.authorize(token,scope.field_id,'READ_FIELD_GEOMETRY');const admitted=await thermalReader.read(geometryAuth,t);
    if(!admitted)return false;thermalInput={scope:t,crop_code:m.crop_code,cultivar_id:m.cultivar_id,season_start:m.season_start,season_end:m.season_end,manager_sowing:p.payload.manager_reported_sowing??null,source:admitted,as_of:iso(clock())};return live();
   };
   const emit=async(device_id,metric,unit,value,ts_ms)=>{
    if(!live())throw Error('REGISTERED_B_SOURCE_REVOKED');let out;try{out=await ingestTelemetryV1(writerPool,{tenant_id:scope.tenant_id,device_id,metric,unit,value,ts_ms},{source:'device_simulator_v1',project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id,quality_flags:['OK'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'});}catch(e){if(!['string','boolean'].includes(typeof value)||e?.message!=='DEVICE_OBSERVATION_VALUE_NOT_NUMERIC')throw e;}return 'raw_'+sha([scope.tenant_id,device_id,metric,ts_ms].join('|'));};
   const wait=reason=>{if(lastHold!==reason){lastHold=reason;console.log('REGISTERED_B_HARVEST_SOURCE_WAIT',reason);}return null;};
   async function publish(){
    if(sourceBusy||!live())return;sourceBusy=true;
    try{if(prepared){if(m.route_model)await advanceWorld();return;}
     const p=await readCurrentProgram(),id=await readCurrentThermalIdentity(),i=await checkProgram(readerPool),bindings=await resolveBindings(readerPool);
     if(!i)return wait('CURRENT_PROGRAM_BOUNDARY_OR_SEED_IDENTITY_NOT_ESTABLISHED');if(!bindings)return wait('CURRENT_NATIVE_HARVEST_DEVICE_SET_NOT_ESTABLISHED');
     if(p.fact_id!==program_fact_id||!id||!same6(id.scope,scope)||id.program_fact_id!==program_fact_id||id.crop_code!==m.crop_code||id.cultivar_id!==m.cultivar_id||id.season_start!==m.season_start||id.season_end!==m.season_end||!live())return wait('CURRENT_THERMAL_IDENTITY_OR_SOURCE_NOT_ESTABLISHED');
     admittedIdentity=i;if(!await createThermal(i,p))return wait('EXTERNAL_OBSERVED_ORIGINAL_SOURCE_NOT_ESTABLISHED');
     const calendar={...flags,scope,program_fact_id,crop_code:m.crop_code,scenario_ref:'B-independent-current-observations-'+r.source_sha256,start_day:m.season_start,end_day:m.season_end,bindings:Object.entries(MANITOBA_HARVEST_RAW_ROLE_METRICS_V1).map(([role,metrics])=>({device_id:devices[role],source:'device_simulator_v1',max_age_ms:Math.min(3600000,until-clock()),modeled_day_metric:'scenario_modeled_day',calendar_sha256_metric:'scenario_calendar_sha256',observations:metrics.map(([metric,unit])=>({metric,unit}))}))};
     const hash=simulatedScenarioCalendarDigestV1(calendar),window={...flags,scope,program_fact_id,approval_ref:a.source_approvals.raw,not_before_ms:consent.created_at_ms,valid_until_ms:until};let history=null;
     for(const [role,metrics] of Object.entries(MANITOBA_HARVEST_RAW_ROLE_METRICS_V1)){
      const device_id=devices[role],binding=bindings.find(b=>b.device_id===device_id),ts_ms=clock(),ids=[];if(!binding||ts_ms<=binding.field_bound_ts_ms||ts_ms<binding.admitted_since_ms||!live())return wait('CURRENT_DEVICE_BOUND_TIME_NOT_ESTABLISHED');
      for(const [j,[metric,unit]] of metrics.entries())ids.push(await emit(device_id,metric,unit,m.raw_role_values[role][j],ts_ms));
      ids.push(await emit(device_id,'scenario_modeled_day','ISO_DATE',m.logical_day,ts_ms),await emit(device_id,'scenario_calendar_sha256','sha256',hash,ts_ms));
      const rows=(await readerPool.query('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[ids])).rows,admitted=admitSimulatedScenarioObservationV1({calendar,expected_calendar_sha256:hash,window,wall_now_ms:clock(),grant_current:live(),as_of_modeled_day:m.logical_day,prior:history,event:{source_event_ref:ids[0],primary_raw_fact_id:ids[0],device_id,modeled_day:m.logical_day,wall_observed_at_ms:ts_ms,binding:{tenant_id:scope.tenant_id,field_id:scope.field_id,device_id,bound_at_ms:binding.field_bound_ts_ms},rows,kind:'OBSERVATION'}});if(admitted.status!=='ADMITTED')return wait('CURRENT_RAW_SOURCE_ADMISSION_NOT_ESTABLISHED');history=admitted.history;
     }
     const permit=signed({...mflags,scientific_qualification:'NOT_ESTABLISHED',harvest_schedule_established:false,scope,program_fact_id,region:m.region,crop_code:m.crop_code,product_type:m.product_type,cultivar_id:m.cultivar_id,boundary_sha256:i.boundary_sha256,calendar_sha256:hash,approval_ref:a.source_approvals.method,independent_review_ref:a.source_approvals.review,source_digest:MANITOBA_GRAIN_HARVEST_SOURCE_DIGEST_V1,valid_from_ms:consent.created_at_ms,valid_until_ms:until,qualification:'TEST_ONLY_BOUNDED_TECHNICAL_OPERATION_MODEL',kernel_support:'INDEPENDENT_REPRESENTATIVE_WET_BASIS_PREHARVEST',phenology_support:'INDEPENDENT_REPRESENTATIVE_BLACK_LAYER_PREHARVEST',devices});
     worldState=signed({...mflags,scope,program_fact_id,world_ref:m.world_ref,world_initial_source_sha256:r.source_sha256,device_id:devices.equipment,transport_id:devices.transport,wet_receiving_id:devices.reception,dryer_id:devices.drying,dry_storage_id:devices.storage,semantics:'INDEPENDENT_VIRTUAL_RECOVERABLE_STANDING_GRAIN_STOCK_NOT_YIELD_FORECAST',revision:0,observed_at_ms:clock(),valid_until_ms:until,...m.initial_state});
     const latest=await resolveBindings(readerPool);if(!latest||digest(latest)!==digest(bindings)||!await currentIdentity(readerPool)||!live())return wait('CURRENT_SOURCE_OR_DEVICE_ADMISSION_CHANGED');
     initialWorldState=structuredClone(worldState);prepared={origin_mode:'EXTERNAL_OBSERVED_B',calendar,history,window,permit,logical_as_of:m.logical_day+'T12:00:00.000Z',binding_pin:digest(bindings)};
     console.log('REGISTERED_B_HARVEST_SOURCE_RETAINED',JSON.stringify({test_only:true,program_fact_id,external_event:m.external_sowing_event.event_id,independent_original_sha256:r.source_sha256,current_raw_roles:history.admissions.length,source_lane:'SIMULATED_DEV_ONLY',physical_execution:false}));
    }catch{wait('CURRENT_INDEPENDENT_SOURCE_UNAVAILABLE');}finally{sourceBusy=false;}
   }
   const readCurrentSourceBundle=async(db)=>{try{if(!live()||!prepared||!thermalInput)return null;const b=await resolveBindings(db),identity=await currentIdentity(db);if(!live()||!b||digest(b)!==prepared.binding_pin||!identity||thermalReader.assertCurrent(geometryAuth,thermalInput.scope,thermalInput.source)!==true||!live())return null;return structuredClone({identity,evidence:prepared,thermal:thermalInput});}catch{return null;}};
   const assertSourceCurrent=async(db,e)=>{const bundle=await readCurrentSourceBundle(db);return !!bundle&&digest(e)===digest(bundle.evidence);};
   const readChain=async(db)=>initialWorldState&&live()?readRegisteredBHarvestJournalV1(db,{scope:consent.scope,consent,initial_state:initialWorldState,clock}):null;
   const storageObservation=async(state)=>{const next=await advanceRegisteredBHarvestWorldObservationV1(state,{worldState,prepared,devices,m,readerPool,resolveBindings,emit,clock,live,assertSourceCurrent,readChain,assertRouteComplete:async(db,ch)=>(await routeReview(db,ch))?.complete===true});if(!next)return false;prepared=next.evidence;worldState=next.state;return true;};
   async function assertRouteCurrent(db){
    if(!prepared||!await assertSourceCurrent(db,prepared)||!live()||!verifyManitobaHarvestOriginalsV1(await readRetainedOriginals()))return false;
    // Exact latest current native raw safety/route values, including the
    // independent post-batch stock observation. A newer or altered source
    // does not inherit the prior admitted route permission.
    const checks=[];
    for(const [role,metrics] of Object.entries(MANITOBA_HARVEST_RAW_ROLE_METRICS_V1)){
     const d=devices[role],a=prepared.history.admissions.filter(x=>x.device_id===d&&x.primary_metric===metrics[0][0]).at(-1),cb=prepared.calendar.bindings.find(b=>b.device_id===d);
     if(!a||!cb||clock()-a.wall_observed_at_ms>=cb.max_age_ms)return false;for(const [metric] of metrics)checks.push({d,metric,a});
    }
    const rows=(await db.query(`WITH wanted AS (SELECT * FROM unnest($2::text[],$3::text[]) AS w(device_id,metric)), ranked AS (
      SELECT f.fact_id,f.record_json,w.device_id,w.metric,row_number() OVER(PARTITION BY w.device_id,w.metric ORDER BY f.occurred_at DESC,f.fact_id DESC) AS rn
      FROM wanted w JOIN public.facts f ON f.record_json#>>'{entity,device_id}'=w.device_id AND f.record_json#>>'{payload,metric}'=w.metric WHERE f.record_json->>'type'='raw_telemetry_v1' AND f.record_json#>>'{entity,tenant_id}'=$1)
      SELECT fact_id,record_json,device_id,metric,rn FROM ranked WHERE rn<=2`,[scope.tenant_id,checks.map(x=>x.d),checks.map(x=>x.metric)])).rows;
    for(const {d,metric,a} of checks){const rr=rows.filter(r=>r.device_id===d&&r.metric===metric),r=rr.find(r=>Number(r.rn)===1),second=rr.find(r=>Number(r.rn)===2),p=r?.record_json?.payload;
     if(!p||!a.raw_refs.includes(r.fact_id+':'+digest([p.value,p.unit,p.ts_ms]))||p.ts_ms!==a.wall_observed_at_ms||second?.record_json?.payload?.ts_ms===p.ts_ms)return false;}
    return live();
   }
   const completeRoute=batch=>retainRegisteredBHarvestRouteBatchV1(batch,{m,a,r,consent,devices,readChain,resolveBindings,assertRouteCurrent,bindingPin:prepared.binding_pin,readerPool,writerPool,clock,live,until,routeAttempts});
   const readCurrentHarvestAllowance=async(db,v)=>{const chain=await readChain(db);return chain&&!chain.pending&&digest(chain.state)===digest(v)&&digest(v)===digest(worldState)&&live()?{remaining_kg:consent.generic_harvest_max_total_kg-chain.used_kg,remaining_ops:consent.generic_harvest_max_operations-chain.operation_count}:null;};
   const exhausted=async(db)=>{const chain=await readChain(db);if(!chain||chain.pending||!chain.batches.length||chain.state.recoverable_standing_wet_kg!==0||digest(chain.state)!==digest(worldState)||!await assertRouteCurrent(db))return null;
    const last=prepared.history.admissions.at(-1);if(!last||last.wall_observed_at_ms<chain.state.observed_at_ms||!live())return null;
    return signed({scope,program_fact_id,consent_ref:consent.approval_ref,model_work_approval_ref:consent.generic_harvest_approval_ref,world_ref:m.world_ref,source_event_ref:last.source_event_ref,resource_source_ref:'harvest-resource-'+worldState.content_sha256,last_harvest_state_sha256:worldState.content_sha256,state_revision:worldState.revision,remaining_standing_wet_kg:0,observed_at_ms:last.wall_observed_at_ms,valid_until_ms:until,semantics:'INDEPENDENT_MODELED_HARVEST_STOCK_EXHAUSTED_NOT_AGRONOMIC',test_only:true,production_hold:true,physical_execution:false,action_authority:false});
   };
   const readCurrentHarvestCompletionState=async(sc,p)=>same6(sc,scope)&&p===program_fact_id?exhausted(readerPool):null;
   async function routeReview(db,chain){
    const {readManagerModeledHarvestRouteResourceV1}=await import('../../../apps/server/src/services/manager_simulated_harvest_route_resources_v1.ts');
    return readManagerModeledHarvestRouteResourceV1(db,{scope:consent.scope,consent_ref:consent.approval_ref,actor_id,world_ref:m.world_ref,approval_ref:a.source_approvals.route,source_original_sha256:r.source_sha256,effects:chain.batches.map(b=>b.effect),observations:chain.batches.map(b=>b.receipt),durations_ms:m.route_model.durations_ms,valid_until_ms:until,clock,grantCurrent:live,readDeviceBindings:async(ids,tx)=>{const bs=await resolveBindings(tx??db);return bs?ids.map(d=>bs.find(b=>b.device_id===d)):null;}});
   }
   async function completionBody(db){
    if(!m.route_model||!live())return null;const x=await exhausted(db),chain=await readChain(db),cp=await readRegisteredBCheckpoint(db,consent.scope,consent.approval_ref);
    if(!x||!chain||chain.pending||!cp||cp.state==='STOPPED'||!cp.plan_review?.lines?.length||cp.plan_review.status!=='REFERENCE_ARRANGEMENT'||cp.plan_review.resource_status!=='SIMULATED_RESOURCE_REFERENCE_CURRENT'||cp.plan_review.lines.some(l=>l.status!=='NO_WORK_NEEDED')||cp.plan_review.resource_source_ref!==x.resource_source_ref||digest(cp.plan_review.harvest_exhaustion??null)!==digest(x)||cp.source_event_ref!==x.source_event_ref||!isHash(cp.plan_review.source_science_sha256)||!isHash(cp.plan_review.semantic_sha256))return null;
    const rr=await routeReview(db,chain);if(!rr?.complete||rr.batches.length!==chain.batches.length||!live())return null;
    return {scope:consent.scope,actor_id,consent_ref:consent.approval_ref,world_ref:m.world_ref,approval_ref:a.source_approvals.route,checkpoint_revision:cp.revision,plan_semantic_sha256:cp.plan_review.semantic_sha256,science_sha256:cp.plan_review.source_science_sha256,resource_source_ref:cp.plan_review.resource_source_ref,last_harvest_state_sha256:x.last_harvest_state_sha256,remaining_work_status:'NO_REMAINING_SUPPORTED_WORK_IN_COMPLETE_MODEL_SCOPE',valid_until_ms:Math.min(until,rr.valid_until_ms),semantics:'INDEPENDENT_MODELED_SEASON_COMPLETION_EVIDENCE_NOT_ACTUAL',test_only:true,physical_execution:false,action_authority:false,batches:rr.batches};
   }
   const completionSource='test-only/independent-season-completion/v1',completionId=body=>'modeled-season-completion-'+digest([consent.scope,consent.approval_ref,body.checkpoint_revision,body.plan_semantic_sha256,body.last_harvest_state_sha256]);
   async function readCompletion(db){try{const body=await completionBody(db);if(!body)return null;const id=completionId(body),rows=(await db.query('SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE fact_id=$1 LIMIT 2',[id])).rows,rr=rows[0],p=rr?.record_json?.payload,{content_sha256,observed_at_ms,...f}=p??{};if(rows.length!==1||rr.source!==completionSource||rr.record_json.type!=='modeled_season_completion_evidence_v1'||!signOk(p)||digest(f)!==digest(body)||!whole(observed_at_ms)||observed_at_ms>clock()||clock()>=body.valid_until_ms||new Date(rr.occurred_at).getTime()!==observed_at_ms||!live())return null;return {fact_id:id,evidence:p};}catch{return null;}}
   const seasonCompletionEvidence={readCurrent:(db,sc,ref)=>same(sc,consent.scope)&&ref===consent.approval_ref?readCompletion(db):null,assertCurrent:async(db,id,e)=>{const x=await readCompletion(db);return !!x&&x.fact_id===id&&digest(x.evidence)===digest(e);}};
   async function advanceWorld(){
    const chain=await readChain(readerPool);if(!chain||chain.pending)return;
    if(chain.state.revision>worldState.revision){
     if(chain.state.revision!==worldState.revision+1||!chain.batches.at(-1)||!await completeRoute(chain.batches.at(-1))||!await storageObservation(chain.state))return wait('CURRENT_INDEPENDENT_HARVEST_ROUTE_OR_WORLD_NOT_ESTABLISHED');
    }
    if(worldState.recoverable_standing_wet_kg===0){if(await readCompletion(readerPool))return;const body=await completionBody(readerPool);if(!body||clock()>=body.valid_until_ms||!live())return;const evidence=signed({...body,observed_at_ms:clock()}),id=completionId(body);await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING',[id,iso(evidence.observed_at_ms),completionSource,JSON.stringify({type:'modeled_season_completion_evidence_v1',payload:evidence})]);if(await readCompletion(readerPool))console.log('REGISTERED_B_MODELED_COMPLETION_RETAINED',JSON.stringify({test_only:true,batches:evidence.batches.length,stored_dry_kg:evidence.batches.reduce((n,b)=>n+b.dry_mass_kg,0),actual_harvest_kg:null,physical_execution:false}));}
   }
   const observation={...mflags,scope:consent.scope,actor_id,status:'ACTIVE',purpose:'GENERIC_MODELED_HARVEST_OBSERVATION_TEST_ONLY',approval_ref:consent.generic_harvest_observation_approval_ref,world_ref:m.world_ref,device_id:devices.equipment,source:'device_simulator_v1',approved_at_ms:a.approved_at_ms,valid_until_ms:until,max_age_ms:60000};
   await publish();timer=setInterval(()=>void publish(),Math.max(5000,consent.interval_ms));
   const readCurrentRun=async(db,_s,claimHash)=>{try{const rows=(await db.query("SELECT record_json FROM public.facts WHERE source='test-only/independent-harvest-run/v1' AND record_json#>>'{payload,claim_sha256}'=$1 LIMIT 2",[claimHash])).rows;return live()&&rows.length===1&&same6(rows[0].record_json?.payload?.scope,scope)&&rows[0].record_json.payload.program_fact_id===program_fact_id?rows[0].record_json.payload:null;}catch{return null;}};
   const readIndependentRunDurationMs=(w,v)=>{try{
    if(!live()||!prepared||!worldState||digest(v)!==digest(worldState)||w?.status!=='TEST_ONLY_CONDITIONAL_HARVEST_WINDOW'||w.program_fact_id!==program_fact_id||w.equipment_device_id!==devices.equipment||!same6(w.scope,scope)||clock()>=w.valid_until_ms)return null;
    const start=Date.parse(m.raw_role_values.equipment[1]),end=Date.parse(w.logical_window.end);
    return Number.isFinite(start)&&start>=Date.parse(w.logical_window.start)&&start+m.device_run_ms<end?m.device_run_ms:null;
   }catch{return null;}};
   const deviceHold=(reason,remaining_ms=null,required_ms=null)=>{console.log('REGISTERED_B_HARVEST_HOLD',JSON.stringify({test_only:true,phase:'INDEPENDENT_DEVICE',reason,remaining_ms,required_ms}));return null;};
   return {readCurrentSourceBundle,readIndependentRunDurationMs,...(m.route_model?{readCurrentHarvestAllowance,readCurrentHarvestCompletionState,seasonCompletionEvidence}:{}),readCurrentIdentity:currentIdentity,readCurrentEvidence:async(db)=>prepared&&await assertSourceCurrent(db,prepared)?structuredClone(prepared):null,readRetainedOriginals,readWorldState:async(db)=>prepared&&await assertSourceCurrent(db,prepared)?structuredClone(worldState):null,readObservationPermit:()=>live()?structuredClone(observation):null,
    readExternalObservedThermal:async(db)=>prepared&&await assertSourceCurrent(db,prepared)?structuredClone(thermalInput):null,assertExternalObservedThermalCurrent:async(db,t)=>{try{return prepared&&await assertSourceCurrent(db,prepared)&&digest({...t,as_of:thermalInput.as_of})===digest(thermalInput)&&thermalReader.assertCurrent(geometryAuth,t.scope,t.source)===true;}catch{return false;}},assertSourceCurrent,
    async runDevice(claim){if(!live()||!prepared||!await assertSourceCurrent(readerPool,prepared))return deviceHold('CURRENT_INDEPENDENT_DEVICE_SOURCE_LOST');if(runRefs.has(claim.claim_ref)||!signOk(claim)||claim.program_fact_id!==program_fact_id||!same6(claim.scope,scope)||claim.approval_ref!==consent.approval_ref||claim.world_ref!==m.world_ref||claim.device_id!==devices.equipment )return deviceHold('CLAIM_SCOPE_OR_REPLAY_NOT_CURRENT');if(clock()+m.device_run_ms>=claim.latest_finish_ms)return deviceHold('CURRENT_DEVICE_WINDOW_INSUFFICIENT',claim.latest_finish_ms-clock(),m.device_run_ms);runRefs.add(claim.claim_ref);const deviceStartedAt=clock();await new Promise(resolve=>setTimeout(resolve,m.device_run_ms));const completed_at_ms=clock();if(completed_at_ms-deviceStartedAt<m.device_run_ms||completed_at_ms>=claim.latest_finish_ms||!live()||!await assertSourceCurrent(readerPool,prepared)||clock()>=claim.latest_finish_ms)return deviceHold('POST_DEVICE_CURRENT_WINDOW_OR_SOURCE_LOST',claim.latest_finish_ms-clock(),m.device_run_ms);
     const logical_completed_at=m.raw_role_values.equipment[1]; // independent virtual equipment clock: use elapsed device progress within admitted window, not planned mass
     const logical=iso(Date.parse(logical_completed_at)+(completed_at_ms-deviceStartedAt));if(!instant(logical_completed_at)||logical>=m.raw_role_values.equipment[2])return deviceHold('DEVICE_LOGICAL_WINDOW_ENDED');
     const run=signed({...mflags,scope,program_fact_id,claim_sha256:claim.content_sha256,device_id:claim.device_id,device_run_ref:'B-independent-run-'+claim.claim_ref,started_at_ms:claim.started_at_ms,device_started_at_ms:deviceStartedAt,completed_at_ms,logical_completed_at:logical});
     if(!live()||clock()>=claim.latest_finish_ms)return deviceHold('RUN_RETENTION_WINDOW_ENDED');await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,clock_timestamp(),$2,$3::jsonb) ON CONFLICT(fact_id) DO NOTHING',[run.device_run_ref,'test-only/independent-harvest-run/v1',JSON.stringify({type:'simulated_harvest_device_run_test_only_v1',payload:run})]);const exactRun=digest(await readCurrentRun(readerPool,scope,claim.content_sha256))===digest(run);if(exactRun)console.log('REGISTERED_B_HARVEST_RUN_RETAINED',JSON.stringify({test_only:true,program_fact_id,elapsed_ms:completed_at_ms-deviceStartedAt,completed_at_ms,physical_execution:false}));return exactRun?run:null;},readCurrentRun,
    async close(){released=true;clearInterval(timer);while(sourceBusy)await new Promise(ok=>setTimeout(ok,20));originals.clear();}};
  },close(){closed=true;installed?.close?.();}}
 return Object.freeze(registration);
}
