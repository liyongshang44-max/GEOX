'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');

const SHA=/^[0-9a-f]{40}$/;
function validateReceipt(receipt,expectedSchema,expectedHeadSha){
  assert(receipt&&typeof receipt==='object'&&!Array.isArray(receipt),'PV02_RECEIPT_OBJECT_REQUIRED');
  assert.equal(typeof expectedSchema,'string','PV02_RECEIPT_SCHEMA_REQUIRED');
  assert.match(expectedHeadSha||'',SHA,'PV02_RECEIPT_EXPECTED_HEAD_INVALID');
  assert.equal(receipt.schema_version,expectedSchema,'PV02_RECEIPT_SCHEMA_MISMATCH');
  assert.equal(receipt.status,'PASS','PV02_RECEIPT_NOT_PASS');
  assert.equal(receipt.head_sha,expectedHeadSha,'PV02_RECEIPT_HEAD_MISMATCH');
  assert.equal(receipt.test_only,true,'PV02_RECEIPT_TEST_ONLY_REQUIRED');
  assert.equal(receipt.production_authorized,false,'PV02_RECEIPT_PRODUCTION_AUTHORITY_FORBIDDEN');
  return {status:'PASS_NATIVE_RECEIPT',schema_version:expectedSchema,head_sha:expectedHeadSha,test_only:true,production_authorized:false};
}

if(require.main===module){
  try{
    const [file,schema,headSha,...rest]=process.argv.slice(2);
    assert(file&&schema&&headSha&&!rest.length,'PV02_RECEIPT_ARGUMENTS_REQUIRED');
    const receipt=JSON.parse(fs.readFileSync(file,'utf8'));
    process.stdout.write(JSON.stringify(validateReceipt(receipt,schema,headSha))+'\n');
  }catch(error){
    console.error(error instanceof Error?error.message:String(error));
    process.exitCode=1;
  }
}
module.exports={validateReceipt};
