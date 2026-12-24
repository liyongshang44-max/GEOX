import React from 'react';
import type {CustomerNativeTwin} from '../../api/managerWorkspaceV1';
// Only rendering conversions. Missing values remain absent; no model or imputation.
const number=(v:unknown):number|null=>((typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&Number.isFinite(Number(v)))?Number(v):null;
export default function CustomerNativeTwinPanelV1({language,result,projectedReference=false,retainedRead=false}:{language:'zh'|'en';result:CustomerNativeTwin;projectedReference?:boolean;retainedRead?:boolean}){
 const tr=(zh:string,en:string)=>language==='zh'?zh:en,n=result.native;
 const state=n.state as {storage_mm?:string;root_zone_vwc_fraction?:number;depletion_from_field_capacity_mm?:string;logical_time?:string;published_state?:{root_zone_storage_mm?:{mean?:string};root_zone_vwc_fraction?:{mean?:string};depletion_from_field_capacity_mm?:string}};
 const storage=state.storage_mm??state.published_state?.root_zone_storage_mm?.mean;
 const vwc=state.root_zone_vwc_fraction??state.published_state?.root_zone_vwc_fraction?.mean;
 const depletion=state.depletion_from_field_capacity_mm??state.published_state?.depletion_from_field_capacity_mm;
 const logicalTimeMs=Date.parse(String(state.logical_time??''));
 const issuedAtMs=Date.parse(String(n.forecast.issued_at??''));
 const referenceOnly=projectedReference||retainedRead;
 const staleReference=referenceOnly&&Number.isFinite(logicalTimeMs)&&Number.isFinite(issuedAtMs)&&logicalTimeMs<Date.now()&&issuedAtMs<Date.now();
 const missing=tr('原生未提供','Not supplied by native source');
 const values=n.forecast.points.flatMap(p=>[p.storage_mean_mm,p.storage_interval_emitted_lower_mm,p.storage_interval_emitted_upper_mm]).map(number).filter((x):x is number=>x!==null);
 const lo=Math.min(...values),hi=Math.max(...values),span=Math.max(hi-lo,1),x=(h:number)=>55+(h-1)*650/71,y=(v:number)=>235-(v-lo)*185/span;
 const line=(key:string)=>{let connected=false;return n.forecast.points.map(p=>{const v=number(p[key]);if(v===null){connected=false;return '';}const d=`${connected?'L':'M'}${x(p.horizon_hour)},${y(v)}`;connected=true;return d;}).join(' ');};
 return <section aria-label={tr('原生72小时水分预测','Native 72-hour water forecast')}>
  <h3>{tr('原生72小时水分预测','Native 72-hour water forecast')}</h3>
  <p>{tr('隔离测试数据，不用于田间操作。点位观测不等于根区同化状态；参数不确定性尚未传播，区间未经校准。','Isolated test data, not for field operations. Point observations are distinct from root-zone assimilation; parameter uncertainty is not propagated and intervals are uncalibrated.')}</p>
  {referenceOnly&&<p role="note"><strong>{tr('最后一次发布的预测'+(staleReference?' · 已过时':''),'Last-issued forecast'+(staleReference?' · stale':''))}</strong> {staleReference?tr('逻辑时刻与发布时间均早于当前时间；这是历史发布记录，不代表当前根区状态，也不表示已吸收较新的观测。','Both the logical time and issued time precede the current time. This is a historical published pair, not current root-zone state and not evidence of newer observation assimilation.'):tr('这是当前读取到的已发布记录，不代表当前实测状态。','This is the published pair returned by this read, not a current measured state.')}</p>}
  {projectedReference&&<p>{tr('模型传播语义：来自上一期已发布预测，非观测同化。','Model propagation: carried from the previous issued forecast, not observation assimilation.')} <code>MODEL_PROPAGATED_FROM_PREVIOUS_ISSUED_FORECAST_NOT_OBSERVED</code></p>}
  <dl style={{display:'flex',gap:24,flexWrap:'wrap'}}>
   <div><dt>{referenceOnly?tr('基准模型根区储水量','Reference modeled root-zone storage'):tr('当前根区储水量','Current root-zone storage')}</dt><dd>{storage===undefined?missing:storage+' mm'}</dd></div>
   <div><dt>{referenceOnly?tr('基准模型根区含水率','Reference modeled root-zone volumetric water content'):tr('当前根区体积含水率','Current root-zone volumetric water content')}</dt><dd>{vwc===undefined?missing:vwc+' m³/m³'}</dd></div>
   <div><dt>{referenceOnly?tr('基准模型水分亏缺','Reference modeled water depletion'):tr('当前水分亏缺','Current water depletion')}</dt><dd>{depletion===undefined?missing:depletion+' mm'}</dd></div>
   <div><dt>{tr('状态时间 UTC','State time UTC')}</dt><dd>{state.logical_time??missing}</dd></div>
   <div><dt>{referenceOnly?tr('预测模型基准 UTC','Forecast model reference UTC'):tr('预测发布时间 UTC','Forecast issued UTC')}</dt><dd>{String(n.forecast.issued_at??missing)}</dd></div>
  </dl>
  {values.length>0?<figure><svg viewBox="0 0 750 290" role="img" aria-label={tr('72小时根区储水量预测及原生上下界，单位毫米','72-hour root-zone storage forecast and native interval, mm')} style={{width:'100%',maxWidth:1000}}>
   <line x1="55" x2="705" y1="235" y2="235" stroke="currentColor"/><line x1="55" x2="55" y1="40" y2="235" stroke="currentColor"/>
   <text x="5" y="35">mm</text><text x="5" y="55">{hi.toFixed(2)}</text><text x="5" y="235">{lo.toFixed(2)}</text>
   {[1,12,24,36,48,60,72].map(h=><text key={h} x={x(h)} y="257" textAnchor="middle">{h}h</text>)}
   <path d={line('storage_interval_emitted_lower_mm')} stroke="#64748b" strokeDasharray="5 4" fill="none"/>
   <path d={line('storage_interval_emitted_upper_mm')} stroke="#64748b" strokeDasharray="5 4" fill="none"/>
   <path d={line('storage_mean_mm')} stroke="#0369a1" strokeWidth="3" fill="none"/>
  </svg><figcaption>{tr('实线：原生储水量；虚线：原生上下界。横轴为预测小时；缺失值不补齐。','Solid: native storage; dashed: native bounds. X-axis: forecast hour; missing values are not filled.')}</figcaption></figure>:<p>{missing}</p>}
  <p>{tr('状态引用 / 预测引用','State / forecast references')}: <code>{n.state_record.object_ref}</code> / <code>{n.forecast_record.object_ref}</code></p>
  <p>{tr('运行链','Runtime chain')}: <code>{n.runtime_chain_id}</code></p>
  <details><summary>{tr('观测证据与同化状态（原生字段）','Observation evidence and assimilation state (native fields)')}</summary><pre>{JSON.stringify({selected_evidence_refs:n.selected_evidence_refs,state:n.state},null,2)}</pre></details>
  <details><summary>{tr('科学参数来源及缺口','Scientific parameter sources and gaps')}</summary><pre>{JSON.stringify(n.parameter_source_resolution,null,2)}</pre></details>
  <details><summary>{tr('逐小时原始数值：降水、灌溉、蒸散及排水','Hourly native values: precipitation, irrigation, ET and drainage')}</summary><div style={{overflowX:'auto'}}><table><caption>{tr('逐小时原生值，水量单位毫米；空白表示未提供','Native hourly values in mm; blank means absent')}</caption><thead><tr>{[tr('时间 UTC','Time UTC'),tr('小时','Hour'),tr('储水量','Storage'),tr('缺水量','Depletion'),tr('下界','Lower'),tr('上界','Upper'),tr('降水','Precipitation'),tr('灌溉','Irrigation'),tr('排水','Drainage'),tr('蒸散','ET')].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
  {n.forecast.points.map(p=><tr key={p.horizon_hour}>{['target_time','horizon_hour','storage_mean_mm','depletion_from_field_capacity_mm','storage_interval_emitted_lower_mm','storage_interval_emitted_upper_mm','gross_precipitation_assumption_mm','assumed_irrigation_mm','drainage_mm','actual_crop_et_mm'].map(k=><td key={k}>{p[k]??''}</td>)}</tr>)}
  </tbody></table></div></details>
  <details><summary>{tr('完整原生预测、驱动及来源引用','Complete native forecast, forcing and provenance')}</summary><pre>{JSON.stringify(n.forecast,null,2)}</pre><pre>{JSON.stringify({state_record:n.state_record,forecast_record:n.forecast_record,content_hash:n.customer_native_content_hash},null,2)}</pre></details>
 </section>;
}
