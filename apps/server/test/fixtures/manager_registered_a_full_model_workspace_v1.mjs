// One independently approved TEST_ONLY source fixture bound to the actual
// new isolated host profile once, before normal device installation. Existing
// normal product roles, worker adapters and manager UI only; no new service.
import assert from 'node:assert/strict';import {readFileSync,writeFileSync,existsSync} from 'node:fs';import {join} from 'node:path';import {createHash} from 'node:crypto';import {isDeepStrictEqual as eq} from 'node:util';
import {digest,stable} from '../../src/domain/field/soil_csv_p2_v1.ts';import {semanticHashV1} from '../../src/domain/twin_runtime/canonical_json_v1.ts';import {projectManagerCurrentModeledGrainScopeV1,MODELED_COMPLETE_GRAIN_ACTIVITIES_V1} from '../../src/domain/agronomy/manager-current-modeled-grain-scope-v1.mjs';
import {createManagerLocalRegisteredCommonDeviceProviderV1,createManagerLocalRegisteredSettledIrrigationCapabilityV1,createManagerLocalRegisteredCapabilityPartitionV1} from '../../../../scripts/product/e2e01/manager-local-post-sowing-capabilities.mjs';
import {createManagerLocalRegisteredAHarvestCapabilityV1,readRegisteredAOriginFromNativeV1,readRegisteredASettledSowingDateV1} from '../../../../scripts/product/e2e01/manager-local-modeled-harvest-reference.mjs';
import {createManagerLocalApprovedASettledEnvironmentFixtureRegistryV1,sealApprovedASettledEnvironmentSourceV1} from '../../../../scripts/product/e2e01/manager-local-approved-A-settled-environment-fixture.mjs';
import {registeredAHarvestFixtureV1,writeRegisteredAHarvestModelFixtureV1} from './manager_registered_a_harvest_model_sources_v1.mjs';
const flags={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false};
const id=x=>typeof x==='string'&&/^TEST_ONLY-[A-Za-z0-9_.:-]{1,100}$/.test(x),sha=x=>createHash('sha256').update(x).digest('hex'),iso=x=>new Date(x).toISOString(),seal=x=>({...x,content_sha256:digest(x)}),signed=x=>{try{const {content_sha256,...body}=x;return digest(body)===content_sha256;}catch{return false;}};
const nativeScope=['tenant_id','project_id','group_id','field_id'];
const four=(profile)=>Object.fromEntries(nativeScope.map(k=>[k,k==='field_id'?profile.field_id:profile.scope[k]]));
const originalRef=(kind)=>kind==='MB_PHENOLOGY'?process.env.GEOX_TEST_A_MB_GROWTH_ORIGINAL:kind==='FAO56_2025'?process.env.GEOX_TEST_A_FAO_REV2025_ORIGINAL:kind==='CAP09_MAPPING'?join(process.cwd(),'docs/digital_twin/mcft/cap_09/GEOX-MCFT-CAP-09-EA9A-THERMAL-LANDMARK-TO-WATER-USE-STAGE-MAPPING-V1.json'):null;
const readReferenceOriginal=kind=>{const path=originalRef(kind);return path?readFileSync(path):null;};
const readHarvestOriginals=async()=>{const dir=process.env.GEOX_TEST_A_HARVEST_ORIGINAL_DIR;assert(dir);return {source:readFileSync(join(dir,'manitoba-harvest.html')),copyright:readFileSync(join(dir,'manitoba-copyright.html')),rights:readFileSync(join(dir,'OpenMB-Information-Data-Use-Licence.pdf')),growth:readReferenceOriginal('MB_PHENOLOGY')};};
// Read the exact independent original sow date. The optional normal-host
// pair was freshly verified by the same original settlement reader; the
// original before/after date and P-effect checks remain independent.
export async function readRegisteredAOriginalSowingDayV1(ctx){try{
 const {receipt,proof,consent,current,serviceCurrent,readCurrentSowingReceipt,readCurrentSowingSettlement,readModeledJointPEffectCurrent,readModeledSowingEffectProof,readCurrentThermalIdentity,infrastructure}=ctx;
 const matched=async()=>{
  if(!current())return false;
  if(typeof readCurrentSowingSettlement==='function'){
   const pair=await readCurrentSowingSettlement();
   return !!pair&&eq(receipt,pair.receipt)&&eq(proof,pair.proof)&&await readModeledJointPEffectCurrent(receipt)===true&&current();
  }
  return eq(receipt,await readCurrentSowingReceipt())&&eq(proof,await readModeledSowingEffectProof(receipt))&&await readModeledJointPEffectCurrent(receipt)===true&&current();
 };
 if(!infrastructure?.readerPool||!current()||!await serviceCurrent()||!proof)return null;
 const db=infrastructure.readerPool,native={receipt,sowing_effect_ref:proof.sowing_effect_ref,sowing_effect_sha256:proof.sowing_effect_sha256,sowing_effect_retained_at_ms:proof.sowing_effect_retained_at_ms,modeled_seed_placement_effect_verified:true,modeled_p_placement_effect_verified:true,test_only:true,physical_execution:false};
 const settle=async t=>await matched()?readRegisteredAOriginFromNativeV1(t,{native,consent,grantCurrent:current}):null;
 // The first settlement verification itself checks the original pair and
 // independently re-reads native evidence. Read identity only after it
 // succeeds. The date reader rechecks settlement before and after its
 // original regional facts; a pair change during identity still fails.
 const settlement=await settle(db);if(!settlement)return null;
 const identity=await readCurrentThermalIdentity();if(!identity)return null;
 const date=await readRegisteredASettledSowingDateV1(db,{settlement,consent,identity,grantCurrent:current,readCurrentSettlement:settle});return date?.modeled_sowing_day??null;
}catch{return null;}}
export async function prepareFullRegisteredAModelWorkspaceFixtureV1({path,originals,registeredSowingProvider,readPrivateJson,readPrivateBytes}){
 assert(process.env.NODE_ENV!=='production'&&process.env.MCFT_I1_TEST_ONLY==='1'&&id(readPrivateJson(join(path,'owner.json'))?.approval_ref));
 // Each check still reads actual private file bytes and verifies exact
 // immutable content. Parse/canonicalize the large independently signed
 // model only once, never accept changed bytes or cache owner authority.
 const readOrig=n=>readPrivateBytes(join(path,n),2*1024*1024),templateBytes=Buffer.from(readOrig('full-model-owner-template.json')),template=JSON.parse(templateBytes),pinnedFiles=new Map();
 const readBig=n=>{try{const b=readOrig(n),pin=pinnedFiles.get(n);return pin&&Buffer.isBuffer(b)&&b.equals(pin.bytes)?structuredClone(pin.value):null;}catch{return null;}};

 assert(signed(template)&&template.schema==='geox.independent-full-A-model-setup.v1'&&template.test_only===true&&template.production_hold===true&&template.physical_execution===false&&template.action_authority===false&&template.valid_until_ms>Date.now());
 const checkTemplate=()=>{try{const b=readOrig('full-model-owner-template.json');return Date.now()<template.valid_until_ms&&Buffer.isBuffer(b)&&b.equals(templateBytes);}catch{return false;}};
 let prepared=false;
 return Object.freeze({...flags,async prepare({profile,owner,readAdmission,readPolicy}){
  assert(!prepared&&checkTemplate());prepared=true;const o=readAdmission(),scope=four(profile),actor_id='fdw_'+profile.subject,policy=o?.modeled_work,until=Date.parse(o.expires_at);
  assert.equal(template.owner_ref,o.approval_ref);assert.equal(owner.approval_ref,o.approval_ref);assert.equal(owner.subject,profile.subject);assert.equal(template.owner_policy_sha256,digest(policy));assert.equal(template.valid_until_ms,until);assert.equal(owner.expires_at,o.expires_at);
  // The original independently signed setup remains the source of authority.
  // On a cold restart reopen exactly the already materialized private source
  // bundle. Missing or changed partitions fail closed; do not repair them,
  // refresh authority, create a new approval time, or rewrite existing bytes.
  const boundNames=['a-harvest-independent-owner-source.json','a-harvest-native-partition-original.json','a-environment-independent-owner-source.json','a-water-resource-provider-original.json','a-phenology-partition-original.json','a-full-common-installation-admission.json','a-full-common-read-grant.json',...['sowing','spring_band_n','p_side_band_sync','irrigation','irrigation_phenology','harvest_a'].map(k=>'a-full-part-'+k+'.json')];
  const exists=n=>existsSync(join(path,n)),reopening=boundNames.some(exists);
  assert(!reopening||boundNames.every(exists),'A_FIXTURE_EXISTING_SCOPE_INCOMPLETE');
  const now=Date.now(),originalHarvest=reopening?JSON.parse(readOrig(boundNames[0])):null,sourceBoundAt=originalHarvest?.approved_at_ms??now;
  assert(Number.isSafeInteger(sourceBoundAt)&&sourceBoundAt>=template.independent_setup_approved_at_ms&&sourceBoundAt<=now&&now<until&&(!reopening||signed(originalHarvest)),'A_FIXTURE_ORIGINAL_SOURCE_TIME_INVALID');
  const write=(n,x,role='ENGINEER')=>{
   assert(boundNames.includes(n));const b=Buffer.from(typeof x==='string'?x:JSON.stringify(x));
   if(reopening)assert(b.equals(Buffer.from(readOrig(n))),'A_FIXTURE_EXISTING_SCOPE_MISMATCH');
   else writeFileSync(join(path,n),b,{mode:0o600,flag:'wx'});
   pinnedFiles.set(n,{bytes:b,value:JSON.parse(b)});
   if(!reopening)console.log('TEST_ONLY_A_WORKSPACE_SOURCE_BOUND',JSON.stringify({kind:'BOUND_'+n.replace(/[^A-Za-z0-9]+/g,'_').toUpperCase(),role}));
  };
  const currentOwner=()=>{try{const v=readAdmission(),p=readPolicy();return checkTemplate()&&v&&p?.status==='ACTIVE'&&p.subject===profile.subject&&digest(v.modeled_work)===template.owner_policy_sha256?{...v,subject:profile.subject,common_device_installation:common}:null;}catch{return null;}};
  let common=null;
  const h=writeRegisteredAHarvestModelFixtureV1({write,owner:{...o,subject:profile.subject},profile,geometry:template.geometry,seedIdentity:template.seedIdentity,modelCalendar:template.modelCalendar,model:template.harvest_model,clock:()=>sourceBoundAt});
  const sow=readPrivateJson(join(path,'devices.json'));assert(sow?.seed&&sow.spring_band_n&&sow.side_band_p);
  const model=template.environment_model,devices=template.environment_devices,sourceRefs=template.environment_source_refs,zone_id=template.zone_id;
  assert(model&&devices&&sourceRefs&&zone_id&&template.water_resource_model);
  const commonPolicyRefs=Object.fromEntries(['generic_capability_set_approval_ref','generic_sowing_approval_ref','generic_model_approval_ref','generic_spring_band_n_approval_ref','generic_joint_side_band_p_approval_ref','generic_harvest_approval_ref','generic_model_combination_approval_ref'].map(k=>[k,policy[k]]));
  const environmentOwner=sealApprovedASettledEnvironmentSourceV1({scope,actor_id,subject:profile.subject,owner_ref:o.approval_ref,zone_id,cultivar_id:template.seedIdentity.cultivar_id,seed_label_sha256:template.seedIdentity.seed_label_sha256,geometry:template.geometry,area_ha:1,region:'CA-MB',crop_code:'CORN',product_type:'GRAIN_MAIZE',season_start:template.modelCalendar.season_start,season_end:template.modelCalendar.season_end,approved_at_ms:template.independent_setup_approved_at_ms,valid_until_ms:until,policy_refs:commonPolicyRefs,source_refs:sourceRefs,devices,model});
  write('a-environment-independent-owner-source.json',environmentOwner);
  const waterDoc=template.water_resource_model;assert.equal(waterDoc.approval_ref,o.approval_ref);assert.equal(waterDoc.modeled_work.source.approval_ref,sourceRefs.rootzone);assert.equal(waterDoc.modeled_work.devices.approval_ref,sow.approval_ref);assert.equal(waterDoc.modeled_work.devices.installation_approval_ref,sow.installation_approval_ref);write('a-water-resource-provider-original.json',stable(waterDoc));
  const ph={...flags,schema:'geox.independent-phenology-native-source.v1',status:'ACTIVE',source_ref:'TEST_ONLY-A-phenology-original',source_approval_ref:sourceRefs.phenotype,device_id:devices.phenotype,owner_ref:o.approval_ref,scope,actor_id,valid_until_ms:until};write('a-phenology-partition-original.json',stable(ph));
  const part=(kind,source_approval_ref,source_ref,file,device_ids)=>({kind,source_approval_ref,source_ref,source_sha256:sha(readOrig(file)),device_ids});
  const parts=[part('SOWING',sow.source_approval_ref,'TEST_ONLY-A-seed-device-original','device-model.json',[sow.seed_drill_id]),part('SPRING_BAND_N',sow.spring_band_n.source_approval_ref,'TEST_ONLY-A-n-device-original','band-device-model.json',[sow.spring_band_n.device_id]),part('P_SIDE_BAND_SYNC',sow.side_band_p.source_approval_ref,'TEST_ONLY-A-p-device-original','joint-p-device-model.json',[sow.side_band_p.device_id]),part('IRRIGATION',sourceRefs.rootzone,'TEST_ONLY-A-water-provider-original','a-water-resource-provider-original.json',[devices.rootzone,devices.weather,devices.reservoir]),part('IRRIGATION_PHENOLOGY',sourceRefs.phenotype,ph.source_ref,'a-phenology-partition-original.json',[devices.phenotype]),h.partition];
  const files=Object.fromEntries(parts.map((p,i)=>[p.source_ref,['device-model.json','band-device-model.json','joint-p-device-model.json','a-water-resource-provider-original.json','a-phenology-partition-original.json',h.partition_original_file][i]]));
  const roles={ [sow.seed_drill_id]:{role:'SEED_STOCK',template_code:'simulated_seed_drill'},[sow.spring_band_n.device_id]:{role:'N_STOCK',template_code:'simulated_fertilizer_applicator'},[sow.side_band_p.device_id]:{role:'P_STOCK',template_code:'simulated_phosphorus_applicator'},[devices.rootzone]:{role:'ROOTZONE_PROBE',template_code:'soil_probe'},[devices.weather]:{role:'WEATHER_STATION',template_code:'ambient_node'},[devices.reservoir]:{role:'WATER_RESERVOIR',template_code:'flow_meter'},[devices.phenotype]:{role:'IRRIGATION_PHENOLOGY',template_code:'simulated_review_source'},...h.device_roles};
  const device_ids=parts.flatMap(x=>x.device_ids);assert.equal(device_ids.length,18);assert.equal(new Set(device_ids).size,18);
  const commonBody={schema:'geox.local-owner-common-native-device-installation.v1',status:'ACTIVE',mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,action_authority:false,scope,actor_id,owner_ref:o.approval_ref,capability_set_approval_ref:policy.generic_capability_set_approval_ref,connection_approval_ref:sow.approval_ref,installation_approval_ref:sow.installation_approval_ref,resource_approval_ref:'TEST_ONLY-A-common-native-read-resources',valid_until_ms:until,partitions:parts};common=seal(commonBody);write('a-full-common-installation-admission.json',common,'FARM_OWNER');
  const installation_actor_id='TEST_ONLY-device-installer-'+sha(common.installation_approval_ref).slice(0,16),device_roles=Object.fromEntries(device_ids.map(d=>[d,{...roles[d],installation_actor_id,installation_approval_ref:common.installation_approval_ref}]));
  const grant={...scope,actor_id,status:'ACTIVE',mode:'TEST_ONLY',approval_ref:common.connection_approval_ref,valid_until:iso(until),device_ids,device_roles};write('a-full-common-read-grant.json',grant,'FARM_OWNER');
  for(const p of parts){write('a-full-part-'+p.kind.toLowerCase()+'.json',{kind:p.kind,source_approval_ref:p.source_approval_ref,source_ref:p.source_ref,source_sha256:p.source_sha256,grant:{...grant,device_ids:p.device_ids,device_roles:Object.fromEntries(p.device_ids.map(d=>[d,device_roles[d]]))}},'FARM_OWNER');}
  assert(pinnedFiles.size===boundNames.length&&currentOwner(),'A_FIXTURE_EXISTING_SCOPE_NOT_CURRENT');
  const sameSetup=(pr,po)=>!!currentOwner()&&eq(four(pr),scope)&&pr.subject===profile.subject&&digest(po)===template.owner_policy_sha256;
  const exactFile=(n,v)=>{const x=readBig(n);return eq(x,v)?x:null;};
  const registeredCommonDeviceProvider=createManagerLocalRegisteredCommonDeviceProviderV1({readInstallationAdmission:({profile:pr,policy:po})=>sameSetup(pr,po)?exactFile('a-full-common-installation-admission.json',common):null,readNativeConnectionGrant:()=>currentOwner()?exactFile('a-full-common-read-grant.json',grant):null,
   readIndependentPartitionOriginal:(r,h)=>{const f=files[r];if(!f||!currentOwner())return null;const bytes=readOrig(f);return sha(bytes)===h?bytes:null;},readIndependentPartitionGrant:({partition})=>{const expected=parts.find(x=>eq(x,partition));if(!expected||!currentOwner())return null;const x={kind:expected.kind,source_approval_ref:expected.source_approval_ref,source_ref:expected.source_ref,source_sha256:expected.source_sha256,grant:{...grant,device_ids:expected.device_ids,device_roles:Object.fromEntries(expected.device_ids.map(d=>[d,device_roles[d]]))}};return exactFile('a-full-part-'+expected.kind.toLowerCase()+'.json',x);}});
  const hReg=registeredAHarvestFixtureV1({readPrivateJson:readBig,readProductOwnerAdmission:currentOwner,readRetainedOriginals:readHarvestOriginals,createHarvestCapability:createManagerLocalRegisteredAHarvestCapabilityV1});
  // Independently re-read original SOW+P and exact retained preclaim
  // regional physical/calendar source, never infer modeled sow day.
  const originalSowingDay=readRegisteredAOriginalSowingDayV1;
  const transactionContext=async ctx=>{try{
   const {tx,request,consent,current,readCurrentThermalIdentity,readCurrentOriginalHarvestOrigin,installation,weather_device_id}=ctx;if(!tx?.query||!request||!current()||typeof readCurrentOriginalHarvestOrigin!=='function')return null;
   const native=await readCurrentOriginalHarvestOrigin(tx),identity=await readCurrentThermalIdentity(tx);if(!native||!identity||native.prior_operations_verified!==true)return null;
   const settle=async t=>{const n=await readCurrentOriginalHarvestOrigin(t);return eq(n,native)?readRegisteredAOriginFromNativeV1(t,{native:n,consent,grantCurrent:current}):null;};const settlement=await settle(tx);if(!settlement||!eq(settlement,request.settlement)||!eq(identity,request.identity))return null;
   const date=await readRegisteredASettledSowingDateV1(tx,{settlement,consent,identity,grantCurrent:current,readCurrentSettlement:settle}),binding=await installation.readDeviceBinding(weather_device_id,tx);if(!date||!eq(date,request.date)||!binding)return null;
   return {receipt:native.receipt,proof:{sowing_receipt_id:native.receipt.receipt_id,sowing_effect_ref:native.sowing_effect_ref,sowing_effect_sha256:native.sowing_effect_sha256,sowing_effect_retained_at_ms:native.sowing_effect_retained_at_ms},jointPEffectCurrent:native.modeled_p_placement_effect_verified===true,binding,identity,modeledSowingDay:date.modeled_sowing_day};
  }catch{return null;}};
  const env=createManagerLocalApprovedASettledEnvironmentFixtureRegistryV1({readProductOwnerAdmission:currentOwner,readIndependentOwnerSource:()=>exactFile('a-environment-independent-owner-source.json',environmentOwner),readOriginalModeledSowingDay:originalSowingDay,readCurrentTransactionContext:transactionContext,readReferenceOriginal});
  const IRRIGATION=createManagerLocalRegisteredSettledIrrigationCapabilityV1({environment:env.environment,supportsIndependentWaterPolicy:env.supportsIndependentWaterPolicy,readWaterAdmission:()=>currentOwner()?exactFile('a-water-resource-provider-original.json',waterDoc):null});
  const PARTITION=createManagerLocalRegisteredCapabilityPartitionV1({supportsIndependentPolicy:({profile:pr,policy:po})=>sameSetup(pr,po),readCurrentAdmission:({profile:pr,policy:po,consent})=>sameSetup(pr,po)&&eq(Object.fromEntries(nativeScope.map(k=>[k,consent.scope[k]])),scope)&&consent.owner_ref===o.approval_ref&&consent.actor_id===actor_id&&consent.generic_model_combination_approval_ref===policy.generic_model_combination_approval_ref?seal({schema:'geox.local-owner-independent-capability-partition.v1',status:'ACTIVE',...flags,action_authority:false,reference_only:true,scope:consent.scope,actor_id,owner_ref:o.approval_ref,consent_ref:consent.approval_ref,approval_ref:policy.generic_model_combination_approval_ref,resource_policy:policy.generic_model_combination_resource_policy,valid_until_ms:Math.min(until,consent.valid_until_ms)}):null});
  const completeTemplate=template.completion_manifest,manifestSource='test-only/independent-modeled-complete-grain-scope/v1';
  assert(completeTemplate&&eq(completeTemplate.supported_activity_ids,MODELED_COMPLETE_GRAIN_ACTIVITIES_V1)&&id(completeTemplate.approval_ref));
  let manifestPin=null;
  const COMPLETION_SCOPE={...flags,kind:'INDEPENDENT_COMPLETE_MODELED_SCOPE',supportsPolicy:({profile:pr,policy:po})=>sameSetup(pr,po),async bindConsent({profile:pr,consent,current,readAdmission:read,readerPool,writerPool}){
   if(!sameSetup(pr,read()?.modeled_work)||!current()||consent.owner_ref!==o.approval_ref||consent.actor_id!==actor_id||!eq(Object.fromEntries(nativeScope.map(k=>[k,consent.scope[k]])),scope))return false;
   const manifest=seal({schema:'geox.independent-modeled-complete-grain-scope-manifest.v1',status:'ACTIVE',scope:consent.scope,actor_id,owner_ref:o.approval_ref,consent_ref:consent.approval_ref,approval_ref:completeTemplate.approval_ref,capability_set_approval_ref:consent.generic_capability_set_approval_ref,model_calendar_semantics:'SIMULATED_LOGICAL_CALENDAR_NOT_WALL_CLOCK',model_start_day:template.modelCalendar.model_start_day,model_end_day:template.modelCalendar.last_logical_day,supported_activity_ids:completeTemplate.supported_activity_ids,work_approval_refs:completeTemplate.work_approval_refs,approved_at_ms:template.independent_setup_approved_at_ms,valid_until_ms:Math.min(until,consent.valid_until_ms),test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false}),fact_id='modeled-complete-grain-scope-'+manifest.content_sha256,record={type:'modeled_complete_grain_scope_manifest_v1',payload:manifest};
   const pin=await retainExactCompletionManifestV1({fact_id,record,consent,current,readerPool,writerPool,prior:manifestPin});
   if(!pin)return false;
   manifestPin=pin;return true;
  },async assertCurrentScope({tx,checkpoint,exhaustion,endpoint,consent,profile:pr,readerPool,readCurrentOriginalHarvestOrigin,readCurrentModeledCropEndpoint}){
   try{
    if(!manifestPin||!sameSetup(pr,currentOwner()?.modeled_work)||!endpoint||typeof readCurrentOriginalHarvestOrigin!=='function'||typeof readCurrentModeledCropEndpoint!=='function')return false;
    const db=tx??readerPool,manifest=manifestPin.record.payload,live=()=>sameSetup(pr,currentOwner()?.modeled_work)&&Date.now()<consent.valid_until_ms&&eq(manifest.scope,consent.scope)&&manifest.consent_ref===consent.approval_ref,at=v=>new Date(v).getTime();
    const readCurrent=async()=>{
     if(!live())return null;
     const prior=await readCurrentOriginalHarvestOrigin(tx),currentEndpoint=await readCurrentModeledCropEndpoint(tx,exhaustion);
     if(!prior?.prior_operations_verified||!currentEndpoint||!eq(currentEndpoint,endpoint))return null;
     const read=(await db.query('SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[[manifestPin.fact_id,endpoint.fact_id]])).rows,mr=read.find(r=>r.fact_id===manifestPin.fact_id),er=read.find(r=>r.fact_id===endpoint.fact_id);
     if(read.length!==2||mr?.source!==manifestSource||iso(at(mr.occurred_at))!==manifestPin.actual_retained_at||!eq(mr.record_json,manifestPin.record)||er?.source!=='test-only/independent-A-modeled-grain-crop-endpoint/v1'||er.record_json.type!=='modeled_A_grain_crop_endpoint_v1'||!eq(er.record_json.payload,endpoint.evidence))return null;
     const journal=(await db.query("SELECT fact_id,record_json FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json#>>'{payload,program_fact_id}'=$1 AND record_json#>>'{payload,approval_ref}'=$2 AND record_json#>>'{payload,kind}' IN ('WORK_CLAIM','WORK_RECEIPT','CLAIM','RECEIPT')",[consent.scope.program_fact_id,consent.approval_ref])).rows,payload=r=>r.record_json.payload,ev=r=>payload(r).body.event;
     const wr=journal.filter(r=>payload(r).kind==='WORK_RECEIPT'),wc=journal.filter(r=>payload(r).kind==='WORK_CLAIM'),water=journal.filter(r=>payload(r).kind==='RECEIPT'),wclaims=journal.filter(r=>payload(r).kind==='CLAIM');
     if(wr.length!==2||wc.length!==2||!water.length||water.length!==wclaims.length)return null;
     const n=wr.map(r=>ev(r).receipt).find(r=>r.prepared.candidate_id==='N_BASE_REFERENCE'),s=wr.map(r=>ev(r).receipt).find(r=>r.prepared.candidate_id==='SOWING_REFERENCE');
     if(!n||!s?.joint_side_band_p||!eq(s,prior.receipt)||[n,s].some(r=>r.actual_consumption!==false||r.physical_execution!==false||r.native_receipt!==false||!wc.some(z=>eq(ev(z).prepared,r.prepared)))||water.some(z=>!wclaims.some(q=>ev(q).receipt_id===ev(z).receipt.receipt_id)))return null;
     const receipts=[n,s,...water.map(r=>ev(r).receipt)],ids=receipts.map(r=>r.receipt_id);if(new Set(ids).size!==ids.length)return null;
     const effects=(await db.query("SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE source IN ('test-only/independent-modeled-spring-band-n-effect/v1','test-only/independent-modeled-sowing-effect/v1','test-only/independent-modeled-joint-side-band-p-effect/v1','test-only/independent-source-effect/v1') AND record_json#>>'{payload,receipt_id}'=ANY($1::text[])",[ids])).rows;
     const operation=(candidate_id,source,r,waterEffect=false)=>{const rows=effects.filter(x=>x.source===source&&payload(x).receipt_id===r.receipt_id&&(!waterEffect||x.record_json.type==='simulated_environment_effect_result_v1')),row=rows[0],v=row&&payload(row);
      if(rows.length!==1||!v||v.test_only!==true||v.physical_execution!==false||v.receipt_sha256!==(waterEffect?semanticHashV1(r):digest(r))||!Object.entries(consent.scope).every(([k,x])=>v.scope?.[k]===x)||!waterEffect&&!signed(v))return null;
      return {candidate_id,receipt_id:r.receipt_id,receipt_sha256:digest(r),effect_ref:row.fact_id,effect_sha256:waterEffect?digest(row.record_json):v.content_sha256,effect_retained_at_ms:at(row.occurred_at)};
     };
     const operations=[operation('N_BASE_REFERENCE','test-only/independent-modeled-spring-band-n-effect/v1',n),operation('SOWING_REFERENCE','test-only/independent-modeled-sowing-effect/v1',s),operation('P_BASE_REFERENCE','test-only/independent-modeled-joint-side-band-p-effect/v1',s),...water.map(r=>operation('IRRIGATION_REVIEW','test-only/independent-source-effect/v1',ev(r).receipt,true))];
     if(operations.some(x=>!x)||!live())return null;return {prior,operations,currentEndpoint};
    };
    const actual=await readCurrent();if(!actual)return false;
    const result=projectManagerCurrentModeledGrainScopeV1({manifest,consent,checkpoint,exhaustion,endpoint,prior:actual.prior,operations:actual.operations,now_ms:Date.now(),assertManifestCurrent:m=>live()&&eq(m,manifest),assertEndpointCurrent:(e,x)=>live()&&eq(e,actual.currentEndpoint)&&eq(x,exhaustion),assertPriorCurrent:v=>live()&&eq(v,{prior:actual.prior,operations:actual.operations}),assertConsentCurrent:c=>live()&&eq(c,consent)});
    return result.status==='MODEL_SCOPE_ENDPOINT_READY'&&result.actual_business_complete===false&&result.water_no_work_established===false&&eq(await readCurrent(),actual)&&live();
   }catch{return false;}
  }};
  return {registeredSowingProvider,registeredCapabilityProviders:{SETTLED_THERMAL:env.SETTLED_THERMAL,IRRIGATION,HARVEST:hReg,PARTITION,COMPLETION_SCOPE},registeredCommonDeviceProvider};
 }});
}

// Reopen only the exact independently sealed simulation scope. The first
// actual custody timestamp survives reattachment. No backdating or update.
export async function retainExactCompletionManifestV1({fact_id,record,consent,current,readerPool,writerPool,prior}){
 const source='test-only/independent-modeled-complete-grain-scope/v1',m=record?.payload;
 if(!current()||!signed(m)||record.type!=='modeled_complete_grain_scope_manifest_v1'||
  fact_id!=='modeled-complete-grain-scope-'+m.content_sha256||m.status!=='ACTIVE'||m.test_only!==true||
  m.production_hold!==true||m.physical_execution!==false||m.action_authority!==false||m.formal_eligible!==false||
  !eq(m.scope,consent.scope)||m.consent_ref!==consent.approval_ref||m.actor_id!==consent.actor_id||
  m.owner_ref!==consent.owner_ref||m.capability_set_approval_ref!==consent.generic_capability_set_approval_ref||
  ![m.approved_at_ms,consent.created_at_ms,m.valid_until_ms,consent.valid_until_ms].every(Number.isSafeInteger)||
  m.valid_until_ms>consent.valid_until_ms||Date.now()>=m.valid_until_ms)return null;
 const read=async()=> (await readerPool.query('SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE fact_id=$1 LIMIT 2',[fact_id])).rows;
 const first=await read(),now=Date.now(),start=Math.max(m.approved_at_ms,consent.created_at_ms);
 if(first.length>1||now<start||now>=m.valid_until_ms||!current())return null;
 if(!first.length){
  if(prior)return null;
  await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING',[fact_id,iso(now),source,JSON.stringify(record)]);
 }
 const rows=await read(),row=rows[0],at=new Date(row?.occurred_at).getTime();
 if(rows.length!==1||row.fact_id!==fact_id||row.source!==source||!eq(row.record_json,record)||
   !Number.isSafeInteger(at)||at<start||at>Date.now()||at>=m.valid_until_ms||Date.now()>=m.valid_until_ms||
   (first.length?!eq(first[0],row):at!==now)||!current())return null;
 const pin={fact_id,record,actual_retained_at:iso(at)};
 return !prior||eq(prior,pin)?pin:null;
}
