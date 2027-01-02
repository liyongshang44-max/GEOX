// Read-only composition for an independently authorized provider directory
// and its separate exact field/native identity mapping evidence. Reuses the
// current Device Skill resolver; never registers, binds, issues credentials,
// infers actual availability, or invokes a provider/physical device.
import {createHash} from 'node:crypto';
import type {Pool,PoolClient} from 'pg';
import type {ManagerAuthorityV1} from '../auth/manager_authority_v1.js';
import {resolveCurrentDeviceObservationCapabilitiesV1} from './manager_local_device_observations_v1.js';

type Scope=Pick<ManagerAuthorityV1,'tenant_id'|'project_id'|'group_id'|'field_id'|'actor_id'>;
type Flags={test_only:true;production_hold:true;physical_execution:false;action_authority:false};
type CurrentSource=Scope & Flags & {status:'ACTIVE';provider_id:string;account_id:string;source_approval_ref:string;source_version:string;valid_until_ms:number};
export type AuthorizedRegisteredDeviceDirectoryV1=CurrentSource & {
 retrieved_at_ms:number;
 // Null means the source supplies directory identity only, NOT telemetry.
 devices:readonly {provider_device_id:string;display_name:string;metrics:readonly {metric:string;unit:string}[]|null}[];
};
export type RegisteredDeviceIdentityMappingV1=CurrentSource & {
 mapping_approval_ref:string;mapping_version:string;
 // The independently authorized adapter/farm source must know this exact
 // affiliation. Name/model/remote ID equality is never native identity.
 mappings:readonly {provider_device_id:string;native_device_id:string;native_registration_fact_id:string;native_credential_fact_id:string;template_code:string;role_ref:string;field_evidence_ref:string}[];
};
export type AuthorizedRegisteredDeviceDiscoverySourceV1={
 readDirectory:(a:ManagerAuthorityV1)=>Promise<AuthorizedRegisteredDeviceDirectoryV1|null>|AuthorizedRegisteredDeviceDirectoryV1|null;
 readMapping:(a:ManagerAuthorityV1)=>Promise<RegisteredDeviceIdentityMappingV1|null>|RegisteredDeviceIdentityMappingV1|null;
};
type Issue={provider_id:string;account_id:string;provider_device_id:string;display_name:string;reason:'FIELD_OR_IDENTITY_UNRESOLVED'|'IDENTITY_OR_ROLE_CONFLICT'|'NATIVE_REGISTRATION_OR_SKILL_UNRESOLVED'|'UNIT_OR_CAPABILITY_CONFLICT'};
type Candidate={provider_id:string;account_id:string;provider_device_id:string;device_id:string;display_name:string;role_ref:string;template_code:string;status:'AVAILABLE_TO_REVIEW'|'ALREADY_CONNECTED_READ_ONLY';metrics:ReadonlyArray<{metric:string;unit:string;label:string;group:string}>;provider_source_version:string;field_evidence_ref:string;native_registration_fact_id:string;skill_refs:readonly {skill_id:string;version:string;binding_fact_id:string;definition_fact_id?:string}[];actual_availability:null;provider_observation_status:'NOT_ESTABLISHED';action_authority:false};
export type RegisteredDeviceDiscoveryViewV1=Flags & {field_id:string;purpose:'READ_ONLY_REGISTERED_DEVICE_DISCOVERY';binding_authority:false;status:'CURRENT_CANDIDATES'|'PARTIAL'|'SOURCE_UNAVAILABLE';unavailable_sources:number;issues:Issue[];connection_proposal:null|{proposal_sha256:string;devices:Candidate[];valid_until_ms:number;binding_authority:false;action_authority:false}};
export type ManagerRegisteredDeviceDiscoveryV1={mode:'TEST_ONLY';read:(a:ManagerAuthorityV1)=>Promise<RegisteredDeviceDiscoveryViewV1|null>};
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false} as const;
const keys=['tenant_id','project_id','group_id','field_id','actor_id'] as const;
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
const label=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=300&&!/[\x00-\x1f\x7f]/.test(v);
const hex=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const ms=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0;
const ts=(v:unknown)=>v instanceof Date?v.getTime():typeof v==='string'?Date.parse(v):NaN;
const digest=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const same=<T extends CurrentSource>(a:ManagerAuthorityV1,s:T|null,now:number):s is T=>!!s&&keys.every(k=>id(s[k])&&s[k]===a[k])&&a.action==='READ_FIELD_RESOURCES'&&a.valid_until_ms>now&&
 s.status==='ACTIVE'&&s.test_only===true&&s.production_hold===true&&s.physical_execution===false&&s.action_authority===false&&id(s.provider_id)&&id(s.account_id)&&id(s.source_approval_ref)&&s.source_approval_ref!==a.grant_source_ref.id&&hex(s.source_version)&&ms(s.valid_until_ms)&&s.valid_until_ms>now;
