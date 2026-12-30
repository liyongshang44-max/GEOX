import type {FastifyInstance} from 'fastify';
import {ManagerAuthorityErrorV1,type ManagerAuthorizerV1,type ManagerAuthorityV1} from '../auth/manager_authority_v1.js';
import type {McftFieldTwinReadApiV1,McftFieldTwinReadRequestV1} from '../services/mcft_field_twin_read_api_v1.js';
import {mapMcftFieldTwinReadErrorV1} from './v1/mcft_field_twin_read_v1.js';
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import type {CustomerNativeExactPairV1} from '../repositories/field_twin_read_model/postgres_customer_native_runtime_read_repository_v1.js';
import type {Pv03IrrigationScenarioV1} from '../domain/twin_runtime/pure_72h_forecast_math_v1.js';
type Scope=McftFieldTwinReadRequestV1['scope'];
type ScenarioBody={exact_pair:CustomerNativeExactPairV1;alternatives:readonly Pv03IrrigationScenarioV1[]};
export type ManagerNativeScenarioGrantV1=Omit<ManagerNativeTwinGrantV1,'permission'>&{permission:'TEST_ONLY_CUSTOMER_NATIVE_SCENARIO_CALCULATE'};
type ScenarioAccess={
 resolveGrant:(request:{authority:ManagerAuthorityV1;request_sha256:string;scenario:ScenarioBody})=>Promise<ManagerNativeScenarioGrantV1|null>;
 isCurrent:(grant:ManagerNativeScenarioGrantV1)=>boolean|Promise<boolean>;
};
export type ManagerNativeTwinGrantV1={permission:'TEST_ONLY_CUSTOMER_NATIVE_TWIN_DISPLAY';request_sha256:string;approval_ref:string;checked_at:string;valid_until:string;scope:Scope;runtime_chain_id:string;policy_sha256?:string};
export type ManagerNativeTwinConfigV1={readApi:Pick<McftFieldTwinReadApiV1,'readCustomerNative'|'calculateCustomerNativeScenarios'>;scenarioAccess?:ScenarioAccess;isCurrent?:(grant:ManagerNativeTwinGrantV1)=>boolean|Promise<boolean>;resolveGrant:(request:{authority:ManagerAuthorityV1;request_sha256:string})=>Promise<ManagerNativeTwinGrantV1|null>};
const keys=['tenant_id','project_id','group_id','field_id','season_id','zone_id'] as const;
const id=(v:unknown)=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const exactKeys=(v:Record<string,unknown>,k:readonly string[])=>Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
function parseScenarioBody(v:unknown):ScenarioBody|null{
 if(!obj(v)||!exactKeys(v,['exact_pair','alternatives'])||!obj(v.exact_pair)||!Array.isArray(v.alternatives)||v.alternatives.length<2||v.alternatives.length>12)return null;
 const e=v.exact_pair,refs=['state_record_ref','state_record_hash','forecast_record_ref','forecast_record_hash'];
 if(!exactKeys(e,refs)||typeof e.state_record_ref!=='string'||!/^mcft_customer_state_[a-f0-9]{24}$/.test(e.state_record_ref)||
    typeof e.forecast_record_ref!=='string'||!/^mcft_customer_forecast_[a-f0-9]{24}$/.test(e.forecast_record_ref)||
    ![e.state_record_hash,e.forecast_record_hash].every(x=>typeof x==='string'&&/^sha256:[a-f0-9]{64}$/.test(x)))return null;
 const ids=new Set<string>(['NO_IRRIGATION']);
 for(const a of v.alternatives){
  if(!obj(a)||!exactKeys(a,['scenario_id','events'])||typeof a.scenario_id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(a.scenario_id)||ids.has(a.scenario_id)||!Array.isArray(a.events)||a.events.length<1||a.events.length>72)return null;
  ids.add(a.scenario_id);
  for(const event of a.events){
   if(!obj(event)||!exactKeys(event,['application_time','effective_irrigation_mm','assumption_ref'])||typeof event.application_time!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:00:00\.000Z$/.test(event.application_time)||
      !Number.isFinite(Date.parse(event.application_time))||new Date(event.application_time).toISOString()!==event.application_time||
      typeof event.effective_irrigation_mm!=='string'||!/^(0|[1-9][0-9]{0,5})\.[0-9]{6}$/.test(event.effective_irrigation_mm)||Number(event.effective_irrigation_mm)<=0||
      typeof event.assumption_ref!=='string'||!event.assumption_ref.trim()||event.assumption_ref.length>256)return null;
  }
 }
 return structuredClone(v) as unknown as ScenarioBody;
}
// Reused by the original display route and the bounded O5 reference projection.
// This is display authority only, never a scientific/action grant.
export async function readAuthorizedManagerNativeTwinV1(authority:ManagerAuthorizerV1,a:ManagerAuthorityV1,config?:ManagerNativeTwinConfigV1){
 const field_id=a.field_id;
 if(!field_id)throw new ManagerAuthorityErrorV1(403,'MANAGER_NATIVE_TWIN_SCOPE_DENIED');
   if(!config?.readApi.readCustomerNative)throw new ManagerAuthorityErrorV1(503,'MANAGER_NATIVE_TWIN_UNAVAILABLE');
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
   if(!current()||(config.isCurrent&&!await config.isCurrent(g))||!current())throw new ManagerAuthorityErrorV1(403,'MANAGER_NATIVE_TWIN_DISPLAY_EXPIRED');
   const responseScope=native.request_scope as Scope|undefined;
   if(native.schema_version!=='mcft_customer_native_runtime_read_v1'||native.test_only!==true||native.formal_eligible!==false||native.production_eligible!==false||native.runtime_chain_id!==g.runtime_chain_id||!keys.every(k=>responseScope?.[k]===g.scope[k]))throw Error('CUSTOMER_NATIVE_MANAGER_RESPONSE_MISMATCH');

 return {approval_ref:g.approval_ref,native,assertCurrent:()=>{if(!current())throw new ManagerAuthorityErrorV1(403,'MANAGER_NATIVE_TWIN_DISPLAY_EXPIRED');},assertPolicyCurrent:async()=>{if(!current()||(config.isCurrent&&!await config.isCurrent(g))||!current())throw new ManagerAuthorityErrorV1(403,'MANAGER_NATIVE_TWIN_DISPLAY_EXPIRED');}};
}
// Trusted composition only. Geometry permission never implies forecast display.
// Uses the existing read service; no token exchange, Operator grant or model run.
export function registerManagerCustomerNativeTwinReadV1(app:FastifyInstance,authority:ManagerAuthorizerV1,config?:ManagerNativeTwinConfigV1){
 app.get('/api/v1/manager/fields/:field_id/customer-native-twin',async(req,reply)=>{
  reply.header('cache-control','no-store');
  const {field_id}=req.params as {field_id:string};
  if(!id(field_id))return reply.code(404).send({ok:false,error:'NOT_FOUND'});
  if(Object.keys((req.query??{}) as object).length)return reply.code(400).send({ok:false,error:'QUERY_INVALID'});
  const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??''))?.[1];
  if(!token)return reply.code(401).send({ok:false,error:'MANAGER_CREDENTIAL_REQUIRED'});
  try{
   const a=await authority.authorize(token,field_id,'READ_FIELD_GEOMETRY');
   const display=await readAuthorizedManagerNativeTwinV1(authority,a,config);
   return reply.send({ok:true,approval_ref:display.approval_ref,action_authority:false,native:display.native});
  }catch(e){
   if(e instanceof ManagerAuthorityErrorV1)return reply.code(e.status).send({ok:false,error:e.message});
   const mapped=mapMcftFieldTwinReadErrorV1(e);return reply.code(mapped.statusCode).send({ok:false,error:mapped.code});
  }
 });
}
export function registerManagerCustomerNativeTwinV1(app:FastifyInstance,authority:ManagerAuthorizerV1,config?:ManagerNativeTwinConfigV1){
 registerManagerCustomerNativeTwinReadV1(app,authority,config);
 app.post('/api/v1/manager/fields/:field_id/customer-native-twin/scenarios',{bodyLimit:65536},async(req,reply)=>{
  reply.header('cache-control','no-store');
  const {field_id}=req.params as {field_id:string};
  if(!id(field_id))return reply.code(404).send({ok:false,error:'NOT_FOUND'});
  if(Object.keys((req.query??{}) as object).length)return reply.code(400).send({ok:false,error:'QUERY_INVALID'});
  const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??''))?.[1];
  if(!token)return reply.code(401).send({ok:false,error:'MANAGER_CREDENTIAL_REQUIRED'});
  const scenario=parseScenarioBody(req.body);
  if(!scenario)return reply.code(400).send({ok:false,error:'MANAGER_NATIVE_SCENARIO_INPUT_INVALID'});
  try{
   const a=await authority.authorize(token,field_id,'READ_FIELD_GEOMETRY');
   const access=config?.scenarioAccess,calculate=config?.readApi.calculateCustomerNativeScenarios;
   if(!access||!calculate)return reply.code(503).send({ok:false,error:'MANAGER_NATIVE_SCENARIO_UNAVAILABLE'});
   const request_sha256=digest({purpose:'TEST_ONLY_CUSTOMER_NATIVE_SCENARIO_CALCULATE',authority:a,scenario});
   const g=structuredClone(await access.resolveGrant({authority:a,request_sha256,scenario:structuredClone(scenario)}));
   const current=()=>{
    authority.assertCurrent(a,field_id,'READ_FIELD_GEOMETRY');
    const now=Date.now(),checked=Date.parse(g?.checked_at??''),until=Date.parse(g?.valid_until??'');
    return !!g&&g.permission==='TEST_ONLY_CUSTOMER_NATIVE_SCENARIO_CALCULATE'&&g.request_sha256===request_sha256&&id(g.approval_ref)&&Number.isFinite(checked)&&Number.isFinite(until)&&checked<=now&&now-checked<=60000&&until>now&&until<=checked+60000;
   };
   if(!current()||!g||!g.scope||!keys.every(k=>id(g.scope[k]))||
      !(['tenant_id','project_id','group_id','field_id'] as const).every(k=>g.scope[k]===a[k])||
      !/^test:[A-Za-z0-9_.:-]{8,160}$/.test(g.runtime_chain_id)||!await access.isCurrent(g))
    throw new ManagerAuthorityErrorV1(403,'MANAGER_NATIVE_SCENARIO_DENIED');
   if(!current())throw new ManagerAuthorityErrorV1(403,'MANAGER_NATIVE_SCENARIO_EXPIRED');
   const native=await calculate.call(config.readApi,{scope:g.scope,runtime_chain_id:g.runtime_chain_id,...scenario});
   if(!current()||!await access.isCurrent(g)||!current())throw new ManagerAuthorityErrorV1(403,'MANAGER_NATIVE_SCENARIO_EXPIRED');
   const e=scenario.exact_pair,ss=native.state_record as Record<string,unknown>|undefined,ff=native.forecast_record as Record<string,unknown>|undefined;
   const resultScope=native.scope as Scope|undefined;
   if(native.schema_version!=='mcft_pv03_persisted_prediction_scenarios_v1'||native.test_only!==true||native.formal_eligible!==false||
      native.production_eligible!==false||native.action_authorized!==false||native.runtime_chain_id!==g.runtime_chain_id||
      !keys.every(k=>resultScope?.[k]===g.scope[k])||ss?.object_ref!==e.state_record_ref||ss?.object_hash!==e.state_record_hash||
      ff?.object_ref!==e.forecast_record_ref||ff?.object_hash!==e.forecast_record_hash||!Array.isArray(native.options)||
      native.options.length!==scenario.alternatives.length+1||native.options.some((o:any,i:number)=>o?.scenario_id!==(i===0?'NO_IRRIGATION':scenario.alternatives[i-1].scenario_id)||!Array.isArray(o.points)||o.points.length!==72))
    throw Error('CUSTOMER_NATIVE_MANAGER_SCENARIO_RESPONSE_MISMATCH');
   return reply.send({ok:true,approval_ref:g.approval_ref,action_authority:false,native});
  }catch(e){
   if(e instanceof ManagerAuthorityErrorV1)return reply.code(e.status).send({ok:false,error:e.message});
   if(e instanceof Error&&/^PV03_(PERSISTED_EXACT_CONFIG_REQUIRED|PERSISTED_PAIR_HASH_MISMATCH|PERSISTED_CONFIG_MISMATCH|PERSISTED_BASELINE_MISMATCH|SCENARIO_BASELINE_MISMATCH)$/.test(e.message))
    return reply.code(409).send({ok:false,error:e.message});
   if(e instanceof Error&&/^PV03_(SCENARIO_|IRRIGATION_|EVENT_)/.test(e.message)&&!e.message.includes('BASELINE_MISMATCH'))
    return reply.code(400).send({ok:false,error:e.message});
   const mapped=mapMcftFieldTwinReadErrorV1(e);return reply.code(mapped.statusCode).send({ok:false,error:mapped.code});
  }
 });
}
