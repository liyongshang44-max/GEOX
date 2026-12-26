import React from 'react';
import {createRoot} from 'react-dom/client';
import ManagerWorkspaceV1 from './ManagerWorkspaceV1';
import ManagerDecisionWorkbenchV1,{MANAGER_LAST_FIELD_KEY_V1} from './ManagerDecisionWorkbenchV1';
import CustomerAdrSourcesPanelV1 from './CustomerAdrSourcesPanelV1';
import '../../styles.css';
type Session={authenticated:boolean;csrf?:string;expiresAt?:string};
// Explicit local-manager test composition only. Native read API owns all values.
function NativeIrrigationOutcomePanel(){
 const [cases,setCases]=React.useState<{id:string;title:string}[]>([]),[selected,setSelected]=React.useState(''),[result,setResult]=React.useState<any>(null),[error,setError]=React.useState(''),[busy,setBusy]=React.useState(false);
 const root='/api/v1/manager/fields/field_geox_e2e01_001/business-cases';
 async function get(path:string){const r=await fetch(path,{method:'GET',cache:'no-store',credentials:'same-origin'});if(!r.ok)throw Error('读取被拒绝或不可用：'+r.status);return r.json();}
 async function run(fn:()=>Promise<void>){setBusy(true);setResult(null);setError('');try{await fn();}catch(e){setError(String((e as Error).message));}finally{setBusy(false);}}
 const v=result?.projection,sim=v?.execution?.simulation,comparison=v?.controlled_comparison;
 const unknown=(x:unknown)=>x==null?'未知（null）':String(x);
 return <section aria-label="原生灌溉经营结果" style={{margin:16,padding:20,border:'1px solid #c8cdd2',borderRadius:12}}>
  <h2>灌溉经营结果 · TEST_ONLY</h2><p>隔离模拟执行，不代表实际田间灌溉或正式农业验收。</p>
  <button disabled={busy} onClick={()=>void run(async()=>{const rows=await get(root);if(!Array.isArray(rows))throw Error('经营列表不可用');setCases(rows);setSelected(rows[0]?.id??'');})}>读取灌溉经营事件</button>
  <label>经营事件 <select aria-label="原生经营事件" value={selected} disabled={busy} onChange={e=>{setSelected(e.target.value);setResult(null);setError('');}}>{cases.map(c=><option value={c.id} key={c.id}>{c.title} · {c.id}</option>)}</select></label>
  <button disabled={busy||!selected} onClick={()=>void run(async()=>{const out=await get(root+'/'+encodeURIComponent(selected)+'/native-outcome');if(out.evidence_class!=='TEST_ONLY'||out.production!==false||out.physical_execution!==false)throw Error('证据边界不符');setResult(out);})}>读取原生经营结果</button>
  {error&&<p role="alert">{error}</p>}
  {v&&<div data-testid="native-outcome-result"><h3>业务对象与来源</h3><dl>
   <dt>Case</dt><dd>{v.case.id} / V{v.case.version}</dd><dt>关联状态</dt><dd>{v.case_link.status}</dd>
   <dt>Plan</dt><dd data-testid="native-plan">{unknown(v.operation.operation_plan_id)}</dd>
   <dt>Task</dt><dd data-testid="native-task">{unknown(v.operation.task_id)}</dd>
   <dt>Receipt Fact</dt><dd data-testid="native-receipt">{unknown(v.operation.receipt_fact_id)}</dd>
   <dt>AsExecuted Record</dt><dd data-testid="native-as-executed">{unknown(v.operation.as_executed_record_id)}</dd>
   <dt>Acceptance Fact</dt><dd data-testid="native-acceptance">{unknown(v.acceptance.source_fact_id)}</dd>
   <dt>作业验收</dt><dd data-testid="native-verdict">{v.acceptance.verdict}</dd>
   <dt>执行来源</dt><dd>{v.execution.source_lane}</dd>
   <dt>批准深度</dt><dd>{sim?sim.approved_depth_mm+' mm':'未知'}</dd>
   <dt>模拟计算供水量</dt><dd data-testid="native-sim-water">{sim?sim.simulated_calculated_volume_l+' L':'未知'}</dd>
   <dt>实际计量水量</dt><dd data-testid="native-metered">{unknown(sim?.actual_metered_volume_l)}</dd>
   <dt>实际施用量</dt><dd>{unknown(v.execution.actual_applied_amount)}</dd>
   <dt>实际覆盖率</dt><dd>{unknown(v.execution.actual_coverage_percent)}</dd>
   <dt>农业结果</dt><dd data-testid="native-agricultural-outcome">{v.outcome.status}</dd>
   <dt>农业因果效果</dt><dd>{v.outcome.agronomic_causal_effect}</dd>
   <dt>实际成本合计</dt><dd data-testid="native-actual-cost">{unknown(v.cost.total_actual_cost)}</dd>
  </dl><h3>实际成本明细</h3><ul>{v.cost.buckets.map((b:any)=><li key={b.category}>{b.category}：{unknown(b.value)}</li>)}</ul>
  {comparison&&<><h3>受控输入比较与情景估算 · TEST_ONLY</h3><p>不是真实观测或实际农业支出。</p><dl>
   <dt>受控前值 / 后值</dt><dd>{comparison.pre_fraction*100}% / {comparison.post_fraction*100}%</dd>
   <dt>变化</dt><dd data-testid="controlled-delta">{comparison.delta_percentage_points} 个百分点</dd>
   <dt>模拟水费</dt><dd data-testid="controlled-water-cost">{comparison.estimated_water_cost_eur.toFixed(2)} EUR（情景估算）</dd>
   <dt>情景总成本</dt><dd>{unknown(comparison.estimated_total_cost)}</dd>
   <dt>输入来源</dt><dd>{comparison.source_ref}</dd>
  </dl></>}
  </div>}
 </section>;
}
const decisionReturnKey="geox-r2-return-after-login";
const shouldReturnToPlan=()=>{try{return sessionStorage.getItem(decisionReturnKey)==="1";}catch{return false;}};
function LocalManager(){
 const [session,setSession]=React.useState<Session|null>(null),[err,setErr]=React.useState(''),[proof,setProof]=React.useState(''),[expired,setExpired]=React.useState(false);
 const [legacy,setLegacy]=React.useState(false);
 const r2Landing=import.meta.env.VITE_GEOX_R2_DECIDE==='1'&&location.pathname==='/manager';
 const decisionPage=location.pathname==='/manager/decisions'||r2Landing&&!legacy;
 const sessionRef=React.useRef<Session|null>(null);
 const publishSession=(next:Session)=>{sessionRef.current=next;setSession(next);if(!next.authenticated)setLegacy(false);if(next.authenticated&&location.pathname==="/manager/decisions"){try{sessionStorage.removeItem(decisionReturnKey);}catch{/* tab storage unavailable */}}};
 const refresh=React.useCallback(async()=>{try{const r=await fetch('/api/session',{cache:'no-store',credentials:'same-origin'});if(r.status===401){publishSession({authenticated:false});return;}if(!r.ok)throw Error();publishSession(await r.json());}catch{setErr('会话服务不可用');}},[]);
 React.useEffect(()=>{void refresh();},[refresh]);
 // Visible, recently interactive manager tab only. The server may renew a
 // still-active IdP access token, but never replays a business operation.
 // CSRF stays stable on successful renewal, so a draft is not unmounted.
 React.useEffect(()=>{
  if(!decisionPage)return;
  let recent=Date.now(),inFlight=false,alive=true;
  const mark=()=>{if(document.visibilityState==="visible")recent=Date.now();};
  window.addEventListener("pointerdown",mark);window.addEventListener("keydown",mark);
  const timer=window.setInterval(async()=>{
   const before=sessionRef.current;
   const expiry=Date.parse(before?.expiresAt??"");
   if(!alive||inFlight||!before?.authenticated||!Number.isFinite(expiry)||document.visibilityState!=="visible"||Date.now()-recent>180000||expiry-Date.now()>45000||expiry<=Date.now())return;
   inFlight=true;
   try{
    const response=await fetch("/api/session",{cache:"no-store",credentials:"same-origin"});
    if(!alive||sessionRef.current?.csrf!==before.csrf||!sessionRef.current?.authenticated)return;
    if(!response.ok&&response.status!==401)return;
    const next:Session=response.status===401?{authenticated:false}:await response.json();
    if(!alive||sessionRef.current?.csrf!==before.csrf||!sessionRef.current?.authenticated)return;
    if(!next.authenticated){try{sessionStorage.setItem(decisionReturnKey,"1");}catch{}setExpired(true);publishSession({authenticated:false});}
    else if(next.csrf===before.csrf&&Number.isFinite(Date.parse(next.expiresAt??"")))publishSession(next);
   }catch{/* Connectivity failure never retries or submits a business request. */}
   finally{inFlight=false;}
  },10000);
  return()=>{alive=false;window.clearInterval(timer);window.removeEventListener("pointerdown",mark);window.removeEventListener("keydown",mark);};
 },[decisionPage]);

 const transport=React.useCallback((path:string,init:RequestInit)=>{
  const headers=new Headers(init.headers);
  if(init.method!=='GET'){headers.set('x-fdw-csrf',session?.csrf??'');headers.set('idempotency-key',crypto.randomUUID());}
  return fetch(path,{...init,headers,credentials:'same-origin'}).then(r=>{
   if(r.status===401&&path.startsWith('/api/v1/')&&sessionRef.current?.csrf===session?.csrf){if(decisionPage){try{sessionStorage.setItem(decisionReturnKey,'1');}catch{/* tab storage unavailable */}}setExpired(true);publishSession({authenticated:false});}
   return r;
  });
 },[session?.csrf,decisionPage]);
 async function negative(){
  setProof('');
  try{
   const paths=[
    {body:{field_id:'field_e2e01_forbidden',name:'DENY ONLY'},code:'E2E01_CREATE_TARGET_DENIED'},
    {body:{field_id:'field_geox_e2e01_001',tenant_id:'tenant_forbidden',name:'DENY ONLY'},code:'E2E01_CREATE_TARGET_DENIED'}
   ];
   // Both target and caller-supplied scope are denied before native write.
   const out:string[]=[];
   for(const p of paths){const r=await transport('/api/v1/manager/fields',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(p.body)});const x=await r.json();out.push(r.status+':'+String(x.error??'UNEXPECTED'));if(r.status!==403||x.error!==p.code)break;}
   setProof(out.join(' / '));
  }catch{setProof('TRANSPORT_ERROR');}
 }
 async function logout(){try{sessionStorage.removeItem(MANAGER_LAST_FIELD_KEY_V1);}catch{/* preference only */}try{const r=await transport('/auth/logout',{method:'POST'});const x=await r.json();publishSession({authenticated:false});if(r.ok&&typeof x.endSessionUrl==='string'){const u=new URL(x.endSessionUrl);if(u.origin==='https://auth.fdw.localhost:18443')location.assign(u.toString());}}catch{setErr('退出失败');}}
 if(err)return <p>{err}</p>;
 if(!session)return <p>正在读取会话</p>;
 if(!session.authenticated)return <main><h1>GEOX 本地经理验收</h1>{expired&&<p role="alert">登录已失效。请重新登录，系统将读取已保存计划，不会自动再次提交。</p>}<a href="/auth/login">经理登录</a></main>;
 if(location.pathname==='/manager'&&shouldReturnToPlan())return <main style={{padding:24}}><h1>登录已恢复</h1><p>返回生产计划后，系统将核对已保存的计划和本次测试草案，不会自动重复提交。</p><a className="customerButton" href="/manager/decisions">返回生产计划</a> <button onClick={()=>void logout()}>退出登录</button></main>;
 if(decisionPage)return <><header style={{padding:12}}><strong>GEOX 农场经理 · TEST_ONLY</strong> <button onClick={()=>void logout()}>退出登录</button>{r2Landing&&<details><summary>研发验收辅助（非经理常规入口）</summary><button type="button" onClick={()=>setLegacy(true)}>打开旧验收工具</button></details>}</header><CustomerAdrSourcesPanelV1 key={session.csrf??'session'} transport={transport}/><ManagerDecisionWorkbenchV1 sessionKey={session.csrf??'session'} transport={transport}/></>;
 return <><header style={{padding:12}}><strong>GEOX 本地经理验收 · 非生产</strong> {r2Landing&&<button type="button" onClick={()=>setLegacy(false)}>返回农场工作区</button>} <button onClick={()=>void logout()}>退出登录</button><p>{r2Landing?"历史隔离验收工具；实际授权范围由服务端核验。":"唯一授权目标：field_geox_e2e01_001。科学状态 UNKNOWN，直至真实 ADR 回执。"}</p><button onClick={()=>void negative()}>越权目标及租户注入拒绝验证</button><p aria-live="polite">{proof}</p></header><ManagerWorkspaceV1 language="zh" sessionKey={session.csrf??'session'} transport={transport}/>{import.meta.env.VITE_FOP_B5_NATIVE_READ_TEST_ONLY==='1'&&<NativeIrrigationOutcomePanel/>}</>;
}
createRoot(document.getElementById('root')!).render(<LocalManager/>);

