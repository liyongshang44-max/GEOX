import test from 'node:test';import assert from 'node:assert/strict';
import {combineCurrentNativeResourceSnapshotsV1 as combine} from './manager-local-post-sowing-capabilities.mjs';
const now=Date.now(),scope={tenant_id:'T',project_id:'P',group_id:'G',field_id:'F',season_id:'S',program_id:'P1'},req={scope,program_fact_id:'plan-fact',candidate_ids:['TEST_ONLY_HARVEST_WORK','IRRIGATION_REFERENCE']},base={scope,program_fact_id:req.program_fact_id,observed_at_ms:now-500,valid_until_ms:now+5000,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false};
test('exact native harvest zero and separately current water keep both source identities without moving windows refreshing a hash',()=>{
 const h={...base,source_ref:'harvest-zero',rows:[{candidate_id:'TEST_ONLY_HARVEST_WORK',resource_ref:'world',quantity_unit:'KG_HARVEST_CAPACITY',available_quantity:0,duration_ms:null,windows:[]}]};
 const w={...base,source_ref:'water-source',rows:[{candidate_id:'IRRIGATION_REFERENCE',resource_ref:'water',quantity_unit:'M3_GROSS',available_quantity:23,duration_ms:200,windows:[{start_ms:now,end_ms:now+2000}]}]};
 assert.deepEqual(combine(req,[h],now),h);
 const x=combine(req,[h,w],now);assert(x);assert.deepEqual(x.native_harvest_resource_snapshot,h);assert.notEqual(x.source_ref,h.source_ref);assert.deepEqual(x.rows,[...h.rows,...w.rows]);
 const later={...w,rows:[{...w.rows[0],windows:[{start_ms:now+10,end_ms:now+2000}]}]};assert.equal(combine(req,[later,h],now+10).source_ref,x.source_ref);assert.equal(combine(req,[h,w],now+5000),null);
 assert.equal(combine(req,[{...h,scope:{...scope,field_id:'foreign'}},w],now),null);assert.equal(combine(req,[h,{...w,rows:[{...w.rows[0],resource_ref:'world'}]}],now),null);
 assert.equal(combine(req,[{...h,actual_quantity:0},w],now),null);assert.equal(combine(req,[{...h,rows:[{...h.rows[0],available_quantity:1}]},w],now).native_harvest_resource_snapshot,undefined);
});

test('independent later seed forecast keeps singleton snapshot without extending composite authority',()=>{
 const r={...req,candidate_ids:['SOWING_REFERENCE','N_BASE_REFERENCE']};
 const seed={...base,source_ref:'seed-native',valid_until_ms:now+20000,rows:[{candidate_id:'SOWING_REFERENCE',resource_ref:'seed',quantity_unit:'SEEDS',available_quantity:1000,duration_ms:8000,windows:[{start_ms:now+8000,end_ms:now+16000}]}]};
 const n={...base,source_ref:'N-native',valid_until_ms:now+6000,rows:[{candidate_id:'N_BASE_REFERENCE',resource_ref:'n',quantity_unit:'KG_PRODUCT',available_quantity:100,duration_ms:1000,windows:[{start_ms:now,end_ms:now+5000}]}]};
 const c=combine(r,[seed,n],now);assert.equal(c.valid_until_ms,n.valid_until_ms);assert.deepEqual(c.native_sowing_resource_snapshot,seed);assert.notEqual(c.source_ref,seed.source_ref);
 assert.equal(combine(r,[seed,n],n.valid_until_ms),null);
 assert.equal(combine(r,[{...seed,observed_at_ms:now+1},n],now).native_sowing_resource_snapshot,undefined);
});
test('planning preserves current band nitrogen when seed or phosphorus expires without relaxing claim checks',async()=>{
 const {combineCurrentPlanningResourcesV1:project=combine}=await import('./manager-local-post-sowing-capabilities.mjs');
 const ids=['N_BASE_REFERENCE','SOWING_REFERENCE','P_BASE_REFERENCE'],request={...req,candidate_ids:ids};
 const parts=ids.map((candidate_id,i)=>({...base,source_ref:'source-'+i,rows:[{candidate_id,resource_ref:'stock-'+i,quantity_unit:i===1?'SEEDS':'KG_PRODUCT',available_quantity:30,duration_ms:200,windows:[{start_ms:now,end_ms:now+2000}]}]}));
 for(const i of [0,1,2]){
  const stale=parts.map((p,j)=>j===i?{...p,valid_until_ms:now}:p);
  assert.deepEqual(project(request,stale,now),combine(request,parts.filter((_,j)=>j!==i),now));
  assert.equal(combine(request,stale,now),null);
  for(const change of [{scope:{...scope,field_id:'other'}},{action_authority:true},{observed_at_ms:now+1},{program_fact_id:'other'},{rows:parts[(i+1)%3].rows}]){
   assert.equal(project(request,stale.map((p,j)=>j===i?{...p,...change}:p),now),null);
  }
 }
 assert.equal(project(request,parts.map(p=>({...p,valid_until_ms:now})),now),null);
 assert.deepEqual(project(request,parts,now),combine(request,parts,now));
});
