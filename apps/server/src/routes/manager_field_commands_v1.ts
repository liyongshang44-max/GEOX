// Bounded P1 domain commands on native field/fact tables. No default registration or implicit grants.
import type {FastifyInstance,FastifyRequest,FastifyReply} from 'fastify';
import type {Pool,PoolClient} from 'pg';
import {ManagerAuthorityErrorV1,type ManagerAuthorizerV1,type ManagerAuthorityV1,type ManagerActionV1} from '../auth/manager_authority_v1.js';
import {validManagerPolygonV1,managerBoundaryDerivedAreaM2V1} from '../domain/field/manager_polygon_v1.js';
import {digest,sha256} from '../domain/field/soil_csv_p2_v1.js';
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const name=(x:unknown):x is string=>typeof x==='string'&&x.length>0&&x.length<=256&&x.trim()===x&&!/[\x00-\x1f\x7f]/.test(x);
const area=(x:unknown):x is number|null=>x===null||typeof x==='number'&&Number.isFinite(x)&&x>0&&x<=1000000;
const fail=(r:FastifyReply,status:number,error:string)=>r.code(status).send({ok:false,error});
class Hold extends Error{constructor(public status:number,code:string){super(code);}}
const requireInput=(ok:unknown,code:string):void=>{if(!ok)throw new Hold(400,code);};
function scoped(a:ManagerAuthorityV1,fid:string){return [a.tenant_id,a.project_id,a.group_id,fid];}
const scopeWhere='tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4';
function entity(a:ManagerAuthorityV1,fid:string){return {tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:fid};}
function audit(a:ManagerAuthorityV1){return {actor_id:a.actor_id,credential_ref:a.credential_ref,grant_source_ref:a.grant_source_ref,mapping_version:a.mapping_version};}
// Use the same persisted prerequisites for the UI capability and the locked write.
async function additionalInitialBoundaryHold(c:PoolClient,a:ManagerAuthorityV1,fid:string,hasBoundary:boolean){
 if(hasBoundary)return 'ADDITIONAL_FIELD_BOUNDARY_ALREADY_PRESENT';
 const draft=await c.query(`SELECT 1 FROM public.facts WHERE source='manager/field-program/v1' AND record_json->>'type'='field_program_v1'
  AND record_json#>>'{payload,tenant_id}'=$1 AND record_json#>>'{payload,project_id}'=$2
  AND record_json#>>'{payload,group_id}'=$3 AND record_json#>>'{payload,field_id}'=$4 LIMIT 1`,scoped(a,fid));
 return draft.rowCount?'ADDITIONAL_FIELD_BOUNDARY_REQUIRES_NO_PLAN_YET':null;
}
async function append(c:PoolClient,fact:string,ts:number,record:object){
 const r=await c.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id',[fact,new Date(ts).toISOString(),'control',JSON.stringify(record)]);
 if(r.rowCount!==1)throw new Hold(409,'FIELD_FACT_CONFLICT');
}
async function transaction(req:FastifyRequest,reply:FastifyReply,pool:Pool,authority:ManagerAuthorizerV1,action:ManagerActionV1,field:string|null,fn:(c:PoolClient,a:ManagerAuthorityV1)=>Promise<unknown>){
 reply.header('cache-control','no-store');
 if(action!=='CREATE_FIELD'&&!id(field))return fail(reply,404,'NOT_FOUND');
 const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??''))?.[1];
 if(!token)return fail(reply,401,'MANAGER_CREDENTIAL_REQUIRED');
 let c:PoolClient|undefined;
 try {
  const a=await authority.authorize(token,field,action);
  authority.assertCurrent(a,field,action);
  c=await pool.connect();
  await c.query(action==='READ_FIELD_GEOMETRY'?'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY':'BEGIN');
  await c.query("SET LOCAL lock_timeout='5s'");
  await c.query("SET LOCAL statement_timeout='15s'");
  const result=await fn(c,a);
  authority.assertCurrent(a,field,action);
  await c.query('COMMIT');
  if(action==='READ_FIELD_GEOMETRY')authority.assertCurrent(a,field,action);
  return reply.send(result);
 }catch(e){if(c)await c.query('ROLLBACK').catch(()=>{});if(e instanceof Hold||e instanceof ManagerAuthorityErrorV1)return fail(reply,e.status,e.message);req.log.error({sqlstate:(e as any)?.code??null},'manager field command failed');return fail(reply,500,'MANAGER_FIELD_TRANSACTION_FAILED');}finally{c?.release();}
}
// Optional trusted TEST_ONLY composition only; never accept provider metadata from HTTP.
export type ManagerFieldImportSourceV1=Readonly<{provider:'JOHN_DEERE_OPERATIONS_CENTER';environment:'SANDBOX_ENDPOINT';external_organization_id:string;external_field_id:string;external_boundary_id:string;receipt_sha256:string;field_sha256:string;boundaries_sha256:string;geometry_sha256:string;source_class:'OWNER_RETAINED_ONLINE_GET_RECEIPT'}>;
export type ManagerFieldImportResolverV1=(a:ManagerAuthorityV1,field_id:string,action:'CREATE_FIELD'|'UPDATE_FIELD',body:Record<string,unknown>)=>ManagerFieldImportSourceV1|undefined;
export type ManagerAdditionalFieldRegistrationV1=Readonly<{
 isAdditional:(field_id:string)=>boolean;
 isCurrent:(a:ManagerAuthorityV1)=>boolean;
 farmLockFields?:readonly [string,string];
}>;
export type ManagerAdditionalInitialBoundaryV1=Readonly<{
 isAdditional:(field_id:string)=>boolean;
 isCurrent:(a:ManagerAuthorityV1)=>boolean;
}>;
export function registerManagerFieldCommandsV1(app:FastifyInstance,pool:Pool,authority:ManagerAuthorizerV1,options:{includeDerivedBoundaryArea?:true;resolveImportSource?:ManagerFieldImportResolverV1;additionalRegistration?:ManagerAdditionalFieldRegistrationV1;additionalInitialBoundary?:ManagerAdditionalInitialBoundaryV1}={}){
 if(!authority||typeof authority.authorize!=='function'||typeof authority.assertCurrent!=='function')throw Error('MANAGER_AUTHORITY_REQUIRED');
 // A distinct domain command path avoids collision with legacy AO-ACT token routes.
 const path='/api/v1/manager/fields';
 app.post(path,{bodyLimit:4096},(req,reply)=>transaction(req,reply,pool,authority,'CREATE_FIELD',null,async(c,a)=>{
  const b=req.body;
  if(!obj(b)||Object.keys(b).some(k=>!['field_id','name','area_ha'].includes(k))||!name(b.name)||!(b.area_ha===undefined||area(b.area_ha)))throw new Hold(400,'P1_CREATE_BODY_INVALID');
  // A reserved grant pins identity server-side. Creation never issues read/update grants.
  if(a.create_target_field_id!==undefined&&'field_id'in b&&b.field_id!==a.create_target_field_id)throw new Hold(403,'FIELD_CREATE_TARGET_MISMATCH');
  const fid=a.create_target_field_id??b.field_id;if(!id(fid))throw new Hold(400,'P1_CREATE_BODY_INVALID');
  const additional=options.additionalRegistration;
  const assertAdditional=()=>{
   if(additional?.isAdditional(fid)&&(b.field_id!==fid||a.create_target_field_id!==fid||!additional.isCurrent(a)))
    throw new Hold(403,'ADDITIONAL_FIELD_REGISTRATION_NOT_CURRENT');
  };
  assertAdditional();
  // Same ordered parent-row locks as allocation: registration and new pool
  // commitments cannot each proceed believing the other hasn't happened.
  if(additional?.isAdditional(fid)&&additional.farmLockFields){
   const locked=await c.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=ANY($4::text[]) ORDER BY field_id FOR UPDATE',
    [a.tenant_id,a.project_id,a.group_id,additional.farmLockFields]);
   if(locked.rows.length!==2)throw new Hold(409,'ADDITIONAL_FIELD_FARM_SCOPE_NOT_REGISTERED');
   assertAdditional();
  }
  const n=b.name,ar=b.area_ha===undefined?null:b.area_ha as number|null,ts=Date.now();
  const source=options.resolveImportSource?.(a,fid,'CREATE_FIELD',b);
  const fact='field_'+sha256('field_created_v1|'+a.tenant_id+'|'+fid);
  const inserted=await c.query("INSERT INTO public.field_index_v1(tenant_id,project_id,group_id,field_id,name,field_name,area_ha,area_m2,status,created_ts_ms,updated_ts_ms) VALUES($1,$2,$3,$4,$5,$5,$6,$7,'ACTIVE',$8,$8) ON CONFLICT(tenant_id,field_id) DO NOTHING RETURNING field_id",[...scoped(a,fid),n,ar,ar===null?null:ar*10000,ts]);
  if(inserted.rowCount!==1){
   const row=(await c.query('SELECT field_id FROM public.field_index_v1 WHERE '+scopeWhere+' FOR UPDATE',scoped(a,fid))).rows[0];
   if(!row)throw new Hold(404,'NOT_FOUND');
   const original=(await c.query('SELECT record_json FROM public.facts WHERE fact_id=$1',[fact])).rows[0]?.record_json;
   if(original?.type!=='field_created_v1'||digest(original.entity)!==digest(entity(a,fid))||original.payload?.name!==n||original.payload?.area_ha!==ar||original.payload?.actor_id!==a.actor_id||(source?digest(original.payload?.external_source??null)!==digest(source):original.payload?.external_source!==undefined))throw new Hold(409,'FIELD_CREATE_INTENT_CONFLICT');
   assertAdditional();
   return {ok:true,field_id:fid,creation_fact_id:fact,idempotent_replay:true,field_access_grant_issued:false};
  }
  await append(c,fact,ts,{type:'field_created_v1',entity:entity(a,fid),payload:{name:n,area_ha:ar,status:'ACTIVE',created_ts_ms:ts,...(source?{external_source:source}:{}),...audit(a)}});
  if(source)options.resolveImportSource?.(a,fid,'CREATE_FIELD',b);
  assertAdditional();
  return {ok:true,field_id:fid,creation_fact_id:fact,idempotent_replay:false,field_access_grant_issued:false};
 }));
 app.put(path+'/:field_id',{bodyLimit:65536},(req,reply)=>{
  const fid=(req.params as any)?.field_id;
  return transaction(req,reply,pool,authority,'UPDATE_FIELD',fid,async(c,a)=>{
   const b=req.body;
   if(!obj(b)||Object.keys(b).some(k=>!['name','area_ha','polygon_geojson','expected_updated_ts_ms'].includes(k))||!Number.isSafeInteger(b.expected_updated_ts_ms)||Number(b.expected_updated_ts_ms)<0||!['name','area_ha','polygon_geojson'].some(k=>k in b))throw new Hold(400,'P1_UPDATE_BODY_INVALID');
   requireInput(!('name'in b)||name(b.name),'P1_NAME_INVALID');
   requireInput(!('area_ha'in b)||area(b.area_ha),'P1_AREA_INVALID');
   requireInput(!('polygon_geojson'in b)||validManagerPolygonV1(b.polygon_geojson),'P1_POLYGON_INVALID');
   const initial=options.additionalInitialBoundary;
   const limited=initial?.isAdditional(fid)===true;
   const assertBoundaryGrant=()=>{
    if(limited&&(!initial?.isCurrent(a)||Object.keys(b).sort().join(',')!=='expected_updated_ts_ms,polygon_geojson'))
     throw new Hold(403,'ADDITIONAL_FIELD_INITIAL_BOUNDARY_ONLY');
   };
   assertBoundaryGrant();
   const source=options.resolveImportSource?.(a,fid,'UPDATE_FIELD',b);
   const row=(await c.query('SELECT updated_ts_ms,geojson_json FROM public.field_index_v1 WHERE '+scopeWhere+' FOR UPDATE',scoped(a,fid))).rows[0];
   if(!row)throw new Hold(404,'NOT_FOUND');
   if(limited){
    // Program creation takes the same field row lock.
    const hasBoundary=row.geojson_json!=null||(await c.query('SELECT 1 FROM public.field_polygon_v1 WHERE tenant_id=$1 AND field_id=$2',[a.tenant_id,fid])).rowCount!==0;
    const hold=await additionalInitialBoundaryHold(c,a,fid,hasBoundary);
    if(hold)throw new Hold(409,hold);
   }
   if(source){
    const creation='field_'+sha256('field_created_v1|'+a.tenant_id+'|'+fid);
    const prior=(await c.query('SELECT record_json FROM public.facts WHERE fact_id=$1',[creation])).rows[0]?.record_json;
    if(prior?.type!=='field_created_v1'||digest(prior.entity)!==digest(entity(a,fid))||digest(prior.payload?.external_source??null)!==digest(source))throw new Hold(409,'FIELD_IMPORT_SOURCE_MISMATCH');
    if(row.geojson_json!=null||(await c.query('SELECT 1 FROM public.field_polygon_v1 WHERE tenant_id=$1 AND field_id=$2',[a.tenant_id,fid])).rowCount!==0)throw new Hold(409,'FIELD_IMPORT_BOUNDARY_ALREADY_PRESENT');
   }
   const old=Number(row.updated_ts_ms??0);
   if(!Number.isSafeInteger(old)||old!==b.expected_updated_ts_ms)throw new Hold(409,'FIELD_UPDATE_VERSION_CONFLICT');
   const ts=Math.max(Date.now(),old+1),poly='polygon_geojson'in b?JSON.stringify(b.polygon_geojson):null;
   const fact='field_update_'+digest([...scoped(a,fid),a.actor_id,old,b]);
   const changes=Object.keys(b).filter(k=>k!=='expected_updated_ts_ms').sort();
   // The original init schema may have text geojson_json; target-column inference preserves its actual type.
   const setUpdatedAt=(await c.query("SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='field_index_v1' AND column_name='updated_at'")).rowCount===1;
   const args=[...scoped(a,fid),'name'in b?b.name:null,'area_ha'in b,'area_ha'in b?b.area_ha:null,poly,ts];
   const changed=await c.query('UPDATE public.field_index_v1 SET name=COALESCE($5,name),field_name=COALESCE($5,field_name),area_ha=CASE WHEN $6::boolean THEN $7 ELSE area_ha END,area_m2=CASE WHEN $6::boolean THEN $7::numeric*10000 ELSE area_m2 END,geojson_json=COALESCE($8,geojson_json),updated_ts_ms=$9::bigint'+(setUpdatedAt?',updated_at=$10::timestamptz':'')+' WHERE '+scopeWhere,setUpdatedAt?[...args,new Date(ts).toISOString()]:args);
   if(changed.rowCount!==1)throw new Hold(409,'FIELD_UPDATE_SCOPE_CHANGED');
   if(poly!==null){
    const legacy=(await c.query("SELECT data_type FROM information_schema.columns WHERE table_schema='public' AND table_name='field_polygon_v1' AND column_name='geojson'")).rows[0]?.data_type;
    if(legacy!==undefined&&!['text','json','jsonb'].includes(legacy))throw new Hold(409,'FIELD_POLYGON_SCHEMA_UNSUPPORTED');
    const cols='tenant_id,field_id,polygon_geojson_json,updated_ts_ms';
    if(legacy===undefined)await c.query('INSERT INTO public.field_polygon_v1('+cols+') VALUES($1,$2,$3,$4) ON CONFLICT(tenant_id,field_id) DO UPDATE SET polygon_geojson_json=EXCLUDED.polygon_geojson_json,updated_ts_ms=EXCLUDED.updated_ts_ms',[a.tenant_id,fid,poly,ts]);
    else await c.query('INSERT INTO public.field_polygon_v1('+cols+',geojson) VALUES($1,$2,$3,$4,$5) ON CONFLICT(tenant_id,field_id) DO UPDATE SET polygon_geojson_json=EXCLUDED.polygon_geojson_json,updated_ts_ms=EXCLUDED.updated_ts_ms,geojson=EXCLUDED.geojson',[a.tenant_id,fid,poly,ts,poly]);
   }
   await append(c,fact,ts,{type:'field_updated_v1',entity:entity(a,fid),payload:{name:'name'in b?b.name:null,area_ha:'area_ha'in b?b.area_ha:null,status:null,polygon_geojson:poly,changed_fields:changes,previous_updated_ts_ms:old,updated_ts_ms:ts,...(source?{external_source:source}:{}),...audit(a)}});
   if(source)options.resolveImportSource?.(a,fid,'UPDATE_FIELD',b);
   assertBoundaryGrant();
   return {ok:true,field_id:fid,update_fact_id:fact,updated_ts_ms:ts};
  });
 });
 registerManagerFieldGeometryReadV1(app,pool,authority,options);
}

