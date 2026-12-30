// Existing autonomous product host's current-season raw reader.
// A local TEST_ONLY owner admission pins the exact support installation and
// scope. The manager/browser cannot supply identifiers, stage or dose.
import type {PoolClient} from 'pg';
import {digest,sha256} from '../domain/field/soil_csv_p2_v1.js';
import {buildIngressPhysicalQcSnapshotV1} from '../evidence/ingress_physical_qc_snapshot_v1.js';
import {semanticHashV1} from '../domain/twin_runtime/canonical_identity_v1.js';
import type {AutonomousNativeScopeV1 as Scope} from '../auth/manager_autonomous_service_authority_v1.js';
export type MidseasonRawSourceAdmissionV1={
 scope:Scope;approval_ref:string;source:string;device_id:string;device_bound_at_ms:number;
 not_before_ms:number;valid_until_ms:number;max_age_ms:number;
 semantics:'INDEPENDENT_TEST_ONLY_CURRENT_SEASON_ROOT_ZONE_SOURCE';
 test_only:true;source_lane:'SIMULATED_DEV_ONLY';production_hold:true;physical_execution:false;action_authority:false;content_sha256:string;
};
export type CurrentMidseasonObservationV1={fact_id:string;ts_ms:number;raw_fact_id:string;custody_sha256:string};
type Window={scope:Scope;approval_ref:string;created_at_ms:number;valid_until_ms:number};
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'] as const;
const same=(a:Scope,b:Scope)=>keys.every(k=>typeof a?.[k]==='string'&&a[k]&&a[k]===b?.[k]);
export async function readManagerAutonomousMidseasonObservationV1(db:Pick<PoolClient,'query'>,a:MidseasonRawSourceAdmissionV1,w:Window,now:number):Promise<CurrentMidseasonObservationV1|null>{
 try{
  const {content_sha256,...body}=a;
  if(content_sha256!==digest(body)||!same(a.scope,w.scope)||a.approval_ref!==w.approval_ref||
   a.semantics!=='INDEPENDENT_TEST_ONLY_CURRENT_SEASON_ROOT_ZONE_SOURCE'||a.test_only!==true||a.source_lane!=='SIMULATED_DEV_ONLY'||a.production_hold!==true||a.physical_execution!==false||a.action_authority!==false||
   typeof a.source!=='string'||!a.source||typeof a.device_id!=='string'||!a.device_id||
   ![a.device_bound_at_ms,a.not_before_ms,a.valid_until_ms,a.max_age_ms,now].every(Number.isSafeInteger)||a.max_age_ms<=0||a.max_age_ms>86400000||
   a.not_before_ms<w.created_at_ms||a.valid_until_ms>w.valid_until_ms||now<a.not_before_ms||now>=a.valid_until_ms||a.device_bound_at_ms>now)return null;
  const scope=w.scope,b=(await db.query('SELECT tenant_id,field_id,device_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2',[scope.tenant_id,a.device_id])).rows;
  if(b.length!==1||b[0].tenant_id!==scope.tenant_id||b[0].field_id!==scope.field_id||b[0].device_id!==a.device_id||Number(b[0].bound_ts_ms)!==a.device_bound_at_ms)return null;
  // Do not filter away a newer observation from a different field or source
  // for the same device. Its presence invalidates the current admitted source.
  const rows=(await db.query("SELECT fact_id,source,record_json FROM public.facts WHERE record_json->>'type'='device_observation_v1' AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=$2 AND record_json#>>'{payload,metric}'='soil_moisture' ORDER BY occurred_at DESC,fact_id DESC LIMIT 2",[scope.tenant_id,a.device_id])).rows;
  const r=rows[0],j=r?.record_json,p=j?.payload,t=p?.observed_at_ts_ms;
  if(!r||r.source!=='simulator'||keys.slice(0,4).some(k=>j.entity?.[k]!==scope[k])||j.entity?.device_id!==a.device_id||!Number.isSafeInteger(t)||t<a.not_before_ms||t<a.device_bound_at_ms||t>now||now-t>=a.max_age_ms||rows[1]?.record_json?.payload?.observed_at_ts_ms===t||
   p.metric!=='soil_moisture'||p.unit!=='%VWC'||typeof p.value!=='number'||!Number.isFinite(p.value)||p.value<0||p.value>100||!Array.isArray(p.quality_flags)||!p.quality_flags.length||!p.quality_flags.every((v:unknown)=>v==='OK')||
   p.source_lane!=='SIMULATED_DEV_ONLY'||p.is_simulated!==true||p.formal_eligible!==false||p.evidence_level!=='DEBUG')return null;
  const rawId='raw_'+sha256([scope.tenant_id,a.device_id,'soil_moisture',t].join('|')),obsId='obs_'+sha256([scope.tenant_id,scope.field_id,a.device_id,'soil_moisture',t,rawId].join('|'));
  if(r.fact_id!==obsId||p.source_fact_id!==rawId)return null;
  const rr=(await db.query('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=$1',[rawId])).rows,raw=rr[0],k=raw?.record_json,v=k?.payload;
  if(rr.length!==1||raw.fact_id!==rawId||raw.source!==a.source||k?.type!=='raw_telemetry_v1'||k.schema_version!==1||k.entity?.tenant_id!==scope.tenant_id||k.entity?.device_id!==a.device_id||Date.parse(k.occurred_at)!==t||
   v?.source!==a.source||v.source_lane!=='SIMULATED_DEV_ONLY'||v.is_simulated!==true||v.formal_eligible!==false||v.evidence_level!=='DEBUG'||v.telemetry_id!==rawId.slice(4)||v.ts_ms!==t||v.metric!=='soil_moisture'||v.value!==p.value)return null;
  const qc=buildIngressPhysicalQcSnapshotV1({source_fact_id:rawId,metric:v.metric,value:v.value,unit:v.unit});
  if(semanticHashV1(qc)!==semanticHashV1(p.ingress_physical_qc)||qc.physical_qc.measurement_health!=='VALID'||qc.physical_qc.physical_validity!=='PASS'||qc.physical_qc.canonical_unit!=='%VWC'||qc.physical_qc.numeric_value!==p.value)return null;
  return {fact_id:obsId,ts_ms:t,raw_fact_id:rawId,custody_sha256:digest([a.content_sha256,r,raw,b[0]])};
 }catch{return null;}
}
