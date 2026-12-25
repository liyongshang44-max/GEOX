import React from 'react';
import {managerApi,type ManagerTransport,type FieldResources,type LocalDeviceObservations} from '../../api/managerWorkspaceV1';
const names:Record<string,string>={air_temperature:'气温',air_humidity:'空气湿度',soil_moisture:'土壤体积含水率',soil_temperature:'土温',water_flow_rate:'供水流量'};
export function checkedLocalObservations(x:FieldResources,field:string,now=Date.now()):LocalDeviceObservations|null{
 const p=x.local_observations;
 if(x.field_id!==field||x.action_authority!==false||!p||p.field_id!==field||p.action_authority!==false||p.semantics!=='LOCAL_POINT_OBSERVATION_NOT_FIELD_OR_FORECAST'||!Number.isFinite(Date.parse(p.valid_until))||Date.parse(p.valid_until)<=now||!Array.isArray(p.records)||p.records.length>160||!['AVAILABLE','NO_RECORDS'].includes(p.status)||p.status==='AVAILABLE'!==!!p.records.length)return null;
 if(!Array.isArray(x.devices)||p.records.some(r=>!names[r.metric]||!x.devices.some(d=>d.device_id===r.device_id&&d.bound_ts_ms<=Date.parse(r.observed_at))||r.quality!=='PHYSICAL_QC_PASS'||!Number.isFinite(Date.parse(r.observed_at))||Date.parse(r.observed_at)>now||!Number.isFinite(r.value)||!Number.isFinite(r.confidence)||r.confidence<0||r.confidence>1||typeof r.unit!=='string'||typeof r.fact_id!=='string'))return null;
 return p;
}
export default function ManagerLocalObservationV1({field,transport,filter='all',mode='auto'}:{field:string;transport:ManagerTransport;filter?:'weather'|'soil'|'all';mode?:'auto'|'local'|'public'}){
 const [snapshot,setSnapshot]=React.useState<FieldResources|null>(null),[status,setStatus]=React.useState('正在核对本地设备观测');
 React.useEffect(()=>{
  let alive=true,serial=0,timer:ReturnType<typeof setTimeout>|undefined;
  const clear=()=>{++serial;clearTimeout(timer);setSnapshot(null);};
  const read=async()=>{clear();if(mode==='public'||document.visibilityState==='hidden')return;
    const seq=serial;try{const x=await managerApi(transport).resources(field);if(!alive||seq!==serial)return;
      const p=checkedLocalObservations(x,field);setSnapshot(p?x:null);setStatus(p?'未返回符合条件的当前点位观测':'本地设备来源未授权或暂不可读取');
      timer=setTimeout(()=>void read(),Math.max(1,Math.min(10000,p?Date.parse(p.valid_until)-Date.now():10000)));
    }catch{if(alive&&seq===serial){setStatus('本地观测暂不可读取');timer=setTimeout(()=>void read(),10000);}}
  };
  const visible=()=>{if(document.visibilityState==='hidden')clear();else void read();};
  void read();document.addEventListener('visibilitychange',visible);
  return()=>{alive=false;++serial;clearTimeout(timer);document.removeEventListener('visibilitychange',visible);};
 },[field,transport,mode]);
 if(mode==='public')return null;
 const p=snapshot?checkedLocalObservations(snapshot,field):null;
 const rows=p?.records.filter(r=>filter==='all'||filter==='weather'&&r.metric.startsWith('air_')||filter==='soil'&&r.metric.startsWith('soil_'))??[];
 return <section aria-label="本地设备观测"><h4>本地设备{filter==='weather'?'气象':filter==='soil'?'土壤':''}实测记录</h4>{rows.length?<><p>最近一条合格物理观测/点位。时间与质量已标注；不代表全田、根区平均值或实时在线。不会替换科学预测初态。</p>{rows.map(r=><article key={r.fact_id}><strong>{names[r.metric]}：{r.value} {r.unit}</strong><p>{snapshot?.devices.find(d=>d.device_id===r.device_id)?.display_name||r.device_id} · {new Date(r.observed_at).toLocaleString()} · 物理校验通过</p></article>)}</>:<p role="status">{status}。{mode==='auto'?'可继续使用独立授权的公共参考。':'未用公共参考冒充设备实测。'}</p>}</section>;
}
