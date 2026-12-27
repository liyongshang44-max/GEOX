// Existing registered, pre-approved simulated connection only. No enrollment,
// credential issuance, new Skill assignment, live action or production path.
import {createHash} from 'node:crypto';
import type {FastifyInstance} from 'fastify';
import type {Pool,PoolClient} from 'pg';
import {ManagerAuthorityErrorV1,type ManagerAuthorizerV1,type ManagerAuthorityV1} from '../auth/manager_authority_v1.js';
import {resolveLocalObservationCapabilitiesV1} from './manager_local_device_observations_v1.js';
import {writeRegisteredDeviceFieldBindingV1,ExistingDeviceBindingConflictV1} from './fields_v1.js';
import {classifyPhysicalMeasurementV1} from '../evidence/physical_qc_v1.js';

type Scope={tenant_id:string;project_id:string;group_id:string;field_id:string};
export type SimulatedDeviceConnectionGrantV1=Scope & {
 status:'ACTIVE';mode:'TEST_ONLY';actor_id:string;approval_ref:string;valid_until:string;
 device_ids:readonly string[];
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
const equalGrant=(a:SimulatedDeviceConnectionGrantV1,b:SimulatedDeviceConnectionGrantV1)=>scopeKeys.every(k=>a[k]===b[k])&&a.status===b.status&&a.mode===b.mode&&a.approval_ref===b.approval_ref&&a.valid_until===b.valid_until&&JSON.stringify([...a.device_ids].sort())===JSON.stringify([...b.device_ids].sort());
function grantCurrent(g:SimulatedDeviceConnectionGrantV1|null,a:ManagerAuthorityV1):g is SimulatedDeviceConnectionGrantV1{
 return !!g&&g.status==='ACTIVE'&&g.mode==='TEST_ONLY'&&scopeKeys.every(k=>id(g[k])&&g[k]===a[k])&&
 id(g.approval_ref)&&Array.isArray(g.device_ids)&&g.device_ids.length>0&&g.device_ids.length<=32&&g.device_ids.every(id)&&new Set(g.device_ids).size===g.device_ids.length&&
 epoch(g.valid_until)>Date.now()&&a.valid_until_ms>Date.now();
}
type Row={device_id:string;display_name:string;template_code:string;status:'AVAILABLE_TO_CONNECT'|'CONNECTED';source_lane:'SIMULATED_DEV_ONLY';metrics:{metric:string;label:string;unit:string;group:string}[];observations:{metric:string;label:string;unit:string;value:number;observed_at:string}[]};
async function readCandidate(c:PoolClient,a:ManagerAuthorityV1,g:SimulatedDeviceConnectionGrantV1,device:string):Promise<Row|null>{
 if(!grantCurrent(g,a)||!g.device_ids.includes(device))return null;
 const registered=await c.query(`SELECT d.device_id,d.display_name,d.device_mode,d.last_credential_id,d.last_credential_status,c.issued_ts_ms,c.credential_id
 FROM public.device_index_v1 d JOIN public.device_credential_index_v1 c ON c.tenant_id=d.tenant_id AND c.device_id=d.device_id AND c.credential_id=d.last_credential_id
 WHERE d.tenant_id=$1 AND d.device_id=$2 AND d.device_mode='simulator' AND d.last_credential_status='ACTIVE' AND c.status='ACTIVE' AND c.revoked_ts_ms IS NULL LIMIT 2`,[a.tenant_id,device]);
 const d=registered.rows[0],issued=integer(d?.issued_ts_ms);
 if(registered.rows.length!==1||d.device_id!==device||!id(d.credential_id)||d.credential_id!==d.last_credential_id||typeof d.display_name!=='string'||!issued||issued>Date.now())return null;
 // Verify that the credential index agrees with the original current fact,
 // without reading or returning secret/hash values.
 const credential=await c.query(`SELECT occurred_at,record_json#>>'{payload,status}' AS status,record_json->>'type' AS kind,record_json#>>'{payload,issued_ts_ms}' AS issued_ts_ms
 FROM public.facts WHERE source='control' AND record_json->>'type' IN ('device_credential_issued_v1','device_credential_revoked_v1')
 AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=$2 AND record_json#>>'{payload,credential_id}'=$3
 ORDER BY occurred_at DESC LIMIT 2`,[a.tenant_id,device,d.credential_id]);
 const cr=credential.rows[0];
 if(!cr||cr.kind!=='device_credential_issued_v1'||cr.status!=='ACTIVE'||integer(cr.issued_ts_ms)!==issued||epoch(cr.occurred_at)!==issued||credential.rows[1]&&epoch(credential.rows[1].occurred_at)===issued)return null;
 const binding=await c.query('SELECT field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2 LIMIT 2',[a.tenant_id,device]);
 if(binding.rows.length>1||binding.rows.some(x=>x.field_id!==a.field_id))return null;
 const bound=binding.rows.length===1?integer(binding.rows[0].bound_ts_ms):null;
 if(binding.rows.length&&!bound)return null;
 const history=await c.query(`SELECT fact_id,occurred_at,source,record_json#>>'{entity,field_id}' AS field,record_json#>>'{payload,bound_ts_ms}' AS bound
 FROM public.facts WHERE record_json->>'type'='device_bound_to_field_v1' AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=$2 ORDER BY occurred_at DESC LIMIT 2`,[a.tenant_id,device]);
 // Only first binding, or its independently verified exact readback. Do not
 // resurrect historical/foreign association from a stale projection.
 if(bound===null?history.rows.length!==0:history.rows.length!==1||history.rows[0].source!=='control'||history.rows[0].field!==a.field_id||integer(history.rows[0].bound)!==bound||epoch(history.rows[0].occurred_at)!==bound)return null;
 const capabilities=await resolveLocalObservationCapabilitiesV1(c,a,{field_id:g.field_id,device_ids:[device],approval_ref:g.approval_ref,valid_until:g.valid_until},[{device_id:device,bound_ts_ms:Math.max(bound??0,issued),device_mode:'simulator'}],'SIMULATED_TEST_ONLY');
 if(capabilities.length!==1||!capabilities[0].template_code)return null;
 const cap=capabilities[0],template_code=cap.template_code,metrics=cap.metrics.map(x=>({...x}));if(!template_code)return null;
 const observations:Row['observations']=[];
 // Actual raw simulator payloads only, never inferred or formal evidence. The
 // default simulator does not attach a field to normalized observations;
 // exact binding time and immutable source facts prevent pre-bind carryover.
 if(bound!==null){
  const raw=await c.query(`SELECT DISTINCT ON(record_json#>>'{payload,metric}') fact_id,occurred_at,source,record_json,
   count(*) OVER(PARTITION BY record_json#>>'{payload,metric}',occurred_at) AS same_time_count
   FROM public.facts WHERE record_json->>'type'='raw_telemetry_v1' AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=$2
   AND record_json#>>'{payload,metric}'=ANY($3::text[]) ORDER BY record_json#>>'{payload,metric}',occurred_at DESC LIMIT 33`,[a.tenant_id,device,metrics.map(x=>x.metric)]);
  if(raw.rows.length>32)return null;
  const now=Date.now();
  for(const r of raw.rows){
   const j=r.record_json,p=j?.payload,m=metrics.find(x=>x.metric===p?.metric),ts=integer(p?.ts_ms);
   if(!m||!ts||ts<=bound||ts<cap.admitted_since_ms||ts>now||now-ts>=maxAge||epoch(r.occurred_at)!==ts||epoch(j.occurred_at)!==ts||Number(r.same_time_count)!==1||
    j.type!=='raw_telemetry_v1'||j.schema_version!==1||j.entity?.tenant_id!==a.tenant_id||j.entity?.device_id!==device||
    r.source!=='device_simulator_v1'||p.source!==r.source||p.dev_source!=='DEVICE_SIMULATOR_V1'||p.source_lane!=='SIMULATED_DEV_ONLY'||p.is_simulated!==true||p.formal_eligible!==false||p.evidence_level!=='DEBUG')continue;
   const rawId=SHA([a.tenant_id,device,p.metric,ts].join('|'));if(p.telemetry_id!==rawId||r.fact_id!=='raw_'+rawId||typeof p.value!=='number')continue;
   const qc=classifyPhysicalMeasurementV1({metric:p.metric,unit:p.unit,value:p.value});
   if(qc.physical_validity!=='PASS'||qc.canonical_metric!==m.metric||qc.canonical_unit!==m.unit||qc.numeric_value!==p.value)continue;
   observations.push({metric:m.metric,label:m.label,unit:m.unit,value:p.value,observed_at:new Date(ts).toISOString()});
  }
 }
 return {device_id:device,display_name:d.display_name.slice(0,200),template_code,status:bound===null?'AVAILABLE_TO_CONNECT':'CONNECTED',source_lane:'SIMULATED_DEV_ONLY',metrics,observations};
}
export function registerManagerSimulatedDeviceConnectionV1(app:FastifyInstance,pool:Pool,authority:ManagerAuthorizerV1,config:ManagerSimulatedDeviceConnectionV1){
 if(config.mode!=='TEST_ONLY'||config.isolated_database!==true||config.external_sources_disabled!==true||config.production_hold!==true||config.physical_execution!==false||typeof config.resolveGrant!=='function')throw Error('ISOLATED_DEVICE_CONNECTION_COMPOSITION_REQUIRED');
 const path='/api/v1/manager/fields/:field_id/resources/device-connections';
 async function handle(req:any,reply:any,connect:boolean){
  reply.header('cache-control','no-store');
  const field=req.params?.field_id,device=req.params?.device_id;
  if(!id(field)||connect&&!id(device)||Object.keys(req.query??{}).length||connect&&(!req.body||typeof req.body!=='object'||Array.isArray(req.body)||Object.keys(req.body).length))return reply.code(400).send({ok:false,error:'SIMULATED_DEVICE_CONNECTION_REQUEST_INVALID'});
  const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??''))?.[1];
  if(!token)return reply.code(401).send({ok:false,error:'MANAGER_CREDENTIAL_REQUIRED'});
  let c:PoolClient|undefined,inTransaction=false;
  try{
   const a=await authority.authorize(token,field,action);authority.assertCurrent(a,field,action);
   const g=structuredClone(await config.resolveGrant(a));
   if(!grantCurrent(g,a)||connect&&!g.device_ids.includes(device))throw denied();
   const recheck=async()=>{
    const current=await authority.authorize(token,field,action);authority.assertCurrent(a,field,action);authority.assertCurrent(current,field,action);
    const live=structuredClone(await config.resolveGrant(current));
    if(!sameAuth(a,current)||!grantCurrent(live,current)||!equalGrant(g,live))throw denied();
   };
   c=await pool.connect();await c.query(connect?'BEGIN':'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');inTransaction=true;await c.query("SET LOCAL statement_timeout='5s'");
   const fieldRow=await c.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 LIMIT 2',[a.tenant_id,a.project_id,a.group_id,field]);
   if(fieldRow.rows.length!==1)throw denied();
   if(connect){
    const read=()=>readCandidate(c!,a,g,device);
    if(!await read())throw denied();
    await writeRegisteredDeviceFieldBindingV1(c,{tenant_id:a.tenant_id,device_id:device,field_id:field,actor_id:a.actor_id,mode:'TEST_ONLY_UNBOUND',approval_ref:g.approval_ref,credential_ref:a.credential_ref},async()=>{
     await recheck();if(!await read())throw denied();
    });
    // Still the exact independently admitted source and binding; if the
    // owner revokes permission during the write, rollback atomically.
    if((await read())?.status!=='CONNECTED')throw denied();await recheck();
    await c.query('COMMIT');inTransaction=false;c.release();c=undefined;
    await recheck();
    return reply.send({ok:true,field_id:field,device_id:device,status:'CONNECTED',...common});
   }
   const first: (Row|null)[]=[];for(const d of g.device_ids)first.push(await readCandidate(c,a,g,d));
   await recheck();await c.query('COMMIT');inTransaction=false;
   // Return only a fresh current read. Re-check grant and the original
   // credential/Skill/binding after the initial snapshot, not cached inventory.
   const devices:Row[]=[];
   for(const row of first)if(row){const fresh=await readCandidate(c,a,g,row.device_id);if(fresh&&fresh.status===row.status&&fresh.template_code===row.template_code)devices.push(fresh);}
   await recheck();
   return reply.send({ok:true,field_id:field,devices,...common});
  }catch(e){
   if(c&&inTransaction)await c.query('ROLLBACK').catch(()=>{});
   if(e instanceof ManagerAuthorityErrorV1)return reply.code(e.status).send({ok:false,error:e.message});
   if(e instanceof ExistingDeviceBindingConflictV1)return reply.code(409).send({ok:false,error:'SIMULATED_DEVICE_CONNECTION_CONFLICT'});
   req.log.error({sqlstate:(e as {code?:string})?.code??null},'isolated device connection unavailable');
   return reply.code(503).send({ok:false,error:'SIMULATED_DEVICE_CONNECTION_UNAVAILABLE'});
  }finally{c?.release();}
 }
 app.get(path,(req,reply)=>handle(req,reply,false));
 app.post(path+'/:device_id',(req,reply)=>handle(req,reply,true));
}
