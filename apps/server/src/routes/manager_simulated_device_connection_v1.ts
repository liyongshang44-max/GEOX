// Read-only eligibility and evidence for an existing, pre-approved simulated
// device. Native field binding and transaction authorization remain in fields_v1.
import {createHash} from 'node:crypto';
import type {PoolClient} from 'pg';
import {ManagerAuthorityErrorV1,type ManagerAuthorizerV1,type ManagerAuthorityV1} from '../auth/manager_authority_v1.js';
import {resolveLocalObservationCapabilitiesV1,resolveCurrentDeviceObservationCapabilitiesV1} from './manager_local_device_observations_v1.js';
import {readCurrentSimulatedStockCapabilityV1,readCurrentSimulatedReviewCapabilityV1,readCurrentSimulatedWaterCapabilityV1} from '../services/manager_simulated_device_resource_reader_v1.js';
import {classifyPhysicalMeasurementV1} from '../evidence/physical_qc_v1.js';

type Scope={tenant_id:string;project_id:string;group_id:string;field_id:string};
export type SimulatedDeviceConnectionGrantV1=Scope & {
 status:'ACTIVE';mode:'TEST_ONLY';actor_id:string;approval_ref:string;valid_until:string;
 device_ids:readonly string[];
 // Independent installation/support assignment, never supplied by manager.
 // Optional for the established single-device route. Bulk is disabled without it.
 device_roles?:Readonly<Record<string,{role:string;template_code:string;installation_actor_id:string;installation_approval_ref:string}>>;
};
// Installed by the independently authorized, isolated product host only. A
// READ_FIELD_RESOURCES grant by itself NEVER authorizes a write.
export type ManagerSimulatedDeviceConnectionV1={
 mode:'TEST_ONLY';isolated_database:true;external_sources_disabled:true;production_hold:true;physical_execution:false;
 resolveGrant(a:ManagerAuthorityV1):Promise<SimulatedDeviceConnectionGrantV1|null>|SimulatedDeviceConnectionGrantV1|null;
};
const action='READ_FIELD_RESOURCES' as const;
const scopeKeys=['tenant_id','project_id','group_id','field_id','actor_id'] as const;
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const epoch=(x:unknown)=>typeof x==='string'?Date.parse(x):x instanceof Date?x.getTime():NaN;
const integer=(x:unknown)=>typeof x==='number'&&Number.isSafeInteger(x)&&x>0?x:typeof x==='string'&&/^\d+$/.test(x)&&Number.isSafeInteger(Number(x))&&Number(x)>0?Number(x):null;
const SHA=(x:string)=>createHash('sha256').update(x).digest('hex');
const maxAge=300000; // Existing simulation cadence <=60s; stale data is unknown.
const common={test_only:true,production_eligible:false,action_authority:false} as const;
const denied=()=>new ManagerAuthorityErrorV1(403,'SIMULATED_DEVICE_CONNECTION_NOT_APPROVED');
const sameAuth=(a:ManagerAuthorityV1,b:ManagerAuthorityV1)=>scopeKeys.every(k=>a[k]===b[k])&&a.credential_ref===b.credential_ref&&a.mapping_version===b.mapping_version&&a.action===b.action&&['issuer','id','version'].every(k=>a.grant_source_ref[k as keyof typeof a.grant_source_ref]===b.grant_source_ref[k as keyof typeof b.grant_source_ref]);
const rolesPin=(g:SimulatedDeviceConnectionGrantV1)=>JSON.stringify(Object.entries(g.device_roles??{}).sort(([x],[y])=>x.localeCompare(y)).map(([device,r])=>[device,r?.role,r?.template_code,r?.installation_actor_id,r?.installation_approval_ref]));
const equalGrant=(a:SimulatedDeviceConnectionGrantV1,b:SimulatedDeviceConnectionGrantV1)=>scopeKeys.every(k=>a[k]===b[k])&&a.status===b.status&&a.mode===b.mode&&a.approval_ref===b.approval_ref&&a.valid_until===b.valid_until&&JSON.stringify([...a.device_ids].sort())===JSON.stringify([...b.device_ids].sort())&&rolesPin(a)===rolesPin(b);
function grantCurrent(g:SimulatedDeviceConnectionGrantV1|null,a:ManagerAuthorityV1):g is SimulatedDeviceConnectionGrantV1{
 return !!g&&g.status==='ACTIVE'&&g.mode==='TEST_ONLY'&&scopeKeys.every(k=>id(g[k])&&g[k]===a[k])&&
 id(g.approval_ref)&&Array.isArray(g.device_ids)&&g.device_ids.length>0&&g.device_ids.length<=32&&g.device_ids.every(id)&&new Set(g.device_ids).size===g.device_ids.length&&
 epoch(g.valid_until)>Date.now()&&a.valid_until_ms>Date.now();
}
type Row={device_id:string;role?:string;identity_sha256?:string;display_name:string;template_code:string;status:'AVAILABLE_TO_CONNECT'|'CONNECTED';source_lane:'SIMULATED_DEV_ONLY';metrics:{metric:string;label:string;unit:string;group:string}[];observations:{metric:string;label:string;unit:string;value:number;observed_at:string}[]};
async function readCandidate(c:PoolClient,a:ManagerAuthorityV1,g:SimulatedDeviceConnectionGrantV1,device:string,bulk=false,includeObservations=!bulk):Promise<Row|null>{
 if(!grantCurrent(g,a)||!g.device_ids.includes(device))return null;
 const registered=await c.query(`SELECT d.device_id,d.display_name,d.device_mode,d.last_credential_id,d.last_credential_status,c.issued_ts_ms,c.credential_id
 FROM public.device_index_v1 d JOIN public.device_credential_index_v1 c ON c.tenant_id=d.tenant_id AND c.device_id=d.device_id AND c.credential_id=d.last_credential_id
 WHERE d.tenant_id=$1 AND d.device_id=$2 AND d.device_mode='simulator' AND d.last_credential_status='ACTIVE' AND c.status='ACTIVE' AND c.revoked_ts_ms IS NULL LIMIT 2`,[a.tenant_id,device]);
 const d=registered.rows[0],issued=integer(d?.issued_ts_ms);
 if(registered.rows.length!==1||d.device_id!==device||!id(d.credential_id)||d.credential_id!==d.last_credential_id||typeof d.display_name!=='string'||!issued||issued>Date.now())return null;
 // Verify that the credential index agrees with the original current fact,
 // without reading or returning secret/hash values.
 const credential=await c.query(`SELECT fact_id,occurred_at,record_json#>>'{payload,actor_id}' AS actor,record_json#>>'{payload,token_id}' AS token,record_json#>>'{payload,status}' AS status,record_json->>'type' AS kind,record_json#>>'{payload,issued_ts_ms}' AS issued_ts_ms
 FROM public.facts WHERE source='control' AND record_json->>'type' IN ('device_credential_issued_v1','device_credential_revoked_v1')
 AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=$2 AND record_json#>>'{payload,credential_id}'=$3
 ORDER BY occurred_at DESC LIMIT 2`,[a.tenant_id,device,d.credential_id]);
 const cr=credential.rows[0];
 if(!cr||cr.kind!=='device_credential_issued_v1'||cr.status!=='ACTIVE'||integer(cr.issued_ts_ms)!==issued||epoch(cr.occurred_at)!==issued||credential.rows[1]&&epoch(credential.rows[1].occurred_at)===issued)return null;
 const binding=await c.query('SELECT field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2 LIMIT 2',[a.tenant_id,device]);
 if(binding.rows.length>1||binding.rows.some(x=>x.field_id!==a.field_id))return null;
 const bound=binding.rows.length===1?integer(binding.rows[0].bound_ts_ms):null;
 if(binding.rows.length&&!bound)return null;
 const history=await c.query(`SELECT fact_id,occurred_at,source,record_json#>>'{payload,actor_id}' AS actor,record_json#>>'{payload,approval_ref}' AS approval,record_json#>>'{payload,source_lane}' AS lane,record_json#>>'{payload,test_only}' AS test_only,record_json#>>'{payload,action_authority}' AS action_authority,record_json#>>'{entity,field_id}' AS field,record_json#>>'{payload,bound_ts_ms}' AS bound
 FROM public.facts WHERE record_json->>'type'='device_bound_to_field_v1' AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=$2 ORDER BY occurred_at DESC LIMIT 2`,[a.tenant_id,device]);
 // Only first binding, or its independently verified exact readback. Do not
 // resurrect historical/foreign association from a stale projection.
 if(bound===null?history.rows.length!==0:history.rows.length!==1||history.rows[0].source!=='control'||history.rows[0].field!==a.field_id||integer(history.rows[0].bound)!==bound||epoch(history.rows[0].occurred_at)!==bound)return null;
 const assignment=bulk?g.device_roles?.[device]:undefined;
 if(bulk&&(!assignment||![assignment.role,assignment.template_code,assignment.installation_actor_id,assignment.installation_approval_ref].every(id)||cr.actor!==assignment.installation_actor_id||cr.token!==assignment.installation_approval_ref||bound!==null&&(history.rows[0].actor!==a.actor_id||history.rows[0].approval!==g.approval_ref||history.rows[0].lane!=='SIMULATED_DEV_ONLY'||history.rows[0].test_only!=='true'||history.rows[0].action_authority!=='false')))return null;
 const capabilities=bulk?await resolveCurrentDeviceObservationCapabilitiesV1(c,a,[device],[{device_id:device,bound_ts_ms:Math.max(bound??0,issued),device_mode:'simulator'}],'SIMULATED_TEST_ONLY',true):await resolveLocalObservationCapabilitiesV1(c,a,{field_id:g.field_id,device_ids:[device],approval_ref:g.approval_ref,valid_until:g.valid_until},[{device_id:device,bound_ts_ms:Math.max(bound??0,issued),device_mode:'simulator'}],'SIMULATED_TEST_ONLY');
 const stock=capabilities.length===0?await readCurrentSimulatedStockCapabilityV1(c,a,device):null;
 const review=capabilities.length===0&&!stock?await readCurrentSimulatedReviewCapabilityV1(c,a,device):null;
 if(capabilities.length!==1&&!stock&&!review)return null;
 const cap=stock??review??capabilities[0],template_code=cap.template_code,metrics=cap.metrics.map(x=>({...x}));if(!template_code)return null;
 let identity_sha256:string|undefined,water:Awaited<ReturnType<typeof readCurrentSimulatedWaterCapabilityV1>>=null;
 if(assignment){
  if(template_code!==assignment.template_code||!id(cap.registration_fact_id))return null;
  const registration=await c.query(`SELECT record_json FROM public.facts WHERE fact_id=$1 AND source='control'`,[cap.registration_fact_id]);
  const rp=registration.rows[0]?.record_json?.payload;
  if(registration.rows.length!==1||rp?.actor_id!==assignment.installation_actor_id||rp?.token_id!==assignment.installation_approval_ref)return null;
  water=assignment.role==='WATER_RESERVOIR'?await readCurrentSimulatedWaterCapabilityV1(c,a,device):null;
  if(assignment.role==='WATER_RESERVOIR'&&!water)return null;
  if(stock||review){if((stock??review)?.role!==assignment.role)return null;}
  else if(!water&&!((template_code==='soil_probe'&&['SEEDBED_PROBE','ROOTZONE_PROBE'].includes(assignment.role))||(template_code==='ambient_node'&&assignment.role==='WEATHER_STATION')))return null;
  if(water)for(const metric of water.metrics)if(!metrics.some(x=>x.metric===metric.metric))metrics.push(metric);
  identity_sha256=SHA(JSON.stringify([device,d.display_name,assignment.role,assignment.template_code,assignment.installation_actor_id,assignment.installation_approval_ref,cap.registration_fact_id,cr.fact_id,d.credential_id,issued,cap.skill_refs,water?.skill_refs??[],metrics]));
 }
 const observations:Row['observations']=[];
 // Actual raw simulator payloads only, never inferred or formal evidence. The
 // default simulator does not attach a field to normalized observations;
 // exact binding time and immutable source facts prevent pre-bind carryover.
 if(bound!==null&&includeObservations){
  const raw=await c.query(`SELECT DISTINCT ON(record_json#>>'{payload,metric}') fact_id,occurred_at,source,record_json,
   count(*) OVER(PARTITION BY record_json#>>'{payload,metric}',occurred_at) AS same_time_count
   FROM public.facts WHERE record_json->>'type'='raw_telemetry_v1' AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=$2
   AND record_json#>>'{payload,metric}'=ANY($3::text[]) ORDER BY record_json#>>'{payload,metric}',occurred_at DESC LIMIT 33`,[a.tenant_id,device,metrics.map(x=>x.metric)]);
  if(raw.rows.length>32)return null;
  const now=Date.now();
  for(const r of raw.rows){
   const j=r.record_json,p=j?.payload,m=metrics.find(x=>x.metric===p?.metric),ts=integer(p?.ts_ms);
   if(!m||!ts||ts<=bound||ts<Math.max(cap.admitted_since_ms,water?.admitted_since_ms??0)||ts>now||now-ts>=maxAge||epoch(r.occurred_at)!==ts||epoch(j.occurred_at)!==ts||Number(r.same_time_count)!==1||
    j.type!=='raw_telemetry_v1'||j.schema_version!==1||j.entity?.tenant_id!==a.tenant_id||j.entity?.device_id!==device||
    r.source!=='device_simulator_v1'||p.source!==r.source||p.dev_source!=='DEVICE_SIMULATOR_V1'||p.source_lane!=='SIMULATED_DEV_ONLY'||p.is_simulated!==true||p.formal_eligible!==false||p.evidence_level!=='DEBUG')continue;
   const rawId=SHA([a.tenant_id,device,p.metric,ts].join('|'));if(p.telemetry_id!==rawId||r.fact_id!=='raw_'+rawId)continue;
   let value=p.value;
   if(review){
    if(p.unit!==m.unit)continue;
    if(m.unit==='bool'){if(value!==true&&value!==false&&value!==1&&value!==0)continue;value=value===true||value===1?1:0;}
    if(['id','ISO_INSTANT'].includes(m.unit)||typeof value!=='number'||!Number.isFinite(value)||value<0||(['count','epoch_ms'].includes(m.unit)&&!Number.isSafeInteger(value))||(['percent','percentage_point'].includes(m.unit)&&value>100))continue;
   }else if(typeof value!=='number')continue;
   if(water?.metrics.some(x=>x.metric===m.metric)){
    if(p.unit!==m.unit||!Number.isFinite(p.value)||p.value<0||m.unit==='bool'&&p.value!==0&&p.value!==1)continue;
   }else if(stock){
    if(p.unit!==m.unit||!Number.isFinite(p.value)||p.value<0||stock.role==='SEED_STOCK'&&!Number.isSafeInteger(p.value))continue;
   }else if(!review){
    const qc=classifyPhysicalMeasurementV1({metric:p.metric,unit:p.unit,value:p.value});
    if(qc.physical_validity!=='PASS'||qc.canonical_metric!==m.metric||qc.canonical_unit!==m.unit||qc.numeric_value!==p.value)continue;
   }
   observations.push({metric:m.metric,label:m.label,unit:m.unit,value,observed_at:new Date(ts).toISOString()});
  }
 }
 return {device_id:device,...(assignment?{role:assignment.role,identity_sha256}:{}),display_name:d.display_name.slice(0,200),template_code,status:bound===null?'AVAILABLE_TO_CONNECT':'CONNECTED',source_lane:'SIMULATED_DEV_ONLY',metrics,observations};
}
// The proposal is reconstructed from the current original registration,
 // credential, Skill and independently admitted source assignment. It does not
 // carry any secret, control grant or scientific representativeness claim.
 export async function readSimulatedConnectionProposalV1(c:PoolClient,a:ManagerAuthorityV1,g:SimulatedDeviceConnectionGrantV1,confirmed?:readonly string[],includeObservations=false){
  const issues:{device_id:string;reason:'IDENTITY_OR_SCOPE_UNRESOLVED'|'ROLE_UNRESOLVED'|'ROLE_CONFLICT'}[]=[],safe:Row[]=[];
  const ids=[...g.device_ids].sort(),assignments=g.device_roles;
  if(!assignments)return {connection_proposal:null,connection_issues:issues,directory_devices:[] as Row[]};
  for(const device_id of ids){
   const assignment=assignments[device_id];
   if(!assignment||!id(assignment.role)){issues.push({device_id,reason:'ROLE_UNRESOLVED'});continue;}
   if(ids.filter(x=>assignments[x]?.role===assignment.role).length!==1){issues.push({device_id,reason:'ROLE_CONFLICT'});continue;}
   const row=await readCandidate(c,a,g,device_id,true,includeObservations);
   if(!row){issues.push({device_id,reason:'IDENTITY_OR_SCOPE_UNRESOLVED'});continue;}
   safe.push(row);
  }
  // Same strict, current descriptor snapshot drives both manager directory
  // and proposal. Legacy observation-only templates can omit resource
  // capabilities (e.g. reservoir tank/flow) and must not contradict it.
  const directory_devices=safe.map(({identity_sha256,...r})=>r);
  const pending=safe.filter(r=>r.status==='AVAILABLE_TO_CONNECT').map(r=>r.device_id);
  const selected=confirmed?safe.filter(r=>confirmed.includes(r.device_id)):safe.filter(r=>r.status==='AVAILABLE_TO_CONNECT');
  // Every currently safe pending device must be explicitly present; no
  // silent subset and no unknown member. Same immutable exact set may replay.
  if(!selected.length||confirmed&&(JSON.stringify(selected.map(r=>r.device_id))!==JSON.stringify(confirmed)||pending.some(x=>!confirmed.includes(x))))return {connection_proposal:null,connection_issues:issues,directory_devices};
  const device_ids=selected.map(r=>r.device_id),purpose='READ_ONLY_SIMULATED_DEVICE_CONNECTION' as const;
  const proposal_sha256=SHA(JSON.stringify([scopeKeys.map(k=>a[k]),a.credential_ref,a.mapping_version,a.grant_source_ref,g.approval_ref,g.valid_until,rolesPin(g),issues,device_ids,selected.map(r=>r.identity_sha256),purpose]));
  return {connection_proposal:{proposal_sha256,field_id:g.field_id,device_ids,purpose,devices:selected.map(({identity_sha256,observations,source_lane,...r})=>r),...common},connection_issues:issues,directory_devices};
 }
 // These values are inputs to the registered native field route, not a
// binding authorization or a write interface.
export {action as simulatedConnectionActionV1,id as simulatedConnectionIdV1,common as simulatedConnectionResponseFlagsV1,
 denied as simulatedConnectionDeniedV1,sameAuth as sameSimulatedConnectionAuthorityV1,equalGrant as sameSimulatedConnectionGrantV1,
 grantCurrent as simulatedConnectionGrantCurrentV1,readCandidate as readSimulatedConnectionCandidateV1};
export type {Row as SimulatedConnectionCandidateV1};
