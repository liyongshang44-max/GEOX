import test from 'node:test';
import assert from 'node:assert/strict';
import {fertilizerCsvHeaderV1,fertilizerCsvDraftV1} from '../../web/src/features/manager/managerFertilizerCsvV1.ts';
const row=['warehouse, A','inv-v1','2026-12-01','2026-12-31','batch-1','NPK "A"','label-v1','ON_HAND','kg','350','40','20','10'];
const csv=(r=row,h=fertilizerCsvHeaderV1)=>'\uFEFF'+h+'\r\n'+r.map(x=>'"'+x.replaceAll('"','""')+'"').join(',')+'\r\n';
test('one CSV stock-system export projects exact existing fertilizer evidence without confirmation or deduction',()=>{
 const expect={source_ref:'warehouse, A',version:'inv-v1',as_of:'2026-12-01',valid_until:'2026-12-31',lot_ref:'batch-1',product_label:'NPK "A"',label_version:'label-v1',basis:'ON_HAND',unit:'kg',quantity:350,reserved:40,consumed:20,unavailable:10};
 assert.deepEqual(fertilizerCsvDraftV1(csv()),expect);
 assert.deepEqual(fertilizerCsvDraftV1(csv(row,Object.keys(expect).join(','))),expect);
});
test('CSV rejects ambiguous, invalid or incomplete exports without filling unknown values',()=>{
 const bad=(i,v)=>{const r=[...row];r[i]=v;return csv(r)};
 for(const text of [csv(row.slice(0,-1)),csv()+csv().split('\r\n')[1],bad(0,''),bad(1,'invalid version'),bad(2,'2026-02-30'),bad(3,'2026-01-01'),bad(7,'OPENING'),bad(8,'t'),bad(9,''),bad(9,'3e2'),bad(10,'400'),bad(11,'-1'),bad(12,'0.1')])assert.throws(()=>fertilizerCsvDraftV1(text));
});
