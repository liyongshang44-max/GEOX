// R2 TEST_ONLY only. Explicit independent field resource grant; no credentials,
// tenant-wide inventory, device control, inferred availability, or runtime DDL.
import type {FastifyInstance} from 'fastify';
import type {Pool,PoolClient} from 'pg';
import {ManagerAuthorityErrorV1,type ManagerAuthorizerV1,type ManagerAuthorityV1} from '../auth/manager_authority_v1.js';
import type {ManagerRegisteredDeviceDiscoveryV1,RegisteredDeviceDiscoveryViewV1} from './manager_registered_device_discovery_v1.js';
import type {DeereEquipmentFieldDirectoryV1,DeereFieldEquipmentViewV1} from '../adapters/external_operations/john_deere/deere_equipment_field_projection_v1.js';
import {readLocalDeviceObservationsV1,resolveLocalObservationCapabilitiesV1,localDeviceGrantCurrentV1,sameLocalDeviceGrantV1,type LocalDeviceDisplayResolverV1,type LocalDeviceDisplayGrantV1} from './manager_local_device_observations_v1.js';
const action='READ_FIELD_RESOURCES' as const;
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
const integer=(v:unknown):number|null=>{if(v===null||v===undefined)return null;const n=Number(v);if(!Number.isSafeInteger(n)||n<=0)throw Error('RESOURCE_TIMESTAMP_INVALID');return n;};
const equalGrant=(a:ManagerAuthorityV1,b:ManagerAuthorityV1)=>['actor_id','tenant_id','project_id','group_id','field_id','action','credential_ref','mapping_version'].every(k=>a[k as keyof ManagerAuthorityV1]===b[k as keyof ManagerAuthorityV1])&&['issuer','id','version'].every(k=>a.grant_source_ref[k as keyof typeof a.grant_source_ref]===b.grant_source_ref[k as keyof typeof b.grant_source_ref]);
export function registerManagerFieldResourcesV1(app:FastifyInstance,pool:Pool,authority:ManagerAuthorizerV1,externalDirectory?:DeereEquipmentFieldDirectoryV1,localDisplay?:LocalDeviceDisplayResolverV1,providerDiscovery?:ManagerRegisteredDeviceDiscoveryV1){
 app.get('/api/v1/manager/fields/:field_id/resources',async(req,reply)=>{
  reply.header('cache-control','no-store');
  const field=(req.params as {field_id:string}).field_id;
  if(!id(field)||Object.keys((req.query as object)??{}).length)return reply.code(400).send({ok:false,error:'MANAGER_RESOURCE_QUERY_INVALID'});
  const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??''))?.[1];
  if(!token)return reply.code(401).send({ok:false,error:'MANAGER_CREDENTIAL_REQUIRED'});
  let c:PoolClient|undefined;
  try{
   const a=await authority.authorize(token,field,action);
   authority.assertCurrent(a,field,action);
   const args=[a.tenant_id,a.project_id,a.group_id,field];
   c=await pool.connect();await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');await c.query("SET LOCAL statement_timeout='5s'");
   const land=await c.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 LIMIT 2',args);
   if(land.rows.length!==1){await c.query('ROLLBACK');return reply.code(404).send({ok:false,error:'NOT_FOUND'});}
   // device_mode is absent in the original native bootstrap; never infer a default.
   const hasMode=(await c.query("SELECT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='device_index_v1' AND column_name='device_mode') AS present")).rows[0]?.present===true;
   const mode=hasMode?'d.device_mode':'NULL::text';
   const rows=(await c.query("SELECT b.device_id,d.device_id AS registered_id,d.display_name,"+mode+" AS device_mode,b.bound_ts_ms,cap.device_id AS capability_id,cap.capabilities,cap.updated_ts_ms AS capability_updated_ts_ms,(SELECT count(*)::int FROM public.device_binding_index_v1 x WHERE x.tenant_id=b.tenant_id AND x.device_id=b.device_id) AS binding_count FROM public.field_index_v1 f JOIN public.device_binding_index_v1 b ON b.tenant_id=f.tenant_id AND b.field_id=f.field_id LEFT JOIN public.device_index_v1 d ON d.tenant_id=b.tenant_id AND d.device_id=b.device_id LEFT JOIN public.device_capability cap ON cap.tenant_id=b.tenant_id AND cap.device_id=b.device_id WHERE f.tenant_id=$1 AND f.project_id=$2 AND f.group_id=$3 AND f.field_id=$4 ORDER BY b.device_id LIMIT 201",args)).rows;
   if(rows.length>200)throw Error('RESOURCE_INVENTORY_LIMIT');
   const seen=new Set<string>();
   const devices=rows.map(row=>{
    if(!id(row.device_id)||row.registered_id!==row.device_id||seen.has(row.device_id)||row.binding_count!==1||typeof row.display_name!=='string')throw Error('RESOURCE_BINDING_UNRESOLVED');
    seen.add(row.device_id);
    const bound=integer(row.bound_ts_ms);
    if(bound===null||bound>Date.now())throw Error('RESOURCE_BINDING_TIME_INVALID');
    const cap=row.capability_id===null?null:row.capabilities;
    const capTs=integer(row.capability_updated_ts_ms);
    if(cap!==null&&(!Array.isArray(cap)||cap.some(x=>typeof x!=='string')||capTs===null)||row.capability_id!==null&&row.capability_id!==row.device_id||cap===null&&capTs!==null)throw Error('RESOURCE_CAPABILITY_INVALID');
    return {device_id:row.device_id,display_name:row.display_name,device_mode:row.device_mode??null,bound_ts_ms:bound,capabilities:cap,capability_updated_ts_ms:capTs,source:'CURRENT_DEVICE_BINDING_PROJECTION',availability:null,installation:null};
   });
   let localGrant:LocalDeviceDisplayGrantV1|null=null,local:null|Awaited<ReturnType<typeof readLocalDeviceObservationsV1>>=null,localCapabilities:Awaited<ReturnType<typeof resolveLocalObservationCapabilitiesV1>>=[];
   if(localDisplay)try{
    localGrant=structuredClone(await localDisplay(a));
    if(localGrant&&localDeviceGrantCurrentV1(localGrant,a)){
     await c.query('SAVEPOINT local_display');
     try{localCapabilities=await resolveLocalObservationCapabilitiesV1(c,a,localGrant,devices);local=await readLocalDeviceObservationsV1(c,a,localGrant,devices,localCapabilities);}
     catch{await c.query('ROLLBACK TO SAVEPOINT local_display');}
     finally{await c.query('RELEASE SAVEPOINT local_display');}
    }
   }catch{local=null;}
   authority.assertCurrent(a,field,action);
   await c.query('COMMIT');c.release();c=undefined;
   // Re-resolve against the live directory before returning, not just TTL check.
   const current=await authority.authorize(token,field,action);
   authority.assertCurrent(a,field,action);authority.assertCurrent(current,field,action);
   if(!equalGrant(a,current))throw new ManagerAuthorityErrorV1(403,'MANAGER_RESOURCE_GRANT_CHANGED');
   let discovery:RegisteredDeviceDiscoveryViewV1|null=null;
   if(providerDiscovery?.mode==='TEST_ONLY')try{discovery=await providerDiscovery.read(current);}catch{/* independent source unavailable */}
   if(providerDiscovery?.mode==='TEST_ONLY'){
    // Provider reads are asynchronous; a revoked manager grant cannot leave
    // its previously admitted discovery response visible.
    const last=await authority.authorize(token,field,action);
    authority.assertCurrent(last,field,action);
    if(!equalGrant(current,last))throw new ManagerAuthorityErrorV1(403,'MANAGER_RESOURCE_GRANT_CHANGED');
   }
   if(local&&localGrant)try{
    const fresh=await localDisplay?.(current);
    if(!fresh||!localDeviceGrantCurrentV1(fresh,current)||!sameLocalDeviceGrantV1(localGrant,fresh))local=null;
    else if(local.records.length){
     // A device could be unbound/rebound after the first transaction.
     const recheck=await pool.connect();
     try{
      const ids=[...new Set(local.records.map(r=>r.device_id))];
      const latest=(await recheck.query('SELECT device_id,field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=ANY($2::text[]) ORDER BY device_id',[a.tenant_id,ids])).rows;
      if(latest.length!==ids.length||latest.some(x=>x.field_id!==field||!devices.some(d=>d.device_id===x.device_id&&d.bound_ts_ms===Number(x.bound_ts_ms))))local=null;

     }finally{recheck.release();}
    }
   }catch{local=null;}
   authority.assertCurrent(current,field,action);
   if(local&&localGrant)try{
    const last=await localDisplay?.(current);
    if(!last||!localDeviceGrantCurrentV1(last,current)||!sameLocalDeviceGrantV1(localGrant,last)||Date.parse(local.valid_until)<=Date.now())local=null;
    else if(local.records.length){
     // Final re-read of current registry facts and field binding after all
     // other async grant checks; never serve a revoked/upgraded descriptor.
     const recheck=await pool.connect();
     try{
      const ids=[...new Set(local.records.map(r=>r.device_id))];
      const latest=(await recheck.query('SELECT device_id,field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=ANY($2::text[]) ORDER BY device_id',[a.tenant_id,ids])).rows;
      if(latest.length!==ids.length||latest.some(x=>x.field_id!==field||!devices.some(d=>d.device_id===x.device_id&&d.bound_ts_ms===Number(x.bound_ts_ms)))||JSON.stringify(await resolveLocalObservationCapabilitiesV1(recheck,current,last,devices))!==JSON.stringify(localCapabilities)||Date.parse(local.valid_until)<=Date.now())local=null;
     }finally{recheck.release();}
    }
   }catch{local=null;}
   // The retained directory read and its current check are synchronous.
   // Do them after the last awaited local/independent source checks, so a
   // withdrawal during those reads cannot leak an earlier directory view.
   let external:DeereFieldEquipmentViewV1|null=null;
   try{const candidate=externalDirectory?.read(current);if(candidate?.assertCurrent())external=candidate.view;}catch{/* External source unavailable; native devices remain available. */}
   if(discovery?.connection_proposal&&discovery.connection_proposal.valid_until_ms<=Date.now())discovery=null;
   authority.assertCurrent(current,field,action);
   return reply.send({ok:true,field_id:field,devices,personnel:null,water_resources:null,action_authority:false,...(localDisplay?{local_observations:local}:{}),...(externalDirectory?{external_equipment:external}:{}),...(providerDiscovery?.mode==='TEST_ONLY'?{registered_device_discovery:discovery}:{})});
  }catch(e){
   if(c)await c.query('ROLLBACK').catch(()=>{});
   if(e instanceof ManagerAuthorityErrorV1)return reply.code(e.status).send({ok:false,error:e.message});
   req.log.error({sqlstate:(e as {code?:string})?.code??null},'manager resources read failed');
   return reply.code(503).send({ok:false,error:'MANAGER_RESOURCE_READ_UNAVAILABLE'});
  }finally{c?.release();}
 });
}
