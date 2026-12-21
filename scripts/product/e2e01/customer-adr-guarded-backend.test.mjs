import assert from 'node:assert/strict';
import test from 'node:test';
import {createCustomerAdrGuardedBackendV1} from './customer-adr-guarded-backend.mjs';
test('Map product originals to native operations and keep commit-time Manager recheck',async()=>{
 const receipt={originalHash:'sha256:'+'a'.repeat(64),byteLength:3,mediaType:'text/plain',scientificUse:'NOT_GRANTED_BY_INTAKE'};
 const calls=[];let revoked=false,published=0,started;
 const assertCurrent=async()=>{if(revoked)throw Error('REVOKED');};
 const input={slotId:'exact-slot',original_utf8:'abc',assertCurrent,grant:{action:'INTAKE_ORIGINAL',subject:'subject',organization_id:'org',tenant_id:'tenant'}};
 const sourceRef={id:'not-for-product-display'};
 const resolveGrant=async()=>input.grant;
 const nativePort={
  async intakeOriginal(args){
   calls.push(['INTAKE_ORIGINAL',args.actor,args.slotId,[...args.bytes]]);
   await started?.();
   assert.equal(await args.assertCurrent(),true);
   published++;
   return {...receipt,sourceRef};
  },
  async readbackOriginal(args){
   calls.push(['READBACK_ORIGINAL',args.actor,args.slotId]);
   assert.equal(await args.assertCurrent(),true);
   return {...receipt,sourceRef};
  }
 };
 assert.throws(()=>createCustomerAdrGuardedBackendV1({resolveGrant}),/TRUSTED_GUARDED_PORT_REQUIRED/);
 const adapter=createCustomerAdrGuardedBackendV1({resolveGrant,originalPort:nativePort});
 assert.equal(adapter.resolveGrant,resolveGrant);
 assert.deepEqual(await adapter.uploadOriginal(input),receipt);
 const read={...input,grant:{...input.grant,action:'READ_ORIGINAL'}};
 assert.deepEqual(await adapter.readOriginal(read),receipt);
 assert.deepEqual(calls,[
  ['INTAKE_ORIGINAL',{type:'USER',principalId:'subject',organizationId:'org',tenantId:'tenant'},'exact-slot',[97,98,99]],
  ['READBACK_ORIGINAL',{type:'USER',principalId:'subject',organizationId:'org',tenantId:'tenant'},'exact-slot']
 ]);
 await assert.rejects(adapter.readOriginal(input),/CUSTOMER_SOURCE_SELECTION_DENIED/);
 started=()=>{revoked=true;};
 await assert.rejects(adapter.uploadOriginal(input),/REVOKED/);
 assert.equal(published,1);
});
