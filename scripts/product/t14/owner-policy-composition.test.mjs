import {test} from 'node:test';import assert from 'node:assert/strict';
import {createOwnerPolicyNativeTwinComposition} from './owner-policy-composition.mjs';
test('real runtime composition requires independent current Owner policy and exact manager mapping; never issues Operator permission',async()=>{
 const now=Date.now(),a={actor_id:'actor',mapping_version:'v1',tenant_id:'tenant',project_id:'project',group_id:'group',field_id:'field',valid_until_ms:now+60000};
 const g={decision:'AUTHORIZE_TEST_ONLY_CUSTOMER_NATIVE_TWIN_DISPLAY',status:'ACTIVE',test_only:true,production_authorized:false,approval_ref:'approval',actor_id:'actor',mapping_version:'v1',scope:{tenant_id:'tenant',project_id:'project',group_id:'group',field_id:'field',season_id:'season',zone_id:'zone'},runtime_chain_id:'test:chain12345',valid_from:new Date(now-1000).toISOString(),valid_until:new Date(now+60000).toISOString()};
 let policy={subject:'subject',decision:'AUTHORIZE_BOUNDED_MANAGER_INTEGRATION',phase:'FIELD',customer_native_twin_display:g};
 const c=createOwnerPolicyNativeTwinComposition({readPolicy:()=>policy,readApi:{readCustomerNative:async()=>({})},subject:'subject',clock:()=>now});
 const request={authority:a,request_sha256:'hash'};assert.equal((await c.resolveGrant(request)).permission,'TEST_ONLY_CUSTOMER_NATIVE_TWIN_DISPLAY');
 assert.equal((await c.resolveGrant({...request,authority:{...a,tenant_id:'other'}})),null);
 for(const change of [{status:'REVOKED'},{actor_id:'other'},{test_only:false},{production_authorized:true},{valid_until:new Date(now-1).toISOString()},{mapping_version:'other'}]){policy={...policy,customer_native_twin_display:{...g,...change}};assert.equal(await c.resolveGrant(request),null);}
 policy={...policy,customer_native_twin_display:undefined};assert.equal(await c.resolveGrant(request),null);
});
