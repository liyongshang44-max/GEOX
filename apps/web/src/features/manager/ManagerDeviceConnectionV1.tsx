import React from 'react';
import {managerApi,ManagerApiError,type ManagerTransport,type ManagerDeviceConnectionsV1,type ManagerDeviceConnectionReceiptV1,type ManagerDeviceConnectionBatchReceiptV1,type ManagerDeviceConnectionProposalV1,type FieldResources} from '../../api/managerWorkspaceV1';
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const label=(x:unknown,max=128):x is string=>typeof x==='string'&&x.trim().length>0&&x.length<=max;
const sha=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const own=(x:unknown,k:string)=>!!x&&Object.prototype.hasOwnProperty.call(x,k);
const sameIds=(a:readonly string[],b:readonly string[])=>a.length===b.length&&a.every((v,i)=>v===b[i]);
const validIds=(x:unknown):x is string[]=>Array.isArray(x)&&x.length>0&&x.length<=32&&x.every(id)&&new Set(x).size===x.length;
const sameMetrics=(a:ManagerDeviceConnectionProposalV1['devices'][number]['metrics'],b:ManagerDeviceConnectionProposalV1['devices'][number]['metrics'])=>Array.isArray(a)&&a.length===b.length&&a.every((m,i)=>m&&m.metric===b[i].metric&&m.label===b[i].label&&m.unit===b[i].unit&&m.group===b[i].group);
export const usesDeviceConnectionProposalV1=(x:ManagerDeviceConnectionsV1)=>own(x,'connection_proposal')&&own(x,'connection_issues');

// Display only already-authorized, adapted candidates. Connection availability
// is a separate scoped server decision, not implied by READ_FIELD_RESOURCES.
// A new proposal is authoritative only when its exact candidate set, role
// mapping and excluded issues match the current native directory.
export function checkedDeviceConnectionsV1(x:ManagerDeviceConnectionsV1,field:string):ManagerDeviceConnectionsV1|null{
 if(!x||x.ok!==true||x.field_id!==field||x.test_only!==true||x.production_eligible!==false||x.action_authority!==false||!Array.isArray(x.devices)||x.devices.length>32||new Set(x.devices.map(d=>d?.device_id)).size!==x.devices.length)return null;
 if(x.devices.some(d=>!d||!id(d.device_id)||!label(d.display_name,256)||!id(d.template_code)||d.source_lane!=='SIMULATED_DEV_ONLY'||!['AVAILABLE_TO_CONNECT','CONNECTED'].includes(d.status)||!Array.isArray(d.metrics)||!d.metrics.length||d.metrics.length>64||new Set(d.metrics.map(m=>m?.metric)).size!==d.metrics.length||d.metrics.some(m=>!m||!id(m.metric)||!label(m.label,80)||!label(m.unit,32)||!['weather','soil','water','other'].includes(m.group))))return null;
 if(x.devices.some(d=>!Array.isArray(d.observations)||d.observations.length>64||d.status!=='CONNECTED'&&d.observations.length>0||d.observations.some(o=>!o||!id(o.metric)||!Number.isFinite(o.value)||typeof o.observed_at!=='string'||!Number.isFinite(Date.parse(o.observed_at))||Date.parse(o.observed_at)>Date.now()||!d.metrics.some(m=>m.metric===o.metric&&m.label===o.label&&m.unit===o.unit))))return null;
 if(own(x,'connection_proposal')!==own(x,'connection_issues'))return null;
 if(!usesDeviceConnectionProposalV1(x))return x; // unchanged older native route
 const issues=x.connection_issues,p=x.connection_proposal;
 if(!Array.isArray(issues)||issues.length>32||new Set(issues.map(i=>i?.device_id)).size!==issues.length||issues.some(i=>!i||!id(i.device_id)||!['IDENTITY_OR_SCOPE_UNRESOLVED','ROLE_UNRESOLVED','ROLE_CONFLICT'].includes(i.reason)))return null;
 const excluded=new Set(issues.map(i=>i.device_id)),expected=x.devices.filter(d=>d.status==='AVAILABLE_TO_CONNECT'&&!excluded.has(d.device_id)).map(d=>d.device_id).sort();
 if(p===null)return expected.length===0?x:null;
 if(!p||p.field_id!==field||p.purpose!=='READ_ONLY_SIMULATED_DEVICE_CONNECTION'||p.test_only!==true||p.production_eligible!==false||p.action_authority!==false||
  !sha(p.proposal_sha256)||!validIds(p.device_ids)||!sameIds(p.device_ids,expected)||!Array.isArray(p.devices)||p.devices.length!==expected.length||
  new Set(p.devices.map(d=>d?.role)).size!==p.devices.length||
  p.devices.some((d,i)=>{const native=x.devices.find(k=>k.device_id===expected[i]);return !d||!native||d.device_id!==expected[i]||d.status!=='AVAILABLE_TO_CONNECT'||!id(d.role)||d.display_name!==native.display_name||d.template_code!==native.template_code||!sameMetrics(d.metrics,native.metrics);}))return null;
 return x;
}

