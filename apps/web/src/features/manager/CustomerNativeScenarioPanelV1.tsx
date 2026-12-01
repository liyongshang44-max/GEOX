import React from 'react';
import type {CustomerNativeTwin,NativeScenarioRequest,NativeScenarioResult} from '../../api/managerWorkspaceV1';
import {ManagerApiError} from '../../api/managerWorkspaceV1';
type Props={language:'zh'|'en';result:CustomerNativeTwin;calculate:(body:NativeScenarioRequest)=>Promise<NativeScenarioResult>};
export function buildScenarioRequest(result:CustomerNativeTwin,first:{hour:string;mm:string},second:{hour:string;mm:string}):NativeScenarioRequest{
 const n=result.native,issue=n.forecast.issued_at;
 if(typeof issue!=='string'||!Number.isFinite(Date.parse(issue))||new Date(issue).toISOString()!==issue)throw Error('FORECAST_ISSUE_TIME_REQUIRED');
 const alternatives=[first,second].map((v,i)=>{
  if(!/^[1-9][0-9]?$/.test(v.hour)||Number(v.hour)>72||!/^(0|[1-9][0-9]{0,5})(\.\d{1,6})?$/.test(v.mm)||Number(v.mm)<=0)throw Error('SCENARIO_INPUT_INVALID');
  const [whole,fraction='']=v.mm.split('.');
  return {scenario_id:i===0?'A':'B',events:[{application_time:new Date(Date.parse(issue)+(Number(v.hour)-1)*3600000).toISOString(),
    effective_irrigation_mm:whole+'.'+fraction.padEnd(6,'0'),assumption_ref:'test:manager-entered-effective-irrigation-not-execution'}]};
 });
 return {exact_pair:{state_record_ref:n.state_record.object_ref,state_record_hash:n.state_record.object_hash,
 forecast_record_ref:n.forecast_record.object_ref,forecast_record_hash:n.forecast_record.object_hash},alternatives};
}
export default function CustomerNativeScenarioPanelV1({language,result,calculate}:Props){
 const tr=(zh:string,en:string)=>language==='zh'?zh:en;
 const [a,setA]=React.useState({hour:'1',mm:''}),[b,setB]=React.useState({hour:'24',mm:''}),[busy,setBusy]=React.useState(false),[error,setError]=React.useState(''),[output,setOutput]=React.useState<NativeScenarioResult|null>(null);
 const lock=React.useRef(false),alive=React.useRef(true);
 React.useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const submit=async(e:React.FormEvent)=>{e.preventDefault();if(lock.current)return;lock.current=true;setBusy(true);setError('');setOutput(null);
  try{const body=buildScenarioRequest(result,a,b),x=await calculate(body);if(alive.current)setOutput(x);}
  catch(e){if(alive.current)setError(e instanceof ManagerApiError?e.code:e instanceof Error?e.message:'SCENARIO_UNAVAILABLE');}
  finally{lock.current=false;if(alive.current)setBusy(false);}
 };
 return <section aria-label={tr('原生灌溉情景比较','Native irrigation scenario comparison')}>
  <h3>{tr('灌溉情景比较（隔离测试）','Irrigation scenario comparison (isolated test)')}</h3>
  <p>{tr('以当前显示的精确预测为基准，输入假设进入根区的有效水量。第1小时表示预测发布时刻施加。不是灌溉建议，不会下发作业。','Uses the exact displayed forecast. Enter hypothetical effective root-zone water. Hour 1 means application at forecast issue. Not a recommendation or work order.')}</p>
  <form onSubmit={submit}><fieldset disabled={busy}>
   {[{v:a,set:setA,label:'A'},{v:b,set:setB,label:'B'}].map(({v,set,label})=><div key={label}>
    <label>{tr('情景','Scenario')} {label} {tr('施加小时 (1–72)','Application hour (1–72)')} <input required type="number" min="1" max="72" step="1" value={v.hour} onChange={e=>{setOutput(null);set({...v,hour:e.target.value});}}/></label>
    <label>{tr('有效灌溉量 (mm)','Effective irrigation (mm)')} {label} <input required inputMode="decimal" value={v.mm} onChange={e=>{setOutput(null);set({...v,mm:e.target.value});}}/></label>
   </div>)}
   <button type="submit" className="customerButton">{busy?tr('原生计算中','Calculating'):tr('计算情景','Calculate scenarios')}</button>
  </fieldset></form>
  {error&&<p role="alert">{tr('未取得原生情景结果，未产生作业：','No native scenario result; no operation created: ')}{error}</p>}
  {output&&<><p>{tr('原生计算结果，仅供研究比较。','Native research comparison only.')}</p>
   <NativeScenarioCurves language={language} options={output.native.options}/>
   <details><summary>{tr('完整原生逐小时结果及证据引用','Complete native hourly results and evidence references')}</summary><pre>{JSON.stringify(output.native,null,2)}</pre></details>
  </>}
 </section>;
}

// Shared presentation only. Does not convert research objects to persisted forecasts.
export function NativeScenarioCurves({language,options}:{language:'zh'|'en';options:NativeScenarioResult['native']['options']}){
 const tr=(zh:string,en:string)=>language==='zh'?zh:en;
 const vals=options.flatMap(o=>o.points.map(p=>Number(p.storage_mean_mm))),lo=vals.length?Math.min(...vals):0,hi=vals.length?Math.max(...vals):1;
 const x=(h:number)=>55+(h-1)*650/71,y=(v:number)=>235-(v-lo)*185/Math.max(hi-lo,1);
 const colors=['#64748b','#0369a1','#b45309'];
 return <>   <figure><svg viewBox="0 0 750 290" role="img" aria-label={tr('三个原生储水量情景曲线','Three native storage scenario curves')} style={{width:'100%',maxWidth:1000}}>
    <line x1="55" x2="705" y1="235" y2="235" stroke="currentColor"/><line x1="55" x2="55" y1="40" y2="235" stroke="currentColor"/>
    <text x="4" y="35">mm</text><text x="4" y="55">{hi.toFixed(2)}</text><text x="4" y="235">{lo.toFixed(2)}</text>
    {[1,12,24,36,48,60,72].map(h=><text key={h} x={x(h)} y="257" textAnchor="middle">{h}h</text>)}
    {options.map((o,i)=><path key={o.scenario_id} d={o.points.map((p,j)=>(j?'L':'M')+x(p.horizon_hour)+','+y(Number(p.storage_mean_mm))).join(' ')} stroke={colors[i]} strokeWidth="3" strokeDasharray={i===0?'5 4':undefined} fill="none"/>)}
   </svg><figcaption>{options.map((o,i)=><span key={o.scenario_id} style={{color:colors[i],marginRight:16}}>{i===0?tr('无灌溉基准','No irrigation baseline'):o.scenario_id}</span>)}</figcaption></figure>
   <table><caption>{tr('原生第72小时储水量（mm）','Native hour 72 storage (mm)')}</caption><tbody>{options.map(o=><tr key={o.scenario_id}><th>{o.scenario_id}</th><td>{o.points[71].storage_mean_mm}</td></tr>)}</tbody></table>
</>;
}