// Shared native GET only: no field command registration in Observe.
export function registerManagerFieldGeometryReadV1(app:FastifyInstance,pool:Pool,authority:ManagerAuthorizerV1,options:{includeDerivedBoundaryArea?:true;additionalInitialBoundary?:ManagerAdditionalInitialBoundaryV1}={}){
 if(!authority||typeof authority.authorize!=='function'||typeof authority.assertCurrent!=='function')throw Error('MANAGER_AUTHORITY_REQUIRED');
 app.get('/api/v1/manager/fields/:field_id/geometry',(req,reply)=>{
  reply.header('cache-control','no-store');
  if(Object.keys((req.query as object)??{}).length)return fail(reply,400,'MANAGER_FIELD_GEOMETRY_QUERY_INVALID');
  const fid=(req.params as any)?.field_id;
  return transaction(req,reply,pool,authority,'READ_FIELD_GEOMETRY',fid,async(c,a)=>{
   const initial=options.additionalInitialBoundary;
   const additional=initial?.isAdditional(fid)===true;
   const boundaryFlag=additional?',(f.geojson_json IS NOT NULL OR p.field_id IS NOT NULL) AS has_any_boundary':'';
   const row=(await c.query('SELECT p.polygon_geojson_json,p.updated_ts_ms,f.updated_ts_ms AS field_updated_ts_ms'+boundaryFlag+' FROM public.field_index_v1 f LEFT JOIN public.field_polygon_v1 p ON p.tenant_id=f.tenant_id AND p.field_id=f.field_id WHERE f.tenant_id=$1 AND f.project_id=$2 AND f.group_id=$3 AND f.field_id=$4',scoped(a,fid))).rows[0];
   if(!row)throw new Hold(404,'NOT_FOUND');
   let geometry=row.polygon_geojson_json;
   if(typeof geometry==='string'){try{geometry=JSON.parse(geometry);}catch{throw new Hold(422,'FIELD_GEOMETRY_INVALID');}}
   let additional_boundary_access:"INITIAL_ONLY"|"READ_ONLY"|undefined;
   if(initial&&additional){
    additional_boundary_access="READ_ONLY";
    if(row.has_any_boundary===false&&geometry==null&&row.updated_ts_ms==null){
     const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??''))?.[1];
     if(token)try{
      const g=await authority.authorize(token,fid,'UPDATE_FIELD');
      if(g.actor_id===a.actor_id&&g.credential_ref===a.credential_ref&&g.tenant_id===a.tenant_id&&g.project_id===a.project_id&&g.group_id===a.group_id&&initial.isCurrent(g)&&!(await additionalInitialBoundaryHold(c,a,fid,false))&&initial.isCurrent(g))
       additional_boundary_access="INITIAL_ONLY";
     }catch(e){if(!(e instanceof ManagerAuthorityErrorV1&&e.status===403))throw e;}
    }
   }
   const limited=additional_boundary_access?{additional_boundary_access}:{};
   // An authorized newly registered field has no polygon yet. Return its
   // actual optimistic-concurrency version so a manager can confirm the first
   // boundary without an admin DB query. Existing invalid geometry still fails.
   if(geometry==null&&row.updated_ts_ms==null)return {ok:true,field_id:fid,...limited,geometry:null,geometry_updated_ts_ms:null,field_updated_ts_ms:Number(row.field_updated_ts_ms),...(options.includeDerivedBoundaryArea?{derived_boundary_area:null}:{})};
   if(!validManagerPolygonV1(geometry))throw new Hold(422,'EMPTY_OR_UNSUPPORTED_PILOT_GEOMETRY');
   const derivedArea=options.includeDerivedBoundaryArea?managerBoundaryDerivedAreaM2V1(geometry):null;
   return {ok:true,field_id:fid,...limited,geometry,geometry_updated_ts_ms:Number(row.updated_ts_ms),field_updated_ts_ms:Number(row.field_updated_ts_ms),...(options.includeDerivedBoundaryArea?{derived_boundary_area:derivedArea===null?null:{area_m2:derivedArea,area_ha:derivedArea/10000,algorithm:'GEOX_WGS84_AUTHALIC_SPHERE_POLYGON_AREA_V1',geometry_sha256:sha256(JSON.stringify({type:geometry.type,coordinates:geometry.coordinates})),geometry_updated_ts_ms:Number(row.updated_ts_ms),semantics:'BOUNDARY_DERIVED_ESTIMATE_ONLY'}}:{})};
  });
 });
}
