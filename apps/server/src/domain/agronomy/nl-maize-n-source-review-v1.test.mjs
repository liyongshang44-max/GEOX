import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {
 GEOX_CBGV_NMIN_TARGET_METHOD_V1 as oldTarget,
 GEOX_CBGV_NMIN_HISTORICAL_METHOD_REFERENCE_V1 as oldHistory,
 GEOX_CBAV_NMIN_HISTORICAL_METHOD_CORRECTION_V1 as correction,
 GEOX_CBGV_MAIZE_N_2026_SOURCE_REVIEW_V1 as reviewed,
 resolveGeoxNminMethodProfileV1 as resolve
} from './nl-maize-n-method-profiles-v1.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
test('source metadata correction preserves exact historical identities without activating current Nmin method or schedules',()=>{
 assert.equal(hash(oldHistory),'dc8a6cebd9fa82b82d424991276635bf434dd1191eff6a1066ef5f2fe24ea0a2');
 assert.equal(hash(oldTarget),'18f5242cabeab1b9c1b42a7d608e4e7fff7551f144eecfff0b98956fa62ba466');
 assert.equal(correction.superseded_metadata_id,oldHistory.id);
 assert.equal(correction.source_version,'2008-03');
 assert.equal(correction.crosswalk_status,'NOT_ESTABLISHED');
 assert.equal(correction.crosswalk_evidence_sha256,null);
 assert.equal(reviewed.source_version,'2026');
 assert.equal(reviewed.source_original_pdf_sha256,'39fed62a2d9edeb8287e61aa8b4c8279f24eb3b245f363654e22742ea4dd68ec');
 assert.equal(reviewed.source_rights,'ADVICE_REUSE_ALLOWED_WITH_ATTRIBUTION');
 assert.equal(reviewed.conditional_advice.strictly_before_six_leaf_stage,true);
 assert.equal(reviewed.conditional_advice.economic_threshold_nmin_kg_n_ha_exclusive,175);
 assert.equal(reviewed.sampling_conditions.depth_bottom_cm,60);
 assert.equal(reviewed.crosswalk_status,'NOT_ESTABLISHED');
 assert.equal(reviewed.application_schedule_established,false);
 assert.equal(reviewed.production_eligible,false);assert.equal(reviewed.action_authority,false);
 assert.equal(resolve('NMIN_CACL2_0_01M').profile_sha256,'cdb2940d8e4a828868222c4cf82489ad1fb7633c66b92c67f571896e9f7fde63');
 assert.equal(resolve('NMIN_KCL_1M').profile_sha256,'d551c619360ef98c860e3877410c7c57f27ed4c64dda09aa6d03c7b690077571');
 for(const code of ['NMIN_CACL2_0_01M','NMIN_KCL_1M'])assert.equal(resolve(code).crosswalk_status,'NOT_ESTABLISHED');
 assert.equal(resolve(correction.id),null);assert.equal(resolve(reviewed.id),null);
});
