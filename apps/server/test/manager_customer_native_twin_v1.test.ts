import {test} from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {registerManagerCustomerNativeTwinV1,type ManagerNativeTwinGrantV1} from '../src/routes/manager_customer_native_twin_v1.js';
import {ManagerAuthorityErrorV1,type ManagerAuthorizerV1} from '../src/auth/manager_authority_v1.js';
const scope={tenant_id:'tenant',project_id:'project',group_id:'group',field_id:'field',season_id:'season',zone_id:'zone'};
async function fixture(mode:string){
 const app=Fastify();let reads=0;
 const a={...scope,actor_id:'manager',action:'READ_FIELD_GEOMETRY',credential_ref:'a'.repeat(64),mapping_version:'v1',grant_source_ref:{issuer:'directory',id:'grant',version:'1'},valid_until_ms:Date.now()+60000} as const;
 const authority:ManagerAuthorizerV1={async authorize(token,field){if(token!=='valid'||field!=='field')throw new ManagerAuthorityErrorV1(403,'MANAGER_AUTHORITY_DENIED');return a;},assertCurrent(){if(mode==='expired-authority'||(mode==='expired-after-read'&&reads))throw new ManagerAuthorityErrorV1(403,'EXPIRED');}};
 registerManagerCustomerNativeTwinV1(app,authority,mode==='unavailable'?undefined:{
  isCurrent(){return mode!=='policy-revoked';},
  async resolveGrant({request_sha256}){if(mode==='no-grant')return null;return {permission:'TEST_ONLY_CUSTOMER_NATIVE_TWIN_DISPLAY',request_sha256:mode==='replay'?'wrong':request_sha256,approval_ref:'approval',checked_at:new Date().toISOString(),valid_until:new Date(Date.now()+(mode==='expired'?-1:50000)).toISOString(),scope:{...scope,tenant_id:mode==='cross-tenant'?'other':scope.tenant_id},runtime_chain_id:'test:chain12345'} as ManagerNativeTwinGrantV1;},
  readApi:{async readCustomerNative(r){reads++;if(mode==='missing')throw Error('CUSTOMER_NATIVE_RUNTIME_NOT_FOUND');return {schema_version:'mcft_customer_native_runtime_read_v1',request_scope:r.scope,runtime_chain_id:r.runtime_chain_id,test_only:true,formal_eligible:false,production_eligible:mode==='promotion',forecast:{points:Array.from({length:72},(_,i)=>({horizon_hour:i+1,storage_mean_mm:'81.695126'}))},state_record:{object_ref:'state'},forecast_record:{object_ref:'forecast'}};}}
 });return {app,reads:()=>reads};
}
test('manager HTTP adapter preserves native result and paired identities without Operator credentials',async()=>{
 const {app,reads}=await fixture('ok');try{const r=await app.inject({url:'/api/v1/manager/fields/field/customer-native-twin',headers:{authorization:'Bearer valid'}});assert.equal(r.statusCode,200);assert.equal(r.headers['cache-control'],'no-store');const x=r.json();assert.equal(x.native.forecast.points.length,72);assert.equal(x.native.forecast.points[0].storage_mean_mm,'81.695126');assert.equal(x.native.state_record.object_ref,'state');assert.equal(x.action_authority,false);assert.equal(reads(),1);}finally{await app.close();}
});
for(const [mode,status,count] of [['no-grant',403,0],['replay',403,0],['expired',403,0],['cross-tenant',403,0],['expired-authority',403,0],['expired-after-read',403,1],['policy-revoked',403,1],['unavailable',503,0],['missing',404,1],['promotion',409,1]] as const)test(mode,async()=>{
 const {app,reads}=await fixture(mode);try{const r=await app.inject({url:'/api/v1/manager/fields/field/customer-native-twin',headers:{authorization:'Bearer valid'}});assert.equal(r.statusCode,status);assert.equal(reads(),count);}finally{await app.close();}
});
test('caller scope and anonymous requests cannot reach native reader',async()=>{
 const {app,reads}=await fixture('ok');try{for(const [url,headers,status] of [['/api/v1/manager/fields/field/customer-native-twin',{},401],['/api/v1/manager/fields/field/customer-native-twin?tenant_id=other',{authorization:'Bearer valid'},400],['/api/v1/manager/fields/other/customer-native-twin',{authorization:'Bearer valid'},403]] as const){const r=await app.inject({url,headers});assert.equal(r.statusCode,status);}assert.equal(reads(),0);}finally{await app.close();}
});

test('display grant alone cannot authorize POST scenario calculation',async()=>{
 const {app,reads}=await fixture('ok');
 try{
  const url='/api/v1/manager/fields/field/customer-native-twin/scenarios';
  const pair={state_record_ref:'mcft_customer_state_'+'a'.repeat(24),state_record_hash:'sha256:'+'a'.repeat(64),forecast_record_ref:'mcft_customer_forecast_'+'b'.repeat(24),forecast_record_hash:'sha256:'+'b'.repeat(64)};
  const event={application_time:'2026-11-30T00:00:00.000Z',effective_irrigation_mm:'1.000000',assumption_ref:'test:assumption'};
  const payload={exact_pair:pair,alternatives:[{scenario_id:'A',events:[event]},{scenario_id:'B',events:[event]}]};
  assert.equal((await app.inject({method:'POST',url,payload})).statusCode,401);
  assert.equal((await app.inject({method:'POST',url,headers:{authorization:'Bearer valid'},payload})).statusCode,503);
  assert.equal((await app.inject({method:'POST',url,headers:{authorization:'Bearer valid'},payload:{...payload,customer_config:{}}})).statusCode,400);
  assert.equal(reads(),0);
 }finally{await app.close();}
});
