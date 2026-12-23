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

test('confirmed fertilizer snapshot exposes net, reserved and already-consumed kilograms together, expiry withholds current availability',async()=>{
 const {managerSharedResourceImplementationV1}=await import('../src/routes/manager_production_inputs_v1.ts');
 const date=new Date().toISOString().slice(0,10),future=new Date(Date.now()+86400000).toISOString().slice(0,10),past=new Date(Date.now()-86400000).toISOString().slice(0,10);
 const b={...fertilizerCsvDraftV1(csv()),confirmed:true,as_of:date,valid_until:future};
 const r={resource_id:'test-fertilizer-stock',kind:'STOCK',name:'test',source_kind:'MANAGER_TRANSCRIPTION',source_ref:'test-export',source_date:date,field_refs:['test-field'],quantity:350,unit:'kg',fertilizer_balance:b};
 const v=managerSharedResourceImplementationV1(r);
 assert.deepEqual(v.actual_available_quantity,{quantity:300,unit:'kg'}); // ON_HAND already excludes the 20 kg consumed
 assert.deepEqual(v.reserved_quantity,{quantity:40,unit:'kg'});
 assert.deepEqual(v.actual_consumed_quantity,{quantity:20,unit:'kg'});
 assert.equal(v.allocation,'NOT_ESTABLISHED');assert.equal(v.action_authority,false);
 const expired=managerSharedResourceImplementationV1({...r,fertilizer_balance:{...b,as_of:past,valid_until:past}});
 assert.equal(expired.actual_available_quantity,null);
 assert.deepEqual(expired.reserved_quantity,{quantity:40,unit:'kg'});assert.deepEqual(expired.actual_consumed_quantity,{quantity:20,unit:'kg'});
 const unknown=managerSharedResourceImplementationV1({...r,fertilizer_balance:undefined});
 for(const key of ['actual_available_quantity','reserved_quantity','actual_consumed_quantity'])assert.equal(unknown[key],null);
});
