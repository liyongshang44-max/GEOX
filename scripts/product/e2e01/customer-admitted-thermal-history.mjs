// Retained source admission for the existing Manager plan. No external fetch,
// grant issuance, field-source selection by browser, or model qualification.
// Existing source/custody authority supplies the four callbacks; without
// independently admitted exact bytes this reader returns no source.
import {createHash} from 'node:crypto';
import {customerWorkspaceProfile,customerAdrRouteFieldScopeV1} from './contract.mjs';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {dateValue,localDate} from '../../../apps/server/src/domain/program/manager_corn_thermal_adapter_v1.ts';
import {validExternalObservedManagerSowingProofV1} from '../../../apps/server/src/domain/program/manager_season_thermal_progress_v1.ts';
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_fact_id','boundary_version','boundary_sha256'];
const eq=(a,b,ks=keys)=>ks.every(k=>typeof a?.[k]==='string'&&a[k]===b?.[k]);
const instant=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const fail=()=>{throw Error('CUSTOMER_THERMAL_SOURCE_NOT_CURRENT');};
const sha=b=>createHash('sha256').update(b).digest('hex');
const exactTrue=v=>{if(v instanceof Promise)void v.catch(()=>{});return v===true;};
export function createCustomerAdmittedThermalHistoryV1({testOnly,subject,readPolicy,readAdmissions,readContext,assertAuthority,assertCurrentAdmission,assertExternalObservedSowingCurrent,clock=Date.now}={}){
 if(testOnly!==true||typeof subject!=='string'||![readPolicy,readAdmissions,readContext,assertAuthority,assertCurrentAdmission,clock].every(f=>typeof f==='function'))fail();
 function rowFor(a,scope){
  const now=clock(),policy=readPolicy(),profile=customerWorkspaceProfile(policy,subject),land=customerAdrRouteFieldScopeV1(policy,profile,a?.field_id,now);
  if(!land||!a||a.actor_id!=='fdw_'+subject||a.mapping_version!=='fdw-local-mapping-v1'||a.action!=='READ_FIELD_GEOMETRY'||
     !Number.isFinite(a.valid_until_ms)||a.valid_until_ms<=now||!eq(a,profile.scope,keys.slice(0,3))||
     !eq(a,scope,keys.slice(0,4))||!keys.every(k=>typeof scope?.[k]==='string'&&scope[k].length)||
     !['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM'].every(x=>policy.field_grants.includes(x))||!exactTrue(assertAuthority(a)))fail();
  const rows=readAdmissions(a,scope);
  if(!Array.isArray(rows)||rows.length>32)fail();
  const matches=rows.filter(r=>eq(r?.scope,scope));
  if(!matches.length)return null;if(matches.length!==1)fail();
  const row=structuredClone(matches[0]);
  if(row.actor_id!==a.actor_id||row.mapping_version!==a.mapping_version||row.mode!=='TEST_ONLY'||
     typeof row.approval_ref!=='string'||!row.approval_ref||!hash(row.context_sha256)||
     !instant(row.valid_from)||!instant(row.valid_until)||Date.parse(row.valid_from)>now||Date.parse(row.valid_until)<=now||Date.parse(row.valid_until)>land.until||
     !exactTrue(assertCurrentAdmission(a,scope,row)))fail();
  return row;
 }
 // Separate source originals use the *existing* content-addressed reader.
 // No lookup by manager input, no vendor fallback and no source/operation
 // registry created here. Only the independently emitted virtual-device
 // original format is decoded; unsupported real vendor formats remain HOLD.
 const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x);
 const ref=x=>x&&id(x.source_ref)&&typeof x.source_sha256==='string'&&/^sha256:[a-f0-9]{64}$/.test(x.source_sha256);
 const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false,native_receipt:false};
 const safe=x=>Object.entries(flags).every(([k,v])=>x?.[k]===v);
 const exactKeys=(x,ks)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
 const scopeKeys=[...keys,'program_id'];
 const readOriginal=(r)=>{
  if(!ref(r))fail();const raw=readContext(r.source_sha256.slice(7));
  if(!Buffer.isBuffer(raw)||!raw.length||raw.length>1024*1024||sha(raw)!==r.source_sha256.slice(7))fail();
  try{return JSON.parse(raw.toString('utf8'));}catch{fail();}
 };
 function externalObservedSource(a,row,source){
  const admission=source.external_observed_sowing_admission,now=new Date(clock()).toISOString(),flagKeys=Object.keys(flags);
  // A prepopulated proof or actual_sowing object may never become an admitted
  // B source. Derive them only after original bytes are independently read.
  if(source.external_observed_sowing!==undefined)fail();
  if(admission===undefined)return source;
  if(source.actual_sowing!==undefined||typeof assertExternalObservedSowingCurrent!=='function'||
     !exactKeys(admission,['schema','semantics','source_data_class','scope','provider_id','source_approval_ref','archive_provider_id','archive_approval_ref','observation_ref','archive_ref','valid_from','valid_until',...flagKeys])||
     admission.schema!=='geox.external-observed-sowing-admission.v1'||admission.semantics!=='EXTERNAL_OBSERVED'||admission.source_data_class!=='VIRTUAL_EXTERNAL_DEVICE_TEST_ONLY'||!safe(admission)||
     !exactKeys(admission.scope,scopeKeys)||!eq(admission.scope,row.scope)||!id(admission.scope.program_id)||!id(admission.provider_id)||!id(admission.archive_provider_id)||!id(admission.source_approval_ref)||!id(admission.archive_approval_ref)||
     new Set([admission.source_approval_ref,admission.archive_approval_ref,row.approval_ref]).size!==3||
     !ref(admission.observation_ref)||!ref(admission.archive_ref)||admission.observation_ref.source_ref===admission.archive_ref.source_ref||admission.observation_ref.source_sha256===admission.archive_ref.source_sha256||
     ![now,admission.valid_from,admission.valid_until].every(instant)||admission.valid_from>now||admission.valid_until<=now||admission.valid_until>row.valid_until||admission.valid_until>source.valid_until||digest(admission.archive_ref)!==digest(source.history_ref))fail();
  const event=readOriginal(admission.observation_ref),archive=readOriginal(admission.archive_ref);
  // No manager declaration, planned operation, target total, guessed date,
  // unsupported real-vendor record or post-hoc GEOX receipt qualifies.
  const common=['schema','semantics','source_data_class','scope','provider_id','source_approval_ref','crop_code','cultivar_id','region_id','local_time_zone','observed_at','available_at','source_lane',...flagKeys];
  if(!exactKeys(event,[...common,'event_id','operation_kind','result_status','coverage_semantics','event_time_semantics','execution_start','execution_end'])||
     !exactKeys(archive,[...common,'sowing_event_id','history_semantics','days'])||!safe(event)||!safe(archive)||
     event.schema!=='geox.virtual-external-sowing-event.v1'||archive.schema!=='geox.virtual-external-daily-extrema.v1'||
     [event,archive].some(x=>x.semantics!=='EXTERNAL_OBSERVED'||x.source_data_class!==admission.source_data_class||x.source_lane!=='SIMULATED_DEV_ONLY'||!exactKeys(x.scope,scopeKeys)||!eq(x.scope,admission.scope,scopeKeys)||!id(x.crop_code)||!id(x.cultivar_id)||!id(x.region_id)||![x.observed_at,x.available_at].every(instant)||x.observed_at>x.available_at||x.available_at>source.available_at)||
     event.provider_id!==admission.provider_id||event.source_approval_ref!==admission.source_approval_ref||archive.provider_id!==admission.archive_provider_id||archive.source_approval_ref!==admission.archive_approval_ref||
     !id(event.event_id)||archive.sowing_event_id!==event.event_id||event.operation_kind!=='SOWING'||event.result_status!=='COMPLETED'||event.coverage_semantics!=='VIRTUAL_DEVICE_OBSERVED_CURRENT_BOUNDARY_COMPLETION'||event.event_time_semantics!=='SIMULATED_MODEL_LOGICAL_TIME_NOT_ACTUAL_FIELD_TIME'||
     !['CORN','MAIZE'].includes(event.crop_code)||!['crop_code','cultivar_id','region_id','local_time_zone'].every(k=>event[k]===archive[k])||event.local_time_zone!==source.local_time_zone||archive.history_semantics!==source.history_semantics||event.available_at>archive.available_at||
     ![now,event.execution_start,event.execution_end,source.available_at].every(instant)||event.execution_start>=event.execution_end||event.execution_end>event.observed_at||source.available_at>now||
     digest(archive.days)!==digest(source.days)||!Array.isArray(archive.days))fail();
  // Distinct clock domains. execution_start/end are observed virtual logical
  // event time, observed_at/available_at are source custody wall instants.
  // A complete current local day archive is independently verified; an
  // absent day, extra future day or unsupported source cannot be filled in.
  const earliest_date=localDate(Date.parse(event.execution_start),event.local_time_zone),latest_date=localDate(Date.parse(event.execution_end),event.local_time_zone),priorDay=new Date(dateValue(localDate(Date.parse(now),event.local_time_zone))-86400000).toISOString().slice(0,10),count=(dateValue(priorDay)-dateValue(earliest_date))/86400000+1;
  if(localDate(Date.parse(archive.available_at),archive.local_time_zone)<=priorDay||latest_date>priorDay||latest_date<earliest_date||!Number.isSafeInteger(count)||count<1||count>732||archive.days.length!==count||archive.days.some((d,j)=>!exactKeys(d,['local_date','coverage','max_temp_f','min_temp_f'])||d.local_date!==new Date(dateValue(earliest_date)+j*86400000).toISOString().slice(0,10)||d.coverage!=='COMPLETE'||!Number.isFinite(d.min_temp_f)||!Number.isFinite(d.max_temp_f)||d.min_temp_f>d.max_temp_f))fail();
  // Current independent source-role/owner grant and canonical field, exact
  // Program, crop/cultivar identity, boundary and source rights must be
  // separately checked by the trusted normal host. Exact bytes alone are
  // not authorization. Async truthiness, missing callbacks and revoked
  // source all fail closed. Existing context admission is also rechecked.
  if(!exactTrue(assertExternalObservedSowingCurrent(a,row.scope,structuredClone(admission),structuredClone(event),structuredClone(archive)))||!exactTrue(assertCurrentAdmission(a,row.scope,row)))fail();
  const body={...admission,event_id:event.event_id,crop_code:event.crop_code,cultivar_id:event.cultivar_id,region_id:event.region_id,local_time_zone:event.local_time_zone,operation_kind:event.operation_kind,result_status:event.result_status,coverage_semantics:event.coverage_semantics,event_time_semantics:event.event_time_semantics,execution_start:event.execution_start,execution_end:event.execution_end,observed_at:event.observed_at,available_at:event.available_at,archive_observed_at:archive.observed_at,archive_available_at:archive.available_at,earliest_date,latest_date,archive_day_count:count,archive_days_sha256:digest(archive.days)};
  const admitted={...source,actual_sowing:{earliest_date,latest_date,crop_code:event.crop_code,cultivar_id:event.cultivar_id,...admission.observation_ref},external_observed_sowing:{...body,proof_sha256:digest(body)},admitted_context_sha256:row.context_sha256};
  // Scope/cultivar/region and archive proof same as the downstream consumer.
  if(!validExternalObservedManagerSowingProofV1(admitted,{scope:row.scope,crop_code:event.crop_code,cultivar_id:event.cultivar_id,season_start:earliest_date,season_end:priorDay,as_of:now}))fail();
  return admitted;
 }
 function load(row,a){
  const raw=readContext(row.context_sha256);
  if(!Buffer.isBuffer(raw)||!raw.length||raw.length>1024*1024||sha(raw)!==row.context_sha256)fail();
  let source;try{source=JSON.parse(raw.toString('utf8'));}catch{fail();}
  if(!source||!eq(source.scope,row.scope)||source.approval_ref!==row.approval_ref||
     !instant(source.available_at)||!instant(source.valid_until)||source.valid_until>row.valid_until||
     source.history_semantics!=='FIELD_BOUND_HISTORICAL_LOCAL_DAY_EXTREMA_F'||!Array.isArray(source.days)||source.days.length>732||
     (source.stage_qualification!==undefined&&!source.cultivar_stage_policy))fail();
  // Independent admission covers availability, field-to-temperature spatial
  // qualification, source custody, cultivar-region policy applicability,
  // sowing record, uncertainty and method references. Bytes are immutable.
  return {...externalObservedSource(a,row,source),admitted_context_sha256:row.context_sha256};
 }
 const read=async(a,scope)=>{const row=rowFor(a,scope);return row?load(row,a):null;};
 const assertCurrent=(a,scope,source)=>{
  const row=rowFor(a,scope);if(!row||source.admitted_context_sha256!==row.context_sha256||
      digest(load(row,a))!==digest(source))return false;
  return true;
 };
 return Object.freeze({mode:'TEST_ONLY',read,assertCurrent});
}
