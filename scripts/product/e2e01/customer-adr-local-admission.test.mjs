import test from 'node:test';
import assert from 'node:assert/strict';
import {customerWorkspaceRoute,customerWorkspaceProfile,issuer} from './contract.mjs';
import {composeCustomerAdrLocalAdmission,customerAdrLocalGatewayBinding,customerAdrSourceGatewayRoute} from './customer-adr-local-admission.mjs';
import {deriveGateway} from './gateway-derive.mjs';

const clock=()=>Date.parse('2041-04-01T12:00:00.000Z'),until='2041-04-01T12:00:30.000Z';
const subject='90cfa68e-fda1-4eb9-82d1-2128595dba57';
const policy={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'Gateway isolation fixture',revision:1,
 status:'ACTIVE',create_status:'REVOKED',field_grants:[],approval_ref:'owner-land-fixture',expires_at:until};
const profile=customerWorkspaceProfile(policy,subject);
const config={r2DecisionWorkbench:'TEST_ONLY',customerWorkspace:'TEST_ONLY',writeAdmitted:true,subject,r2CustomerAdrSourceGateway:{
 mode:'TEST_ONLY',field_id:profile.field_id,route_approval_ref:'owner-route-fixture',valid_until:until,slots:['approved-slot']
}};
const binding=customerAdrLocalGatewayBinding(config,profile,policy,clock);
const base='/api/v1/manager/customer-adr-sources',slot=base+'/originals/approved-slot';

test('customer ADR edge accepts only opted-in slot and method, original Manager routes are unchanged',()=>{
 assert.equal(customerAdrLocalGatewayBinding({},profile,policy,clock),null);
 assert.equal(customerAdrSourceGatewayRoute('POST',slot,null,clock),false);
 assert.equal(customerWorkspaceRoute('POST',slot,profile.field_id),false);
 assert.equal(customerWorkspaceRoute('GET','/api/v1/manager/fields',profile.field_id),true);
 assert.equal(customerAdrSourceGatewayRoute('GET',base+'/admission',binding,clock),true);
 assert.equal(customerAdrSourceGatewayRoute('GET',slot,binding,clock),true);
 assert.equal(customerAdrSourceGatewayRoute('POST',slot,binding,clock),true);
 for(const [method,path] of [
  ['POST',base+'/admission'],['HEAD',slot],['DELETE',slot],['PUT',slot],['GET',base],['POST',base+'/reviewed-sowing/activate'],
  ['GET',slot+'?x=1'],['GET',slot+'/'],['GET',slot+'#x'],['GET',slot.replace('approved','%61pproved')],['GET',slot.replace('approved','other')],
 ])assert.equal(customerAdrSourceGatewayRoute(method,path,binding,clock),false,method+' '+path);
 assert.equal(customerAdrSourceGatewayRoute('POST',slot,binding,()=>Date.parse(until)),false);
 for(const next of [{...config,writeAdmitted:false},{...config,customerWorkspace:undefined},{...config,subject:'another'},
  {...config,r2CustomerAdrSourceGateway:{...binding,route_approval_ref:policy.approval_ref}},
  {...config,r2CustomerAdrSourceGateway:{...binding,slots:['a','a']}},
  {...config,r2CustomerAdrSourceGateway:{...binding,slots:['bad%slot']}},
  {...config,r2CustomerAdrSourceGateway:{...binding,field_id:'field_customer_'+'0'.repeat(32)}}
 ])assert.throws(()=>customerAdrLocalGatewayBinding(next,profile,policy,clock),/TEST_ONLY_BINDING_INVALID/);
 assert.throws(()=>customerAdrLocalGatewayBinding(config,profile,{...policy,status:'REVOKED'},clock),/TEST_ONLY_BINDING_INVALID/);
 assert.throws(()=>customerAdrLocalGatewayBinding(config,profile,{...policy,expires_at:new Date(clock()+1).toISOString()},clock),/TEST_ONLY_BINDING_INVALID/);
});

