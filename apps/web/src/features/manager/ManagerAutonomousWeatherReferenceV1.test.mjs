import assert from 'node:assert/strict';import {test} from 'node:test';
import {currentAutonomousWeatherTraceV1} from './ManagerAutonomousWeatherReferenceV1.tsx';
const now=Date.parse('2026-12-27T00:00:00Z'),scope={field_id:'field-a',season_id:'season-a',program_fact_id:'plan-a'};
const t={...scope,source:'OPEN_METEO_FORECAST_GRID',semantics:'MODEL_GRID_ESTIMATES_NOT_FIELD_OBSERVATIONS',boundary_version:'1',boundary_sha256:'a'.repeat(64),result_sha256:'b'.repeat(64),source_selection_sha256:'c'.repeat(64),retrieved_at:'2026-12-26T23:50:00Z',from_utc:'2026-12-26T23:00:00Z',until_utc:'2026-12-28T00:00:00Z',source_valid_until:'2026-12-27T00:30:00Z',season_overlap:'OVERLAP',action_authority:false};
const x={state:'WAIT',freshness:'LAST_RECORDED',checked_at_ms:now-1000,next_check_at_ms:now+1000,test_only:true,physical_execution:false,action_authority:false,environment_reference:{status:'RETAINED_WEATHER_REFERENCE',trace:t,action_authority:false}};
test('current grid model for exact same field/season/plan only',()=>{
 assert.equal(currentAutonomousWeatherTraceV1(x,scope,now),t);
 for(const changed of [{field_id:'other'},{season_id:'other'},{program_fact_id:'other'},{semantics:'FIELD_MEASUREMENT'},{action_authority:true},{source_valid_until:'2026-12-26T01:00:00Z'},{season_overlap:'OUTSIDE'}])assert.equal(currentAutonomousWeatherTraceV1({...x,environment_reference:{...x.environment_reference,trace:{...t,...changed}}},scope,now),null);
});
test('stopped, stale, unavailable and expired check do not display formerly retained reference',()=>{
 for(const changed of [{state:'STOPPED'},{freshness:'CHECK_OVERDUE'},{next_check_at_ms:now-10000},{environment_reference:{status:'WEATHER_REFERENCE_UNAVAILABLE',trace:null,action_authority:false}}])assert.equal(currentAutonomousWeatherTraceV1({...x,...changed},scope,now),null);
});

test('continuous non-executing reference can display a current grid during a read-only candidate review only',()=>{
 for(const state of ['REVIEW_REQUIRED','AWAITING_AUTHORIZATION']){
  assert.equal(currentAutonomousWeatherTraceV1({...x,state},scope,now),null);
  assert.equal(currentAutonomousWeatherTraceV1({...x,state},scope,now,true),t);
  assert.equal(currentAutonomousWeatherTraceV1({...x,state,action_authority:true},scope,now,true),null);
 }
 assert.equal(currentAutonomousWeatherTraceV1({...x,state:'STOPPED'},scope,now,true),null);
});
