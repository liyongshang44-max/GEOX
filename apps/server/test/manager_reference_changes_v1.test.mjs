import test from 'node:test';import assert from 'node:assert/strict';
import {productionReferenceChangesV1} from '../../web/src/features/manager/managerReferenceChangesV1.ts';
test('before and after science compares like-for-like references, no missing-to-zero or unrelated date',()=>{
 const a={sowing:{seed_rate_seeds_per_ha:70000,depth_cm:5,pdf_pages:null},effective_n_range_kg_ha:[60,70],phosphorus_potassium:null,irrigation_days:[{day_end:'2026-12-25',depletion_mm:12,raw_mm:20,threshold_status:'BELOW_RAW'}]};
 const b={sowing:{seed_rate_seeds_per_ha:75000,depth_cm:5,pdf_pages:null},effective_n_range_kg_ha:null,phosphorus_potassium:null,irrigation_days:[{day_end:'2026-12-26',depletion_mm:15,raw_mm:20,threshold_status:'BELOW_RAW'}]};
 const rows=productionReferenceChangesV1(a,b);assert.deepEqual(rows.find(r=>r.label==='播种密度'),{label:'播种密度',unit:'粒/ha',before:70000,after:75000});
 assert.equal(rows.find(r=>r.label==='有效氮参考下界').after,null);
 assert.equal(rows.some(r=>r.label.includes('根区亏缺')),false);
});
