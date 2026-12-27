// Existing TEST_ONLY raw/normalized device reader + exact current Device Skill
// + independently admitted installation support -> existing MCFT composition.
// No writer, source grant, calibration inference, point extrapolation, source
// acquisition, device control or actual scientific/production authority.
import {createHash} from 'node:crypto';
import type {PoolClient} from 'pg';
import {resolveCurrentDeviceObservationCapabilitiesV1} from '../routes/manager_local_device_observations_v1.js';
import {semanticHashV1} from '../domain/twin_runtime/canonical_identity_v1.js';
import {composeManagerModeledCalendarIrrigationV1,composeManagerRawIrrigationV1,resolveManagerRawRootZoneObservationV1,type ManagerRawIrrigationObservationEvidenceV1,type ManagerRawRootZoneDeviceCapabilityV1,type RawIrrigationInputV1} from '../domain/decision/manager_raw_irrigation_composition_v1.js';
type Scope=RawIrrigationInputV1['soil']['scope'];
type Support=ManagerRawIrrigationObservationEvidenceV1['admitted_support'];
type SkillRef=ManagerRawRootZoneDeviceCapabilityV1['skill_refs'][number];
type CompositionInput=Omit<RawIrrigationInputV1,'observation'>|Omit<Parameters<typeof composeManagerModeledCalendarIrrigationV1>[0],'observation'>;
export type RetainedSoilSupportCatalogEntryV1={
 // Separate support owner/installation evidence, not inferred by Skill name,
 // metric label, field location, reported sensor depth or raw telemetry.
 support:Support;installation_ref:string;registration_fact_id:string;template_code:string;skill_refs:readonly SkillRef[];
 source:string;max_age_ms:number;content_sha256:string;
};
export type RetainedRootZoneObservationAdmissionV1={
 scope:Scope;program_fact_id:string;approval_ref:string;valid_until_ms:number;
 test_only:true;production_hold:true;physical_execution:false;source_lane:'SIMULATED_DEV_ONLY';
 // Trusted source owner re-reads independently permitted retained installation
 // descriptions (may include ordinary point supports); not display permission.
 readCurrentSupport:()=>Promise<readonly RetainedSoilSupportCatalogEntryV1[]|null>|readonly RetainedSoilSupportCatalogEntryV1[]|null;
};
const keys=['tenant_id','project_id','group_id','field_id','season_id','zone_id'] as const;
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x);
const same=(a:Scope,b:Scope)=>keys.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const ms=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const sha=(x:string)=>createHash('sha256').update(x).digest('hex');
const hash=(x:unknown)=>typeof x==='string'&&/^sha256:[0-9a-f]{64}$/.test(x);
const canonicalRefs=(r:readonly SkillRef[])=>[...r].sort((a,b)=>a.skill_id.localeCompare(b.skill_id));
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false} as const;
const stop=(reason:string)=>({status:'HOLD' as const,reason,reference:null,...flags});
function validEntry(e:RetainedSoilSupportCatalogEntryV1,s:Scope){
 try{
  const {content_sha256,...body}=e,{ref,...binding}=e.support;
  return hash(content_sha256)&&content_sha256===semanticHashV1(body)&&same(binding.scope,s)&&binding.test_only===true&&
   hash(ref.hash)&&ref.hash===semanticHashV1(binding)&&ref.ref.startsWith('test:')&&
   [binding.device_id,binding.binding_id,e.installation_ref,e.registration_fact_id,e.template_code,e.source].every(id)&&
   Array.isArray(e.skill_refs)&&e.skill_refs.length>0&&e.skill_refs.length<=16&&
   e.skill_refs.every(x=>[x.skill_id,x.version,x.binding_fact_id,x.definition_fact_id].every(id))&&
   new Set(e.skill_refs.map(x=>x.skill_id)).size===e.skill_refs.length&&
   ms(e.max_age_ms)&&e.max_age_ms>0&&e.max_age_ms<=86400000&&ms(binding.field_bound_ts_ms)&&binding.field_bound_ts_ms>0;
 }catch{return false;}
}
export function createManagerRetainedRootZoneIrrigationReaderV1({db,admission,clock=Date.now}:{db:PoolClient;admission:RetainedRootZoneObservationAdmissionV1;clock?:()=>number}){
 const {readCurrentSupport,...rawGrant}=admission,g=structuredClone(rawGrant);
 if(g.test_only!==true||g.production_hold!==true||g.physical_execution!==false||g.source_lane!=='SIMULATED_DEV_ONLY'||!same(g.scope,g.scope)||!id(g.program_fact_id)||!id(g.approval_ref)||!ms(g.valid_until_ms)||typeof readCurrentSupport!=='function')throw Error('MCFT_RETAINED_ROOT_ZONE_ADMISSION_REQUIRED');
 async function catalog(){
  if(!ms(clock())||clock()>=g.valid_until_ms)return null;
  const entries=structuredClone(await readCurrentSupport());
  if(!entries||!Array.isArray(entries)||entries.length>64||!entries.every(e=>validEntry(e,g.scope))||
   new Set(entries.map(e=>e.support.device_id)).size!==entries.length||clock()>=g.valid_until_ms)return null;
  return entries.sort((a,b)=>a.support.device_id.localeCompare(b.support.device_id));
 }
 async function select(input:CompositionInput,now:number){
  const entries=await catalog();
  if(!entries)return stop('MCFT_SCIENTIFIC_SOURCE_NOT_CURRENT');
  const soil=input.soil,scope=soil.scope,asOf=Date.parse('modeledThermal' in input?input.modeledThermal.wall_as_of:input.thermal.as_of);
  if(!ms(asOf)||asOf>now||now>=asOf+3600000)return stop('MCFT_OBSERVATION_WINDOW_NOT_CURRENT');
  // Ordinary single-depth support and unsupported region remain point/unknown;
  // do not select them even when newer readings would otherwise look plausible.
  const support=entries.filter(e=>e.support.support.kind==='SYNTHETIC_ROOT_ZONE_MEAN'&&e.support.operator?.kind==='SYNTHETIC_ROOT_ZONE_MEAN_H1_V1'&&
   e.support.support.support_ref===soil.support.support_ref&&e.support.support.root_zone_depth_mm===soil.hydraulic.root_depth_mm.value&&
   Date.parse(e.support.operator.effective_from)<=now&&Date.parse(e.support.operator.effective_until)>now);
  if(!support.length)return stop('MCFT_POINT_TO_ROOT_ZONE_MAPPING_NOT_ESTABLISHED');
  const ids=support.map(e=>e.support.device_id);
  const rows=(await db.query(`SELECT b.device_id,b.field_id,b.bound_ts_ms,d.device_mode,
    (SELECT count(*)::int FROM public.device_binding_index_v1 x WHERE x.tenant_id=b.tenant_id AND x.device_id=b.device_id) AS binding_count
    FROM public.field_index_v1 f JOIN public.device_binding_index_v1 b ON b.tenant_id=f.tenant_id AND b.field_id=f.field_id
    JOIN public.device_index_v1 d ON d.tenant_id=b.tenant_id AND d.device_id=b.device_id
    WHERE f.tenant_id=$1 AND f.project_id=$2 AND f.group_id=$3 AND f.field_id=$4 AND b.device_id=ANY($5::text[])
    ORDER BY b.device_id LIMIT 129`,[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id,ids])).rows;
  if(rows.length>128||new Set(rows.map(x=>x.device_id)).size!==rows.length)return stop('MCFT_DEVICE_BINDING_AMBIGUOUS');
  const bound=rows.filter(r=>r.device_mode==='simulator'&&Number(r.binding_count)===1&&r.field_id===scope.field_id&&
   scope.field_id===r.field_id&&ms(Number(r.bound_ts_ms))&&support.some(e=>e.support.device_id===r.device_id&&e.support.field_bound_ts_ms===Number(r.bound_ts_ms)))
   .map(r=>({device_id:r.device_id as string,bound_ts_ms:Number(r.bound_ts_ms),device_mode:'simulator'}));
  // Reuse the exact existing capability resolver, not a display grant: the
  // device-ID admission comes ONLY from the independent support catalog.
  const capabilities=await resolveCurrentDeviceObservationCapabilitiesV1(db,scope,ids,bound,'SIMULATED_TEST_ONLY',true);
  const matching=capabilities.filter(c=>c.metrics.some(m=>m.metric==='soil_moisture'&&m.unit==='%VWC'&&m.group==='soil')&&
   support.some(e=>e.support.device_id===c.device_id&&e.registration_fact_id===c.registration_fact_id&&e.template_code===c.template_code&&
   semanticHashV1(canonicalRefs(e.skill_refs))===semanticHashV1(canonicalRefs(c.skill_refs as SkillRef[]))));
  if(!matching.length)return stop('MCFT_DEVICE_CAPABILITY_OR_BINDING_NOT_CURRENT');
  if(matching.length!==1)return stop('MCFT_ROOT_ZONE_SUPPORT_AMBIGUOUS');
  const capability=matching[0],entry=support.find(x=>x.support.device_id===capability.device_id)!,binding=bound.find(x=>x.device_id===capability.device_id)!;
  // Inspect the newest raw claim first. An invalid/missing current normalized
  // observation never falls back to an older good sample.
  const rawRows=(await db.query(`SELECT fact_id,source,record_json FROM public.facts WHERE record_json->>'type'='raw_telemetry_v1' AND record_json#>>'{entity,tenant_id}'=$1
    AND record_json#>>'{entity,device_id}'=$2 AND record_json#>>'{payload,metric}'='soil_moisture' ORDER BY occurred_at DESC,fact_id DESC LIMIT 2`,[scope.tenant_id,binding.device_id])).rows;
  const rr=rawRows[0],raw=rr?.record_json,pr=raw?.payload,t=pr?.ts_ms;
  if(!rr||rr.source!==entry.source||pr?.source!==entry.source||pr?.dev_source!=='DEVICE_SIMULATOR_V1'||!ms(t)||
   t<Math.max(binding.bound_ts_ms,capability.admitted_since_ms,asOf)||t>now||now-t>=entry.max_age_ms||
   rawRows[1]?.record_json?.payload?.ts_ms===t)return stop('MCFT_CURRENT_RAW_OBSERVATION_UNAVAILABLE');
  const obsId='obs_'+sha([scope.tenant_id,scope.field_id,binding.device_id,'soil_moisture',t,rr.fact_id].join('|'));
  const observations=(await db.query(`SELECT o.fact_id,o.observed_at_ts_ms,o.value_num,o.unit,o.confidence,o.quality_flags_json,f.record_json,f.source
    FROM public.device_observation_index_v1 o JOIN public.facts f ON f.fact_id=o.fact_id
    WHERE o.tenant_id=$1 AND o.project_id=$2 AND o.group_id=$3 AND o.field_id=$4 AND o.device_id=$5 AND o.metric='soil_moisture' AND o.fact_id=$6 LIMIT 2`,
   [scope.tenant_id,scope.project_id,scope.group_id,scope.field_id,binding.device_id,obsId])).rows;
  const obs=observations[0],j=obs?.record_json,p=j?.payload;
  if(observations.length!==1||obs.source!=='simulator'||obs.fact_id!==obsId||p?.dev_source!=='DEVICE_SIMULATOR_V1'||Number(obs.observed_at_ts_ms)!==t||
   typeof obs.value_num!=='number'||obs.value_num!==p?.value||obs.unit!==p.unit||
   typeof obs.confidence!=='number'||!Number.isFinite(obs.confidence)||obs.confidence<=0||obs.confidence>1||p.confidence!==obs.confidence||
   semanticHashV1(obs.quality_flags_json)!==semanticHashV1(p.quality_flags))return stop('MCFT_CURRENT_OBSERVATION_QUALITY_UNAVAILABLE');
  const capBody={scope,device_id:binding.device_id,bound_ts_ms:binding.bound_ts_ms,registration_fact_id:capability.registration_fact_id!,
   template_code:capability.template_code!,descriptor_version:capability.descriptor_version,skill_refs:canonicalRefs(capability.skill_refs as SkillRef[]),
   installation_ref:entry.installation_ref,source_admission_ref:g.approval_ref,source_admission_sha256:entry.content_sha256};
  const proof={...capBody,ref:{ref:'test:registered-root-zone-capability-'+semanticHashV1(capBody).slice(7),hash:semanticHashV1(capBody)}};
  const evidence:ManagerRawIrrigationObservationEvidenceV1={raw_fact_id:rr.fact_id,raw_record:raw,observation_fact_id:obs.fact_id,observation_record:j,
   current_binding:{device_id:binding.device_id,field_id:scope.field_id,bound_ts_ms:binding.bound_ts_ms},admitted_support:entry.support,admitted_device_capability:proof};
  if(!resolveManagerRawRootZoneObservationV1(evidence,soil))return stop('MCFT_RAW_OBSERVATION_OR_SUPPORT_INVALID');
  return {status:'AVAILABLE' as const,source_catalog_sha256:semanticHashV1(entries),evidence};
 }
 return async function composeRetained(input:CompositionInput){
  try{
   if(!same(input.soil.scope,g.scope)||input.soil.test_only!==true||input.program.fact_id!==g.program_fact_id||!keys.slice(0,5).every(k=>input.program.payload[k]===g.scope[k]))return stop('MCFT_SCIENTIFIC_SOURCE_SCOPE_INVALID');
   const first=await select(input,clock());
   if(first.status!=='AVAILABLE')return first;
   // Re-read both source custody, current binding/registration/Skill and latest
   // raw/normalized evidence before synchronous consumption. A changed source,
   // stale fact or ambiguous newly admitted device cannot reuse the old state.
   const current=await select(input,clock());
   if(current.status!=='AVAILABLE'||semanticHashV1(first)!==semanticHashV1(current)||clock()>=g.valid_until_ms)return stop('MCFT_CURRENT_DEVICE_OR_SOURCE_CHANGED');
   const reference='modeledThermal' in input?composeManagerModeledCalendarIrrigationV1({...input,observation:current.evidence}):composeManagerRawIrrigationV1({...input,observation:current.evidence});
   return reference?{status:'REFERENCE_COMPOSED' as const,reference,reason:null,...flags}:stop('MCFT_CURRENT_SCIENCE_INPUT_UNAVAILABLE');
  }catch{return stop('MCFT_RETAINED_SOURCE_UNAVAILABLE');}
 };
}
