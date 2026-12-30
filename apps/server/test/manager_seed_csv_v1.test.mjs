import test from 'node:test';
import assert from 'node:assert/strict';
import {seedCsvHeaderV1,seedCsvDraftV1} from '../../web/src/features/manager/managerSeedCsvV1.ts';
const row=['warehouse, A','stock-v1','2026-12-01','2026-12-31','batch-1','CORN','Variety "A"','label-v1','ON_HAND','seed','','850000','50000','10000','0'];
const csv=(r=row,h=seedCsvHeaderV1)=>'\uFEFF'+h+'\r\n'+r.map(x=>'"'+x.replaceAll('"','""')+'"').join(',')+'\r\n';
test('seed CSV projects exact existing stock source without fabricating counts, confirmation or deduction',()=>{
 const value={source_ref:'warehouse, A',version:'stock-v1',as_of:'2026-12-01',valid_until:'2026-12-31',lot_ref:'batch-1',crop_code:'CORN',variety_name:'Variety "A"',label_version:'label-v1',basis:'ON_HAND',unit:'seed',seeds_per_bag:null,quantity:850000,reserved:50000,consumed:10000,unavailable:0};
 assert.deepEqual(seedCsvDraftV1(csv()),value);
 assert.deepEqual(seedCsvDraftV1(csv(row,Object.keys(value).join(','))),value);
 const bag=[...row];bag.splice(8,7,'OPENING','bag','50000','20','2','3','1');assert.equal(seedCsvDraftV1(csv(bag)).seeds_per_bag,50000);
});
test('seed CSV rejects ambiguous rows, missing and incompatible units, invalid dates, fractions and overdraw',()=>{
 const bad=(i,v)=>{const r=[...row];r[i]=v;return csv(r)};
 for(const text of [csv(row.slice(0,-1)),csv()+csv().split('\r\n')[1],bad(0,''),bad(1,'invalid version'),bad(2,'2026-02-30'),bad(3,'2026-01-01'),bad(5,'unknown crop code'),bad(8,'ESTIMATE'),bad(9,'bag'),bad(10,'50000'),bad(11,''),bad(11,'3e2'),bad(12,'900000'),bad(13,'-1'),bad(14,'0.1')])assert.throws(()=>seedCsvDraftV1(text));
});
test('existing stock consumer derives exactly the seed balance; no allocation or action authority',async()=>{
 const {managerSharedResourceImplementationV1}=await import('../src/routes/manager_production_inputs_v1.ts');
 const today=new Date().toISOString().slice(0,10),tomorrow=new Date(Date.now()+86400000).toISOString().slice(0,10);
 const b={...seedCsvDraftV1(csv()),confirmed:true,as_of:today,valid_until:tomorrow};
 const r={resource_id:'test-seed-stock',kind:'STOCK',name:'test',source_kind:'MANAGER_TRANSCRIPTION',source_ref:'test-export',source_date:today,field_refs:['test-field'],quantity:850000,unit:'count',seed_balance:b};
 const v=managerSharedResourceImplementationV1(r);
 assert.deepEqual(v.actual_available_quantity,{quantity:800000,unit:'seed'});
 assert.deepEqual(v.reserved_quantity,{quantity:50000,unit:'seed'});
 assert.deepEqual(v.actual_consumed_quantity,{quantity:10000,unit:'seed'});
 assert.equal(v.allocation,'NOT_ESTABLISHED');assert.equal(v.action_authority,false);
});
