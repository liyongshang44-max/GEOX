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

test('PDF route is a separate binary port, grant action and receipt media type',async()=>{
 const bytes=Buffer.from('%PDF-1.4 test-only'),receipt={originalHash:'sha256:'+'b'.repeat(64),byteLength:bytes.length,mediaType:'application/pdf',scientificUse:'NOT_GRANTED_BY_INTAKE'};
 const input={slotId:'pdf-slot',bytes,assertCurrent:async()=>{},grant:{action:'INTAKE_PDF_ORIGINAL',subject:'manager',organization_id:'org',tenant_id:'tenant'}};
 const originalPort={intakeOriginal(){throw Error('WRONG_TEXT_PORT');},readbackOriginal(){throw Error('WRONG_TEXT_PORT');}};
 const resolveGrant=async()=>input.grant;
 const adapter=createCustomerAdrGuardedBackendV1({resolveGrant,originalPort,pdfOriginalPort:{
  async intakeOriginal(args){assert.deepEqual(args.bytes,bytes);assert.equal(await args.assertCurrent(),true);return receipt;},
  async readbackOriginal(args){assert.equal(await args.assertCurrent(),true);return receipt;}
 }});
 assert.deepEqual(await adapter.pdfOriginals.uploadOriginal(input),receipt);
 await assert.rejects(adapter.pdfOriginals.uploadOriginal({...input,grant:{...input.grant,action:'INTAKE_ORIGINAL'}}),/SELECTION_DENIED/);
 await assert.rejects(adapter.uploadOriginal(input),/SELECTION_DENIED/);
 await assert.rejects(adapter.pdfOriginals.readOriginal(input),/SELECTION_DENIED/);
 assert.deepEqual(await adapter.pdfOriginals.readOriginal({...input,grant:{...input.grant,action:'READ_PDF_ORIGINAL'}}),receipt);
 await assert.rejects(adapter.pdfOriginals.uploadOriginal({...input,bytes:'not bytes'}),/SELECTION_DENIED/);
});

test('PDF draft requires distinct source selection and page, never forwards browser evidence',async()=>{
 const originalPort={intakeOriginal(){throw Error('WRONG_TEXT_PORT');},readbackOriginal(){throw Error('WRONG_TEXT_PORT');}};
 const input={slotId:'pdf-slot',page:22,evidenceText:'untrusted',assertCurrent:async()=>{},grant:{action:'DRAFT_PDF_CLAIMS',subject:'manager',organization_id:'org',tenant_id:'tenant'}};
 const adapter=createCustomerAdrGuardedBackendV1({resolveGrant:async()=>input.grant,originalPort,pdfOriginalPort:originalPort,pdfDraftPort:{async draftClaims(args){assert.deepEqual(Object.keys(args).sort(),['actor','assertCurrent','page','slotId']);assert.equal(args.page,22);assert.equal(await args.assertCurrent(),true);return 'TEST_ONLY';}}});
 await assert.rejects(adapter.pdfOriginals.draftClaims({...input,grant:{...input.grant,action:'READ_PDF_ORIGINAL'}}),/SELECTION_DENIED/);
 await assert.rejects(adapter.pdfOriginals.draftClaims({...input,page:81}),/SELECTION_DENIED/);
 assert.equal(await adapter.pdfOriginals.draftClaims(input),'TEST_ONLY');
});
