import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parseSeedLabelTextV1,previewLocalSeedLabelImageV1} from './manager_seed_label_preview_v1.js';
test('extract only explicitly labelled fields; no inferred identity or maturity',()=>{
 const x=parseSeedLabelTextV1('Wheat seed\nVariety: TEST_ONLY_WHEAT_01\nSupplier: Seed Example\nLot: TEST-001\nPack date: 2026-12-26\nNet weight: 25 kg\nFAO 220');
 assert.equal(x.fields.variety_name,'TEST_ONLY_WHEAT_01');assert.equal(x.fields.lot_code,'TEST-001');assert.equal(x.fields.maturity_system,null);assert.equal(x.fields.maturity_value,null);
 assert.equal(x.fields.source_date,'2026-12-26');
});
test('ambiguous fields and unsupported dates stay unknown; no selected value',()=>{
 const x=parseSeedLabelTextV1('品种：甲\n品种：乙\n熟期值：220\n标签日期：2026-02-31');
 assert.equal(x.fields.variety_name,null);assert.equal(x.fields.source_date,null);assert.equal(x.fields.maturity_value,null);assert.deepEqual(x.ambiguous,['variety_name','source_date','maturity_pair']);
});
test('wrong signature fails without running OCR',async()=>{
 await assert.rejects(previewLocalSeedLabelImageV1(Buffer.from('not a png'),'image/png',{executable:'/usr/bin/tesseract',languages:'eng'}),/SIGNATURE/);
});
const original=process.env.GEOX_TEST_SEED_LABEL_IMAGE;
test('actual local OCR on synthetic seed label, no network or farm writes',{skip:!original},async()=>{
 const bytes=await readFile(original!);
 const x=await previewLocalSeedLabelImageV1(bytes,'image/png',{executable:'/usr/bin/tesseract',languages:'eng'});
 assert.equal(x.status,'REVIEW_REQUIRED');assert.equal(x.fields.variety_name,'TEST_ONLY_WHEAT_01');assert.equal(x.fields.supplier,'TEST_ONLY Seed Example');assert.equal(x.fields.lot_code,'TEST-WHEAT-001');assert.equal(x.fields.label_version,'DEMO-V1');assert.equal(x.fields.source_date,'2026-12-26');assert.equal(x.test_only,true);assert.equal(x.action_authority,false);
});
