import test from 'node:test';
import assert from 'node:assert/strict';
import {projectManagerLocalModelDeliveryWindowV1} from './manager-local-simulated-devices.mjs';
const t=Date.now(),delivery={approval_ref:'TEST_ONLY-delivery',source_ref:'TEST_ONLY-stock',modeled_day_offset:12,delay_ms:20000,delivery_kg:1000};
const history={calendar_sha256:'calendar-hash',admissions:[{kind:'SOWING_RECEIPT',modeled_day:'2027-04-01',wall_observed_at_ms:t-100000},{kind:'OBSERVATION',modeled_day:'2027-04-12',wall_observed_at_ms:t-50000},{kind:'OBSERVATION',modeled_day:'2027-04-13',wall_observed_at_ms:t-10000},{kind:'OBSERVATION',modeled_day:'2027-04-13',wall_observed_at_ms:t-5000}]};
const current={modeled_sowing_day:'2027-04-01',modeled_day:'2027-04-13',actual_wall_observed_at_ms:t-10000,complete_daily_count:12,calendar_sha256:'calendar-hash'};
test('independent logistics clock is earliest original admitted target-day event, not a science request',()=>{
 assert.equal(projectManagerLocalModelDeliveryWindowV1(history,current,delivery,t)?.due,false);
 assert.equal(projectManagerLocalModelDeliveryWindowV1(history,current,delivery,t+10000)?.due,true);
 assert.equal(projectManagerLocalModelDeliveryWindowV1(history,{...current,actual_wall_observed_at_ms:t-5000},delivery,t+10000),null);
 assert.equal(projectManagerLocalModelDeliveryWindowV1(history,{...current,calendar_sha256:'wrong'},delivery,t+10000),null);
 assert.equal(projectManagerLocalModelDeliveryWindowV1({...history,admissions:history.admissions.slice(1)},current,delivery,t+10000),null);
});
