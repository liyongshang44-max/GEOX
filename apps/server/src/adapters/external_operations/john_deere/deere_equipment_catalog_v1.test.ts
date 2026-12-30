import test from 'node:test';
import assert from 'node:assert/strict';
import {readAuthorizedDeereEquipmentCatalogV1,deereEquipmentEndpointV1,type DeereEquipmentReadGrantV1} from './deere_equipment_catalog_v1.js';
const now=1000000,org='123456';
const grant:DeereEquipmentReadGrantV1={organization_id:org,approval_ref:'TEST_ONLY_CATALOG_GRANT',valid_from_ms:now-1,valid_until_ms:now+1000,endpoint:deereEquipmentEndpointV1,scope:'eq1',purpose:'TEST_ONLY_EQUIPMENT_DIRECTORY_READ',test_only:true,production_hold:true};
const row=(n=1)=>({'@type':'Machine',id:String(n),name:'TEST_ONLY machine '+n,organization:[{id:org}],archived:false,make:{name:'TEST_ONLY make'},model:{name:'TEST_ONLY model'},serialNumber:'not-for-projection',location:{lat:1,lon:2},organizationRole:{inPossession:true},telematicsCapable:true});
const body=(values:unknown[],links:unknown[]=[],total=values.length)=>Buffer.from(JSON.stringify({values,links,total}));
const link=(orgID=org,offset=100,host='https://equipmentapi.deere.com')=>({rel:'nextPage',uri:host+'/isg/equipment?organizationIds='+orgID+'&categories=machine&archived=false&itemLimit=100&pageOffset='+offset});
function fixture(b:Buffer,status=200){let active:DeereEquipmentReadGrantV1|null=grant;let time=now;const requests:any[]=[];
 return {requests,setGrant:(v:DeereEquipmentReadGrantV1|null)=>{active=v;},setTime:(v:number)=>{time=v;},args:{currentGrant:()=>active,nowMs:()=>time,category:'Machine' as const,transport:async(q:any)=>{requests.push(q);return{status,body:b};}}};}
