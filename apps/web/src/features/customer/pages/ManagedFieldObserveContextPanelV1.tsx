import React from 'react';
import type {ManagerObserveTransport} from '../../../api/observationHistoryContract';
import type {ProductFieldCurrentConditionV1} from '../../../api/productProjection';
import {useLocale} from '../../../lib/locale';
import {ProductSectionCard} from '../../../design-system/product';
type Point={time_utc:string;temperature_c:number;precipitation_mm:number;et0_mm:number|null};
type Weather={source:'OPEN_METEO_FORECAST_GRID';semantics:'MODEL_GRID_ESTIMATES_NOT_FIELD_OBSERVATIONS';location:{latitude:number;longitude:number};retrieved_at:string;provider_issue_time:null;past:Point[];future:Point[]};
type Condition={condition:ProductFieldCurrentConditionV1;freshness:'NOT_ESTABLISHED';source:{season_id:string;zone_id:string;object_ref:string;source_fact_ref:string;approval_ref:string;object_hash:string;valid_until:string}};
type Result<T>={status:'loading'}|{status:'unavailable';reason:string}|{status:'ready';data:T};
const finite=(n:unknown)=>typeof n==='number'&&Number.isFinite(n);
const time=(n:unknown)=>typeof n==='string'&&Number.isFinite(Date.parse(n));
const point=(p:Point)=>!!p&&time(p.time_utc)&&finite(p.temperature_c)&&finite(p.precipitation_mm)&&p.precipitation_mm>=0&&(p.et0_mm===null||finite(p.et0_mm)&&p.et0_mm>=0);
const windowValid=(p:Point[])=>Array.isArray(p)&&p.length===24&&p.every((v,i)=>point(v)&&(i===0||Date.parse(v.time_utc)-Date.parse(p[i-1].time_utc)===3600000));
const weatherValid=(w:Weather)=>!!w&&w.source==='OPEN_METEO_FORECAST_GRID'&&w.semantics==='MODEL_GRID_ESTIMATES_NOT_FIELD_OBSERVATIONS'&&w.provider_issue_time===null&&time(w.retrieved_at)&&w.location&&finite(w.location.latitude)&&Math.abs(w.location.latitude)<=90&&finite(w.location.longitude)&&Math.abs(w.location.longitude)<=180&&windowValid(w.past)&&windowValid(w.future)&&Date.parse(w.future[0].time_utc)-Date.parse(w.past[23].time_utc)===7200000;
const conditionValid=(x:Condition)=>{const c=x.condition,w=c?.root_zone_water,s=w?.root_zone_water_storage_mm;return !!(x.freshness==='NOT_ESTABLISHED'&&c?.status==='AVAILABLE'&&c.condition_kind==='ROOT_ZONE_WATER_STATE'&&time(c.effective_at)&&w&&s&&[w.available_water_fraction,w.depletion_from_field_capacity_mm,s.mean,s.stddev,s.interval_low,s.interval_high].every(finite)&&w.confidence?.status==='NOT_ESTABLISHED'&&w.water_stress_state?.status==='NOT_ESTABLISHED'&&x.source&&[x.source.season_id,x.source.zone_id,x.source.object_ref,x.source.source_fact_ref,x.source.approval_ref].every(v=>typeof v==='string'&&v.length>0)&&/^sha256:[a-f0-9]{64}$/.test(x.source.object_hash)&&time(x.source.valid_until)&&Date.parse(x.source.valid_until)>Date.now());};
export default function ManagedFieldObserveContextPanelV1({fieldRef,transport}:{fieldRef:string;transport:ManagerObserveTransport}){
 const {text:t}=useLocale();
 const [weather,setWeather]=React.useState<Result<Weather>>({status:'loading'}),[state,setState]=React.useState<Result<Condition>>({status:'loading'}),[rev,setRev]=React.useState(0);
 React.useEffect(()=>{
  let active=true;setWeather({status:'loading'});setState({status:'loading'});
  const read=async(kind:string)=>{
   const response=await transport('/api/v1/manager/fields/'+encodeURIComponent(fieldRef)+'/'+kind,{method:'GET',cache:'no-store',redirect:'error'});
   if(!response.ok)throw Error('READ_UNAVAILABLE');const v=await response.json();
   if(v?.ok!==true||v.field_id!==fieldRef||v.action_authority!==false||!['AVAILABLE','UNAVAILABLE'].includes(v.status))throw Error('RESPONSE_MISMATCH');return v;
  };
  void read('weather-context').then(v=>{if(!active)return;if(v.status==='UNAVAILABLE'){setWeather({status:'unavailable',reason:String(v.reason_code)});return;}if(!weatherValid(v.weather))throw Error('WEATHER_INVALID');setWeather({status:'ready',data:v.weather});}).catch(()=>{if(active)setWeather({status:'unavailable',reason:'WEATHER_READ_UNAVAILABLE'});});
  void read('current-condition').then(v=>{if(!active)return;if(v.status==='UNAVAILABLE'){setState({status:'unavailable',reason:String(v.reason_code)});return;}if(!conditionValid(v))throw Error('STATE_INVALID');setState({status:'ready',data:v});}).catch(()=>{if(active)setState({status:'unavailable',reason:'MCFT_READ_UNAVAILABLE'});});
  return()=>{active=false;};
 },[fieldRef,transport,rev]);
 React.useEffect(()=>{if(state.status!=='ready')return;const timer=window.setTimeout(()=>setState({status:'unavailable',reason:'MCFT_CURRENT_DISPLAY_EXPIRED'}),Math.max(0,Date.parse(state.data.source.valid_until)-Date.now()));return()=>window.clearTimeout(timer);},[state]);
 const refresh=()=>{setWeather({status:'loading'});setState({status:'loading'});setRev(v=>v+1);};
 const reason=(r:string)=>r==='WEATHER_SOURCE_NOT_BOUND'?t('尚未配置获准的天气数据来源。','No approved weather source configured.'):r==='FIELD_GEOMETRY_REQUIRED'?t('需要有效田块空间边界。','A valid field boundary is required.'):r==='MCFT_CURRENT_DISPLAY_SOURCE_NOT_BOUND'||r==='MCFT_CURRENT_DISPLAY_NOT_ESTABLISHED'?t('当前田块的原生状态来源及独立展示许可尚未绑定。','Native state source and independent display permission are not bound.'):t('来源不可用、数据不完整或权限未确认。','Source unavailable, incomplete data or permission not confirmed.');
 const grid=(points:Point[],label:string)=><section><h3>{label}</h3><p>{points[0].time_utc} — {points[23].time_utc}</p><p>{t('累计降水','Total precipitation')}: {points.reduce((n,p)=>n+p.precipitation_mm,0).toFixed(2)} mm · {t('气温范围','Temperature range')}: {Math.min(...points.map(p=>p.temperature_c))}–{Math.max(...points.map(p=>p.temperature_c))} °C</p><details><summary>{t('逐小时数据','Hourly data')}</summary><div style={{overflowX:'auto'}}><table><thead><tr><th>UTC</th><th>°C</th><th>{t('降水 mm','Rain mm')}</th><th>ET0 mm</th></tr></thead><tbody>{points.map(p=><tr key={p.time_utc}><td>{p.time_utc}</td><td>{p.temperature_c}</td><td>{p.precipitation_mm}</td><td>{p.et0_mm??'—'}</td></tr>)}</tbody></table></div></details></section>;
 const w=state.status==='ready'?state.data.condition.root_zone_water:null;
 return <>
 <ProductSectionCard title={t('当前根区水分状态','Current root-zone water state')}>
 <button type="button" className="customerWorkspaceLink" onClick={refresh}>{t('重新读取状态与气象','Reload state and weather')}</button>
 {state.status==='ready'&&w?<><p>{t('原生状态时间 UTC','Native state time UTC')}: {state.data.condition.effective_at}</p><p>{t('模型储水量','Model water storage')}: {w.root_zone_water_storage_mm.mean} mm · {t('标准差','Std dev')}: {w.root_zone_water_storage_mm.stddev} mm</p><p>{t('区间','Interval')}: {w.root_zone_water_storage_mm.interval_low}–{w.root_zone_water_storage_mm.interval_high} mm · {t('有效水分比例','Available water fraction')}: {w.available_water_fraction}</p><p>{t('时间新鲜度、科学置信度及水分胁迫尚未建立；不是行动建议。','Freshness, scientific confidence and stress are not established; not action advice.')}</p><details><summary>{t('原生来源','Native source')}</summary><p>{state.data.source.season_id} / {state.data.source.zone_id}</p><p>{state.data.source.object_ref} / {state.data.source.source_fact_ref}</p><p>{state.data.source.object_hash}</p><p>{state.data.source.approval_ref}</p></details></>:state.status==='unavailable'?<p>{reason(state.reason)} <code>{state.reason}</code></p>:<p role="status">{t('读取原生状态中','Reading native state')}</p>}
 </ProductSectionCard>
 <ProductSectionCard title={t('田块气象及未来天气','Field weather and forecast')}>
 {weather.status==='ready'?<><p>{t('Open-Meteo 网格模型估计，不是本田块气象站实测；不构成 MCFT 强迫输入。','Open-Meteo grid model estimates, not field-station observations or MCFT forcing.')}</p><p>{t('查询位置','Query location')}: {weather.data.location.latitude}, {weather.data.location.longitude} · {t('读取时间 UTC','Retrieved UTC')}: {weather.data.retrieved_at}</p><p>{t('供应商预报发布时间未提供；本田块实测气象仍未建立。降水（含雪水当量）及 ET0 为时间戳前一小时累计值，气温为瞬时值；略过当前未完成小时。','Provider issue time not supplied; measured field weather is not established. Precipitation (including snow water equivalent) and ET0 sum the preceding hour; temperature is instantaneous. The current incomplete hour is omitted.')} <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></p>{grid(weather.data.past,t('过去24个完整小时（模型估计）','Past 24 complete hours (model estimates)'))}{grid(weather.data.future,t('未来24小时（网格预测）','Next 24 hours (grid forecast)'))}</>:weather.status==='unavailable'?<p>{reason(weather.reason)} <code>{weather.reason}</code></p>:<p role="status">{t('读取气象中','Reading weather')}</p>}
 </ProductSectionCard>
 </>;
}
