import * as React from 'react';

export type ManagerSeasonThermalContextV1 = {
  status:'NOT_EVALUATED'|'THERMAL_REFERENCE_ONLY';reason_code:string;
  method_display?:{id:string;label:string;unit:string};
  bounds:{lower_gdu:number;upper_gdu:number;expected_day_count:number;missing_or_invalid_day_count:number;absent_date_count:number;planting_uncertain_day_count:number;complete_day_count:number}|null;
  stage:{candidate_biological_stages:readonly string[];resolved_biological_stage:string|null}|null;
  stage_authority?:{epistemic_class:'THERMAL_MODEL_DERIVED';resolved_biological_stage:string|null;determinism_hash:string;valid_until:string;observed_biological_stage_claimed:false;scope:{zone_id:string}}|null;
  stage_region_id?:string|null;
  as_of_local_date?:string;local_time_zone?:string;display_valid_until?:string;
  sowing?:{earliest_date:string;latest_date:string};
  sowing_semantics?:'RETAINED_ACTUAL_SOWING_FACT'|'MANAGER_REPORTED_SOWING_ONLY';
};
const range=(d:{earliest_date:string;latest_date:string})=>d.earliest_date+(d.earliest_date===d.latest_date?'':' 至 '+d.latest_date);
export const stageLabels:Record<string,string>={
  PRE_R5_MODEL_ESTIMATE:'R5 前（模型参考）',
  R5_DENT_OR_LATER_PRE_R6_MODEL_ESTIMATE:'R5 凹粒期至 R6 前（模型参考）',
  R6_OR_LATER_MODEL_ESTIMATE:'R6 或之后（模型参考）',
};
export function ManagerSeasonThermalProgressV1({declared,context}:{declared?:{earliest_date:string;latest_date:string};context?:ManagerSeasonThermalContextV1}){
  const [now,setNow]=React.useState(()=>Date.now());
  React.useEffect(()=>{
    setNow(Date.now());
    const expiry=Date.parse(context?.display_valid_until??'');
    if(!Number.isFinite(expiry)||expiry<=Date.now())return;
    const timer=window.setTimeout(()=>setNow(Date.now()),Math.min(expiry-Date.now()+1,2147483647));
    return ()=>window.clearTimeout(timer);
  },[context?.display_valid_until]);
  const validUntil=Date.parse(context?.display_valid_until??'');
  const active=context&&Number.isFinite(validUntil)&&validUntil>Math.max(now,Date.now());
  const bounds=active&&context?.status==='THERMAL_REFERENCE_ONLY'?context.bounds:null;
  const stage=active&&bounds?context?.stage:null;
  const reason=context?.reason_code;
  return <section aria-label="本季积温与生育进度">
    <strong>本季积温与生育进度</strong>
    {declared?<p>经理声明的实际播种日：{range(declared)}（未作独立科学确认）</p>:<p>经理未声明实际播种日；不会将作物季开始日期当作播种日。</p>}
    {active&&context?.sowing_semantics==='RETAINED_ACTUAL_SOWING_FACT'&&context.sowing&&<p>已核留存播种记录：{range(context.sowing)}</p>}
    {bounds?<><p>{context?.method_display?.label??"积温参考"}：{bounds.lower_gdu.toFixed(1)}{bounds.lower_gdu===bounds.upper_gdu?'':'–'+bounds.upper_gdu.toFixed(1)} {context?.method_display?.unit??"（单位待核对）"}</p>
      <p>截至当地日期 {context?.as_of_local_date}（{context?.local_time_zone}），共 {bounds.expected_day_count} 天；{bounds.missing_or_invalid_day_count} 天缺测/无效，其中 {bounds.absent_date_count} 天整行缺失，播种日期或当天时间不确定 {bounds.planting_uncertain_day_count} 天。</p>
      {active&&context?.stage_authority?.epistemic_class==='THERMAL_MODEL_DERIVED'&&context.stage_authority.resolved_biological_stage&&<p>已核适用的阶段模型结果（仅供本计划复查）：{stageLabels[context.stage_authority.resolved_biological_stage]??'阶段未核对'}。分区 {context.stage_authority.scope.zone_id}（适用区域 {context.stage_region_id??'未核对'}），不代表全田实测或作业授权。</p>}
      <p>{stage?.candidate_biological_stages.length?'有限适用阶段模型参考：'+stage.candidate_biological_stages.map(s=>stageLabels[s]??'阶段未核对').join(' / ')+'。不是田间实测阶段。':'科学阶段：未评价。尚无完整温度覆盖或适用品种阶段依据。'}</p></>:
      <p>科学阶段：未评价。{context?.display_valid_until&&!active?'已有资料显示授权已到期，需重新读取。':reason==='CROP_THERMAL_METHOD_CHANGED_REVIEW_REQUIRED'?'现行积温方法与原计划版本不同，请更新原计划依据后再评价。':reason==='THERMAL_METHOD_NOT_SUPPORTED_FOR_CROP'?'尚无该作物经核准的积温阶段方法。':reason==='ACTUAL_SOWING_DATE_UNKNOWN'?'需要核对实际播种日，尚不能计算本季积温。':reason==='ACTUAL_SOWING_SOURCE_CONFLICT'?'留存实际播种记录与经理声明存在差异，需核对。':'适用的本田历史日温及品种阶段依据尚未建立。'}不以经理声明、未来预报或附近气象站记录冒充实测阶段。</p>}
  </section>;
}


