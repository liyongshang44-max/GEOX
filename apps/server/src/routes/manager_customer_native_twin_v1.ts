import type {FastifyInstance} from 'fastify';
import {ManagerAuthorityErrorV1,type ManagerAuthorizerV1,type ManagerAuthorityV1} from '../auth/manager_authority_v1.js';
import type {McftFieldTwinReadApiV1,McftFieldTwinReadRequestV1} from '../services/mcft_field_twin_read_api_v1.js';
import {mapMcftFieldTwinReadErrorV1} from './v1/mcft_field_twin_read_v1.js';
import {digest} from '../domain/field/soil_csv_p2_v1.js';
type Scope=McftFieldTwinReadRequestV1['scope'];
export type ManagerNativeTwinGrantV1={permission:'TEST_ONLY_CUSTOMER_NATIVE_TWIN_DISPLAY';request_sha256:string;approval_ref:string;checked_at:string;valid_until:string;scope:Scope;runtime_chain_id:string;policy_sha256?:string};
export type ManagerNativeTwinConfigV1={readApi:Pick<McftFieldTwinReadApiV1,'readCustomerNative'>;isCurrent?:(grant:ManagerNativeTwinGrantV1)=>boolean|Promise<boolean>;resolveGrant:(request:{authority:ManagerAuthorityV1;request_sha256:string})=>Promise<ManagerNativeTwinGrantV1|null>};
const keys=['tenant_id','project_id','group_id','field_id','season_id','zone_id'] as const;
const id=(v:unknown)=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
// Trusted composition only. Geometry permission never implies forecast display.
// Uses the existing read service; no token exchange, Operator grant or model run.
export function registerManagerCustomerNativeTwinV1(app:FastifyInstance,authority:ManagerAuthorizerV1,config?:ManagerNativeTwinConfigV1){
 app.get('/api/v1/manager/fields/:field_id/customer-native-twin',async(req,reply)=>{
  reply.header('cache-control','no-store');
  const {field_id}=req.params as {field_id:string};
  if(!id(field_id))return reply.code(404).send({ok:false,error:'NOT_FOUND'});
  if(Object.keys((req.query??{}) as object).length)return reply.code(400).send({ok:false,error:'QUERY_INVALID'});
  const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??''))?.[1];
  if(!token)return reply.code(401).send({ok:false,error:'MANAGER_CREDENTIAL_REQUIRED'});
  try{
   const a=await authority.authorize(token,field_id,'READ_FIELD_GEOMETRY');
   if(!config?.readApi.readCustomerNative)return reply.code(503).send({ok:false,error:'MANAGER_NATIVE_TWIN_UNAVAILABLE'});
   const request_sha256=digest({purpose:'TEST_ONLY_CUSTOMER_NATIVE_TWIN_DISPLAY',authority:a});
   const g=structuredClone(await config.resolveGrant({authority:a,request_sha256}));
   const current=()=>{
    authority.assertCurrent(a,field_id,'READ_FIELD_GEOMETRY');
    const now=Date.now(),checked=Date.parse(g?.checked_at??''),until=Date.parse(g?.valid_until??'');
    return !!g&&g.permission==='TEST_ONLY_CUSTOMER_NATIVE_TWIN_DISPLAY'&&g.request_sha256===request_sha256&&id(g.approval_ref)&&Number.isFinite(checked)&&Number.isFinite(until)&&checked<=now&&now-checked<=60000&&until>now&&until<=checked+60000;
   };
   if(!current())throw new ManagerAuthorityErrorV1(403,'MANAGER_NATIVE_TWIN_DISPLAY_DENIED');
   if(!g||!g.scope||!keys.every(k=>id(g.scope[k]))||!(['tenant_id','project_id','group_id','field_id'] as const).every(k=>g.scope[k]===a[k])||!/^test:[A-Za-z0-9_.:-]{8,160}$/.test(g.runtime_chain_id))throw new ManagerAuthorityErrorV1(403,'MANAGER_NATIVE_TWIN_SCOPE_DENIED');
   const native=await config.readApi.readCustomerNative({scope:g.scope,runtime_chain_id:g.runtime_chain_id});
   if(!current()||(config.isCurrent&&!await config.isCurrent(g)))throw new ManagerAuthorityErrorV1(403,'MANAGER_NATIVE_TWIN_DISPLAY_EXPIRED');
   const responseScope=native.request_scope as Scope|undefined;
   if(native.schema_version!=='mcft_customer_native_runtime_read_v1'||native.test_only!==true||native.formal_eligible!==false||native.production_eligible!==false||native.runtime_chain_id!==g.runtime_chain_id||!keys.every(k=>responseScope?.[k]===g.scope[k]))throw Error('CUSTOMER_NATIVE_MANAGER_RESPONSE_MISMATCH');
   return reply.send({ok:true,approval_ref:g.approval_ref,action_authority:false,native});
  }catch(e){
   if(e instanceof ManagerAuthorityErrorV1)return reply.code(e.status).send({ok:false,error:e.message});
   const mapped=mapMcftFieldTwinReadErrorV1(e);return reply.code(mapped.statusCode).send({ok:false,error:mapped.code});
  }
 });
}
