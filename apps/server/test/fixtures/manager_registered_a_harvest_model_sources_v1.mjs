// TEST_ONLY independent source fixture utility. No normal default, no
// manager data-entry, no production, no plan or operation dispatch.
// Import into an already approved isolated normal-host fixture and supply
// its independently authorized owner-source record and live owner readers.
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
const stable=x=>x===null||typeof x!=='object'?JSON.stringify(x):Array.isArray(x)?'['+x.map(stable).join(',')+']':'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}';
const sha=x=>createHash('sha256').update(x).digest('hex');
const digest=x=>sha(stable(x));
const seal=x=>({...x,content_sha256:digest(x)});
const signed=x=>{try{const {content_sha256,...b}=x;return /^[a-f0-9]{64}$/.test(content_sha256)&&digest(b)===content_sha256;}catch{return false;}};
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false},sourceFlags={...flags,native_receipt:false};
const roles=['kernel','phenology','access','weather','equipment','risk','calibration','transport','reception','drying','storage'];
const fieldKeys=['tenant_id','project_id','group_id','field_id'],scopeKeys=[...fieldKeys,'season_id','program_id','program_fact_id'];
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x),hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),whole=x=>Number.isSafeInteger(x)&&x>=0;
const same=(a,b,ks)=>ks.every(k=>id(a?.[k])&&a[k]===b?.[k]),exact=(x,ks)=>x&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const iso=n=>new Date(n).toISOString(),day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&iso(Date.parse(x)).slice(0,10)===x;

// Explicit independent *model source data* sample, not agronomic stage
// derivation. Blocks are predeclared raw device measurements; FOP never
// chooses the block. Caller may replace the sample with its own approved
// independent model observations before approving the owner source.
export function buildApprovedAHarvestFixtureModelV1({devices,start='2027-05-11',end='2027-10-31',blocks,initialState,device_run_ms=6500,route_model}={}){
 if(!exact(devices,roles)||!Object.values(devices).every(id)||new Set(Object.values(devices)).size!==11||!day(start)||!day(end)||start>end)throw Error('A_FIXTURE_MODEL_SCOPE_INVALID');
 const state=initialState??{recoverable_standing_wet_kg:137,simulated_grain_moisture_pct:24.8,simulated_moisture_uncertainty_pct:.2,combine_throughput_kg_per_hour:22000,combine_ready:true,transport_free_kg:900,transport_loaded_kg:0,wet_receiving_unreserved_kg:850,dryer_unreserved_kg:700,dry_storage_unreserved_kg:620,downstream_reserved_kg:0};
 const route=route_model??{semantics:'INDEPENDENT_VIRTUAL_REMAINING_HARVEST_ROUTE_MODEL_TEST_ONLY',target_moisture_pct:15,durations_ms:{TRANSPORT_RECEIVED:900,DRYING_FINISHED:1600,STORAGE_RECEIVED:900}};
 const observations=blocks??[
  {from:'2027-05-11',to:'2027-08-31',moisture:40,uncertainty:.5,sample_count:20,black_layer_count:0,premature_frost_count:0,premature_disease_count:0,premature_death_count:0,phenology:[false,true,true,true],equipment_ready:false},
  {from:'2027-09-01',to:'2027-09-14',moisture:35,uncertainty:.5,sample_count:20,black_layer_count:10,premature_frost_count:0,premature_disease_count:0,premature_death_count:0,phenology:[false,true,true,true],equipment_ready:false},
  {from:'2027-09-15',to:'2027-09-24',moisture:31,uncertainty:.5,sample_count:20,black_layer_count:20,premature_frost_count:0,premature_disease_count:0,premature_death_count:0,phenology:[true,true,true,true],equipment_ready:false},
  {from:'2027-09-25',to:'2027-10-31',moisture:24.8,uncertainty:.2,sample_count:20,black_layer_count:20,premature_frost_count:0,premature_disease_count:0,premature_death_count:0,phenology:[true,true,true,true],equipment_ready:true}
 ];
 if(!Array.isArray(observations)||!observations.length||observations.some(b=>!day(b.from)||!day(b.to)||b.from>b.to))throw Error('A_FIXTURE_RAW_BLOCK_INVALID');
 const raw=[];
 for(let t=Date.parse(start);t<=Date.parse(end);t+=86400000){
  const d=iso(t).slice(0,10),many=observations.filter(b=>b.from<=d&&d<=b.to);if(many.length>1)throw Error('A_FIXTURE_RAW_BLOCK_OVERLAP');if(!many.length)continue;
  const b=many[0],opening=d+'T13:00:00.000Z',closing=d+'T16:00:00.000Z';
  raw.push({modeled_day:d,phenology_representative_sample:{semantics:'INDEPENDENT_REPRESENTATIVE_MODELED_KERNEL_SAMPLE_NOT_ACTUAL',sample_count:b.sample_count,black_layer_count:b.black_layer_count,premature_frost_count:b.premature_frost_count,premature_disease_count:b.premature_disease_count,premature_death_count:b.premature_death_count},
   role_values:{kernel:[b.moisture,b.uncertainty,'A-independent-kernel-sample-'+d],phenology:structuredClone(b.phenology),access:[b.trafficable??true],weather:[b.weather_access??true,opening,closing],equipment:[b.equipment_ready,opening,closing],risk:structuredClone(b.risk??[true,true,true,true]),calibration:[true,devices.equipment],transport:[state.transport_free_kg],reception:[state.wet_receiving_unreserved_kg],drying:[state.dryer_unreserved_kg,true,route.target_moisture_pct],storage:[state.dry_storage_unreserved_kg,true]}});
 }
 return {raw_observations:raw,world_model:{initial_state:structuredClone(state),device_run_ms,route_model:structuredClone(route)}};
}

