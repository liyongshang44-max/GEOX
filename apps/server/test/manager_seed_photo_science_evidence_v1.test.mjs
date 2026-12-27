import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {digest,sha256} from '../src/domain/field/soil_csv_p2_v1.ts';
import {projectGeoxProductionEvidenceV1} from '../src/domain/agronomy/production-evidence-v1.mjs';
test('retained phone-size seed label is independently hashed into exact original science evidence, not a larger generic-document limit',async()=>{
 const bytes=await readFile(new URL('./fixtures/TEST_ONLY-MAIZE-FAO-PHONE.jpg',import.meta.url));assert(bytes.length>65536);
 const scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f'},season_id='s',program={fact_id:'prf',source:'manager/field-program/v1',occurred_at:'2026-12-26T07:00:00.000Z',payload:{...scope,season_id,program_id:'pr',crop_code:'CORN',status:'DRAFT',targets:{yield_target_basis:{product_type:'GRAIN_MAIZE'}}}};
 const cutoff='2026-12-26T08:00:00.000Z',request_id='label1',fact_id='asset_inputs_'+digest(['t','p','g','f',season_id,request_id]);
 function source(b=bytes,media='image/jpeg',hash=sha256(b)){
  const intent={request_id,seed:{crop_code:'CORN',variety_name:'TEST-CORN-FAO',supplier:'Seed Example',lot_code:'TEST-FAO-220',label_version:'DEMO-V1',maturity_system:'FAO',maturity_value:'220',provenance:{source_kind:'RETAINED_ORIGINAL',source_ref:'test-scan',source_date:'2026-12-26'},original:{name:'fixture',media_type:media,base64:b.toString('base64')}}};
  const version={fact_id,occurred_at:'2026-12-26T07:30:00.000Z',intent,original_sha256:hash};
  return {scope,fact_id,item:{field_id:'f',season:{season_id,crop:'CORN'},semantics:'MANAGER_DECLARED_SEASONAL_INPUTS_ONLY',scientific_qualification:'NOT_ESTABLISHED',action_authority:false,versions:[version],current:version}};
 }
 const a=projectGeoxProductionEvidenceV1({program,decision_cutoff:cutoff,seasonal:source()});assert.equal(a.seed.maturity_value,'220');assert.equal(a.seed.original_sha256,sha256(bytes));assert.equal(a.seed.source_kind,'RETAINED_ORIGINAL');assert.equal(a.action_authority,false);
 const b=projectGeoxProductionEvidenceV1({program,decision_cutoff:cutoff,mode:'REPLAY',seasonal:source()});assert.deepEqual(b,a);
 assert.throws(()=>projectGeoxProductionEvidenceV1({program,decision_cutoff:cutoff,seasonal:source(bytes,'application/pdf')}),/ORIGINAL_INVALID/);
 assert.throws(()=>projectGeoxProductionEvidenceV1({program,decision_cutoff:cutoff,seasonal:source(bytes,'image/jpeg','0'.repeat(64))}),/ORIGINAL_HASH_MISMATCH/);
 assert.throws(()=>projectGeoxProductionEvidenceV1({program,decision_cutoff:cutoff,seasonal:source(Buffer.alloc(70000))}),/SEED_LABEL_IMAGE_SIGNATURE/);
});
