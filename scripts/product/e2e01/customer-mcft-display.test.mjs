import assert from 'node:assert/strict';
import test from 'node:test';
import {customerMcftReadRoute,customerWorkspaceRoute} from './contract.mjs';
import {admitCustomerMcftDisplayV1} from './customer-mcft-display.mjs';
const fid='field_customer_'+'a'.repeat(32),other='field_customer_'+'b'.repeat(32),p='/api/v1/manager/fields/'+fid;
test('independent customer exact field bounded read only; no caller scope or alternate action',()=>{
 for(const path of [p+'/observations',p+'/observations?limit=100',p+'/observations?limit=50&cursor=eyJ9.'+'x'.repeat(43),p+'/historical-forecast',p+'/customer-native-twin']){
  assert(customerMcftReadRoute('GET',path,fid));assert(customerWorkspaceRoute('GET',path,fid));
  assert.equal(customerWorkspaceRoute('GET',path.replace(fid,other),fid),false);
  for(const method of ['POST','PUT','PATCH','DELETE','HEAD'])assert.equal(customerWorkspaceRoute(method,path,fid),false);
 }
 for(const suffix of ['/observations?limit=101','/observations?limit=100&cursor=x%2Fy','/observations?limit=100&limit=1','/observations?limit=100&season_id=x','/observations?view=latest','/historical-forecast?field_id=other','/customer-native-twin?season_id=x','/customer-native-twin/scenarios'])assert.equal(customerWorkspaceRoute('GET',p+suffix,fid),false,suffix);
});
test('no implicit source grant; customer history requires exact season and zone; no scenario execution',async()=>{
 assert.deepEqual(admitCustomerMcftDisplayV1(undefined),{});
 assert.throws(()=>admitCustomerMcftDisplayV1({mode:'PRODUCTION'}));
 const scoped={season_id:'s1',zone_id:'z1'};
 const port=admitCustomerMcftDisplayV1({mode:'TEST_ONLY',observationHistory:{cursorSecret:'a'.repeat(32),resolveDisplayGrants:async()=>[{},scoped]},customerNativeTwin:{readApi:{readCustomerNative:async()=>null,calculateCustomerNativeScenarios:async()=>{throw Error('NO');}},resolveGrant:async()=>null,isCurrent:()=>false}});
 assert.deepEqual(await port.observationHistory.resolveDisplayGrants({}),[scoped]);
 assert.equal(await port.customerNativeTwin.resolveGrant({}),null);
 assert.equal(port.customerNativeTwin.readApi.calculateCustomerNativeScenarios,undefined);
 assert.throws(()=>admitCustomerMcftDisplayV1({mode:'TEST_ONLY',customerNativeTwin:{readApi:{readCustomerNative(){}},resolveGrant(){}}}));
});