const identity=(x:{provider_id:string;account_id:string;provider_device_id:string})=>JSON.stringify([x.provider_id,x.account_id,x.provider_device_id]);
async function native(c:PoolClient,a:ManagerAuthorityV1,m:RegisteredDeviceIdentityMappingV1['mappings'][number]){
 const d=(await c.query(`SELECT d.device_id,d.display_name,c.credential_id,c.issued_ts_ms
 FROM public.device_index_v1 d JOIN public.device_credential_index_v1 c ON c.tenant_id=d.tenant_id AND c.device_id=d.device_id AND c.credential_id=d.last_credential_id
 WHERE d.tenant_id=$1 AND d.device_id=$2 AND d.device_mode='real' AND d.last_credential_status='ACTIVE' AND c.status='ACTIVE' AND c.revoked_ts_ms IS NULL LIMIT 2`,[a.tenant_id,m.native_device_id])).rows;
 const row=d[0],issued=Number(row?.issued_ts_ms);
 if(d.length!==1||row.device_id!==m.native_device_id||!label(row.display_name)||!id(row.credential_id)||!ms(issued)||issued>Date.now())return null;
 const cr=(await c.query(`SELECT fact_id,occurred_at,record_json#>>'{payload,status}' AS status,record_json->>'type' AS kind,record_json#>>'{payload,issued_ts_ms}' AS issued
 FROM public.facts WHERE source='control' AND record_json->>'type' IN ('device_credential_issued_v1','device_credential_revoked_v1')
 AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=$2 AND record_json#>>'{payload,credential_id}'=$3 ORDER BY occurred_at DESC LIMIT 2`,[a.tenant_id,m.native_device_id,row.credential_id])).rows;
 if(cr.length!==1||cr[0].fact_id!==m.native_credential_fact_id||cr[0].kind!=='device_credential_issued_v1'||cr[0].status!=='ACTIVE'||Number(cr[0].issued)!==issued||ts(cr[0].occurred_at)!==issued)return null;
 const binds=(await c.query('SELECT field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2 LIMIT 2',[a.tenant_id,m.native_device_id])).rows;
 const history=(await c.query(`SELECT fact_id,source,occurred_at,record_json#>>'{entity,field_id}' AS field_id,record_json#>>'{payload,bound_ts_ms}' AS bound
 FROM public.facts WHERE record_json->>'type'='device_bound_to_field_v1' AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=$2 ORDER BY occurred_at DESC LIMIT 2`,[a.tenant_id,m.native_device_id])).rows;
 if(binds.length>1||binds.some(x=>x.field_id!==a.field_id))return null;
 const bound=binds.length===1?Number(binds[0].bound_ts_ms):null;
 if(bound===null?history.length!==0:!ms(bound)||bound>Date.now()||history.length!==1||history[0].source!=='control'||history[0].field_id!==a.field_id||Number(history[0].bound)!==bound||ts(history[0].occurred_at)!==bound)return null;
 const caps=await resolveCurrentDeviceObservationCapabilitiesV1(c,a,[m.native_device_id],[{device_id:m.native_device_id,bound_ts_ms:Math.max(issued,bound??0),device_mode:'real'}],undefined,false,'READ_ONLY_PROVIDER_DISCOVERY');
 const cap=caps[0];
 if(caps.length!==1||cap.template_code!==m.template_code||cap.registration_fact_id!==m.native_registration_fact_id||!cap.skill_refs.length||cap.skill_refs.some(x=>!id(x.definition_fact_id)))return null;
 return {cap,bound,display_name:row.display_name};
}
export function createManagerRegisteredDeviceDiscoveryV1({pool,sources,nowMs=Date.now}:{pool:Pick<Pool,'connect'>;sources:readonly AuthorizedRegisteredDeviceDiscoverySourceV1[];nowMs?:()=>number}):ManagerRegisteredDeviceDiscoveryV1{
 // Existing connector compositions are supplied by the trusted host; no
 // default provider, discovery network or manager-controlled source list.
 if(!Array.isArray(sources)||sources.length<1||sources.length>8)throw Error('REGISTERED_DEVICE_DISCOVERY_SOURCES_INVALID');
 const ports:AuthorizedRegisteredDeviceDiscoverySourceV1[]=[...sources];
 async function snapshots(a:ManagerAuthorityV1){
  return Promise.all(ports.map(async s=>{
   try{
    const d:AuthorizedRegisteredDeviceDirectoryV1|null=structuredClone(await s.readDirectory(a)),now=nowMs();
    if(!same(a,d,now)||!ms(d.retrieved_at_ms)||d.retrieved_at_ms>now||d.retrieved_at_ms>=d.valid_until_ms||!Array.isArray(d.devices)||d.devices.length>200||
      d.devices.some(r=>!r||!id(r.provider_device_id)||!label(r.display_name)||r.metrics!==null&&(!Array.isArray(r.metrics)||r.metrics.length>64||r.metrics.some(z=>!z||!id(z.metric)||!label(z.unit))||new Set(r.metrics.map(z=>z.metric)).size!==r.metrics.length)))return null;
    const m:RegisteredDeviceIdentityMappingV1|null=structuredClone(await s.readMapping(a)),t=nowMs();
    const valid=!!m&&same(a,m,t)&&m.provider_id===d.provider_id&&m.account_id===d.account_id&&m.source_approval_ref===d.source_approval_ref&&m.source_version===d.source_version&&
     id(m.mapping_approval_ref)&&m.mapping_approval_ref!==m.source_approval_ref&&m.mapping_approval_ref!==a.grant_source_ref.id&&id(m.mapping_version)&&Array.isArray(m.mappings)&&m.mappings.length<=200&&
     m.mappings.every(x=>!!x&&[x.provider_device_id,x.native_device_id,x.native_registration_fact_id,x.native_credential_fact_id,x.template_code,x.role_ref,x.field_evidence_ref].every(id));
    return {d,m:valid?m:null};
   }catch{return null;}
  }));
 }
 // A qualified source may retrieve identical content under its same exact
 // source/mapping versions more than once. Retrieval custody time advances;
 // it is not a device identity or permission revision. Each snapshot has
 // already passed its own actual time/expiry checks. Reject clock rollback,
 // lost sources, changed versions/content/mappings or any other changed field.
 function sameSnapshots(before:Awaited<ReturnType<typeof snapshots>>,after:Awaited<ReturnType<typeof snapshots>>){
  return before.length===after.length&&before.every((x,i)=>{
   const y=after[i];if(!x||!y)return x===y;
   const {retrieved_at_ms:oldTime,...oldDirectory}=x.d,{retrieved_at_ms:newTime,...newDirectory}=y.d;
   return newTime>=oldTime&&digest(oldDirectory)===digest(newDirectory)&&digest(x.m)===digest(y.m);
  });
 }
 async function resolve(c:PoolClient,a:ManagerAuthorityV1,snap:Awaited<ReturnType<typeof snapshots>>){
  const available=snap.flatMap(x=>x?[x]:[]),entries=available.flatMap(({d,m})=>d.devices.map(r=>({d,r,m,alias:m?.mappings.filter(x=>x.provider_device_id===r.provider_device_id)??[]})));
  const issues:Issue[]=[],devices:Candidate[]=[];
  for(const e of entries){
   const {d,r,m,alias}=e,who={provider_id:d.provider_id,account_id:d.account_id,provider_device_id:r.provider_device_id},issue=(reason:Issue['reason'])=>issues.push({...who,display_name:r.display_name,reason});
   if(entries.filter(x=>identity({provider_id:x.d.provider_id,account_id:x.d.account_id,provider_device_id:x.r.provider_device_id})===identity(who)).length!==1||alias.length>1){issue('IDENTITY_OR_ROLE_CONFLICT');continue;}
   const link=alias[0];if(!m||!link){issue('FIELD_OR_IDENTITY_UNRESOLVED');continue;}
   if(entries.some(x=>x!==e&&x.alias.some(l=>l.native_device_id===link.native_device_id||l.role_ref===link.role_ref))){issue('IDENTITY_OR_ROLE_CONFLICT');continue;}
   const x=await native(c,a,link);
   if(!x){issue('NATIVE_REGISTRATION_OR_SKILL_UNRESOLVED');continue;}
   if(r.metrics!==null&&r.metrics.some(z=>!x.cap.metrics.some(k=>k.metric===z.metric&&k.unit===z.unit))){issue('UNIT_OR_CAPABILITY_CONFLICT');continue;}
   devices.push({...who,device_id:link.native_device_id,display_name:x.display_name,role_ref:link.role_ref,template_code:link.template_code,status:x.bound===null?'AVAILABLE_TO_REVIEW':'ALREADY_CONNECTED_READ_ONLY',
    metrics:x.cap.metrics,provider_source_version:d.source_version,field_evidence_ref:link.field_evidence_ref,native_registration_fact_id:link.native_registration_fact_id,skill_refs:x.cap.skill_refs,actual_availability:null,provider_observation_status:'NOT_ESTABLISHED',action_authority:false});
  }
  const compare=(x:Parameters<typeof identity>[0],y:Parameters<typeof identity>[0])=>identity(x).localeCompare(identity(y));
  return {issues:[...new Map(issues.sort(compare).map(x=>[identity(x)+x.reason,x])).values()],devices:devices.sort(compare)};
 }
 return {mode:'TEST_ONLY',async read(a){
  let c:PoolClient|undefined;
  try{
   if(!id(a.field_id)||a.action!=='READ_FIELD_RESOURCES'||a.valid_until_ms<=nowMs())return null;
   const initial=await snapshots(a),time=nowMs();
   const good=initial.filter(x=>x!==null),unavailable_sources=initial.length-good.length;
   if(nowMs()>=a.valid_until_ms)return null;
   if(!good.length)return {...flags,field_id:a.field_id,purpose:'READ_ONLY_REGISTERED_DEVICE_DISCOVERY',binding_authority:false,status:'SOURCE_UNAVAILABLE',unavailable_sources,issues:[],connection_proposal:null};
   c=await pool.connect();
   const field=await c.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 LIMIT 2',[a.tenant_id,a.project_id,a.group_id,a.field_id]);
   if(field.rows.length!==1)return null;
   const before=await resolve(c,a,initial),fresh=await snapshots(a);
   if(!sameSnapshots(initial,fresh))return null;
   const final=await resolve(c,a,fresh);
   if(digest(before)!==digest(final)||!sameSnapshots(fresh,await snapshots(a)))return null;
   const valid_until_ms=Math.min(a.valid_until_ms,...good.flatMap(x=>[x.d.valid_until_ms,...(x.m?[x.m.valid_until_ms]:[])]));
   if(time>=valid_until_ms||nowMs()>=valid_until_ms)return null;
   const {issues,devices}=final;
   return {...flags,field_id:a.field_id,purpose:'READ_ONLY_REGISTERED_DEVICE_DISCOVERY',binding_authority:false,
    status:issues.length||unavailable_sources?'PARTIAL':'CURRENT_CANDIDATES',unavailable_sources,issues,
    connection_proposal:devices.length?{proposal_sha256:digest([keys.map(k=>a[k]),fresh,devices]),devices,valid_until_ms,binding_authority:false,action_authority:false}:null};
  }catch{return null;}finally{c?.release();}
 }};
}
