// An independently approved local sensor display, not a model input or device command.
import type {PoolClient} from 'pg';
import type {ManagerAuthorityV1} from '../auth/manager_authority_v1.js';
import {classifyPhysicalMeasurementV1} from '../evidence/physical_qc_v1.js';
export type LocalDeviceDisplayGrantV1={field_id:string;approval_ref:string;valid_until:string;device_ids:readonly string[]};
export type LocalDeviceDisplayResolverV1=(a:ManagerAuthorityV1)=>Promise<LocalDeviceDisplayGrantV1|null>|LocalDeviceDisplayGrantV1|null;
const metrics=['air_temperature','air_humidity','soil_moisture','soil_temperature','water_flow_rate'];
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
export const localDeviceGrantCurrentV1=(g:LocalDeviceDisplayGrantV1|null,a:ManagerAuthorityV1)=>!!g&&g.field_id===a.field_id&&id(g.approval_ref)&&Array.isArray(g.device_ids)&&g.device_ids.length>0&&g.device_ids.length<=32&&g.device_ids.every(id)&&new Set(g.device_ids).size===g.device_ids.length&&Date.parse(g.valid_until)>Date.now()&&a.valid_until_ms>Date.now();
export const sameLocalDeviceGrantV1=(a:LocalDeviceDisplayGrantV1,b:LocalDeviceDisplayGrantV1)=>a.field_id===b.field_id&&a.approval_ref===b.approval_ref&&a.valid_until===b.valid_until&&JSON.stringify([...a.device_ids].sort())===JSON.stringify([...b.device_ids].sort());
export async function readLocalDeviceObservationsV1(c:PoolClient,a:ManagerAuthorityV1,g:LocalDeviceDisplayGrantV1,bindings:readonly {device_id:string;bound_ts_ms:number}[]){
 const admitted=bindings.filter(x=>g.device_ids.includes(x.device_id));
 if(!admitted.length)return {status:'NO_RECORDS' as const,field_id:a.field_id,approval_ref:g.approval_ref,valid_until:new Date(Math.min(Date.parse(g.valid_until),a.valid_until_ms,Date.now()+10000)).toISOString(),semantics:'LOCAL_POINT_OBSERVATION_NOT_FIELD_OR_FORECAST' as const,action_authority:false as const,records:[]};
 const args=[a.tenant_id,a.project_id,a.group_id,a.field_id,admitted.map(x=>x.device_id),metrics];
 // Latest one per device/metric, exact current scope; no operator/raw table access.
 const q=await c.query(`SELECT DISTINCT ON (o.device_id,o.metric) o.device_id,o.metric,o.observed_at_ts_ms,o.value_num,o.unit,o.confidence,o.quality_flags_json,o.fact_id,f.record_json,f.source
 FROM public.device_observation_index_v1 o JOIN public.facts f ON f.fact_id=o.fact_id
 WHERE o.tenant_id=$1 AND o.project_id=$2 AND o.group_id=$3 AND o.field_id=$4 AND o.device_id=ANY($5::text[]) AND o.metric=ANY($6::text[])
 ORDER BY o.device_id,o.metric,o.observed_at_ts_ms DESC LIMIT 161`,args);
 if(q.rows.length>160)throw Error('LOCAL_OBSERVATION_LIMIT');
 const records=q.rows.flatMap(r=>{
  const b=admitted.find(x=>x.device_id===r.device_id),t=Number(r.observed_at_ts_ms),v=r.value_num,p=r.record_json?.payload,e=r.record_json?.entity,qc=p?.ingress_physical_qc;
  if(!b||!Number.isSafeInteger(t)||t<b.bound_ts_ms||t>Date.now()||typeof v!=='number'||!Number.isFinite(v)||typeof r.unit!=='string'||!id(r.fact_id)||r.source!=='gateway'||r.record_json?.type!=='device_observation_v1'||p?.is_simulated!==false||p.source_lane!=='FORMAL_OPERATION'||p.evidence_level!=='FORMAL'||e?.tenant_id!==a.tenant_id||e?.project_id!==a.project_id||e?.group_id!==a.group_id||e?.field_id!==a.field_id||e?.device_id!==r.device_id||p?.metric!==r.metric||p?.value!==v||p?.unit!==r.unit||p?.observed_at_ts_ms!==t||!Array.isArray(r.quality_flags_json)||JSON.stringify(p?.quality_flags)!==JSON.stringify(r.quality_flags_json))return [];
  // Preserve actual physical QC; a unit normalized without evidence is not a valid point.
  if(!qc||qc.schema_version!=='ingress_physical_qc_snapshot_v1'||qc.source_fact_id!==p.source_fact_id||qc.physical_qc?.physical_validity!=='PASS')return [];
  const verified=classifyPhysicalMeasurementV1({metric:qc.source_metric,value:qc.source_value,unit:qc.source_unit});
  if(verified.physical_validity!=='PASS'||verified.canonical_metric!==r.metric||verified.numeric_value!==v||verified.canonical_unit!==r.unit)return [];
  const flags=r.quality_flags_json;
  if(flags.some((x:unknown)=>x!=='OK')||!flags.includes('OK')||typeof r.confidence!=='number'||r.confidence<0||r.confidence>1||p.confidence!==r.confidence)return [];
  return [{device_id:r.device_id,metric:r.metric,observed_at:new Date(t).toISOString(),value:v,unit:r.unit,confidence:r.confidence,fact_id:r.fact_id,quality:'PHYSICAL_QC_PASS' as const}];
 });
 return {status:records.length?'AVAILABLE' as const:'NO_RECORDS' as const,field_id:a.field_id,approval_ref:g.approval_ref,valid_until:new Date(Math.min(Date.parse(g.valid_until),a.valid_until_ms,Date.now()+10000)).toISOString(),semantics:'LOCAL_POINT_OBSERVATION_NOT_FIELD_OR_FORECAST' as const,action_authority:false as const,records};
}
