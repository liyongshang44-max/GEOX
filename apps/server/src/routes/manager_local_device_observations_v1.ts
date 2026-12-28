// An independently approved local sensor display, not a model input or device command.
import type {PoolClient} from 'pg';
import type {ManagerAuthorityV1} from '../auth/manager_authority_v1.js';
import {classifyPhysicalMeasurementV1} from '../evidence/physical_qc_v1.js';
import {DEVICE_TEMPLATES_V1,isNewDeviceTemplateCodeV1,LEGACY_MANAGER_OBSERVATION_DESCRIPTORS_V1,type DeviceObservationMetricDescriptorV1,type ResolvedDeviceTemplateV1} from '../domain/device_templates/device_templates_v1.js';
import {resolveRegisteredDeviceTemplateV1,DeviceTemplatePackageErrorV1} from '../domain/device_templates/registered_device_template_v1.js';
import {isTelemetryMetricNameV1} from '@geox/contracts';
export type LocalDeviceDisplayGrantV1={field_id:string;approval_ref:string;valid_until:string;device_ids:readonly string[]};
export type LocalDeviceDisplayResolverV1=(a:ManagerAuthorityV1)=>Promise<LocalDeviceDisplayGrantV1|null>|LocalDeviceDisplayGrantV1|null;
// Observation rows refer to the current, exact device registration and skill
// binding. Raw facts remain immutable; a subsequent revocation/version change
// cannot silently inherit the previously selected capability.
const MAX_LOCAL_RECORDS=512;
type Binding={device_id:string;bound_ts_ms:number;device_mode?:string|null};
type SkillRef={skill_id:string;version:string;binding_fact_id:string;definition_fact_id?:string};
type ObservationCapability={device_id:string;admitted_since_ms:number;template_code:string|null;descriptor_version:string;registration_fact_id:string|null;skill_refs:SkillRef[];metrics:readonly DeviceObservationMetricDescriptorV1[]};
// Existing display and independent scientific source admission share only
// the read-only registration/Skill capability resolver. Neither caller obtains
// an authorization from this function. Strict science is TEST_ONLY and
// additionally requires the exact current definition (not legacy display).
export async function resolveCurrentDeviceObservationCapabilitiesV1(c:PoolClient,a:Pick<ManagerAuthorityV1,'tenant_id'|'project_id'|'group_id'>,admittedDeviceIds:readonly string[],bindings:readonly Binding[],simulationMode?:'SIMULATED_TEST_ONLY',strictScience=false,strictDescriptor?:'READ_ONLY_PROVIDER_DISCOVERY'):Promise<ObservationCapability[]>{
 if(strictScience&&simulationMode!=='SIMULATED_TEST_ONLY')return [];
 // Current real registered descriptor proof is a separate read-only use;
 // it never relaxes the original simulation-only scientific admission.
 const strict=strictScience||strictDescriptor==='READ_ONLY_PROVIDER_DISCOVERY';
 const admitted=bindings.filter(x=>admittedDeviceIds.includes(x.device_id));
 if(!admitted.length)return [];
 const ids=admitted.map(x=>x.device_id);
 // Read the source facts (no projection refresh/DDL), because a stale registry
 // index must not continue displaying a revoked capability. No credential
 // payloads, unrelated devices, or tenant-wide data are returned.
 const regs=(await c.query(`SELECT DISTINCT ON (record_json#>>'{entity,device_id}') fact_id,occurred_at,source,
  record_json#>>'{entity,device_id}' AS device_id,record_json#>>'{payload,device_template}' AS template_code,
  record_json#>>'{payload,device_mode}' AS device_mode,record_json#>'{payload,device_template_registry_ref}' AS template_registry_ref,
  count(*) OVER(PARTITION BY record_json#>>'{entity,device_id}',occurred_at) AS timestamp_count
  FROM public.facts WHERE record_json @> jsonb_build_object('type','device_registered_v1','entity',jsonb_build_object('tenant_id',$1::text))
  AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=ANY($2::text[])
  ORDER BY record_json#>>'{entity,device_id}',occurred_at DESC`,[a.tenant_id,ids])).rows;
 const states=(await c.query(`SELECT DISTINCT ON (record_json#>>'{payload,bind_target}',record_json#>>'{payload,skill_id}')
  fact_id,occurred_at,source,record_json#>>'{payload,bind_target}' AS device_id,
  record_json#>>'{payload,skill_id}' AS skill_id,record_json#>>'{payload,version}' AS version,
  record_json#>>'{payload,status}' AS status,record_json#>>'{payload,category}' AS category,
  record_json#>>'{payload,rollout_mode}' AS rollout_mode,record_json#>>'{payload,trigger_stage}' AS trigger_stage,
  record_json#>>'{payload,config_patch,template_code}' AS template_code,
  count(*) OVER(PARTITION BY record_json#>>'{payload,bind_target}',record_json#>>'{payload,skill_id}',occurred_at) AS timestamp_count
  FROM public.facts WHERE record_json @> jsonb_build_object('type','skill_binding_v1','payload',jsonb_build_object('tenant_id',$1::text,'project_id',$2::text,'group_id',$3::text,'scope_type','DEVICE'))
  AND record_json#>>'{payload,tenant_id}'=$1 AND record_json#>>'{payload,project_id}'=$2
  AND record_json#>>'{payload,group_id}'=$3 AND record_json#>>'{payload,scope_type}'='DEVICE'
  AND record_json#>>'{payload,bind_target}'=ANY($4::text[])
  ORDER BY record_json#>>'{payload,bind_target}',record_json#>>'{payload,skill_id}',occurred_at DESC LIMIT 513`,[a.tenant_id,a.project_id,a.group_id,ids])).rows;
 if(states.length>512)throw Error('LOCAL_SKILL_RESOLUTION_LIMIT');
 const skillIds=[...new Set(states.map(r=>r.skill_id).filter(id))];
 const definitions=skillIds.length?(await c.query(`SELECT DISTINCT ON (record_json#>>'{payload,skill_id}',record_json#>>'{payload,version}')
  fact_id,occurred_at,source,record_json#>>'{payload,skill_id}' AS skill_id,record_json#>>'{payload,version}' AS version,
  record_json#>>'{payload,status}' AS status,record_json#>>'{payload,enabled}' AS enabled,
  record_json#>>'{payload,category}' AS category,
  count(*) OVER(PARTITION BY record_json#>>'{payload,skill_id}',record_json#>>'{payload,version}',occurred_at) AS timestamp_count
  FROM public.facts WHERE record_json @> jsonb_build_object('type','skill_definition_v1','payload',jsonb_build_object('tenant_id',$1::text,'project_id',$2::text,'group_id',$3::text)) AND record_json#>>'{payload,tenant_id}'=$1
  AND record_json#>>'{payload,project_id}'=$2 AND record_json#>>'{payload,group_id}'=$3
  AND record_json#>>'{payload,skill_id}'=ANY($4::text[])
  ORDER BY record_json#>>'{payload,skill_id}',record_json#>>'{payload,version}',occurred_at DESC LIMIT 513`,[a.tenant_id,a.project_id,a.group_id,skillIds])).rows:[];
 if(definitions.length>512)throw Error('LOCAL_SKILL_DEFINITION_LIMIT');
 // Resolve only the current template packages of already admitted devices.
 // A disabled, upgraded or ambiguous definition cannot resurrect old data.
 const dynamic=new Map<string,ResolvedDeviceTemplateV1|null>();
 for(const reg of regs){if(!reg.template_registry_ref||!isNewDeviceTemplateCodeV1(reg.template_code)||dynamic.has(reg.template_code))continue;
  try{dynamic.set(reg.template_code,await resolveRegisteredDeviceTemplateV1(c,a,reg.template_code));}
  catch(e){if(!(e instanceof DeviceTemplatePackageErrorV1))throw e;dynamic.set(reg.template_code,null);}
 }
 return admitted.flatMap<ObservationCapability>(b=>{
  if(simulationMode?b.device_mode!=='simulator':b.device_mode==='simulator')return [];
  const reg=regs.find(r=>r.device_id===b.device_id);
  const current=states.filter(r=>r.device_id===b.device_id);
  // Equal latest timestamps are not ordered events. Random fact IDs cannot
  // resolve an authoritative current state or pick one provenance reference.
  // In particular ACTIVE must not win over same-time DISABLED. Later unique
  // facts may establish a current version without rewriting earlier evidence.
  if(reg&&Number(reg.timestamp_count)!==1)return [];
  if(!strict&&!simulationMode&&!current.length&&(!reg||(reg.source==='control'&&!reg.template_code&&reg.device_mode!=='simulator'&&id(reg.fact_id)&&Number.isFinite(epoch(reg.occurred_at)))))return [{device_id:b.device_id,admitted_since_ms:reg?Math.max(b.bound_ts_ms,epoch(reg.occurred_at)):b.bound_ts_ms,template_code:null,descriptor_version:'legacy-display-v1',registration_fact_id:reg?.fact_id??null,skill_refs:[],metrics:LEGACY_MANAGER_OBSERVATION_DESCRIPTORS_V1}];
  // A typed registration never falls back to the legacy fixed display lane.
  if(!reg||reg.source!=='control'||reg.device_mode!==(simulationMode?'simulator':'real')||!id(reg.fact_id)||!id(reg.template_code))return [];
  const builtin=Object.hasOwn(DEVICE_TEMPLATES_V1,reg.template_code);
  // Registered custom templates are explicitly real-only; simulation may use
  // only already-adapted built-in templates, not arbitrary new metric claims.
  if(simulationMode&&!builtin)return [];
  const template:ResolvedDeviceTemplateV1|null|undefined=builtin?DEVICE_TEMPLATES_V1[reg.template_code]:dynamic.get(reg.template_code);
  const pin=reg.template_registry_ref,currentTemplate=template?.registry_ref;
  if(!template||builtin&&pin||!builtin&&(!pin||!currentTemplate||pin.skill_id!==currentTemplate.skill_id||pin.version!==currentTemplate.version||pin.definition_fact_id!==currentTemplate.definition_fact_id||!id(pin.binding_fact_id)))return [];
  const seen=new Set<string>();
  const metrics=template.observation_metrics.filter(m=>isTelemetryMetricNameV1(m.metric)&&!seen.has(m.metric)&&!!seen.add(m.metric));
  if(!metrics.length||!template.required_observation_skills.length)return [];
  let admittedSince=Math.max(b.bound_ts_ms,epoch(reg.occurred_at),currentTemplate?.active_since_ms??0);
  const skillRefs:SkillRef[]=currentTemplate?[{skill_id:currentTemplate.skill_id,version:currentTemplate.version,binding_fact_id:currentTemplate.binding_fact_id,...(strictDescriptor?{definition_fact_id:currentTemplate.definition_fact_id}:{})}]:[];
  for(const required of template.required_observation_skills){
   const selected=current.find(r=>r.skill_id===required.skill_id);
   const definition=definitions.find(r=>r.skill_id===required.skill_id&&r.version===required.version);
   if(!selected||Number(selected.timestamp_count)!==1||selected.status!=='ACTIVE'||selected.version!==required.version||selected.category!==required.category||selected.rollout_mode!=='DIRECT'||selected.trigger_stage!==required.trigger_stage||!id(selected.fact_id)||selected.source!=='api/skill_registry/v1'||(definition&&(Number(definition.timestamp_count)!==1||definition.status!=='ACTIVE'||definition.enabled==='false')))return [];
   if(strict&&(!definition||definition.source!=='api/skill_registry/v1'||definition.category!==required.category||definition.enabled!=='true'||!id(definition.fact_id)||!Number.isFinite(epoch(definition.occurred_at))))return [];
   admittedSince=Math.max(admittedSince,epoch(selected.occurred_at),strict?epoch(definition.occurred_at):0);
   skillRefs.push({skill_id:required.skill_id,version:required.version,binding_fact_id:selected.fact_id,...(strict?{definition_fact_id:definition.fact_id}:{})});
  }
  if(!Number.isFinite(admittedSince)||admittedSince>Date.now())return [];
  return [{device_id:b.device_id,admitted_since_ms:admittedSince,template_code:template.template_code,descriptor_version:template.observation_descriptor_version,registration_fact_id:reg.fact_id,skill_refs:skillRefs,metrics}];
 }).sort((x,y)=>x.device_id.localeCompare(y.device_id));
}