export function checkedDeviceConnectionReceiptV1(x:ManagerDeviceConnectionReceiptV1,field:string,device:string):boolean{
 return !!x&&x.ok===true&&x.field_id===field&&x.device_id===device&&x.status==='CONNECTED'&&x.test_only===true&&x.production_eligible===false&&x.action_authority===false;
}
export function checkedDeviceConnectionBatchReceiptV1(x:ManagerDeviceConnectionBatchReceiptV1,field:string,devices:readonly string[]):boolean{
 return !!x&&x.ok===true&&x.field_id===field&&validIds(x.device_ids)&&sameIds(x.device_ids,devices)&&x.status==='CONNECTED'&&x.test_only===true&&x.production_eligible===false&&x.action_authority===false;
}

export function confirmedDeviceBindingV1(directory:ManagerDeviceConnectionsV1,resources:FieldResources,field:string,device:string):boolean{
 if(!checkedDeviceConnectionsV1(directory,field)||!directory.devices.some(d=>d.device_id===device&&d.status==='CONNECTED')||directory.connection_issues?.some(i=>i.device_id===device)||!resources||resources.field_id!==field||resources.action_authority!==false||!Array.isArray(resources.devices))return false;
 const matches=resources.devices.filter(d=>d?.device_id===device);
 return matches.length===1&&matches[0].source==='CURRENT_DEVICE_BINDING_PROJECTION'&&Number.isSafeInteger(matches[0].bound_ts_ms)&&matches[0].bound_ts_ms>0&&matches[0].availability===null&&matches[0].installation===null;
}
export function confirmedDeviceConnectionSetV1(directory:ManagerDeviceConnectionsV1,resources:FieldResources,field:string,devices:readonly string[]):boolean{
 return validIds(devices)&&devices.every(device=>confirmedDeviceBindingV1(directory,resources,field,device));
}
export type PendingDeviceConnectionV1={kind:'SINGLE'|'BATCH';device_ids:string[];proposal_sha256?:string};
export function parsePendingDeviceConnectionV1(raw:string|null):PendingDeviceConnectionV1|null{
 if(id(raw))return {kind:'SINGLE',device_ids:[raw]}; // recovery of old local pending value
 if(!raw)return null;
 try{const x=JSON.parse(raw);
  if(!x||!validIds(x.device_ids)||!['SINGLE','BATCH'].includes(x.kind))return null;
  if(x.kind==='SINGLE'&&x.device_ids.length===1&&Object.keys(x).length===2)return {kind:'SINGLE',device_ids:x.device_ids};
  if(x.kind==='BATCH'&&sha(x.proposal_sha256)&&Object.keys(x).length===3&&sameIds(x.device_ids,[...x.device_ids].sort()))return {kind:'BATCH',device_ids:x.device_ids,proposal_sha256:x.proposal_sha256};
 }catch{/* unknown storage is never a replay instruction */}
 return null;
}
const roleLabels:Record<string,string>={SEEDBED_PROBE:'播种土温',ROOTZONE_PROBE:'根区水分',SEEDBED_SOIL:'播种土温',ROOT_ZONE_SOIL:'根区水分',AMBIENT_WEATHER:'环境天气',SOIL_SEEDBED:'播种土温',SOIL_ROOTZONE:'根区水分',WEATHER_STATION:'环境天气',SEED_STOCK:'播种资源',N_STOCK:'肥料资源',WATER_RESERVOIR:'供水资源',
 N_TOP_STAGE:'追肥苗情观察',N_TOP_SAMPLE:'追肥土样观察',N_TOP_ACCESS:'追肥田间通行',N_TOP_WEATHER:'追肥环境窗口',HARVEST_KERNEL:'收获前籽粒观察',HARVEST_PHENOLOGY:'收获前成熟观察',HARVEST_ACCESS:'收获前田间通行',HARVEST_WEATHER:'收获前天气窗口',HARVEST_EQUIPMENT:'收获前设备状态'};
