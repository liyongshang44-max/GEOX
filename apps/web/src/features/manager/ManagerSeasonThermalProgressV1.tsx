import * as React from 'react';

export type ManagerSeasonThermalContextV1 = {
  status:'NOT_EVALUATED'|'THERMAL_REFERENCE_ONLY';reason_code:string;
  bounds:{lower_gdu:number;upper_gdu:number;expected_day_count:number;missing_or_invalid_day_count:number;absent_date_count:number;planting_uncertain_day_count:number;complete_day_count:number}|null;
  stage:{candidate_biological_stages:readonly string[];resolved_biological_stage:string|null}|null;
  as_of_local_date?:string;local_time_zone?:string;display_valid_until?:string;
  sowing?:{earliest_date:string;latest_date:string};
  sowing_semantics?:'RETAINED_ACTUAL_SOWING_FACT'|'MANAGER_REPORTED_SOWING_ONLY';
};
const range=(d:{earliest_date:string;latest_date:string})=>d.earliest_date+(d.earliest_date===d.latest_date?'':' 至 '+d.latest_date);
const stageLabels:Record<string,string>={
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
    {bounds?<><p>玉米积温参考：{bounds.lower_gdu.toFixed(1)}{bounds.lower_gdu===bounds.upper_gdu?'':'–'+bounds.upper_gdu.toFixed(1)} GDU（°F·日，Base 50）</p>
      <p>截至当地日期 {context?.as_of_local_date}（{context?.local_time_zone}），共 {bounds.expected_day_count} 天；{bounds.missing_or_invalid_day_count} 天缺测/无效，其中 {bounds.absent_date_count} 天整行缺失，播种日期或当天时间不确定 {bounds.planting_uncertain_day_count} 天。</p>
      <p>{stage?.candidate_biological_stages.length?'有限适用阶段模型参考：'+stage.candidate_biological_stages.map(s=>stageLabels[s]??'阶段未核对').join(' / ')+'。不是田间实测阶段。':'科学阶段：未评价。尚无完整温度覆盖或适用品种阶段依据。'}</p></>:
      <p>科学阶段：未评价。{context?.display_valid_until&&!active?'已有资料显示授权已到期，需重新读取。':reason==='THERMAL_METHOD_NOT_SUPPORTED_FOR_CROP'?'尚无该作物经核准的积温阶段方法。':reason==='ACTUAL_SOWING_DATE_UNKNOWN'?'需要核对实际播种日，尚不能计算本季积温。':reason==='ACTUAL_SOWING_SOURCE_CONFLICT'?'留存实际播种记录与经理声明存在差异，需核对。':'适用的本田历史日温及品种阶段依据尚未建立。'}不以经理声明、未来预报或附近气象站记录冒充实测阶段。</p>}
  </section>;
}
