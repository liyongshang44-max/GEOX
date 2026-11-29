import React from 'react';
import type {CustomerNativeTwin} from '../../api/managerWorkspaceV1';
export default function CustomerNativeTwinPanelV1({language,result}:{language:'zh'|'en';result:CustomerNativeTwin}){
 const tr=(zh:string,en:string)=>language==='zh'?zh:en;
 const n=result.native;
 return <section aria-label={tr('原生72小时水分预测','Native 72-hour water forecast')}>
  <h3>{tr('原生72小时水分预测','Native 72-hour water forecast')}</h3>
  <p>{tr('隔离测试数据，不用于田间操作。点位观测不等于根区同化状态；参数不确定性尚未传播，区间未经校准。','Isolated test data, not for field operations. Point observations are distinct from root-zone assimilation; parameter uncertainty is not propagated and intervals are uncalibrated.')}</p>
  <p>{tr('状态引用 / 预测引用','State / forecast references')}: <code>{n.state_record.object_ref}</code> / <code>{n.forecast_record.object_ref}</code></p>
  <p>{tr('运行链','Runtime chain')}: <code>{n.runtime_chain_id}</code></p>
  <details><summary>{tr('观测证据与同化状态（原生字段）','Observation evidence and assimilation state (native fields)')}</summary><pre>{JSON.stringify({selected_evidence_refs:n.selected_evidence_refs,state:n.state},null,2)}</pre></details>
  <details open><summary>{tr('科学参数来源及缺口','Scientific parameter sources and gaps')}</summary><pre>{JSON.stringify(n.parameter_source_resolution,null,2)}</pre></details>
  <div style={{overflowX:'auto'}}><table><caption>{tr('逐小时原生值，水量单位毫米；空白表示未提供','Native hourly values in mm; blank means absent')}</caption><thead><tr>{[tr('时间 UTC','Time UTC'),tr('小时','Hour'),tr('储水量','Storage'),tr('缺水量','Depletion'),tr('下界','Lower'),tr('上界','Upper'),tr('降水','Precipitation'),tr('排水','Drainage'),tr('蒸散','ET')].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
  {n.forecast.points.map(p=><tr key={p.horizon_hour}>{['target_time','horizon_hour','storage_mean_mm','depletion_from_field_capacity_mm','storage_interval_emitted_lower_mm','storage_interval_emitted_upper_mm','gross_precipitation_assumption_mm','drainage_mm','actual_crop_et_mm'].map(k=><td key={k}>{p[k]??''}</td>)}</tr>)}
  </tbody></table></div>
  <details><summary>{tr('完整原生预测、驱动及来源引用','Complete native forecast, forcing and provenance')}</summary><pre>{JSON.stringify(n.forecast,null,2)}</pre><pre>{JSON.stringify({state_record:n.state_record,forecast_record:n.forecast_record,content_hash:n.customer_native_content_hash},null,2)}</pre></details>
 </section>;
}
