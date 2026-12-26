import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {AdrCurrentScienceReferenceV1} from './ManagerScienceReferenceReadoutV1.tsx';

const summary={effective_n_range_kg_ha:[90,90],phosphorus_potassium:null,irrigation_days:[{day_end:'2026-12-26T00:00:00Z',depletion_mm:12,raw_mm:20,threshold_status:'BELOW_RAW'}]};
const render=(valid,candidateCount,reference=summary)=>renderToStaticMarkup(React.createElement(AdrCurrentScienceReferenceV1,{valid,candidateCount,summary:reference}));
test('reference results remain visible even when no work candidate exists',()=>{
 const html=render(true,0);
 assert.match(html,/已有科学参考结果，但当前未形成可供确认的措施候选/);
 assert.match(html,/剩余有效氮参考：90 kg N\/ha/);
 assert.match(html,/预计根区亏缺 12 mm，参考阈值 20 mm/);
 assert.match(html,/低于阈值/);
 assert.match(html,/不是田间实测、小时级触发时间或灌溉剂量/);
 assert.doesNotMatch(html,/尚无可核对的适用科学措施/);
});
test('unverified scope does not reveal reference values or imply a missing-input judgment',()=>{
 const html=render(false,2);
 assert.match(html,/当前科学评价尚未核对/);
 assert.doesNotMatch(html,/90 kg|12 mm|当前可支持/);
});
test('authorized empty preview is different from reference-only and candidate states',()=>{
 assert.match(render(true,0,null),/当前尚无可核对的适用科学措施/);
 assert.match(render(true,2),/当前可支持 2 项参考措施/);
});
