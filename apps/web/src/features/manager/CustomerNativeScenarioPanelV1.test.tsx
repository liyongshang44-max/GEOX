import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import Panel,{buildScenarioRequest} from './CustomerNativeScenarioPanelV1';
import type {CustomerNativeTwin} from '../../api/managerWorkspaceV1';
const result:CustomerNativeTwin={ok:true,action_authority:false,approval_ref:'test:approval',native:{
 schema_version:'mcft_customer_native_runtime_read_v1',runtime_chain_id:'test:scenario-fixture',test_only:true,formal_eligible:false,production_eligible:false,
 forecast:{issued_at:'2026-11-30T05:00:00.000Z',points:[]},state_record:{object_ref:'s',object_hash:'h',source_fact_ref:'fact_s'},forecast_record:{object_ref:'f',object_hash:'j',source_fact_ref:'fact_f'},
 state:{},selected_evidence_refs:[],parameter_source_resolution:{},customer_native_content_hash:'fixture'
}};
test('exact displayed pair and user-entered effective water only',()=>{
 const req=buildScenarioRequest(result,{hour:'1',mm:'10'},{hour:'24',mm:'20.1'});
 assert.deepEqual(req.exact_pair,{state_record_ref:'s',state_record_hash:'h',forecast_record_ref:'f',forecast_record_hash:'j'});
 assert.equal(req.alternatives[0].events[0].application_time,'2026-11-30T05:00:00.000Z');
 assert.equal(req.alternatives[1].events[0].application_time,'2026-12-01T04:00:00.000Z');
 assert.equal(req.alternatives[1].events[0].effective_irrigation_mm,'20.100000');
 assert.throws(()=>buildScenarioRequest(result,{hour:'73',mm:'1'},{hour:'1',mm:'1'}));
 const html=renderToStaticMarkup(<Panel language="zh" result={result} calculate={async()=>{throw Error('not called')}}/>);
 assert.ok(html.includes('不是灌溉建议'));assert.ok(html.includes('计算情景'));assert.ok(!html.includes('NO_IRRIGATION'));
});
