import React from 'react';
import {managerApi,ManagerApiError,type ManagerTransport,type ManagerDeviceConnectionsV1,type ManagerDeviceConnectionReceiptV1,type FieldResources} from '../../api/managerWorkspaceV1';
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const label=(x:unknown,max=128):x is string=>typeof x==='string'&&x.trim().length>0&&x.length<=max;

// Display only already-authorized, adapted candidates. Connection availability
// is a separate scoped server decision, not implied by READ_FIELD_RESOURCES.
export function checkedDeviceConnectionsV1(x:ManagerDeviceConnectionsV1,field:string):ManagerDeviceConnectionsV1|null{
 if(!x||x.ok!==true||x.field_id!==field||x.test_only!==true||x.production_eligible!==false||x.action_authority!==false||!Array.isArray(x.devices)||x.devices.length>32||new Set(x.devices.map(d=>d?.device_id)).size!==x.devices.length)return null;
 if(x.devices.some(d=>!d||!id(d.device_id)||!label(d.display_name,256)||!id(d.template_code)||d.source_lane!=='SIMULATED_DEV_ONLY'||!['AVAILABLE_TO_CONNECT','CONNECTED'].includes(d.status)||!Array.isArray(d.metrics)||!d.metrics.length||d.metrics.length>64||new Set(d.metrics.map(m=>m?.metric)).size!==d.metrics.length||d.metrics.some(m=>!m||!id(m.metric)||!label(m.label,80)||!label(m.unit,32)||!['weather','soil','water','other'].includes(m.group))))return null;
 if(x.devices.some(d=>!Array.isArray(d.observations)||d.observations.length>64||d.status!=='CONNECTED'&&d.observations.length>0||d.observations.some(o=>!o||!id(o.metric)||!Number.isFinite(o.value)||typeof o.observed_at!=='string'||!Number.isFinite(Date.parse(o.observed_at))||Date.parse(o.observed_at)>Date.now()||!d.metrics.some(m=>m.metric===o.metric&&m.label===o.label&&m.unit===o.unit))))return null;
 return x;
}

export function checkedDeviceConnectionReceiptV1(x:ManagerDeviceConnectionReceiptV1,field:string,device:string):boolean{
 return !!x&&x.ok===true&&x.field_id===field&&x.device_id===device&&x.status==='CONNECTED'&&x.test_only===true&&x.production_eligible===false&&x.action_authority===false;
}

export function confirmedDeviceBindingV1(directory:ManagerDeviceConnectionsV1,resources:FieldResources,field:string,device:string):boolean{
 if(!checkedDeviceConnectionsV1(directory,field)||!directory.devices.some(d=>d.device_id===device&&d.status==='CONNECTED')||!resources||resources.field_id!==field||resources.action_authority!==false||!Array.isArray(resources.devices))return false;
 const matches=resources.devices.filter(d=>d?.device_id===device);
 return matches.length===1&&matches[0].source==='CURRENT_DEVICE_BINDING_PROJECTION'&&Number.isSafeInteger(matches[0].bound_ts_ms)&&matches[0].bound_ts_ms>0&&matches[0].availability===null&&matches[0].installation===null;
}

