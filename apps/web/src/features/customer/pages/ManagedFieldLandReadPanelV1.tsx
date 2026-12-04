import React from "react";
import ManagedFieldBasemapV1 from "./ManagedFieldBasemapV1";
import {managerApi,parsePolygon,type Boundary,type SoilDoc,type PublicSoilMap} from "../../../api/managerWorkspaceV1";
import type {ManagerObserveField,ManagerObserveTransport} from "../../../api/observationHistoryContract";
import {ProductSectionCard} from "../../../design-system/product";
import {useLocale} from "../../../lib/locale";

type Read<T>={status:"loading"|"unavailable"}|{status:"ready";value:T};
const ts=(value:number|null)=>value===null||!validTs(value)?"—":new Date(value).toISOString();
const validTs=(v:unknown)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const validText=(v:unknown)=>typeof v==="string"&&v.length>0;
const validDoc=(d:SoilDoc)=>!!d&&validText(d.document_id)&&Number.isSafeInteger(d.revision)&&d.revision>=1&&validText(d.original_name)&&validText(d.source_label)&&/^[a-f0-9]{64}$/.test(d.original_sha256)&&/^[a-f0-9]{64}$/.test(d.candidate_sha256)&&typeof d.latest_revision==="boolean"&&typeof d.current_context_eligible==="boolean"&&["HISTORICAL","BOUNDARY_CHANGED_REVIEW_REQUIRED","MANAGER_CONFIRMED_ASSERTION","PENDING_CONFIRMATION"].includes(d.status)&&Array.isArray(d.candidates)&&d.candidates.length<=100&&d.candidates.every(p=>p&&validText(p.sample_id)&&validText(p.sampled_on)&&Number.isFinite(p.depth_top_cm)&&Number.isFinite(p.depth_bottom_cm)&&p.depth_top_cm>=0&&p.depth_bottom_cm>p.depth_top_cm&&Number.isFinite(p.value)&&validText(p.analyte)&&validText(p.unit)&&validText(p.method));

