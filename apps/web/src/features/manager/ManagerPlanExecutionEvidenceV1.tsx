import React from "react";
import {managerApi,type ManagerTransport} from "../../api/managerWorkspaceV1";

type NativeEvidence={program_binding?:{program_id:string;season_id:string};plan_ref:string;plan_fact_ref:string;task_ref:string|null;
 receipt_ref:string|null;as_executed_ref:string|null;acceptance_ref:string|null;acceptance_verdict:string;
 execution_state:"UNKNOWN"|"RECEIPT_RECORDED";action_authority:false};
type NativeRead={execution_evidence?:"NOT_ESTABLISHED"|"RECORDED";execution_details?:{valid_until:string;records:NativeEvidence[];more:boolean}};
const validRef=(s:unknown)=>typeof s==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(s);
const verdict:Record<string,string>={PASS:"通过",FAIL:"未通过",PARTIAL:"部分通过",NEEDS_REVIEW:"待复核",INSUFFICIENT_EVIDENCE:"依据不足",UNKNOWN:"未知"};

export function selectManagerPlanExecutionEvidenceV1(details:NativeRead["execution_details"],program:string,season:string,now=Date.now()){
 if(!details||!Number.isFinite(Date.parse(details.valid_until))||Date.parse(details.valid_until)<=now||
    !Array.isArray(details.records)||details.records.length>10)return [];
 return details.records.filter(r=>r?.action_authority===false&&r.program_binding?.program_id===program&&r.program_binding?.season_id===season&&
  validRef(r.plan_ref)&&validRef(r.plan_fact_ref)&&[r.task_ref,r.receipt_ref,r.as_executed_ref,r.acceptance_ref].every(s=>s===null||validRef(s))&&
  (r.receipt_ref===null?r.execution_state==="UNKNOWN":r.execution_state==="RECEIPT_RECORDED"));
}

export default function ManagerPlanExecutionEvidenceV1({field,program,season,transport}:{
 field:string;program:string;season:string;transport:ManagerTransport;
}){
 const api=React.useMemo(()=>managerApi(transport),[transport]);
 const [details,setDetails]=React.useState<NativeRead["execution_details"]>();
 React.useEffect(()=>{
  let active=true,pending=false,expiry:number|undefined;
  setDetails(undefined);
  const read=async()=>{
   if(!active||pending||document.visibilityState==="hidden")return;
   pending=true;
   try{
    const x=await api.recordedContext(field) as NativeRead&{action_authority:false;field_id:string};
    if(!active)return;
    window.clearTimeout(expiry);
    const d=x.action_authority===false&&x.field_id===field&&x.execution_evidence==="RECORDED"?x.execution_details:undefined;
    if(!d||!selectManagerPlanExecutionEvidenceV1(d,program,season).length){setDetails(undefined);return;}
    setDetails(d);expiry=window.setTimeout(()=>{if(active)setDetails(undefined);},Math.max(0,Date.parse(d.valid_until)-Date.now()));
   }catch{if(active)setDetails(undefined);}finally{pending=false;}
  };
  const poll=window.setInterval(()=>void read(),5000);
  const visibility=()=>{if(document.visibilityState==="visible")void read();};
  document.addEventListener("visibilitychange",visibility);void read();
  return()=>{active=false;window.clearInterval(poll);window.clearTimeout(expiry);document.removeEventListener("visibilitychange",visibility);};
 },[api,field,program,season]);
 const records=selectManagerPlanExecutionEvidenceV1(details,program,season);
 return <section aria-label="原计划作业证据核对">
  <p>这里只回读同田、同季、同一生产计划的授权作业证据。经理声明与设备或服务回执分开；未见回执不等于未作业。</p>
  {records.length===0?<p>待核：暂没有可核实的原计划作业回执。</p>:<p>已核对 {records.length} 项原计划关联作业，其中 {records.filter(r=>r.execution_state==="RECEIPT_RECORDED").length} 项已有回执，{records.filter(r=>r.execution_state==="UNKNOWN").length} 项待核对。</p>}{records.map((r,i)=><details key={r.plan_ref}>
   <summary>作业 {i+1} · {r.execution_state==="RECEIPT_RECORDED"?"已记录回执":"待核（尚无回执）"}{r.acceptance_ref?" · 验收："+(verdict[r.acceptance_verdict]??"未知"):""}</summary>
   <p>原作业编号：{r.plan_ref} · 原作业计划事实：{r.plan_fact_ref} · 任务：{r.task_ref??"待核"}</p>
   <p>回执：{r.receipt_ref??"未取得"} · 记录：{r.as_executed_ref??"未取得"} · 验收：{r.acceptance_ref??"未取得"}</p>
   <p>回执不是对田间实际效果的确认，不触发任何设备动作。</p>
  </details>)}
  {records.length>0&&details?.more&&<p>仅展示已核对的部分作业，不代表本计划全部作业。</p>}
 </section>;
}
