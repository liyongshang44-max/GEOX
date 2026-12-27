// Pure TEST_ONLY scenario chronology. Model day is not the authorization clock.
// Caller must load exact current DB raw facts, current binding, verified journal
// receipt and CAS the prior history in its existing same-program journal.
import {createHash} from 'node:crypto';
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import {type ObservedSimulatedMeasureReceiptV1,validateObservedSimulatedMeasureReceiptIntegrityV1} from './manager_simulated_measure_receipt_v1.js';
type Scope=ObservedSimulatedMeasureReceiptV1['prepared']['scope'];
type Flags={test_only:true;production_hold:true;physical_execution:false;action_authority:false};
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false} as const;
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id'] as const;
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x);
const hex=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const day=(x:unknown):x is string=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const ms=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0;
const same=(a:Scope,b:Scope)=>keys.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const validFlags=(v:Flags)=>v?.test_only===true&&v.production_hold===true&&v.physical_execution===false&&v.action_authority===false;
const eq=(a:unknown,b:unknown)=>digest(a)===digest(b);
type Metric={metric:string;unit:string};
export type SimulatedScenarioCalendarBindingV1={device_id:string;source:string;max_age_ms:number;modeled_day_metric:string;calendar_sha256_metric:string;observations:Metric[]};
export type SimulatedScenarioCalendarV1=Flags&{scope:Scope;program_fact_id:string;crop_code:string;scenario_ref:string;start_day:string;end_day:string;bindings:SimulatedScenarioCalendarBindingV1[]};
export type SimulatedScenarioWallWindowV1=Flags&{scope:Scope;program_fact_id:string;approval_ref:string;not_before_ms:number;valid_until_ms:number};
export type SimulatedScenarioRawRowV1={fact_id:string;source:string;record_json:unknown};
export type SimulatedScenarioEventV1={
 source_event_ref:string;primary_raw_fact_id:string;device_id:string;modeled_day:string;wall_observed_at_ms:number;
 // Independent current field binding, read from device_binding_index_v1.
 binding:{tenant_id:string;field_id:string;device_id:string;bound_at_ms:number};
 rows:SimulatedScenarioRawRowV1[];
 kind:'OBSERVATION'|'SOWING_RECEIPT';
};
type AdmittedPayload=Flags&{scope:Scope;program_fact_id:string;crop_code:string;calendar_sha256:string;approval_ref:string;source_event_ref:string;primary_raw_fact_id:string;primary_metric:string;device_id:string;device_bound_at_ms:number;modeled_day:string;wall_observed_at_ms:number;raw_refs:string[];kind:SimulatedScenarioEventV1['kind'];sowing_receipt_id:string|null;source_lane:'SIMULATED_DEV_ONLY';actual_sowing_day:null};
export type SimulatedScenarioAdmissionV1=AdmittedPayload&{admission_sha256:string};
export type SimulatedScenarioHistoryV1={calendar_sha256:string;admissions:SimulatedScenarioAdmissionV1[];history_sha256:string};
export type AdmitSimulatedScenarioInputV1={calendar:SimulatedScenarioCalendarV1;expected_calendar_sha256:string;window:SimulatedScenarioWallWindowV1;wall_now_ms:number;grant_current:boolean;as_of_modeled_day:string;prior:SimulatedScenarioHistoryV1|null;event:SimulatedScenarioEventV1;sowing_receipt?:ObservedSimulatedMeasureReceiptV1};
function validCalendar(c:SimulatedScenarioCalendarV1){
 return validFlags(c)&&same(c.scope,c.scope)&&[c.program_fact_id,c.crop_code,c.scenario_ref].every(id)&&day(c.start_day)&&day(c.end_day)&&c.start_day<=c.end_day&&
 (Date.parse(c.end_day)-Date.parse(c.start_day))/86400000<=3660&&Array.isArray(c.bindings)&&c.bindings.length>0&&c.bindings.length<=128&&new Set(c.bindings.map(b=>b.device_id)).size===c.bindings.length&&
 c.bindings.every(b=>id(b.device_id)&&typeof b.source==='string'&&b.source.length>0&&b.source.length<=256&&!/[\x00-\x1f\x7f]/.test(b.source)&&ms(b.max_age_ms)&&b.max_age_ms>0&&b.max_age_ms<=86400000&&Array.isArray(b.observations)&&b.observations.length>0&&b.observations.length<=64&&b.observations.every(m=>id(m.metric)&&typeof m.unit==='string'&&m.unit.length>0&&m.unit.length<=64)&&
 [b.modeled_day_metric,b.calendar_sha256_metric,...b.observations.map(m=>m.metric)].every(id)&&new Set([b.modeled_day_metric,b.calendar_sha256_metric,...b.observations.map(m=>m.metric)]).size===b.observations.length+2);
}
export function simulatedScenarioCalendarDigestV1(c:SimulatedScenarioCalendarV1):string{
 if(!validCalendar(c))throw Error('SIMULATED_SCENARIO_CALENDAR_INVALID');
 return digest(c);
}
function history(calendar_sha256:string,admissions:SimulatedScenarioAdmissionV1[]):SimulatedScenarioHistoryV1{return {calendar_sha256,admissions,history_sha256:digest([calendar_sha256,admissions])};}
const normalizedId=(scope:Scope,device:string,metric:string,t:number,raw:string)=>'obs_'+createHash('sha256').update([scope.tenant_id,scope.field_id,device,metric,t,raw].join('|')).digest('hex');
const sourceMatches=(scope:Scope,device:string,metric:string,t:number,raw:string,source:string)=>/^raw_[a-f0-9]{64}$/.test(raw)&&id(metric)&&(source===raw||source===normalizedId(scope,device,metric,t,raw));
const ref=(v:unknown):v is string=>typeof v==='string'&&/^raw_[a-f0-9]{64}:[a-f0-9]{64}$/.test(v);
// Historical verification has no live authority: it cannot authorize admission.
export function validateSimulatedScenarioHistoryIntegrityV1(c:SimulatedScenarioCalendarV1,h:SimulatedScenarioHistoryV1):boolean{
 try{
 const hash=simulatedScenarioCalendarDigestV1(c);
 if(hash!==h.calendar_sha256||!Array.isArray(h.admissions)||h.admissions.length>4096||h.history_sha256!==digest([hash,h.admissions]))return false;
 const seen=new Set<string>(),devices=new Map<string,number>(); let prev:SimulatedScenarioAdmissionV1|undefined,sown=false;
 for(const a of h.admissions){
  const {admission_sha256,...p}=a;
  if(!validFlags(a)||!same(a.scope,c.scope)||a.program_fact_id!==c.program_fact_id||a.crop_code!==c.crop_code||a.calendar_sha256!==hash||!id(a.approval_ref)||!id(a.source_event_ref)||seen.has(a.source_event_ref)||!c.bindings.some(b=>b.device_id===a.device_id)||!ms(a.device_bound_at_ms)||!ms(a.wall_observed_at_ms)||a.device_bound_at_ms>a.wall_observed_at_ms||
  !day(a.modeled_day)||a.modeled_day<c.start_day||a.modeled_day>c.end_day||prev&&(a.modeled_day<prev.modeled_day||a.wall_observed_at_ms<prev.wall_observed_at_ms)||a.wall_observed_at_ms<=(devices.get(a.device_id)??-1)||!['OBSERVATION','SOWING_RECEIPT'].includes(a.kind)||!Array.isArray(a.raw_refs)||a.raw_refs.length<3||!a.raw_refs.every(ref)||new Set(a.raw_refs).size!==a.raw_refs.length||!sourceMatches(c.scope,a.device_id,a.primary_metric,a.wall_observed_at_ms,a.primary_raw_fact_id,a.source_event_ref)||!a.raw_refs.some(r=>r.startsWith(a.primary_raw_fact_id+':'))||a.source_lane!=='SIMULATED_DEV_ONLY'||a.actual_sowing_day!==null||a.admission_sha256!==digest(p))return false;
  if(a.kind==='SOWING_RECEIPT'){if(sown||!id(a.sowing_receipt_id))return false;sown=true;}else if(a.sowing_receipt_id!==null)return false;
  seen.add(a.source_event_ref); devices.set(a.device_id,a.wall_observed_at_ms);prev=a;
 }
 return true;
 }catch{return false;}
}
function readRaw(c:SimulatedScenarioCalendarV1,b:SimulatedScenarioCalendarBindingV1,row:SimulatedScenarioRawRowV1,t:number){
 const j=row.record_json as any,p=j?.payload;
 if(!p||j.type!=='raw_telemetry_v1'||j.schema_version!==1||j.entity?.tenant_id!==c.scope.tenant_id||j.entity?.device_id!==b.device_id||row.source!==b.source||p.source!==b.source||p.source_lane!=='SIMULATED_DEV_ONLY'||p.is_simulated!==true||p.formal_eligible!==false||p.evidence_level!=='DEBUG'||p.ts_ms!==t||Date.parse(j.occurred_at)!==t||!id(p.metric)||typeof p.unit!=='string'||!(typeof p.value==='string'||typeof p.value==='boolean'||typeof p.value==='number'&&Number.isFinite(p.value)))return null;
 const d=createHash('sha256').update([c.scope.tenant_id,b.device_id,p.metric,t].join('|')).digest('hex');
 if(row.fact_id!=='raw_'+d||p.telemetry_id!==d)return null;
 return {fact_id:row.fact_id,metric:p.metric,unit:p.unit,value:p.value,ref:row.fact_id+':'+digest([p.value,p.unit,t])};
}
// A read-only TEST_ONLY projection of retained, hash-bound environmental measurements.
// Do not use this as a public forecast, satellite image, or physical-device reading.
export function simulatedEnvironmentalAdmissionsV1(c:SimulatedScenarioCalendarV1,h:SimulatedScenarioHistoryV1){
 if(!validateSimulatedScenarioHistoryIntegrityV1(c,h))return [];
 const observation=h.admissions.filter(a=>a.kind==='OBSERVATION');
 const weather=observation.filter(a=>a.primary_metric==='daily_min_temp_f'||a.primary_metric==='daily_max_temp_f').slice(-7);
 const soil=['soil_temperature','soil_moisture'].flatMap(metric=>observation.filter(a=>a.primary_metric===metric).slice(-1));
 return [...weather,...soil].sort((a,b)=>b.wall_observed_at_ms-a.wall_observed_at_ms);
}
export function projectSimulatedEnvironmentalObservationsV1(c:SimulatedScenarioCalendarV1,h:SimulatedScenarioHistoryV1,rows:SimulatedScenarioRawRowV1[]){
 const admissions=simulatedEnvironmentalAdmissionsV1(c,h),byId=new Map(rows.map(r=>[r.fact_id,r]));
 // Legacy retained synthetic 'percent' remains visible as a raw observation.
 // New qualified synthetic VWC uses the existing catalog unit; display grants
 // neither source-QC nor a point-to-root-zone mapping.
 const allowed:Record<string,string[]>={daily_min_temp_f:['degF'],daily_max_temp_f:['degF'],soil_temperature:['celsius'],soil_moisture:['percent','%VWC']};
 const observations=admissions.flatMap(a=>{
  const binding=c.bindings.find(b=>b.device_id===a.device_id);if(!binding)return [];
  return a.raw_refs.flatMap(ref=>{
   const row=byId.get(ref.split(':')[0]);if(!row)return [];
   const x=readRaw(c,binding,row,a.wall_observed_at_ms);
   if(!x||x.ref!==ref||typeof x.value!=='number'||!allowed[x.metric]?.includes(x.unit)||!binding.observations.some(m=>m.metric===x.metric&&m.unit===x.unit))return [];
   if(x.metric==='soil_moisture'&&(x.value<0||x.value>100))return [];
   return [{modeled_day:a.modeled_day,observed_at_ms:a.wall_observed_at_ms,metric:x.metric,unit:x.unit,value:x.value,source_fact_ref:x.fact_id,source_fact_sha256:ref.split(':')[1],admission_sha256:a.admission_sha256}];
  });
 });
 return {status:observations.length?'RETAINED_SIMULATED_OBSERVATIONS':'NO_RETAINED_SIMULATED_OBSERVATIONS',observations,...flags,source_lane:'SIMULATED_DEV_ONLY' as const};
}
const stop=(reason:string)=>({status:'HOLD' as const,reason,...flags});
export function admitSimulatedScenarioObservationV1(i:AdmitSimulatedScenarioInputV1){
 try{
 const {calendar:c,event:e,window:w}=i,sha=simulatedScenarioCalendarDigestV1(c),now=i.wall_now_ms;
 if(sha!==i.expected_calendar_sha256||!hex(sha)||!same(w.scope,c.scope)||w.program_fact_id!==c.program_fact_id||!validFlags(w)||!id(w.approval_ref)||!ms(w.not_before_ms)||!ms(w.valid_until_ms)||!ms(now)||now<w.not_before_ms||now>=w.valid_until_ms||i.grant_current!==true)return stop('SCENARIO_WALL_GRANT_NOT_CURRENT');
 if(!day(i.as_of_modeled_day)||i.as_of_modeled_day<c.start_day||i.as_of_modeled_day>c.end_day||!day(e.modeled_day)||e.modeled_day<c.start_day||e.modeled_day>i.as_of_modeled_day)return stop('SCENARIO_MODELED_DAY_NOT_CURRENT');
 if(!ms(e.wall_observed_at_ms)||e.wall_observed_at_ms<w.not_before_ms||e.wall_observed_at_ms>now||!id(e.source_event_ref)||!['OBSERVATION','SOWING_RECEIPT'].includes(e.kind))return stop('SCENARIO_WALL_OBSERVATION_INVALID');
 const prior=i.prior??history(sha,[]);
 if(!validateSimulatedScenarioHistoryIntegrityV1(c,prior))return stop('SCENARIO_HISTORY_INVALID');
 const retainedLatest=prior.admissions.at(-1);
 if(retainedLatest&&(retainedLatest.modeled_day>i.as_of_modeled_day||retainedLatest.wall_observed_at_ms>now))return stop('SCENARIO_CURSOR_BEHIND_RETAINED_HISTORY');
 const b=c.bindings.find(b=>b.device_id===e.device_id);
 if(!b||e.binding.tenant_id!==c.scope.tenant_id||e.binding.field_id!==c.scope.field_id||e.binding.device_id!==b.device_id||!ms(e.binding.bound_at_ms)||e.binding.bound_at_ms>e.wall_observed_at_ms)return stop('SCENARIO_DEVICE_BINDING_INVALID');
 if(!Array.isArray(e.rows)||e.rows.length<3||e.rows.length>66)return stop('SCENARIO_RAW_OBSERVATION_INVALID');
 const rows=e.rows.map(r=>readRaw(c,b,r,e.wall_observed_at_ms));
 if(rows.some(r=>r===null))return stop('SCENARIO_RAW_OBSERVATION_INVALID');
 const raw=rows.filter(r=>r!==null),byMetric=new Map(raw.map(r=>[r.metric,r]));
 if(byMetric.size!==raw.length)return stop('SCENARIO_DUPLICATE_RAW_METRIC');
 const md=byMetric.get(b.modeled_day_metric),ch=byMetric.get(b.calendar_sha256_metric);
 const obs=raw.filter(r=>r.metric!==b.modeled_day_metric&&r.metric!==b.calendar_sha256_metric);
 const primary=obs.find(r=>r.fact_id===e.primary_raw_fact_id);
 if(md?.unit!=='ISO_DATE'||md.value!==e.modeled_day||ch?.unit!=='sha256'||ch.value!==sha||!obs.length||!primary||!sourceMatches(c.scope,b.device_id,primary.metric,e.wall_observed_at_ms,e.primary_raw_fact_id,e.source_event_ref)||e.source_event_ref!==e.primary_raw_fact_id&&typeof primary.value!=='number'||obs.some(r=>!b.observations.some(m=>m.metric===r.metric&&m.unit===r.unit)))return stop('SCENARIO_RAW_CALENDAR_BINDING_MISSING');
 let sowing_receipt_id:string|null=null;
 if(e.kind==='SOWING_RECEIPT'){
  const r=i.sowing_receipt;
  if(!r||!validateObservedSimulatedMeasureReceiptIntegrityV1(r)||r.prepared.kind!=='SOWING'||!same(r.prepared.scope,c.scope)||r.prepared.program_fact_id!==c.program_fact_id||r.prepared.approval_ref!==w.approval_ref||r.prepared.device_id!==b.device_id||r.prepared.device_bound_at_ms!==e.binding.bound_at_ms||r.simulated_observed_at_ms!==e.wall_observed_at_ms||!r.simulated_receipt_refs.every(v=>obs.some(o=>o.ref===v))||
  !prior.admissions.some(a=>a.source_event_ref===r.prepared.source_event_ref&&a.modeled_day===e.modeled_day&&a.wall_observed_at_ms<=r.prepared.prepared_at_ms))return stop('SCENARIO_VERIFIED_SOWING_RECEIPT_REQUIRED');
  const paired=obs.filter(o=>r.simulated_receipt_refs.includes(o.ref));
  if(!paired.some(o=>o.unit==='sha256'&&o.value===r.input_sha256)||!paired.some(o=>o.unit==='seed'&&o.value===r.simulated_observed_quantity))return stop('SCENARIO_VERIFIED_SOWING_RECEIPT_REQUIRED');
  sowing_receipt_id=r.receipt_id;
 }else if(i.sowing_receipt!==undefined)return stop('SCENARIO_UNEXPECTED_SOWING_RECEIPT');
 const p:AdmittedPayload={...flags,scope:structuredClone(c.scope),program_fact_id:c.program_fact_id,crop_code:c.crop_code,calendar_sha256:sha,approval_ref:w.approval_ref,source_event_ref:e.source_event_ref,primary_raw_fact_id:e.primary_raw_fact_id,primary_metric:primary.metric,device_id:e.device_id,device_bound_at_ms:e.binding.bound_at_ms,modeled_day:e.modeled_day,wall_observed_at_ms:e.wall_observed_at_ms,raw_refs:raw.map(r=>r.ref).sort(),kind:e.kind,sowing_receipt_id,source_lane:'SIMULATED_DEV_ONLY',actual_sowing_day:null};
 const admission={...p,admission_sha256:digest(p)},existing=prior.admissions.find(a=>a.source_event_ref===e.source_event_ref);
 if(existing)return eq(existing,admission)?{status:'REPLAY' as const,admission:structuredClone(existing),history:structuredClone(prior)}:stop('SCENARIO_EVENT_COLLISION');
 if(now-e.wall_observed_at_ms>=b.max_age_ms)return stop('SCENARIO_RAW_OBSERVATION_STALE');
 const previous=prior.admissions.at(-1);
 if(prior.admissions.length>=4096||previous&&(e.modeled_day<previous.modeled_day||e.wall_observed_at_ms<previous.wall_observed_at_ms)||prior.admissions.some(a=>a.device_id===e.device_id&&a.wall_observed_at_ms>=e.wall_observed_at_ms)||sowing_receipt_id!==null&&prior.admissions.some(a=>a.kind==='SOWING_RECEIPT'))return stop('SCENARIO_NONMONOTONIC_OR_DUPLICATE_SOWING');
 const next=history(sha,[...prior.admissions,admission]);if(!validateSimulatedScenarioHistoryIntegrityV1(c,next))return stop('SCENARIO_HISTORY_INVALID');
 return {status:'ADMITTED' as const,admission,history:next};
 }catch{return stop('SCENARIO_INVALID_INPUT');}
}
