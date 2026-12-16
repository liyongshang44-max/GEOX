import type {FastifyInstance} from 'fastify';
import type {Pool,PoolClient} from 'pg';
import {ManagerAuthorityErrorV1,type ManagerAuthorizerV1} from '../auth/manager_authority_v1.js';
import {loadManagerNativeReviewBasisV1,readManagerNativeReviewJournalV1} from './manager_native_review_v1.js';
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import {buildManagerScientificResultV1,buildOwnerNativeScientificResultV1,type OwnerNativeScientificConfigV1,type ScientificResultDisplayResolverV1} from '../product_projection/customer/manager_scientific_result_v1.js';
export function registerManagerScientificResultV1(app:FastifyInstance,pool:Pool,authority:ManagerAuthorizerV1,resolve?:ScientificResultDisplayResolverV1,ownerNative?:OwnerNativeScientificConfigV1){
 app.get('/api/v1/manager/fields/:field_id/crop-reviews/:review_id/scientific-result',async(req,reply)=>{
  reply.header('cache-control','no-store');
  const {field_id,review_id}=req.params as {field_id:string;review_id:string};
  if(![field_id,review_id].every(x=>/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x)))return reply.code(404).send({ok:false,error:'NOT_FOUND'});
  if(Object.keys((req.query as object)??{}).length)return reply.code(400).send({ok:false,error:'QUERY_INVALID'});
  const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??''))?.[1];
  if(!token)return reply.code(401).send({ok:false,error:'MANAGER_CREDENTIAL_REQUIRED'});
  let c:PoolClient|undefined;
  try{
   const a=await authority.authorize(token,field_id,'READ_CROP_REVIEW');
   const s=[a.tenant_id,a.project_id,a.group_id,field_id];
   c=await pool.connect();await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
   await c.query("SET LOCAL statement_timeout='15s'");
   const row=await loadManagerNativeReviewBasisV1(c,a,review_id,false);
   const j=await readManagerNativeReviewJournalV1(c,s,review_id,row.result.basis_sha256);
   // Owner-native evidence is an independent historical path, only if no Manager attempt exists.
   // Verify current polygon and original review owner without locking or writing.
   let ownerRequest;
   if(ownerNative&&!j.events.length&&row.actor_id===a.actor_id){
    const g=(await c.query('SELECT polygon_geojson_json,updated_ts_ms FROM public.field_polygon_v1 WHERE tenant_id=$1 AND field_id=$2',[a.tenant_id,field_id])).rows[0];
    if(g&&digest({geometry:g.polygon_geojson_json,updated_ts_ms:String(g.updated_ts_ms)})===row.basis.boundary_sha256)ownerRequest={scope:{tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id,actor_id:a.actor_id,mapping_version:a.mapping_version},review_id,basis_sha256:row.result.basis_sha256,boundary_sha256:row.basis.boundary_sha256};
   }
   await c.query('COMMIT');c.release();c=undefined;
   authority.assertCurrent(a,field_id,'READ_CROP_REVIEW');
   const historical=ownerNative&&ownerRequest?await buildOwnerNativeScientificResultV1(ownerRequest,a,ownerNative):null;
   const result=historical??await buildManagerScientificResultV1(j,review_id,row.result.basis_sha256,a,resolve);
   authority.assertCurrent(a,field_id,'READ_CROP_REVIEW');
   return reply.send({ok:true,...result});
  }catch(e){
   if(c)await c.query('ROLLBACK').catch(()=>{});
   if(e instanceof ManagerAuthorityErrorV1)return reply.code(e.status).send({ok:false,error:e.message});
   if(e instanceof Error&&(e as any).status===404&&e.message==='NOT_FOUND')return reply.code(404).send({ok:false,error:'NOT_FOUND'});
   return reply.code(503).send({ok:false,error:'SCIENTIFIC_RESULT_UNAVAILABLE'});
  }finally{c?.release();}
 });
}
