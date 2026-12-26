import React from 'react';
import {managerApi,type ManagerTransport,type FieldResources,type LocalDeviceObservations} from '../../api/managerWorkspaceV1';
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
const descriptorValid=(r:LocalDeviceObservations['records'][number])=>{
 const d=r?.descriptor;
 if(!d||!id(r.metric)||d.metric!==r.metric||typeof d.label!=='string'||!d.label.trim()||d.label.length>80||!['weather','soil','water','other'].includes(d.group)||typeof d.unit!=='string'||d.unit!==r.unit||!id(d.version)||!Array.isArray(d.skill_refs)||d.skill_refs.length>16)return false;
 if(d.template_code===null)return d.version==='legacy-display-v1'&&(d.registration_fact_id===null||id(d.registration_fact_id))&&d.skill_refs.length===0;
 return id(d.template_code)&&id(d.registration_fact_id)&&d.skill_refs.length>0&&d.skill_refs.every(s=>id(s.skill_id)&&id(s.version)&&id(s.binding_fact_id));
};
export function checkedLocalObservations(x:FieldResources,field:string,now=Date.now()):LocalDeviceObservations|null{
 const p=x.local_observations;
 if(x.field_id!==field||x.action_authority!==false||!p||p.field_id!==field||p.action_authority!==false||p.semantics!=='LOCAL_POINT_OBSERVATION_NOT_FIELD_OR_FORECAST'||!Number.isFinite(Date.parse(p.valid_until))||Date.parse(p.valid_until)<=now||!Array.isArray(p.records)||p.records.length>512||!['AVAILABLE','NO_RECORDS'].includes(p.status)||p.status==='AVAILABLE'!==!!p.records.length)return null;
 if(!Array.isArray(x.devices)||p.records.some(r=>!descriptorValid(r)||!x.devices.some(d=>d.device_id===r.device_id&&d.bound_ts_ms<=Date.parse(r.observed_at))||r.quality!=='PHYSICAL_QC_PASS'||!Number.isFinite(Date.parse(r.observed_at))||Date.parse(r.observed_at)>now||!Number.isFinite(r.value)||!Number.isFinite(r.confidence)||r.confidence<0||r.confidence>1||typeof r.unit!=='string'||typeof r.fact_id!=='string'))return null;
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
 const rows=p?.records.filter(r=>filter==='all'||filter===r.descriptor.group)??[];
 return <section aria-label="本地设备观测"><h4>本地设备{filter==='weather'?'气象':filter==='soil'?'土壤':''}实测记录</h4>{rows.length?<><p>最近一条合格物理观测/点位。时间与质量已标注；不代表全田、根区平均值或实时在线。不会替换科学预测初态。</p>{rows.map(r=><article key={r.fact_id}><strong>{r.descriptor.label}：{r.value} {r.unit}</strong><p>{snapshot?.devices.find(d=>d.device_id===r.device_id)?.display_name||r.device_id} · {new Date(r.observed_at).toLocaleString()} · 物理校验通过</p>{r.descriptor.template_code&&<small>设备能力版本：{r.descriptor.version}</small>}</article>)}</>:<p role="status">{status}。{mode==='auto'?'可继续使用独立授权的公共参考。':'未用公共参考冒充设备实测。'}</p>}</section>;
}
