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