function BoundaryOutline({boundary}:{boundary:Boundary}){
 const {text:t}=useLocale();
 if(!boundary.geometry)return <p>{t("尚无已保存的空间边界。","No recorded spatial boundary.")}</p>;
 const ring=boundary.geometry.coordinates[0],xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
 const lonScale=Math.cos((minY+maxY)*Math.PI/360),dx=(maxX-minX)*lonScale,dy=maxY-minY,scale=220/Math.max(dx,dy);
 if(!Number.isFinite(scale)||dx<=0||dy<=0)return <p>{t("边界无法绘制。","Boundary cannot be rendered.")}</p>;
 const points=ring.map(([x,y])=>[150+(x-(minX+maxX)/2)*lonScale*scale,130+((minY+maxY)/2-y)*scale].join(",")).join(" ");
 return <><svg viewBox="0 0 300 260" role="img" aria-label={t("实际 WGS84 田块边界示意","Recorded WGS84 field boundary outline")} style={{width:"100%",maxWidth:480,background:"#f5f7f6"}}><polygon points={points} fill="#d7e7d9" stroke="#24644a" strokeWidth="2"/><text x="270" y="20" fontSize="12">N ↑</text></svg><p>{t("原生边界示意（无底图，不用于精确测绘）","Native outline (no basemap; not a survey map)")}</p><p>{t("经度范围","Longitude range")}: {minX} — {maxX}; {t("纬度范围","Latitude range")}: {minY} — {maxY}</p><p>{t("边界更新时间 UTC","Boundary updated UTC")}: {ts(boundary.geometry_updated_ts_ms)}</p></>;
}
export default function ManagedFieldLandReadPanelV1({field,transport}:{field:ManagerObserveField;transport:ManagerObserveTransport}){
 const {text:t}=useLocale(),api=React.useMemo(()=>managerApi(transport),[transport]);
 const [geometry,setGeometry]=React.useState<Read<Boundary>>({status:"loading"}),[soil,setSoil]=React.useState<Read<{documents:SoilDoc[];mapped?:PublicSoilMap|null}>>({status:"loading"}),[rev,setRev]=React.useState(0);
 React.useEffect(()=>{
  let active=true;
  setGeometry({status:"loading"});setSoil({status:"loading"});
  void api.boundary(field.field_id).then(b=>{
   if(!b||b.field_id!==field.field_id||!validTs(b.field_updated_ts_ms)||(b.geometry===null?b.geometry_updated_ts_ms!==null:!validTs(b.geometry_updated_ts_ms)))throw Error("BOUNDARY_INVALID");
   const value={...b,geometry:b.geometry===null?null:parsePolygon(JSON.stringify(b.geometry))};
   if(active)setGeometry({status:"ready",value});
  }).catch(()=>{if(active)setGeometry({status:"unavailable"});});
  void api.documents(field.field_id).then(d=>{
   if(!d||d.field_id!==field.field_id||d.authority_ceiling!=="MANAGER_CONFIRMED_REPORT_ASSERTION_ONLY"||d.scientific_qualification!=="NOT_ESTABLISHED"||!Array.isArray(d.documents)||d.documents.length>1000||!d.documents.every(validDoc))throw Error("SOIL_DOCUMENT_INVALID");
   const mapped=d.public_soil_map;
   if(mapped && (mapped.kind!=="BRO_CENTROID_MAP_UNIT" || !validText(mapped.code) || !validText(mapped.name) || !validText(mapped.unit_id) || !/^[a-f0-9]{64}$/.test(mapped.source_sha256)))throw Error("PUBLIC_SOIL_INVALID");
   if(active)setSoil({status:"ready",value:{documents:d.documents,mapped}});
  }).catch(()=>{if(active)setSoil({status:"unavailable"});});
  return()=>{active=false;};
 },[api,field.field_id,rev]);
 const refresh=()=>{setGeometry({status:"loading"});setSoil({status:"loading"});setRev(v=>v+1);};
 return <>
 <ProductSectionCard title={t("田块空间边界","Field spatial boundary")}>
 <p>{t("登记面积","Registered area")}: {field.area_ha===null?t("未登记","Not recorded"):field.area_ha+" ha"}</p>
 <p>{t("田块记录更新时间 UTC","Field record updated UTC")}: {ts(field.field_updated_ts_ms)}</p>
 <button type="button" className="customerWorkspaceLink" onClick={refresh}>{t("重新读取田块资料","Reload field records")}</button>
 {geometry.status==="ready"?(geometry.value.geometry?<><ManagedFieldBasemapV1 key={field.field_id+":"+geometry.value.geometry_updated_ts_ms} geometry={geometry.value.geometry} fallback={<BoundaryOutline boundary={geometry.value}/>}/><p>{t("边界更新时间 UTC","Boundary updated UTC")}: {ts(geometry.value.geometry_updated_ts_ms)}</p></>:<BoundaryOutline boundary={geometry.value}/>):<p role="status">{geometry.status==="loading"?t("读取边界中","Reading boundary"):t("边界不可用：请核对田块授权、记录及读取权限。","Boundary unavailable: check land grant, records and read access.")}</p>}
 </ProductSectionCard>
 <ProductSectionCard title={t("田块土壤资料","Field soil documents")}>
 <p>{t("已确认的报告记录不等同于科学认证、模型参数或实时传感器观测。","Confirmed report assertions are not scientific qualification, model parameters or live sensor observations.")}</p>
 {soil.status==="ready"&&soil.value.mapped&&<article><h3>{t("边界中心点的土壤图分类","Mapped soil at boundary centroid")}</h3>
 <p>{soil.value.mapped.name} · {soil.value.mapped.code}</p>
 <p>{t("荷兰 BRO 土壤图，比例尺 1:50,000。分类适用于查询点。","Dutch BRO soil map at 1:50,000. The class applies to the query point.")}</p>
 <details><summary>{t("来源记录","Source record")}</summary><p>{soil.value.mapped.unit_id}</p><p style={{overflowWrap:"anywhere"}}>SHA-256 {soil.value.mapped.source_sha256}</p><a href="https://www.pdok.nl/ogc-webservices/-/article/bro-bodemkaart-sgm-" target="_blank" rel="noreferrer">PDOK · BRO Bodemkaart (CC0)</a></details></article>}
 {soil.status==="ready"?soil.value.documents.length===0?<p>{t("当前田块尚无已返回的采样报告。","No soil documents returned for this field.")}</p>:soil.value.documents.map(d=><article key={d.document_id+":"+d.revision} style={{marginBottom:20}}>
 <h3>{d.original_name} · {t("版本","Revision")} {d.revision}</h3><p>{t("来源","Source")}: {d.source_label} · {d.status==="MANAGER_CONFIRMED_ASSERTION"?t("经理已确认报告","Manager-confirmed report"):d.status==="HISTORICAL"?t("历史版本","Historical revision"):d.status==="BOUNDARY_CHANGED_REVIEW_REQUIRED"?t("边界变更，需复核","Boundary changed; review required"):t("待确认","Pending confirmation")}</p>
 <p>{t("当前 Context 可用","Current context eligible")}: {d.current_context_eligible?t("是","Yes"):t("否","No")}</p>
 <div style={{overflowX:"auto"}}><table><thead><tr>{[t("样本","Sample"),t("采样日期","Sample date"),t("深度 cm","Depth cm"),t("测量项目","Analyte"),t("数值","Value"),t("单位","Unit"),t("方法","Method")].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{d.candidates.map((p,i)=><tr key={i}><td>{p.sample_id}</td><td>{p.sampled_on}</td><td>{p.depth_top_cm}–{p.depth_bottom_cm}</td><td>{p.analyte}</td><td>{p.value}</td><td>{p.unit}</td><td>{p.method}</td></tr>)}</tbody></table></div>
 <details><summary>{t("来源哈希","Source hashes")}</summary><p style={{overflowWrap:"anywhere"}}>SHA-256: {d.original_sha256}</p><p style={{overflowWrap:"anywhere"}}>Candidate SHA-256: {d.candidate_sha256}</p></details>
 </article>):<p role="status">{soil.status==="loading"?t("读取土壤资料中","Reading soil documents"):t("土壤资料不可用：需要独立土壤读取授权、已保存边界及资料。","Soil documents unavailable: independent soil read grant, recorded boundary and documents are required.")}</p>}
 </ProductSectionCard>
 </>;
}
