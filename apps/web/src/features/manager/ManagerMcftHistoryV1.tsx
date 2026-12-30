import React from 'react';
import ManagerLocalObservationV1 from './ManagerLocalObservationV1';
import {managerApi,ManagerApiError,type ManagerTransport,type ObservationPage,type HistoricalForecast,type CustomerNativeTwin} from '../../api/managerWorkspaceV1';
import HistoricalForecastPanelV1 from './HistoricalForecastPanelV1';
import CustomerNativeTwinPanelV1 from './CustomerNativeTwinPanelV1';

type Read<T>={status:'idle'|'loading'|'unavailable'}|{status:'ready';value:T};
const failed=(e:unknown)=>e instanceof ManagerApiError&&[401,403].includes(e.status);
const exactObservationPage=(p:ObservationPage,field:string)=>p.current_condition_effect==='NO_PROMOTION'&&Array.isArray(p.items)&&p.items.every(i=>i.scope.field_id===field&&!!i.scope.season_id&&!!i.scope.zone_id&&i.measurement.direct_field_equivalence===false&&i.measurement.direct_root_zone_equivalence===false);
const exactHistory=(p:HistoricalForecast,field:string)=>p.current_condition_effect==='NO_PROMOTION'&&p.action_authority===false&&Array.isArray(p.runs)&&(p.status==='UNAVAILABLE'&&p.runs.length===0||p.status==='AVAILABLE'&&p.scope?.field_id===field&&!!p.scope.season_id&&!!p.scope.zone_id);
const exactNative=(p:CustomerNativeTwin,field:string)=>p.action_authority===false&&p.native?.test_only===true&&p.native.formal_eligible===false&&p.native.production_eligible===false&&p.native.request_scope?.field_id===field&&!!p.native.request_scope.season_id&&!!p.native.request_scope.zone_id&&Array.isArray(p.native.forecast?.points)&&p.native.forecast.points.length===72&&p.native.forecast.points.every((point,i)=>point.horizon_hour===i+1);
export default function ManagerMcftHistoryV1({field,transport}:{field:string;transport:ManagerTransport}){
 const api=React.useMemo(()=>managerApi(transport),[transport]),serial=React.useRef(0),alive=React.useRef(true),opened=React.useRef(false),inFlight=React.useRef(false),pageCursor=React.useRef<string|undefined>(undefined);
 const [source,setSource]=React.useState<'auto'|'public'|'local'>('auto');
 const [obs,setObs]=React.useState<Read<ObservationPage>>({status:'idle'}),[history,setHistory]=React.useState<Read<HistoricalForecast>>({status:'idle'}),[native,setNative]=React.useState<Read<CustomerNativeTwin>>({status:'idle'}),[runId,setRunId]=React.useState(''),[denied,setDenied]=React.useState(false);
 React.useEffect(()=>{alive.current=true;return()=>{alive.current=false;serial.current++};},[]);
 const refresh=React.useCallback(async(cursor?:string)=>{
  if(inFlight.current||document.visibilityState==='hidden')return;
  opened.current=true;inFlight.current=true;pageCursor.current=cursor;
  const n=++serial.current;setDenied(false);setObs({status:'loading'});setHistory({status:'loading'});setNative({status:'loading'});
  const [o,h,t]=await Promise.allSettled([api.observations(field,cursor),api.historicalForecast(field),api.customerNativeTwin(field)]);
  if(!alive.current||serial.current!==n)return;
  inFlight.current=false;
  // One source may be denied without hiding other independently permitted
  // sources; re-read clears all old data first, and field changes remount.
  if([o,h,t].some(x=>x.status==='rejected'&&x.reason instanceof ManagerApiError&&x.reason.status===401)){
   setDenied(true);setObs({status:'unavailable'});setHistory({status:'unavailable'});setNative({status:'unavailable'});return;
  }
  setDenied([o,h,t].some(x=>x.status==='rejected'&&failed(x.reason)));
  setObs(o.status==='fulfilled'&&exactObservationPage(o.value,field)?{status:'ready',value:o.value}:{status:'unavailable'});
  if(h.status==='fulfilled'&&exactHistory(h.value,field)){setHistory({status:'ready',value:h.value});setRunId(previous=>h.value.runs.some(r=>r.forecast_ref.object_id===previous)?previous:h.value.runs[0]?.forecast_ref.object_id??'');}else setHistory({status:'unavailable'});
  setNative(t.status==='fulfilled'&&exactNative(t.value,field)?{status:'ready',value:t.value}:{status:'unavailable'});
 },[api,field]);
 React.useEffect(()=>{
  // Only after the manager deliberately requests this retained read. No
  // provider refresh, model run or write. Hidden pages hold no loaded data.
  const recheck=()=>{if(opened.current&&document.visibilityState!=='hidden')void refresh(pageCursor.current);};
  const visibility=()=>{
   if(document.visibilityState==='hidden'){
    serial.current++;inFlight.current=false;setObs({status:'idle'});setHistory({status:'idle'});setNative({status:'idle'});setRunId('');
   }else recheck();
  };
  const timer=window.setInterval(recheck,10000);
  window.addEventListener('focus',recheck);document.addEventListener('visibilitychange',visibility);
  return()=>{window.clearInterval(timer);window.removeEventListener('focus',recheck);document.removeEventListener('visibilitychange',visibility);};
 },[refresh]);
 const status=(r:Read<unknown>)=>r.status==='idle'?'尚未读取。':r.status==='loading'?'读取中…':'当前未能读取合法来源或数据；不是零值。';
 return <section aria-label="历史观测与水分预测" data-testid="customer-mcft-history">
 <h3>历史田间观测与水分预测</h3><p>仅读取本田已经留存且独立授权的资料，不触发获取、运行模型、改动计划或科学资格。不同季与分区作为独立记录。</p>
 <button type="button" className="customerButton" disabled={obs.status==='loading'} onClick={()=>void refresh()}>读取或重新核对历史监测与预测</button>
 {denied&&<p>部分读取无当前权限或登录许可；未显示这些资料。</p>}
 <label>土壤观测来源<select aria-label="土壤观测来源" value={source} onChange={e=>setSource(e.target.value as typeof source)}><option value="auto">自动（独立来源并列）</option><option value="public">公共近站资料</option><option value="local">本地传感器</option></select></label><ManagerLocalObservationV1 key={field+":"+source} field={field} transport={transport} mode={source} filter="soil"/>{source!=="local"&&<><h4>历史土壤观测（公共来源）</h4>
 {obs.status!=='ready'?<p>{status(obs)}</p>:obs.value.status==='UNAVAILABLE'?<p>历史观测来源或展示许可未建立。</p>:obs.value.items.length===0?<p>已授权范围暂无观测记录。</p>:<><p>点位观测并非本田根区平均含水量。当前页 {obs.value.items.length} 条。</p><div style={{overflowX:'auto'}}><table><thead><tr><th>生产季</th><th>分区</th><th>时间 UTC</th><th>体积含水率（分数）</th><th>深度 mm</th><th>质量</th><th>来源</th></tr></thead><tbody>{obs.value.items.map(o=><tr key={o.fact_id}><td>{o.scope.season_id}</td><td>{o.scope.zone_id}</td><td>{o.time.observed_at}</td><td>{o.measurement.value}</td><td>{o.measurement.measurement_depth_mm}</td><td>{o.quality.status}</td><td><details><summary>{o.dataset_id}</summary><code>{o.source_record_id} · {o.source_record_hash}</code></details></td></tr>)}</tbody></table></div>{obs.value.next_cursor&&<button type="button" onClick={()=>void refresh(obs.value.next_cursor!)}>下一页观测</button>}</>}</>}
 <h4>已发布72小时水分预测</h4><p>已授权的原模型结果；观测来源选择不改变预测的科学初态或输入。</p>{native.status==='ready'?<><p>生产季/分区：{native.value.native.request_scope?.season_id} / {native.value.native.request_scope?.zone_id}</p><CustomerNativeTwinPanelV1 language="zh" result={native.value} retainedRead/></>:<p>{status(native)}</p>}
 <h4>历史预测及实测误差</h4>{history.status==='ready'?<>{history.value.scope&&<p>生产季/分区：{history.value.scope.season_id} / {history.value.scope.zone_id}</p>}<HistoricalForecastPanelV1 language="zh" forecast={history.value} runId={runId} onRunChange={setRunId}/></>:<p>{status(history)}</p>}
 </section>;
}