test('route edge and ordinary OIDC membership cannot confer native admin or source-use permissions',async()=>{
 const a={issuer,subject:'fixture-admin',principal_kind:'HUMAN',membership_status:'ACTIVE',canonical_tenant_ref:profile.tenantRef,membership_ref:profile.membershipRef};
 let active=true,admin=false,org=profile.organizationRef.id,writes=0;
 const grant=()=>({subject:a.subject,organization_id:org,tenant_id:profile.scope.tenant_id,source_ref:{id:'independent-admin-grant'},action:'INTAKE_ORIGINAL'});
 assert.equal(composeCustomerAdrLocalAdmission({binding:null}),undefined);
 assert.throws(()=>composeCustomerAdrLocalAdmission({binding,profile}),/NATIVE_BACKEND_REQUIRED/);
 const port=composeCustomerAdrLocalAdmission({binding,profile,clock,readCurrentBinding:()=>active?binding:null,
  backend:{mode:'TEST_ONLY',async resolveGrant(){return admin?grant():null;},async uploadOriginal(input){await input.assertCurrent();writes++;return 'TEST_ONLY';},async readOriginal(){throw Error('unused');}}});
 assert.equal(await port.resolveGrant({assertion:a,action:'INTAKE_ORIGINAL'}),null);
 admin=true;assert.deepEqual(await port.resolveGrant({assertion:a,action:'INTAKE_ORIGINAL'}),grant());
 assert.equal(await port.resolveGrant({assertion:{...a,canonical_tenant_ref:{...a.canonical_tenant_ref,id:'cross-tenant'}},action:'INTAKE_ORIGINAL'}),null);
 org='cross-org';assert.equal(await port.resolveGrant({assertion:a,action:'INTAKE_ORIGINAL'}),null);org=profile.organizationRef.id;
 await assert.rejects(port.uploadOriginal({grant:grant(),slotId:'not-listed',assertCurrent:async()=>{}}),/SELECTION_DENIED/);
 await assert.rejects(port.uploadOriginal({grant:grant(),slotId:'approved-slot',assertCurrent:async()=>{active=false;}}),/SELECTION_DENIED/);
 assert.equal(writes,0);active=true;
 assert.equal(await port.uploadOriginal({grant:grant(),slotId:'approved-slot',assertCurrent:async()=>{}}),'TEST_ONLY');assert.equal(writes,1);
});

// Anchors only; the real private FDW gateway bytes are verified separately by its existing fixture.
const anchors=String.raw`const fdwService='http://127.0.0.1:14174';
const url=new URL(req.url,gatewayBase),path=url.pathname,method=req.method;
const landing={location:'/auth/complete'};
if(!safeForward(path,method))return undefined;
if(['POST','PATCH'].includes(method)){}
if(['POST','PATCH'].includes(method)){}
const headers={authorization:'Bearer '+item.session.token,'x-fdw-tenant-ref':JSON.stringify({issuer,id:'fdw-local-tenant-a',version:'1'})};
await fetch(fdwService+path+url.search,null);
const result=await upstream.text();if(result.length>1_000_000)return abort(res,'RESPONSE_TOO_LARGE',502);`;
test('exact opt-in leaves existing FDW bearer, CSRF and origin restrictions intact',()=>{
 const cwd=new URL('./contract.mjs',import.meta.url).href;
 const ordinary=deriveGateway(anchors,{},cwd,true,false,profile.field_id);
 const enabled=deriveGateway(anchors,{},cwd,true,false,profile.field_id,binding);
 assert.ok(!ordinary.includes('customerAdrSourceGatewayRoute'));
 assert.ok(enabled.includes('customerAdrSourceGatewayRoute(method,req.url,customerAdrEdge)'));
 assert.ok(enabled.includes("req.headers.origin!==gatewayBase"));
 assert.ok(enabled.includes("authorization:'Bearer '+item.session.token"));
 assert.ok(enabled.includes('isManager?managerService:fdwService'));
 assert.throws(()=>deriveGateway(anchors,{},cwd,true,false,null,binding),/TEST_ONLY_BINDING_INVALID/);
});
