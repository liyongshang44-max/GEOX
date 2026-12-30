import test from 'node:test';
import assert from 'node:assert/strict';
import {pendingManagerCropV1} from './managerPendingCropV1.ts';
test('retains an explicit registered or custom crop and never infers maize from new drafts',()=>{
 assert.equal(pendingManagerCropV1({crop:'TEST_CROP_001',form:{yieldBasis:null}}),'TEST_CROP_001');
 assert.equal(pendingManagerCropV1({crop:'WHEAT',form:{yieldBasis:{product_type:'WHEAT_GRAIN'}}}),'WHEAT');
 assert.equal(pendingManagerCropV1({crop:'SOYBEAN',form:{yieldBasis:{product_type:'SOYBEAN_GRAIN'}}}),'SOYBEAN');
 assert.equal(pendingManagerCropV1({crop:null,form:{yieldBasis:{product_type:'GRAIN_MAIZE'}}}),null);
 assert.equal(pendingManagerCropV1({crop:'bad crop'}),null);
 assert.equal(pendingManagerCropV1({form:{yieldBasis:{product_type:'SILAGE_MAIZE'}}}),'CORN');
 assert.equal(pendingManagerCropV1({form:{yieldBasis:{product_type:'WHEAT_GRAIN'}}}),null);
});