export default function ManagerDeviceConnectionV1({field,transport,onConnected,refreshVersion}:{field:string;transport:ManagerTransport;onConnected:()=>void;refreshVersion:number}){
 const storageKey='geox-device-connection-unconfirmed:'+field;
 const stored=()=>{try{const x=sessionStorage.getItem(storageKey);return id(x)?x:'';}catch{return '';}};
 const [directory,setDirectory]=React.useState<ManagerDeviceConnectionsV1|null>(null),[status,setStatus]=React.useState('正在核对获准连接的设备'),[selected,setSelected]=React.useState('');
 const [pending,setPending]=React.useState(stored),[notice,setNotice]=React.useState(''),[busy,setBusy]=React.useState(false);
 const pendingRef=React.useRef(pending),scope=React.useRef(0),sequence=React.useRef(0),writing=React.useRef(false),readRef=React.useRef<()=>void>(()=>{});
 const mark=(v:string)=>{pendingRef.current=v;setPending(v);try{v?sessionStorage.setItem(storageKey,v):sessionStorage.removeItem(storageKey);}catch{/* no automatic replay */}};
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
    setDirectory(x);const available=x.devices.filter(d=>d.status==='AVAILABLE_TO_CONNECT');
    setSelected(old=>available.some(d=>d.device_id===old)?old:available.length===1?available[0].device_id:'');
    setStatus(available.length?'选择已获准且已适配的设备，确认一次即可连接。':x.devices.some(d=>d.status==='CONNECTED')?'已读取当前关联设备；无需重复连接。':'没有获准连接的设备；无设备仍可继续基础管理。');
    const device=pendingRef.current;
    if(device&&x.devices.some(d=>d.device_id===device&&d.status==='CONNECTED')){
     const resources=await managerApi(transport).resources(field);
     if(current()&&pendingRef.current===device&&confirmedDeviceBindingV1(x,resources,field,device)){
      mark('');setNotice('已确认连接到本田，系统正在重新读取设备能力和观测。');onConnected();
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

 const choice=directory?.devices.find(d=>d.device_id===selected&&d.status==='AVAILABLE_TO_CONNECT');
 const connect=async()=>{
  if(!choice||busy||writing.current||pendingRef.current||document.hidden)return;
  const device=choice.device_id,g=scope.current;writing.current=true;++sequence.current;setBusy(true);setNotice('正在确认连接');mark(device);setDirectory(null);
  try{
   const receipt=await managerApi(transport).connectDevice(field,device);
   if(scope.current!==g)return;
   setNotice(checkedDeviceConnectionReceiptV1(receipt,field,device)?'连接已提交，正在核对同田设备绑定。':'连接回执范围不符，正在自动核对；请勿重复提交。');
  }catch(e){
   if(scope.current!==g)return;
   if(e instanceof ManagerApiError&&[400,403,404,409].includes(e.status)&&!e.unknownWrite){mark('');setNotice('连接未获确认，权限或设备状态可能变化；系统将重新核对。');}
   else setNotice('连接结果暂未确认，正在自动核对；请勿重复提交。');
  }finally{if(scope.current===g){writing.current=false;setBusy(false);readRef.current();}}
 };
 const available=directory?.devices.filter(d=>d.status==='AVAILABLE_TO_CONNECT')??[];
 return <section aria-label="已获准设备连接" className="r2WorkSummary"><h4>连接设备</h4>
  <p role="status">{status}</p>
  {pending&&<p role="status">连接结果尚在核对，不要重复提交；可先继续基础管理。<button type="button" className="customerButton" disabled={busy} onClick={()=>readRef.current()}>重新核对连接</button></p>}
  {notice&&<p role="status">{notice}</p>}
  {directory&&<>{available.length>0&&<><p>仅限隔离模拟设备，只确认本田关联，不控制设备，不依赖人工填写通信或科学参数。</p><label>可连接设备<select aria-label="可连接设备" value={selected} disabled={busy||!!pending} onChange={e=>setSelected(e.target.value)}><option value="">选择已获准设备</option>{available.map(d=><option key={d.device_id} value={d.device_id}>{d.display_name}</option>)}</select></label>
   {choice&&<div><p>系统已识别能力：{choice.metrics.map(m=>m.label+'（'+m.unit+'）').join('、')}。</p><button type="button" className="customerButton gxPrimaryAction" disabled={busy||!!pending} onClick={()=>void connect()}>确认连接到本田</button></div>}</>}
   {directory.devices.filter(d=>d.status==='CONNECTED').map(d=><div key={d.device_id}><p><strong>{d.display_name}</strong>：{d.device_id===pending?'关联待独立核对':'已关联本田（隔离模拟）'}。</p>{d.device_id!==pending&&<><p>已识别能力：{d.metrics.map(m=>m.label+'（'+m.unit+'）').join('、')}。</p>{d.observations.length?<section aria-label="已连接的模拟观测">{d.observations.map(o=><p key={o.metric+':'+o.observed_at}>{o.label}：{o.value} {o.unit} · {new Date(o.observed_at).toLocaleString('zh-CN')} · 模拟观测</p>)}</section>:<p>尚未取得符合条件的当前设备观测。</p>}<p>模拟观测不代表真实现场实测、设备在线或实际可用量；原计划仅使用符合条件的资料。</p></>}</div>)}</>}
 </section>;
}
