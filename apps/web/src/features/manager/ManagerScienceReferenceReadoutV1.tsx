import React from "react";
import type {ProductionReferenceSummary} from "./managerReferenceChangesV1";
const valueText=(v:number|null|undefined,suffix:string)=>v==null?"未知":v.toLocaleString("zh-CN",{maximumFractionDigits:2})+suffix;
export function ProductionReferenceReadout({summary:s}:{summary:ProductionReferenceSummary|null|undefined}){
 if(!s)return null;
 const n=s.effective_n_range_kg_ha,pk=s.phosphorus_potassium;
 const rows=pk?[["剩余行施磷参考",pk.remaining_row_p2o5_kg_ha," kg P₂O₅/ha"],["籽粒收获预计带走的钾",pk.grain_removal_k2o_kg_ha," kg K₂O/ha"],["扣除已记录投入后的籽粒钾平衡缺口",pk.grain_balance_gap_k2o_kg_ha," kg K₂O/ha"],["青贮玉米剩余钾参考",pk.remaining_silage_reference_k2o_kg_ha," kg K₂O/ha"]] as const:[];
 const visible=rows.filter(([,v])=>v!==null);
 return <>{s.sowing&&<section aria-label="播种科学参考"><h4>播种科学参考</h4><p>播种量：{valueText(s.sowing.seed_rate_seeds_per_ha," 粒/ha")}；播深：{valueText(s.sowing.depth_cm," cm")}。</p>{s.sowing.pdf_pages&&<p>原件出处：播种量第 {s.sowing.pdf_pages.density} 页，播深第 {s.sowing.pdf_pages.depth_cm} 页。</p>}<p>参考值不代表当前田间条件已满足，也不会自动执行。</p></section>}{(n||visible.length>0)&&<section aria-label="营养参考与养分平衡"><h4>营养参考与养分平衡</h4>
  {n&&<p>剩余有效氮参考：{n[0]===n[1]?valueText(n[0]," kg N/ha"):valueText(n[0],"")+"–"+valueText(n[1]," kg N/ha")}。</p>}
  {visible.map(([label,value,unit])=><p key={label}>{label}：{valueText(value,unit)}。</p>)}
  <p>行施磷参考不是全季用量；籽粒钾移除和平衡缺口不是施肥剂量。</p>
 </section>}{s.irrigation_days.length>0&&<section aria-label="根区水分日末参考"><h4>根区水分日末参考</h4>
  {s.irrigation_days.map(d=><p key={d.day_end}>{d.day_end}：预计根区亏缺 {valueText(d.depletion_mm," mm")}，参考阈值 {valueText(d.raw_mm," mm")}。{d.threshold_status==="AT_OR_ABOVE_RAW"?"达到或超过阈值，需复核。":"低于阈值。"} </p>)}
  <p>仅为无行动情景的日末参考，不是田间实测、小时级触发时间或灌溉剂量。</p>
 </section>}</>;
}

// Scientific references and executable candidates are different outputs.
// Keep the caller's original exact-scope validation; no new qualification.
export function AdrCurrentScienceReferenceV1({valid,candidateCount,summary}:{valid:boolean;candidateCount:number;summary?:ProductionReferenceSummary|null}){
 if(!valid)return <p>当前科学评价尚未核对；不能据此判断需要补充哪些资料或是否需要作业。</p>;
 return <><p>{candidateCount>0?"当前可支持 "+candidateCount+" 项参考措施。不是整季最优方案或执行授权。":summary?"已有科学参考结果，但当前未形成可供确认的措施候选。":"当前尚无可核对的适用科学措施；不要求经理自行填写推荐密度、剂量或专家模型参数。"}</p>
 <ProductionReferenceReadout summary={summary}/></>;
}
