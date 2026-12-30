import React from 'react';

export type ManagerNextStepInputV1 = {
  boundaryKnown: boolean;
  boundarySaved: boolean;
  hasPlan: boolean;
  trialPresent?: boolean;
  closed: boolean;
  ongoing: boolean;
  basisSaved: boolean;
  pendingFeedback: boolean;
  actionableReport: boolean;
  scienceCandidate: boolean;
  needsReport: boolean;
  hasWork: boolean;
  busy: boolean;
};
export type ManagerNextStepV1 = {
  label: string;
  panel: 'land' | 'plan' | 'planHome' | 'science' | 'work' | 'data' | 'operating';
  description: string;
  dailyWork?: boolean;
};

// Navigation only: no new science, resource availability, or write authority.
// In particular, absent optional documents/inventory never force a new farm
// to collect inputs before establishing its production goal.
export function selectManagerNextStepV1(s: ManagerNextStepInputV1): ManagerNextStepV1 {
  if (s.hasPlan && s.closed) return {label:'查看本季经营与历史',panel:'operating',description:'本季已结束，核对实际投入、产出和经营结果。历史计划仍可查看。'};
  if (s.hasPlan && s.trialPresent) return {label:'查看自主运行状态',panel:'planHome',description:'目标已保存。系统按现有授权核对条件、组织参考工作并等待变化，必要授权与异常以运行状态为准；无需先人工填写科学参数。'};
  if (!s.boundaryKnown) return {label:'核对田块档案',panel:'land',description:s.busy?'正在核对已登记田块。':'暂时无法确认田块资料，可重新读取；不需要重新登记。'};
  if (!s.boundarySaved) return {label:'核对田块边界',panel:'land',description:'先用地点搜索、地图绘制或导入测绘文件确定田块位置与范围。不需要知道坐标。'};
  if (!s.hasPlan) return {label:'制定生产目标',panel:'plan',description:'田块已登记。选择作物和生产季、设定目标；库存、设备或种子标签可以随后补充。'};
  if (s.pendingFeedback) return {label:'确认本次报告后的计划反馈',panel:'work',description:'新资料已有待处理反馈。核对它是否改变当前计划，再选择维持或修订。'};
  if (s.actionableReport) return {label:'关联已确认报告并核对计划',panel:'work',description:'已有可用于本计划的确认报告，检查新增依据可能带来的影响。'};
  // A manager taking over mid-season needs to manage the actual crop today.
  // Missing scientific inputs should be shown in science, not block field logs.
  if (s.ongoing) return {label:'查看在产田间记录',panel:'work',dailyWork:true,description:'本季已登记在产，先记录实际巡田或作业；可随时补充会影响科学评价的真实资料，不必重新安排播种。'};
  if (!s.basisSaved) return {label:'查看科学参考与缺少的资料',panel:'science',description:'已保存作物与目标。核对当前适用的科学参考和真正缺少的事实；资料不足时仍可继续管理。'};
  if (s.scienceCandidate) return {label:'查看科学诊断及补测候选',panel:'science',description:'系统已有科学参考或候选，查看具体建议以及需要补充的事实。'};
  if (s.needsReport) return {label:'补充或确认土检报告',panel:'data',description:'仅为当前已提出的检测需求补充已有报告；报告缺失时保留未评价状态，其他工作仍可记录。'};
  if (s.hasWork) return {label:'查看计划与待处理工作',panel:'work',description:'查看已经保存的工作安排和反馈，需要时核对并修订。只有确实影响实施的资源条件才需要补录。'};
  return {label:'查看科学结果与缺少的资料',panel:'science',description:'已保存目标和依据记录，但不代表所有科学结论都已建立。先查看已有科学参考、缺少的实际资料和原因；没有措施候选也不妨碍查看参考或继续管理。'};
}

export default function ManagerNextStepV1({step,onFollow,disabled=false}:{step:ManagerNextStepV1;onFollow:()=>void;disabled?:boolean}){
  return <div className="gxManagerNextStep"><p>{step.description}</p>
    <button type="button" className="customerButton gxPrimaryAction" onClick={onFollow} disabled={disabled}>{step.label}</button>
  </div>;
}