// The incoming record must have been independently approved before it can
// be used. This helper only seals the caller's explicit signed TEST_ONLY
// source template (not an owner authorization action).
export function sealApprovedAHarvestFixtureSourceV1(body){return seal({...body,...flags,schema:'geox.independent-A-harvest-fixture-owner.v1',status:'ACTIVE',mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY'});}

export function createManagerLocalApprovedAHarvestFixtureRegistryV1({readProductOwnerAdmission,readIndependentOwnerSource,clock=Date.now}={}){
 if(process.env.NODE_ENV==='production'||process.env.MCFT_I1_TEST_ONLY!=='1'||![readProductOwnerAdmission,readIndependentOwnerSource].every(f=>typeof f==='function'))throw Error('A_FIXTURE_TRUSTED_OWNER_REQUIRED');
 // Verify full immutable signed model original once, retaining an independent
 // clone. A fresh owner read must compare exactly on EVERY invocation; the
 // immutable model content comparison never caches owner authorization.
 const expected=structuredClone(readIndependentOwnerSource());if(!signed(expected))throw Error('A_FIXTURE_INDEPENDENT_SOURCE_SIGNATURE_REQUIRED');
 const originalBytes=new Map();let scopedOriginal=null;
 const active=()=>{
  try{const a=readIndependentOwnerSource(),o=readProductOwnerAdmission(),now=clock(),p=o?.modeled_work;
   if(!isDeepStrictEqual(a,expected)||a.schema!=='geox.independent-A-harvest-fixture-owner.v1'||a.status!=='ACTIVE'||a.mode!=='TEST_ONLY'||a.source_lane!=='SIMULATED_DEV_ONLY'||!Object.entries(flags).every(([k,v])=>a[k]===v)||!o||o.approval_ref!==a.owner_ref||o.status!=='ACTIVE'||o.subject!==a.subject||!p||!whole(a.approved_at_ms)||!whole(a.valid_until_ms)||now<a.approved_at_ms||now>=Math.min(a.valid_until_ms,Date.parse(o.expires_at))||
     !same(a.scope,a.scope,fieldKeys)||!id(a.actor_id)||!id(a.cultivar_id)||!hash(a.seed_label_sha256)||!day(a.season_start)||!day(a.season_end)||a.region!=='CA-MB'||a.crop_code!=='CORN'||a.product_type!=='GRAIN_MAIZE'||!a.geometry||!exact(a.devices,roles)||!Object.values(a.devices).every(id)||new Set(Object.values(a.devices)).size!==11||
     !exact(a.policy_refs,['generic_capability_set_approval_ref','generic_harvest_approval_ref','generic_harvest_observation_approval_ref','generic_harvest_world_ref'])||Object.entries(a.policy_refs).some(([k,v])=>!id(v)||p[k]!==v)||!exact(a.source_refs,['raw_owner','raw','method','review','world_owner','route',...(a.source_refs?.completion_scope?['completion_scope']:[]),...(a.source_refs?.operating?['operating']:[])])||!Object.values(a.source_refs).every(id)||
     !Array.isArray(a.raw_observations)||!a.raw_observations.length||!a.world_model||!!a.source_refs?.operating!==!!(a.world_model.operating_documents||a.world_model.operating_contract)||a.world_model.operating_documents&&a.world_model.operating_contract||a.source_refs?.operating&&!a.source_refs?.completion_scope)return null;
   const refs=[a.owner_ref,...Object.values(a.policy_refs),...Object.values(a.source_refs),...Object.values(a.devices)];if(new Set(refs).size!==refs.length)return null;
   // Independently preapproved exact common native partition, not a new
   // binding or a manager-requested device capability.
   const partition=o.common_device_installation?.partitions?.find(x=>x.kind==='HARVEST_A');
   if(!partition||digest([...partition.device_ids??[]].sort())!==digest(Object.values(a.devices).sort())||!id(partition.source_approval_ref)||refs.includes(partition.source_approval_ref))return null;
   return a;
  }catch{return null;}
 };
 const supports=(a,{profile,policy})=>!!a&&profile?.subject===a.subject&&profile.field_id===a.scope.field_id&&same(profile.scope,a.scope,fieldKeys.slice(0,3))&&Object.entries(a.policy_refs).every(([k,v])=>policy?.[k]===v);
 const supportsIndependentSourcePolicy=request=>supports(active(),request);
 const readScopedSourceAdmissions=({profile,consent,policy,identity})=>{
  try{const a=active();if(!a||!supports(a,{profile,policy})||!same(consent?.scope,a.scope,fieldKeys)||!same(consent.scope,consent.scope,scopeKeys)||consent.owner_ref!==a.owner_ref||consent.actor_id!==a.actor_id||!Object.entries(a.policy_refs).every(([k,v])=>consent[k]===v)||
    !same(identity?.scope,consent.scope,scopeKeys.slice(0,6))||identity.program_fact_id!==consent.scope.program_fact_id||identity.region!==a.region||identity.crop_code!==a.crop_code||identity.product_type!==a.product_type||identity.cultivar_id!==a.cultivar_id||identity.seed_label_sha256!==a.seed_label_sha256||identity.season_start!==a.season_start||identity.season_end!==a.season_end||!id(identity.boundary_version)||identity.boundary_sha256!==digest({geometry:a.geometry,updated_ts_ms:String(identity.boundary_version)}))return null;
   const until=Math.min(a.valid_until_ms,consent.valid_until_ms),now=clock();if(!whole(until)||now>=until)return null;
   const common={...sourceFlags,scope:structuredClone(consent.scope),actor_id:consent.actor_id,consent_ref:consent.approval_ref,world_ref:consent.generic_harvest_world_ref};
   // Only the immutable serialization of already verified original model
   // content is reused. The exact live owner, policy, scope, identity,
   // geometry, seed and expiry above are still verified before every return.
   const key={common,boundary_version:identity.boundary_version,boundary_sha256:identity.boundary_sha256,cultivar_id:identity.cultivar_id,until};
   if(scopedOriginal&&isDeepStrictEqual(scopedOriginal.key,key))return structuredClone(scopedOriginal.admissions);
   const raw={...common,schema:'geox.independent-virtual-A-current-harvest-observations.v1',semantics:'INDEPENDENT_MODEL_DEVICE_RAW_OBSERVATIONS_NOT_ACTION_DECISION',region:a.region,crop_code:a.crop_code,product_type:a.product_type,cultivar_id:identity.cultivar_id,boundary_sha256:identity.boundary_sha256,observations:structuredClone(a.raw_observations)};
   const world={...common,schema:'geox.independent-virtual-A-harvest-world.v1',semantics:'INDEPENDENT_VIRTUAL_RECOVERABLE_STANDING_GRAIN_STOCK_NOT_YIELD_FORECAST',...structuredClone(a.world_model)};
   const store=obj=>{const bytes=Buffer.from(JSON.stringify(obj)),h=sha(bytes);originalBytes.set(h,bytes);return h;};const rawSha=store(raw),worldSha=store(world);
   const admission={...flags,status:'ACTIVE',scope:common.scope,actor_id:common.actor_id,consent_ref:common.consent_ref,world_ref:common.world_ref,devices:structuredClone(a.devices),approved_at_ms:a.approved_at_ms,valid_until_ms:until};
   const admissions={raw:seal({...admission,purpose:'INDEPENDENT_A_CURRENT_HARVEST_RAW_SOURCE_TEST_ONLY',approval_ref:a.source_refs.raw_owner,raw_approval_ref:a.source_refs.raw,method_approval_ref:a.source_refs.method,review_approval_ref:a.source_refs.review,source_original_sha256:rawSha,source_digest:a.source_digest,direct_maturity_source_sha256:a.direct_maturity_source_sha256,boundary_sha256:identity.boundary_sha256,cultivar_id:identity.cultivar_id,max_age_ms:a.max_age_ms,kernel_support:'INDEPENDENT_REPRESENTATIVE_WET_BASIS_PREHARVEST',phenology_support:'INDEPENDENT_REPRESENTATIVE_BLACK_LAYER_PREHARVEST'}),world:seal({...admission,purpose:'INDEPENDENT_A_HARVEST_WORLD_TEST_ONLY',approval_ref:a.source_refs.world_owner,route_approval_ref:a.source_refs.route,...(a.source_refs.completion_scope?{completion_scope_approval_ref:a.source_refs.completion_scope}:{}),...(a.source_refs.operating?{operating_approval_ref:a.source_refs.operating}:{}),source_original_sha256:worldSha})};
   scopedOriginal={key:structuredClone(key),admissions:structuredClone(admissions)};return admissions;
  }catch{return null;}
 };
 return Object.freeze({supportsIndependentSourcePolicy,readScopedSourceAdmissions,readSourceOriginal:h=>{const a=active(),b=originalBytes.get(h);return a&&b?Buffer.from(b):null;}});
}

// Explicit, separate TEST_ONLY buyer source for the opt-in normal full-A
// scenario. These are independent fixture contract terms, not market prices,
// estimated output, actual expenses or an actual trading authorization.
export function buildApprovedAIndependentBuyerContractFixtureV1({owner,modelCalendar}={}){
 if(process.env.NODE_ENV!=='test'||process.env.MCFT_I1_TEST_ONLY!=='1'||owner?.mode!=='TEST_ONLY'||owner.status!=='ACTIVE'||owner.production_hold!==true||owner.physical_execution!==false||!id(owner.approval_ref)||Date.parse(owner.expires_at)<=Date.now()||modelCalendar?.season_start!=='2027-05-01'||modelCalendar?.season_end!=='2027-10-31'||modelCalendar?.last_logical_day!=='2027-10-01')throw Error('A_BUYER_FIXTURE_EXPLICIT_MODEL_SCOPE_REQUIRED');
 const prefix='TEST_ONLY-A-HARVEST-'+sha(owner.approval_ref).slice(0,12);
 return {operating_approval_ref:prefix+'-source-independent-buyer-contract',operating_contract:{semantics:'INDEPENDENT_PREAPPROVED_MODELED_BUYER_CONTRACT_NOT_ACTUAL',buyer_source_ref:prefix+'-independent-buyer-document',price_minor_per_kg:125,currency:'USD',sale_start_day:'2027-09-25',sale_end_day:'2027-10-01',costs:[{kind:'COST',source_ref:prefix+'-independent-flat-service-invoice',line_ref:'1',item:'independent modeled drying and storage service',occurred_on:'2027-09-25',amount_minor:2500,currency:'USD'}]}};
}

// Existing normal-host test observer convenience. The caller has already
// explicitly approved this independent TEST_ONLY model source fixture;
// this writes its source record and native partition original, never a
// normal product/owner policy or a source grant at runtime.
export function writeRegisteredAHarvestModelFixtureV1({write,owner,profile,geometry,seedIdentity,modelCalendar,clock=Date.now,model}={}){
 const policy=owner?.modeled_work,now=clock(),until=Date.parse(owner?.expires_at),scope={...profile?.scope,field_id:profile?.field_id};
 if(typeof write!=='function'||!policy||!same(scope,scope,fieldKeys)||!id(owner.approval_ref)||!id(profile?.subject)||profile.subject!==owner.subject||!whole(until)||now>=until||!geometry||!id(seedIdentity?.cultivar_id)||!hash(seedIdentity?.seed_label_sha256)||!day(modelCalendar?.model_start_day)||!day(modelCalendar?.last_logical_day)||!day(modelCalendar?.season_start)||!day(modelCalendar?.season_end))throw Error('A_FIXTURE_APPROVED_SOURCE_INPUT_REQUIRED');
 const prefix='TEST_ONLY-A-HARVEST-'+sha(owner.approval_ref).slice(0,12),actor_id='fdw_'+profile.subject,devices=Object.fromEntries(roles.map(k=>[k,prefix+'-'+k]));
 const roleNames=Object.fromEntries(Object.entries(devices).map(([key,d])=>[d,{role:key==='phenology'?'HARVEST_PHENOLOGY_A':'HARVEST_'+key.toUpperCase(),template_code:'simulated_review_source'}]));
 const modelData=model??buildApprovedAHarvestFixtureModelV1({devices,start:iso(Date.parse(modelCalendar.model_start_day)+86400000).slice(0,10),end:modelCalendar.last_logical_day});
 const policy_refs=Object.fromEntries(['generic_capability_set_approval_ref','generic_harvest_approval_ref','generic_harvest_observation_approval_ref','generic_harvest_world_ref'].map(k=>[k,policy[k]]));if(!Object.values(policy_refs).every(id))throw Error('A_FIXTURE_HARVEST_POLICY_REQUIRED');
 const source_refs=Object.fromEntries(['raw_owner','raw','method','review','world_owner','route','completion_scope',...(modelData.world_model.operating_documents?['operating']:[])].map(k=>[k,prefix+'-source-'+k]));
 // A dynamic contract must carry its own approval in the independently
 // signed pre-plan model template. Merely supplying prices cannot mint it.
 if(modelData.world_model.operating_contract){
  if(modelData.world_model.operating_documents||!id(modelData.operating_approval_ref)||[owner.approval_ref,...Object.values(policy_refs),...Object.values(source_refs),...Object.values(devices)].includes(modelData.operating_approval_ref))throw Error('A_FIXTURE_INDEPENDENT_BUYER_APPROVAL_REQUIRED');
  source_refs.operating=modelData.operating_approval_ref;
 }else if(modelData.operating_approval_ref!==undefined)throw Error('A_FIXTURE_UNBOUND_BUYER_APPROVAL');
 const approvedWorld={...modelData.world_model,completion_scope:{approval_ref:source_refs.completion_scope,semantics:'INDEPENDENT_MODEL_GRAIN_CROP_PRESENCE_BY_COMPLETE_STANDING_HARVEST_AND_ROUTE_TEST_ONLY',model_scope:'CURRENT_GRAIN_PRODUCTION_MODEL_ONLY',modeled_crop_presence_before_completion:'ACTIVE_MODELED_GRAIN_CROP',modeled_crop_presence_after_verified_completion:'NO_ACTIVE_MODELED_GRAIN_CROP_REMAINS',coverage:'COMPLETE_MODEL_STANDING_GRAIN_STOCK_NOT_ACTUAL_FIELD_CENSUS'}};
 // Hashes are the original retained Manitoba provincial source manifest
 // and direct maturity original. Actual source/copyright/licence/growth
 // bytes are independently reread by the registered normal capability.
 const approval=sealApprovedAHarvestFixtureSourceV1({scope:Object.fromEntries(fieldKeys.map(k=>[k,scope[k]])),actor_id,subject:profile.subject,owner_ref:owner.approval_ref,approved_at_ms:now,valid_until_ms:until,region:'CA-MB',crop_code:'CORN',product_type:'GRAIN_MAIZE',cultivar_id:seedIdentity.cultivar_id,seed_label_sha256:seedIdentity.seed_label_sha256,geometry,season_start:modelCalendar.season_start,season_end:modelCalendar.season_end,devices,policy_refs,source_refs,source_digest:'c3bc185a67a73c57db4a89b5c40feddc3c1249662a43c5f34faa45645feaeb14',direct_maturity_source_sha256:'d97f99709fa5db8c6b2b49f1420c9b8d57de4af9aed677576b61ba84edaa99e2',max_age_ms:Math.min(45*60000,until-now),raw_observations:modelData.raw_observations,world_model:approvedWorld});
 const source_approval_ref=prefix+'-native-read-partition',source_ref=prefix+'-native-original',device_ids=Object.values(devices);
 const partitionOriginal=JSON.stringify({...flags,schema:'geox.independent-A-harvest-native-review-partition.v1',mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',status:'ACTIVE',scope:approval.scope,actor_id,owner_ref:owner.approval_ref,capability_set_approval_ref:policy_refs.generic_capability_set_approval_ref,source_approval_ref,source_ref,device_ids,device_roles:roleNames,approved_at_ms:now,valid_until_ms:until});
 const partition={kind:'HARVEST_A',source_approval_ref,source_ref,source_sha256:sha(partitionOriginal),device_ids};
 const source_owner_file='a-harvest-independent-owner-source.json',partition_original_file='a-harvest-native-partition-original.json';
 write(source_owner_file,approval);write(partition_original_file,partitionOriginal);
 return {devices,device_ids,roles:roleNames,device_roles:roleNames,partition,partition_original_file,source_owner_file};
}

export function registeredAHarvestFixtureV1({readPrivateJson,readProductOwnerAdmission,readRetainedOriginals,createHarvestCapability,clock=Date.now}={}){
 if(![readPrivateJson,readProductOwnerAdmission,readRetainedOriginals,createHarvestCapability].every(f=>typeof f==='function'))throw Error('A_FIXTURE_REGISTERED_SOURCE_READERS_REQUIRED');
 const registry=createManagerLocalApprovedAHarvestFixtureRegistryV1({readProductOwnerAdmission,readIndependentOwnerSource:()=>readPrivateJson('a-harvest-independent-owner-source.json'),clock});
 return createHarvestCapability({...registry,readRetainedOriginals,clock});
}

// Earlier isolated fixture entry names alias the single independent source
// adapter. No financial verification logic is duplicated in tests.
export {sealIndependentABuyerStorageContractV1 as sealIndependentABuyerFixtureContractV1,readIndependentABuyerStorageDocumentsV1 as readIndependentABuyerStorageDocumentsFixtureV1} from '../../../../scripts/product/e2e01/manager-local-modeled-harvest-reference.mjs';