// Display still requires its own pre-checked grant and retains legacy
// compatibility. It cannot be forwarded as a scientific support permit.
export function resolveLocalObservationCapabilitiesV1(c:PoolClient,a:ManagerAuthorityV1,g:LocalDeviceDisplayGrantV1,bindings:readonly Binding[],simulationMode?:'SIMULATED_TEST_ONLY'){
 return resolveCurrentDeviceObservationCapabilitiesV1(c,a,g.device_ids,bindings,simulationMode);
}

const epoch=(x:unknown)=>x instanceof Date?x.getTime():typeof x==='string'?Date.parse(x):NaN;
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
export const localDeviceGrantCurrentV1=(g:LocalDeviceDisplayGrantV1|null,a:ManagerAuthorityV1)=>!!g&&g.field_id===a.field_id&&id(g.approval_ref)&&Array.isArray(g.device_ids)&&g.device_ids.length>0&&g.device_ids.length<=32&&g.device_ids.every(id)&&new Set(g.device_ids).size===g.device_ids.length&&Date.parse(g.valid_until)>Date.now()&&a.valid_until_ms>Date.now();
export const sameLocalDeviceGrantV1=(a:LocalDeviceDisplayGrantV1,b:LocalDeviceDisplayGrantV1)=>a.field_id===b.field_id&&a.approval_ref===b.approval_ref&&a.valid_until===b.valid_until&&JSON.stringify([...a.device_ids].sort())===JSON.stringify([...b.device_ids].sort());
export async function readLocalDeviceObservationsV1(c:PoolClient,a:ManagerAuthorityV1,g:LocalDeviceDisplayGrantV1,bindings:readonly Binding[],capabilities?:readonly ObservationCapability[]){
 const admitted=capabilities??await resolveLocalObservationCapabilitiesV1(c,a,g,bindings);
 if(!admitted.length)return {status:'NO_RECORDS' as const,field_id:a.field_id,approval_ref:g.approval_ref,valid_until:new Date(Math.min(Date.parse(g.valid_until),a.valid_until_ms,Date.now()+10000)).toISOString(),semantics:'LOCAL_POINT_OBSERVATION_NOT_FIELD_OR_FORECAST' as const,action_authority:false as const,records:[]};
 const metrics=[...new Set(admitted.flatMap(x=>x.metrics.map(m=>m.metric)))];
 const args=[a.tenant_id,a.project_id,a.group_id,a.field_id,admitted.map(x=>x.device_id),metrics];
 // Latest one per device/metric, exact current scope; no operator/raw table access.
 const q=await c.query(`SELECT DISTINCT ON (o.device_id,o.metric) o.device_id,o.metric,o.observed_at_ts_ms,o.value_num,o.unit,o.confidence,o.quality_flags_json,o.fact_id,f.record_json,f.source
 FROM public.device_observation_index_v1 o JOIN public.facts f ON f.fact_id=o.fact_id
 WHERE o.tenant_id=$1 AND o.project_id=$2 AND o.group_id=$3 AND o.field_id=$4 AND o.device_id=ANY($5::text[]) AND o.metric=ANY($6::text[])
 ORDER BY o.device_id,o.metric,o.observed_at_ts_ms DESC LIMIT ${MAX_LOCAL_RECORDS+1}`,args);
 if(q.rows.length>MAX_LOCAL_RECORDS)throw Error('LOCAL_OBSERVATION_LIMIT');
 const records=q.rows.flatMap(r=>{
  const b=admitted.find(x=>x.device_id===r.device_id),descriptor=b?.metrics.find(m=>m.metric===r.metric),t=Number(r.observed_at_ts_ms),v=r.value_num,p=r.record_json?.payload,e=r.record_json?.entity,qc=p?.ingress_physical_qc;
  if(!b||!descriptor||descriptor.unit!==r.unit||!Number.isSafeInteger(t)||t<b.admitted_since_ms||t>Date.now()||typeof v!=='number'||!Number.isFinite(v)||typeof r.unit!=='string'||!id(r.fact_id)||r.source!=='gateway'||r.record_json?.type!=='device_observation_v1'||p?.is_simulated!==false||p.source_lane!=='FORMAL_OPERATION'||p.evidence_level!=='FORMAL'||e?.tenant_id!==a.tenant_id||e?.project_id!==a.project_id||e?.group_id!==a.group_id||e?.field_id!==a.field_id||e?.device_id!==r.device_id||p?.metric!==r.metric||p?.value!==v||p?.unit!==r.unit||p?.observed_at_ts_ms!==t||!Array.isArray(r.quality_flags_json)||JSON.stringify(p?.quality_flags)!==JSON.stringify(r.quality_flags_json))return [];
  // Preserve actual physical QC; a unit normalized without evidence is not a valid point.
  if(!qc||qc.schema_version!=='ingress_physical_qc_snapshot_v1'||qc.source_fact_id!==p.source_fact_id||qc.physical_qc?.physical_validity!=='PASS')return [];
  const verified=classifyPhysicalMeasurementV1({metric:qc.source_metric,value:qc.source_value,unit:qc.source_unit});
  if(verified.physical_validity!=='PASS'||verified.canonical_metric!==r.metric||verified.numeric_value!==v||verified.canonical_unit!==r.unit)return [];
  const flags=r.quality_flags_json;
  if(flags.some((x:unknown)=>x!=='OK')||!flags.includes('OK')||typeof r.confidence!=='number'||r.confidence<0||r.confidence>1||p.confidence!==r.confidence)return [];
  return [{device_id:r.device_id,metric:r.metric,observed_at:new Date(t).toISOString(),value:v,unit:r.unit,confidence:r.confidence,fact_id:r.fact_id,quality:'PHYSICAL_QC_PASS' as const,descriptor:{metric:descriptor.metric,label:descriptor.label,group:descriptor.group,unit:descriptor.unit,template_code:b.template_code,version:b.descriptor_version,registration_fact_id:b.registration_fact_id,skill_refs:b.skill_refs}}];
 });
 return {status:records.length?'AVAILABLE' as const:'NO_RECORDS' as const,field_id:a.field_id,approval_ref:g.approval_ref,valid_until:new Date(Math.min(Date.parse(g.valid_until),a.valid_until_ms,Date.now()+10000)).toISOString(),semantics:'LOCAL_POINT_OBSERVATION_NOT_FIELD_OR_FORECAST' as const,action_authority:false as const,records};
}
