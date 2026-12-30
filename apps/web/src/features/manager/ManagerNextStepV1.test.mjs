import {test} from 'node:test';
import assert from 'node:assert/strict';
import {selectManagerNextStepV1} from './ManagerNextStepV1.tsx';
const base={boundaryKnown:true,boundarySaved:true,hasPlan:false,closed:false,ongoing:false,basisSaved:false,pendingFeedback:false,actionableReport:false,scienceCandidate:false,needsReport:false,hasWork:false,busy:false};
test('boundary first; an absent source cannot force coordinate or plan reentry',()=>{
 assert.equal(selectManagerNextStepV1({...base,boundaryKnown:false}).panel,'land');
 assert.equal(selectManagerNextStepV1({...base,boundarySaved:false}).label,'核对田块边界');
});
test('new manager sees production goal before reports, seed and resource constraints',()=>{
 const s=selectManagerNextStepV1({...base,needsReport:true});
 assert.equal(s.panel,'plan');assert.equal(s.label,'制定生产目标');
});
test('plan without a basis leads to scientific references not mandatory inventory',()=>{
 const s=selectManagerNextStepV1({...base,hasPlan:true});assert.equal(s.panel,'science');assert.match(s.description,/仍可继续管理/);
});
test('midseason continues work even with absent scientific data',()=>{
 const s=selectManagerNextStepV1({...base,hasPlan:true,ongoing:true});assert.equal(s.dailyWork,true);assert.equal(s.panel,'work');assert.match(s.description,/本季已登记在产.*不必重新安排播种/);
});
test('actionable report/feedback supersede routine work explicitly',()=>{
 assert.equal(selectManagerNextStepV1({...base,hasPlan:true,ongoing:true,actionableReport:true}).label,'关联已确认报告并核对计划');
 assert.equal(selectManagerNextStepV1({...base,hasPlan:true,ongoing:true,pendingFeedback:true}).label,'确认本次报告后的计划反馈');
});
test('saved basis is not science qualification; no optional form is required',()=>{
 const s=selectManagerNextStepV1({...base,hasPlan:true,basisSaved:true});
 assert.equal(s.panel,'science');assert.equal(s.label,'查看科学结果与缺少的资料');assert.match(s.description,/不代表所有科学结论都已建立/);assert.match(s.description,/没有措施候选也不妨碍查看参考/);
 assert.equal(selectManagerNextStepV1({...base,hasPlan:true,basisSaved:true,needsReport:true}).panel,'data');
});
test('closed season retains history despite incomplete live read',()=>{
 assert.equal(selectManagerNextStepV1({...base,hasPlan:true,closed:true,boundaryKnown:false}).panel,'operating');
});

test('admitted autonomous trial leads to its control and exception status, not routine manual inputs',()=>{
 const step=selectManagerNextStepV1({...base,hasPlan:true,trialPresent:true,ongoing:true,scienceCandidate:true,needsReport:true});
 assert.equal(step.panel,'planHome');assert.equal(step.label,'查看自主运行状态');
 assert.match(step.description,/必要授权与异常以运行状态为准/);
 assert.equal(selectManagerNextStepV1({...base,hasPlan:true,trialPresent:false,needsReport:true}).panel,'science');
 assert.equal(selectManagerNextStepV1({...base,hasPlan:true,trialPresent:true,closed:true}).panel,'operating');
});
