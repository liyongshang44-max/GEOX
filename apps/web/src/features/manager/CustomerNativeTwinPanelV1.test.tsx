import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import CustomerNativeTwinPanelV1 from './CustomerNativeTwinPanelV1';
import type {CustomerNativeTwin} from '../../api/managerWorkspaceV1';
test('renders 72 native values, paired references and uncertainty limitations',()=>{
 const native={schema_version:'mcft_customer_native_runtime_read_v1',runtime_chain_id:'test:display123',test_only:true,formal_eligible:false,production_eligible:false,state_record:{object_ref:'original_state',object_hash:'hash_state',source_fact_ref:'fact_state'},forecast_record:{object_ref:'original_forecast',object_hash:'hash_forecast',source_fact_ref:'fact_forecast'},state:{storage_mm:'84.395126'},selected_evidence_refs:['observation_point_150mm'],parameter_source_resolution:{status:'INCOMPLETE',blockers:['FC_PWP_UNVERIFIED']},customer_native_content_hash:'hash_content',forecast:{points:Array.from({length:72},(_,i)=>({horizon_hour:i+1,target_time:'2026-11-29T00:00:00Z',storage_mean_mm:'81.695126',storage_interval_emitted_lower_mm:'70.123456',storage_interval_emitted_upper_mm:'91.123456',gross_precipitation_assumption_mm:'0.000000',actual_crop_et_mm:'0.037500',drainage_mm:'0.000000'}))}} as CustomerNativeTwin['native'];
 const html=renderToStaticMarkup(<CustomerNativeTwinPanelV1 language="zh" result={{ok:true,action_authority:false,approval_ref:'approval',native}}/>);
 assert.equal((html.match(/<tr>/g)??[]).length,73);
 for(const text of ['81.695126','70.123456','91.123456','0.037500','original_state','original_forecast','observation_point_150mm','FC_PWP_UNVERIFIED','不用于田间操作','区间未经校准'])assert.ok(html.includes(text),text);
});

test('marks an old projected pair as last-issued and stale while preserving model propagation semantics',()=>{
 const timestamp='2026-12-06T05:00:00.000Z';
 const result={ok:true,action_authority:false,approval_ref:'a',native:{
  schema_version:'mcft_customer_native_runtime_read_v1',runtime_chain_id:'test:chain12345',test_only:true,formal_eligible:false,production_eligible:false,
  state:{storage_mm:'84.395126',logical_time:timestamp},state_record:{object_ref:'s',object_hash:'hs',source_fact_ref:'fs'},
  forecast_record:{object_ref:'f',object_hash:'hf',source_fact_ref:'ff'},selected_evidence_refs:[],parameter_source_resolution:{},
  customer_native_content_hash:'hc',forecast:{issued_at:timestamp,points:[]}
 }} as unknown as CustomerNativeTwin;
 const html=renderToStaticMarkup(<CustomerNativeTwinPanelV1 language="zh" result={result} projectedReference />);
 assert.ok(html.includes('最后一次发布的预测 · 已过时'));
 assert.ok(html.includes('2026-12-06T05:00:00.000Z'));
 assert.ok(html.includes('MODEL_PROPAGATED_FROM_PREVIOUS_ISSUED_FORECAST_NOT_OBSERVED'));
 assert.ok(html.includes('非观测同化'));
 assert.ok(html.includes('84.395126 mm'));
});

test('does not mark a future projected pair stale',()=>{
 const timestamp='2099-12-06T05:00:00.000Z';
 const result={ok:true,action_authority:false,approval_ref:'a',native:{
  schema_version:'mcft_customer_native_runtime_read_v1',runtime_chain_id:'test:chain12345',test_only:true,formal_eligible:false,production_eligible:false,
  state:{logical_time:timestamp},state_record:{object_ref:'s',object_hash:'hs',source_fact_ref:'fs'},
  forecast_record:{object_ref:'f',object_hash:'hf',source_fact_ref:'ff'},selected_evidence_refs:[],parameter_source_resolution:{},
  customer_native_content_hash:'hc',forecast:{issued_at:timestamp,points:[]}
 }} as unknown as CustomerNativeTwin;
 const html=renderToStaticMarkup(<CustomerNativeTwinPanelV1 language="zh" result={result} projectedReference />);
 assert.ok(html.includes('最后一次发布的预测'));
 assert.ok(!html.includes('已过时'));
});

test('chart shows native values and publication time, never invents missing current metrics',()=>{
 const result={ok:true,action_authority:false,approval_ref:'a',native:{runtime_chain_id:'test:chain12345',state:{storage_mm:'84.395126',root_zone_vwc_fraction:0.2109,logical_time:'2026-11-29T10:00:00.000Z'},state_record:{object_ref:'s'},forecast_record:{object_ref:'f'},forecast:{issued_at:'2026-11-29T10:00:00.000Z',points:[{horizon_hour:1,target_time:'2026-11-29T11:00:00Z',storage_mean_mm:'84',storage_interval_emitted_lower_mm:'70',storage_interval_emitted_upper_mm:'90'},{horizon_hour:2,storage_mean_mm:null,storage_interval_emitted_lower_mm:null,storage_interval_emitted_upper_mm:null},{horizon_hour:3,storage_mean_mm:'82',storage_interval_emitted_lower_mm:'68',storage_interval_emitted_upper_mm:'88'}]}}} as unknown as CustomerNativeTwin;
 const html=renderToStaticMarkup(<CustomerNativeTwinPanelV1 language="zh" result={result}/>);
 assert.ok(html.includes('<svg'));assert.ok(html.includes('stroke-dasharray'));assert.ok(html.includes('0.2109 m³/m³'));assert.ok(html.includes('84.395126 mm'));assert.ok(html.includes('原生未提供'));assert.ok(!html.includes('NaN'));assert.equal((html.match(/<path/g)??[]).length,3);
 // Missing middle point starts a new SVG segment rather than interpolating.
 assert.ok(/d="M[^\"]* M/.test(html));
});