test('bounded exact organization catalog displays no telemetry, availability, field link or action rights',async()=>{
 const f=fixture(body([row()]));const r=await readAuthorizedDeereEquipmentCatalogV1(f.args);
 assert.equal(f.requests.length,1);assert.equal(f.requests[0].method,'GET');assert.equal(f.requests[0].accept,'application/json');assert.equal(f.requests[0].redirect,'error');
 const u=new URL(f.requests[0].url);assert.equal(u.origin,'https://equipmentapi.deere.com');assert.equal(u.searchParams.get('organizationIds'),org);
 assert.equal(r.rows[0].provider_equipment_id,'1');assert.equal(r.rows[0].actual_available_quantity,null);assert.equal(r.rows[0].actual_available_windows,null);assert.equal(r.rows[0].canonical_field_binding,null);
 assert.equal(r.source_fact_id,null);assert.equal(r.action_authority,false);assert.equal(r.actual_availability,'NOT_ESTABLISHED');assert.equal(r.directory_complete,true);
 assert.equal('serialNumber' in r.rows[0],false);assert.equal('location' in r.rows[0],false);assert.match(r.pages[0].sha256,/^[a-f0-9]{64}$/);
});
test('no grant, expired, future or wrong scope deny before transport',async()=>{
 for(const invalid of [null,{...grant,valid_until_ms:now},{...grant,valid_from_ms:now+1},{...grant,scope:'eq2'},{...grant,organization_id:'123,456'},{...grant,endpoint:'https://sandboxapi.deere.com/platform/organizations/123/machines'}]){
  const f=fixture(body([]));f.setGrant(invalid as DeereEquipmentReadGrantV1|null);
  await assert.rejects(readAuthorizedDeereEquipmentCatalogV1(f.args),/GRANT_REQUIRED/);assert.equal(f.requests.length,0);
 }
});
test('revocation or changed grant while reading prevents any return',async()=>{
 for(const next of [null,{...grant,approval_ref:'TEST_ONLY_CHANGED'}]){
  const f=fixture(body([row()]));const call=f.args.transport;
  f.args.transport=async q=>{const res=await call(q);f.setGrant(next);return res;};
  await assert.rejects(readAuthorizedDeereEquipmentCatalogV1(f.args),/GRANT_(REQUIRED|CHANGED)/);assert.equal(f.requests.length,1);
 }
});
test('valid multi-page catalog reconstructs bounded URLs, rejects duplicate IDs',async()=>{
 const first=Array.from({length:100},(_,i)=>row(i+1)),f=fixture(body(first,[link()],101));
 const call=f.args.transport;f.args.transport=async q=>{const r=await call(q);return f.requests.length===1?r:{status:200,body:body([row(101)],[],101)};};
 const r=await readAuthorizedDeereEquipmentCatalogV1(f.args);assert.equal(r.rows.length,101);assert.equal(r.pages.length,2);
 assert.equal(new URL(f.requests[1].url).searchParams.get('pageOffset'),'100');
 const d=fixture(body(first,[link()],101)),dcall=d.args.transport;
 d.args.transport=async q=>{const first=await dcall(q);return d.requests.length===1?first:{status:200,body:body([row(1)],[],101)};};
 await assert.rejects(readAuthorizedDeereEquipmentCatalogV1(d.args),/DUPLICATE/);
});
test('provider link cannot broaden organization or leak credentials to different host',async()=>{
 const values=Array.from({length:100},(_,i)=>row(i+1));
 for(const next of [link('999999'),link(org,100,'https://example.invalid'),link(org,200),{rel:'nextPage',uri:link().uri+'&embed=devices'}]){
  const f=fixture(body(values,[next],101));await assert.rejects(readAuthorizedDeereEquipmentCatalogV1(f.args),/NEXT_SCOPE/);assert.equal(f.requests.length,1);
 }
});
test('deny wrong organization, archived or conflicting category, missing identity, malformed page',async()=>{
 for(const [values,pattern] of [
  [[{...row(),organization:[{id:'999999'}]}],/ROW_SCOPE/],
  [[{...row(),organization:[{id:org},{id:'999999'}]}],/ROW_SCOPE/],
  [[{...row(),archived:true}],/ROW_SCOPE/],[[{...row(),'@type':'Implement'}],/CATEGORY/],
  [[{...row(),id:null}],/IDENTITY_INVALID/]
 ] as const){const f=fixture(body([...values]));await assert.rejects(readAuthorizedDeereEquipmentCatalogV1(f.args),pattern);}
 const bad=fixture(Buffer.from(JSON.stringify({values:row(),links:[]})));await assert.rejects(readAuthorizedDeereEquipmentCatalogV1(bad.args),/VALUES/);
 const incomplete=fixture(body([row()],[],2));await assert.rejects(readAuthorizedDeereEquipmentCatalogV1(incomplete.args),/INCOMPLETE/);
});
test('ERID-only row may be reviewed but cannot establish native identity or field availability',async()=>{
 const f=fixture(body([{...row(),id:undefined,ERID:'11111111-2222-3333-4444-555555555555'}]));const r=await readAuthorizedDeereEquipmentCatalogV1(f.args);
 assert.equal(r.rows[0].provider_equipment_id,null);assert.equal(r.rows[0].canonical_field_binding,null);
});
test('provider denial and empty catalog are distinct; no retry or authorization promotion',async()=>{
 for(const status of [401,403,429,503]){const f=fixture(body([]),status);await assert.rejects(readAuthorizedDeereEquipmentCatalogV1(f.args),new RegExp('HTTP_'+status));assert.equal(f.requests.length,1);}
 const f=fixture(body([]));const r=await readAuthorizedDeereEquipmentCatalogV1(f.args);assert.equal(r.rows.length,0);assert.equal(r.actual_availability,'NOT_ESTABLISHED');
});
