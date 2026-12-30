import test from 'node:test';
import assert from 'node:assert/strict';
import {compareDeclaredWaterQuotaV1} from './declared_water_supply_v1.js';
const window={start_date:'2026-12-23',end_date:'2026-12-24'};
const input={reported_quota_m3:200,quota_period_start:'2026-12-22',quota_period_end:'2026-12-28',validity:{from:'2026-12-22',until:'2026-12-28'}};
test('shared water quota is a whole-period declaration, not remaining water or an allocation',()=>{
 const over=compareDeclaredWaterQuotaV1(input,window,250);
 assert.equal(over.quota_status,'EXCEEDS_DECLARED_TOTAL_QUOTA');
 assert.equal(over.quota_excess_m3,50);
 const under=compareDeclaredWaterQuotaV1(input,window,100);
 assert.equal(under.quota_status,'WITHIN_DECLARED_TOTAL_QUOTA_ONLY');
 assert.equal(under.actual_available_m3,null);
 assert.equal(under.allocation,'NOT_ESTABLISHED');
 assert.equal(under.action_authority,false);
});
test('missing scientific demand, expired validity or noncovering quota never yields a numeric deficit',()=>{
 for(const [r,status] of [
  [compareDeclaredWaterQuotaV1(input,window,null),'DEMAND_UNKNOWN'],
  [compareDeclaredWaterQuotaV1({...input,validity:null},window,250),'VALIDITY_UNCONFIRMED'],
  [compareDeclaredWaterQuotaV1({...input,quota_period_end:'2026-12-23'},window,250),'QUOTA_WINDOW_NOT_COVERED']
 ] as const){
  assert.equal(r.quota_status,status);
  assert.equal(r.quota_excess_m3,null);
  assert.equal(r.actual_available_m3,null);
 }
});
