import React from 'react';
type WeatherTrace={
 source:'OPEN_METEO_FORECAST_GRID'|'MET_NORWAY_LOCATION_FORECAST_GRID';semantics:'MODEL_GRID_ESTIMATES_NOT_FIELD_OBSERVATIONS';field_id:string;season_id:string;program_fact_id:string;boundary_version:string;boundary_sha256:string;retrieved_at:string;from_utc:string;until_utc:string;result_sha256:string;source_selection_sha256:string;source_valid_until:string;season_overlap:'OVERLAP';action_authority:false;
};
export type AutonomousWeatherReferenceV1={status:'RETAINED_WEATHER_REFERENCE';trace:WeatherTrace;action_authority:false}|{status:'WEATHER_REFERENCE_UNAVAILABLE';trace:null;action_authority:false};
type WeatherCheckpoint={state:string;freshness:string;checked_at_ms:number;next_check_at_ms:number|null;environment_reference?:AutonomousWeatherReferenceV1;test_only:true;physical_execution:false;action_authority:false};
export function currentAutonomousWeatherTraceV1(x:WeatherCheckpoint|undefined,scope:{field_id:string;season_id:string;program_fact_id:string},now=Date.now(),continuousReference=false):WeatherTrace|null{
 const r=x?.environment_reference,t=r?.trace;
 if(!x||!(x.state==='WAIT'||continuousReference&&['REVIEW_REQUIRED','AWAITING_AUTHORIZATION'].includes(x.state))||x.freshness!=='LAST_RECORDED'||x.test_only!==true||x.physical_execution!==false||x.action_authority!==false||!Number.isSafeInteger(x.checked_at_ms)||x.checked_at_ms<=0||x.checked_at_ms>now||!Number.isSafeInteger(x.next_check_at_ms)||x.next_check_at_ms!<x.checked_at_ms||x.next_check_at_ms!+5000<now||r?.status!=='RETAINED_WEATHER_REFERENCE'||r.action_authority!==false||!t)return null;
 if(t.field_id!==scope.field_id||t.season_id!==scope.season_id||t.program_fact_id!==scope.program_fact_id||!['OPEN_METEO_FORECAST_GRID','MET_NORWAY_LOCATION_FORECAST_GRID'].includes(t.source)||t.semantics!=='MODEL_GRID_ESTIMATES_NOT_FIELD_OBSERVATIONS'||t.action_authority!==false||t.season_overlap!=='OVERLAP'||typeof t.boundary_version!=='string'||!t.boundary_version||![t.boundary_sha256,t.result_sha256,t.source_selection_sha256].every(h=>/^[a-f0-9]{64}$/.test(h))||!Number.isFinite(Date.parse(t.retrieved_at))||Date.parse(t.retrieved_at)>now||!(Date.parse(t.from_utc)<Date.parse(t.until_utc))||Date.parse(t.until_utc)<=now||!(Date.parse(t.source_valid_until)>now))return null;
 return t;
}
export default function ManagerAutonomousWeatherReferenceV1({checkpoint,scope,trialState,continuousReference=false}:{checkpoint:WeatherCheckpoint|undefined;scope:{field_id:string;season_id:string;program_fact_id:string};trialState:string;continuousReference?:boolean}){
 const trace=trialState==='RUNNING'?currentAutonomousWeatherTraceV1(checkpoint,scope,Date.now(),continuousReference):null;
 return <section aria-label="公共天气参考状态" className="gxTrialEnvironment"><h4>公共天气参考</h4>
 <p>仅使用当前授权下与本田本季匹配的网格模型参考，不是田间实测或科学作业资格。</p>
 {trace?<><p><strong>已取得当前公共天气参考</strong> · {trace.source==='OPEN_METEO_FORECAST_GRID'?'Open-Meteo':'MET Norway'}，资料时间 {new Date(trace.retrieved_at).toLocaleString('zh-CN')}。</p><p>模型参考时段 {new Date(trace.from_utc).toLocaleString('zh-CN')} 至 {new Date(trace.until_utc).toLocaleString('zh-CN')}。系统持续自动复查，未授权作业。</p></>:trialState==='RUNNING'?<p role="status">当前公共天气参考不可用或待重新核对，系统自动复查；未授权作业。</p>:trialState==='STOPPED'||trialState==='STOPPING'?<p>公共资料自主复查已停止或正在停止，不显示过时参考。</p>:<p>公共资料尚待系统核对；无需人工填写天气或专家参数。</p>}
 </section>;
}
