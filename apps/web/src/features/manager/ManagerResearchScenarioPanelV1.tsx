import React from 'react';
import type {ManagerResearchResult} from '../../api/managerWorkspaceV1';
import {NativeScenarioCurves} from './CustomerNativeScenarioPanelV1';
export default function ManagerResearchScenarioPanelV1({language,result}:{language:'zh'|'en';result:ManagerResearchResult}){
 const tr=(zh:string,en:string)=>language==='zh'?zh:en;
 const [index,setIndex]=React.useState(0),r=result.results[index],n=r.native,a=result.inputs.assumptions;
 return <section aria-label={tr('同田块研究级经营情景','Same-field research scenarios')}>
 <h3>{tr('已计算研究情景（私有研究，非实时预测）','Precomputed private research scenarios, not a live forecast')}</h3>
 <p>{result.field_id} · PDOK {result.history.pdok_id}</p>
 <p>{tr('2025年历史登记：青贮玉米；1992年历史钻孔：','2025 historical crop: silage maize; 1992 historical borehole: ')}{result.history.historical_borehole.join(', ')}</p>
 <ul>{result.history.soil_units.map(u=><li key={u.code}>{u.code} · {(u.field_fraction*100).toFixed(2)}%</li>)}</ul>
 <p>{tr('3021两个剖面是同一分区的备选，不重复累计面积。','The two 3021 profiles are alternatives within one map unit, not additional area.')}</p>
 <p>{tr('实际根区状态未建立；研究初始储水、有效根深、作物阶段和气象均为假设。','Observed root-zone state is unavailable; initial storage, rooting depth, stage and weather are assumptions.')} · {result.observed_state}</p>
 <p>{tr('ADR历史科学评价的校准要求仍有效。C06根区结构、C08阶段水分及S09当地水分适用性：区域水力先验与历史钻孔补充背景，但不代替实测或自动改变原生裁决。','Recorded ADR calibration requirements remain. C06 root structure, C08 stage-specific water, and S09 local water applicability: map priors and historical boreholes add context, not observations or a new native verdict.')}</p>
 <p>{tr('原生计算点','Native calculation points')}: {result.point_count} · {tr('未重新计算','Not recalculated')}</p>
 <label>{tr('研究配置','Research configuration')} <select value={index} onChange={e=>setIndex(Number(e.target.value))}>{result.results.map((v,i)=><option value={i} key={v.native.scenario_set_hash}>{v.summary.profile} · {v.summary.definition}</option>)}</select></label>
 <p>{n.scientific_config.logical_time} – {n.scientific_config.effective_until}</p>
 <p>FC {r.summary.math_config.field_capacity_storage_mm} mm · PWP {r.summary.math_config.wilting_point_storage_mm} mm</p>
 <NativeScenarioCurves language={language} options={n.options}/>
 <table><caption>{tr('第72小时有效水分比例（非灌溉阈值）','Hour 72 available water fraction (not a trigger)')}</caption><tbody>{n.options.map(o=><tr key={o.scenario_id}><th>{o.scenario_id}</th><td>{(Number(o.points[71].available_water_fraction)*100).toFixed(2)}%</td></tr>)}</tbody></table>
 <p>{tr('A/B同时改变水量和时间，不得判断最佳灌溉时机。不同FC定义改变评价基准，不证明作物生理响应。','A/B vary amount and timing together; no timing optimum. FC definitions change the evaluation basis, not proof of physiological response.')}</p>
 <details><summary>{tr('研究假设、来源及限制','Assumptions, sources and limitations')}</summary><pre>{JSON.stringify({assumptions:a,report:result.inputs.report,staringreeks:result.inputs.staringreeks,limitations:n.limitations},null,2)}</pre><p>{n.config_hash}</p><p>{n.scenario_set_hash}</p><p>{result.archive_sha256}</p></details>
 <p>{tr('仅私有研究；不构成种植、灌溉推荐或作业授权。','Private research only; no planting or irrigation recommendation or action authority.')}</p>
 </section>;
}