const issueText:Record<string,string>={IDENTITY_OR_SCOPE_UNRESOLVED:'设备身份、所属田块或当前连接许可无法核实',ROLE_UNRESOLVED:'设备用途或适配能力无法核实',ROLE_CONFLICT:'设备用途或归属存在冲突'};

export default function ManagerDeviceConnectionV1({field,transport,onConnected,refreshVersion}:{field:string;transport:ManagerTransport;onConnected:()=>void;refreshVersion:number}){
 const storageKey='geox-device-connection-unconfirmed:'+field;
 const stored=()=>{try{return parsePendingDeviceConnectionV1(sessionStorage.getItem(storageKey));}catch{return null;}};
 const [directory,setDirectory]=React.useState<ManagerDeviceConnectionsV1|null>(null),[status,setStatus]=React.useState('正在核对获准连接的设备'),[selected,setSelected]=React.useState('');
 const [pending,setPending]=React.useState<PendingDeviceConnectionV1|null>(stored),[notice,setNotice]=React.useState(''),[busy,setBusy]=React.useState(false);
 const pendingRef=React.useRef(pending),scope=React.useRef(0),sequence=React.useRef(0),writing=React.useRef(false),readRef=React.useRef<()=>void>(()=>{});
 const mark=(v:PendingDeviceConnectionV1|null)=>{pendingRef.current=v;setPending(v);try{v?sessionStorage.setItem(storageKey,JSON.stringify(v)):sessionStorage.removeItem(storageKey);}catch{/* no automatic replay */}};
 React.useEffect(()=>{
  const g=++scope.current;let timer:ReturnType<typeof setTimeout>|undefined,reading=false;
  const alive=()=>scope.current===g;
  const clear=()=>{++sequence.current;clearTimeout(timer);setDirectory(null);};
  const schedule=(ms:number)=>{clearTimeout(timer);if(alive()&&!document.hidden)timer=setTimeout(()=>void read(),ms);};
  const read=async()=>{
   if(!alive()||document.hidden)return;
   if(writing.current||reading){schedule(500);return;}
   reading=true;const r=++sequence.current;clearTimeout(timer);setDirectory(null);
   const current=()=>alive()&&r===sequence.current&&!writing.current&&!document.hidden;
   try{
    const x=checkedDeviceConnectionsV1(await managerApi(transport).deviceConnections(field),field);
    if(!current())return;
    if(!x){if(!pendingRef.current)setNotice('');setStatus('连接资料范围或能力无法核实；不会要求补填设备技术参数。');return;}
    setDirectory(x);const available=x.devices.filter(d=>d.status==='AVAILABLE_TO_CONNECT'),discovery=usesDeviceConnectionProposalV1(x);
    setSelected(old=>!discovery&&(available.some(d=>d.device_id===old)?old:available.length===1?available[0].device_id:'')||'');
    setStatus(discovery?(x.connection_proposal?'系统已识别可安全关联本田的设备；请一次核对并授权集合。':x.connection_issues?.length?'部分设备仍需核实；不自动绑定不明确的设备。':x.devices.some(d=>d.status==='CONNECTED')?'已读取当前关联设备；无需重复连接。':'没有获准连接的设备；无设备仍可继续基础管理。'):(available.length?'选择已获准且已适配的设备，确认一次即可连接。':x.devices.some(d=>d.status==='CONNECTED')?'已读取当前关联设备；无需重复连接。':'没有获准连接的设备；无设备仍可继续基础管理。'));
    const request=pendingRef.current;
    if(request&&request.device_ids.every(device=>x.devices.some(d=>d.device_id===device&&d.status==='CONNECTED'))){
     const resources=await managerApi(transport).resources(field);
     if(current()&&pendingRef.current===request&&confirmedDeviceConnectionSetV1(x,resources,field,request.device_ids)){
      mark(null);setNotice(request.kind==='BATCH'?'已核验 '+request.device_ids.length+' 台设备关联本田，系统正在重新读取设备能力和观测。':'已确认连接到本田，系统正在重新读取设备能力和观测。');onConnected();
     }
    }
    if(current())schedule(pendingRef.current?2000:10000);
   }catch(e){
    if(!current())return;setDirectory(null);
    if(e instanceof ManagerApiError&&[403,404].includes(e.status)){if(!pendingRef.current)setNotice('');setStatus('尚无获准连接入口或当前无连接权限；不影响基础生产管理。');}
    else if(e instanceof ManagerApiError&&e.status===401){if(!pendingRef.current)setNotice('');setStatus('登录已失效，请重新登录。');}
    else{setStatus('连接资料暂不可读取，系统会自动重新核对。');schedule(5000);}
   }finally{reading=false;}
  };
  const visible=()=>{clear();if(!document.hidden)void read();};
  readRef.current=()=>{++sequence.current;clearTimeout(timer);if(!reading)void read();else schedule(500);};
  void read();document.addEventListener('visibilitychange',visible);
  return()=>{++scope.current;clearTimeout(timer);document.removeEventListener('visibilitychange',visible);readRef.current=()=>{};};
 },[field,transport,onConnected]);
 React.useEffect(()=>{if(refreshVersion>1)readRef.current();},[refreshVersion]);

 const discovery=!!directory&&usesDeviceConnectionProposalV1(directory),proposal=discovery?directory?.connection_proposal:null;
 const choice=!discovery?directory?.devices.find(d=>d.device_id===selected&&d.status==='AVAILABLE_TO_CONNECT'):undefined;
 const connect=async(request:PendingDeviceConnectionV1)=>{
  if(busy||writing.current||pendingRef.current||document.hidden||!directory||!checkedDeviceConnectionsV1(directory,field))return;
  const exact=request.kind==='BATCH'?proposal&&request.proposal_sha256===proposal.proposal_sha256&&sameIds(request.device_ids,proposal.device_ids):!discovery&&choice&&sameIds(request.device_ids,[choice.device_id]);
  if(!exact)return;
  const g=scope.current;writing.current=true;++sequence.current;setBusy(true);setNotice('正在确认连接');mark(request);setDirectory(null);
  try{
   const api=managerApi(transport);
   const confirmed=request.kind==='BATCH'?checkedDeviceConnectionBatchReceiptV1(await api.connectDeviceBatch(field,{proposal_sha256:request.proposal_sha256!,device_ids:request.device_ids}),field,request.device_ids):checkedDeviceConnectionReceiptV1(await api.connectDevice(field,request.device_ids[0]),field,request.device_ids[0]);
   if(scope.current!==g)return;
   setNotice(confirmed?'连接已提交，正在核对同田设备绑定。':'连接回执范围不符，正在自动核对；请勿重复提交。');
  }catch(e){
   if(scope.current!==g)return;
   if(e instanceof ManagerApiError&&[400,403,404,409].includes(e.status)&&!e.unknownWrite){mark(null);setNotice('连接未获确认，权限或设备状态可能变化；系统将重新核对。');}
   else setNotice('连接结果暂未确认，正在自动核对；请勿重复提交。');
  }finally{if(scope.current===g){writing.current=false;setBusy(false);readRef.current();}}
 };
 const available=directory?.devices.filter(d=>d.status==='AVAILABLE_TO_CONNECT')??[],issues=directory?.connection_issues??[];
 return <section aria-label="已获准设备连接" className="r2WorkSummary"><h4>连接设备</h4>
  <p role="status">{status}</p>
  {pending&&<p role="status">{pending.kind==='BATCH'?pending.device_ids.length+' 台设备的集合关联结果尚在独立核对，不要重复提交；可先继续基础管理。':'连接结果尚在核对，不要重复提交；可先继续基础管理。'}<button type="button" className="customerButton" disabled={busy} onClick={()=>readRef.current()}>重新核对连接</button></p>}
  {notice&&<p role="status">{notice}</p>}
  {directory&&<>{discovery?<><p>仅核对隔离模拟设备的本田关联与资料读取，不授予设备执行或生产控制权限。候选依据独立连接许可、设备登记及已匹配的能力；不代表真实设备已安装或现场归属已验证。</p>
   {proposal&&<section aria-label="系统自动匹配的设备集合"><h5>已匹配 {proposal.device_ids.length} 台设备</h5><ul>{proposal.devices.map(d=><li key={d.device_id}><strong>{d.display_name}</strong> · {roleLabels[d.role]??'已匹配设备用途'}<br/>系统已识别能力：{d.metrics.map(m=>m.label+'（'+m.unit+'）').join('、')}。</li>)}</ul>
    <p>确认以下一次集合授权，仅将上述已核验设备关联当前田块并读取其资料；不安排作业。</p>
    <button type="button" className="customerButton gxPrimaryAction" disabled={busy||!!pending} onClick={()=>void connect({kind:'BATCH',device_ids:[...proposal.device_ids],proposal_sha256:proposal.proposal_sha256})}>一次确认全部已匹配设备</button>
   </section>}
   {issues.length>0&&<section aria-label="需要核实的设备"><h5>待核实设备（{issues.length} 台，未自动关联）</h5><p role="status">存在身份、归属或用途问题，以下设备不包含在上述集合授权中；请先核实原许可或设备登记，系统不会替您猜测。</p><ul>{issues.map(i=><li key={i.device_id}><strong>{directory.devices.find(d=>d.device_id===i.device_id)?.display_name??i.device_id}</strong>：{issueText[i.reason]}。</li>)}</ul></section>}
  </>:available.length>0&&<><p>仅限隔离模拟设备，只确认本田关联，不控制设备，不依赖人工填写通信或科学参数。</p><label>可连接设备<select aria-label="可连接设备" value={selected} disabled={busy||!!pending} onChange={e=>setSelected(e.target.value)}><option value="">选择已获准设备</option>{available.map(d=><option key={d.device_id} value={d.device_id}>{d.display_name}</option>)}</select></label>
   {choice&&<div><p>系统已识别能力：{choice.metrics.map(m=>m.label+'（'+m.unit+'）').join('、')}。</p><button type="button" className="customerButton gxPrimaryAction" disabled={busy||!!pending} onClick={()=>void connect({kind:'SINGLE',device_ids:[choice.device_id]})}>确认连接到本田</button></div>}</>}
   {directory.devices.filter(d=>d.status==='CONNECTED').map(d=>{const uncertain=pending?.device_ids.includes(d.device_id)||issues.some(i=>i.device_id===d.device_id);return <div key={d.device_id}><p><strong>{d.display_name}</strong>：{uncertain?'关联或能力待独立核对':'已关联本田（隔离模拟）'}。</p>{!uncertain&&<><p>已识别能力：{d.metrics.map(m=>m.label+'（'+m.unit+'）').join('、')}。</p>{d.observations.length?<section aria-label="已连接的模拟观测">{d.observations.map(o=><p key={o.metric+':'+o.observed_at}>{o.label}：{o.value} {o.unit} · {new Date(o.observed_at).toLocaleString('zh-CN')} · 模拟观测</p>)}</section>:<p>尚未取得符合条件的当前设备观测。</p>}<p>模拟观测不代表真实现场实测、设备在线或实际可用量；原计划仅使用符合条件的资料。</p></>}</div>;})}</>}
 </section>;
}
