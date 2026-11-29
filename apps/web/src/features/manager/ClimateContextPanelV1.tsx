import React from 'react';
import type {ClimateContext} from '../../api/managerWorkspaceV1';
export default function ClimateContextPanelV1({language,context}:{language:'zh'|'en';context:ClimateContext}){
 const tr=(zh:string,en:string)=>language==='zh'?zh:en;
 const n=(v:number|null,d=1)=>v===null?tr('无观测','No observation'):v.toFixed(d);
 return <section aria-label={tr('历史农业气候','Historical agricultural climate')}>
 <h3>{tr('历史农业气候','Historical agricultural climate')}</h3>
 <p>{context.field_id} · {context.review_id}</p>
 <p>{tr('站点历史观测，不是田块实测或未来预测；站点向田块转移尚未建立。','Historical station observations, not field measurements or future forecasts; station-to-field transfer not established.')}</p>
 {context.status!=='RECORDED'?<p>{context.status==='NOT_RECORDED'?tr('尚无已记录的气候上下文','No recorded climate context'):tr('原生上下文尚未完整','Native context incomplete')}</p>:context.stations.map(s=><article key={s.station_id}>
 <h4>{s.station_id} · {s.name}</h4><p>{s.longitude}° E, {s.latitude}° N · {s.distance_km===null?tr('历史边界距离不可用','Historical boundary distance unavailable'):n(s.distance_km,2)+' km'} · {s.period.start} – {s.period.end}</p>
 <div style={{overflowX:'auto'}}><table><thead><tr>{[tr('年度','Year'),tr('日均温平均 °C','Mean daily temp °C'),tr('最低 °C','Minimum °C'),tr('最高 °C','Maximum °C'),tr('有效观测降水下限 mm','Observed precipitation lower bound mm'),tr('空气霜冻天数','Observed air frost days'),tr('微量降水天数','Trace precipitation days'),tr('有效天数 TG/TN/TX/RH','Observed days TG/TN/TX/RH'),tr('缺失天数 TG/TN/TX/RH','Missing days TG/TN/TX/RH')].map(k=><th key={k}>{k}</th>)}</tr></thead><tbody>{s.years.map(y=><tr key={y.year}><td>{y.year}</td><td>{n(y.mean_daily_temperature_c)}</td><td>{n(y.minimum_daily_temperature_c)}</td><td>{n(y.maximum_daily_temperature_c)}</td><td>{n(y.observed_precipitation_lower_bound_mm)}</td><td>{n(y.observed_air_frost_days,0)}</td><td>{n(y.trace_precipitation_days,0)}</td><td>{(['TG','TN','TX','RH'] as const).map(k=>y.observed_days[k]+'/'+y.expected_days).join(' · ')}</td><td>{(['TG','TN','TX','RH'] as const).map(k=>y.missing_by_variable[k]).join(' · ')}</td></tr>)}</tbody></table></div>
 <p>{tr('降水为有效记录的下限，微量降水小于0.05 mm，不补齐缺失日期。','Precipitation is a lower bound over observed records; trace is below 0.05 mm; no missing-day imputation.')}</p>
 <details><summary>{tr('原始来源及原生引用','Original source and native references')}</summary><p>{s.source_ref}</p><code>{s.source_sha256}</code><p>{s.datum_ref.logical_id} · {s.datum_ref.semantic_hash}</p><p>{s.resolution_ref.logical_id} · {s.resolution_ref.semantic_hash}</p></details></article>)}
 {context.manifest_ref&&<p>{tr('原生上下文','Native context')}: <code>{context.manifest_ref.semantic_hash}</code></p>}
 </section>;
}