// Reuses actual existing FOP current-plan candidates and work IDs. This
// never supplies a dose, timing, operational approval, or inferred Kc.
export type ManagerFopStageReviewV1={
  status:'STAGE_NOT_QUALIFIED'|'REVIEW_QUALIFIED_STAGE_CONTEXT';program_fact_id:string;basis_fact_id:string|null;
  stage_authority:{hash:string;stage:string;system:string;zone_id:string;region_id:string;model_derived:true;valid_until:string}|null;
  candidates:{candidate_id:string;kind:string}[];work:{work_fact_id:string;kind:string}[];
  test_only:true;production_eligible:false;action_authority:false;
};
export function ManagerFopStageReviewV1({review,plan,basis,kindLabels}:{review?:ManagerFopStageReviewV1;plan:string;basis:string|null;kindLabels:Record<string,string>}){
 const [now,setNow]=React.useState(()=>Date.now());
 React.useEffect(()=>{
  setNow(Date.now());const expiry=Date.parse(review?.stage_authority?.valid_until??'');
  if(!Number.isFinite(expiry)||expiry<=Date.now())return;
  const timer=window.setTimeout(()=>setNow(Date.now()),Math.min(expiry-Date.now()+1,2147483647));return()=>window.clearTimeout(timer);
 },[review?.stage_authority?.valid_until]);
 const r=review?.program_fact_id===plan&&review.basis_fact_id===basis&&review.test_only===true&&review.production_eligible===false&&review.action_authority===false&&
   review.status==='REVIEW_QUALIFIED_STAGE_CONTEXT'&&review.stage_authority?.model_derived===true&&!!review.stage_authority.zone_id&&!!review.stage_authority.region_id&&
   Date.parse(review.stage_authority.valid_until)>Math.max(now,Date.now())?review:null;
 if(!r||!r.stage_authority)return <section aria-label="生育阶段关联复查"><h4>生育阶段关联复查</h4><p>当前尚无获准且明确的适用阶段结果，不据积温或日期生成生产措施。</p></section>;
 return <section aria-label="生育阶段关联复查"><h4>生育阶段关联复查</h4>
  <p>已核适用阶段：{stageLabels[r.stage_authority.stage]??'阶段待核对'}。分区 {r.stage_authority.zone_id}（适用区域 {r.stage_authority.region_id}），不代表全田实测或全田适用性。请结合下方原科学候选及已保存施肥、灌溉工作复查适用性。</p>
  {r.candidates.length>0?<p>涉及现有候选：{r.candidates.map(x=>kindLabels[x.kind]??x.kind).join('、')}。</p>:<p>暂无现有适用科学候选，仍待原科学评价。</p>}
  {r.work.length>0&&<p>涉及现有工作：{r.work.map(x=>kindLabels[x.kind]??x.kind).join('、')}。</p>}
  <p>不自动变更计划、剂量、作业窗口或水分需求；经理核对后仍使用原工作修订与确认机制。</p>
 </section>;
}


// Explicit manager declaration only. The original plan revision is retained;
// clicking save is not approval of agronomic evidence or execution.
export function ManagerSowingCorrectionV1({declared,disabled,save}:{declared?:{earliest_date:string;latest_date:string};disabled:boolean;save:(value:{earliest_date:string;latest_date:string}|null,reason:string)=>void}){
 const [editing,setEditing]=React.useState(false);
 const [start,setStart]=React.useState(declared?.earliest_date??'');
 const [end,setEnd]=React.useState(declared&&declared.latest_date!==declared.earliest_date?declared.latest_date:'');
 const [reason,setReason]=React.useState('');
 if(!editing)return <button type="button" className="customerButton" disabled={disabled} onClick={()=>setEditing(true)}>补充或纠正实际播种日</button>;
 const valid=!!reason.trim()&&(!start?!end:(!end||start<=end));
 return <section aria-label="实际播种日期纠错">
 <label>实际播种日（留空撤回声明）<input type="date" aria-label="补正实际播种日" disabled={disabled} value={start} onChange={e=>{setStart(e.target.value);if(!e.target.value)setEnd('');}}/></label>
 <label>最晚日期（范围选填）<input type="date" aria-label="补正最晚播种日" disabled={disabled||!start} value={end} onChange={e=>setEnd(e.target.value)}/></label>
 <label>更正理由<textarea aria-label="播种日期更正理由" disabled={disabled} value={reason} maxLength={1000} onChange={e=>setReason(e.target.value)}/></label>
 <p>保存同一计划的新版本，并重新读取积温和生产阶段；旧计划和历史科学依据保留。经理声明不是独立科学事实。</p>
 <button type="button" className="customerButton" disabled={disabled||!valid} onClick={()=>save(start?{earliest_date:start,latest_date:end||start}:null,reason.trim())}>保存播种日并重新评价</button>
 <button type="button" className="customerButton" disabled={disabled} onClick={()=>setEditing(false)}>取消</button>
 </section>;
}
