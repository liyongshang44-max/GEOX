import React from "react";
import { readObservationHistory } from "../../../api/observationHistory";
import { COOK_OBSERVATION_DEPTHS, type ObservationPage } from "../../../api/observationHistoryContract";
import { ProductEmptyState, ProductErrorState, ProductLoadingState, ProductSectionCard,
  ProductStateBlock, ProductTechnicalDisclosure } from "../../../design-system/product";
import { useLocale } from "../../../lib/locale";

type State = { kind: "loading" } | { kind: "error" } | { kind: "page"; page: ObservationPage };
export default function CustomerObservationHistory({ fieldRef, readPage = readObservationHistory, readLatest }: {
  fieldRef: string;
  readPage?: (fieldRef: string, cursor: string | null) => Promise<ObservationPage>;
  readLatest?: (fieldRef: string) => Promise<ObservationPage>;
}) {
  const { text: t } = useLocale();
  const [request, setRequest] = React.useState<{ cursor: string | null; sequence: number }>({ cursor: null, sequence: 0 });
  const [state, setState] = React.useState<State>({ kind: "loading" });
  const [latest, setLatest] = React.useState<State>({kind:"loading"});
  React.useEffect(() => {
    if(!readLatest)return;
    let active=true;
    setLatest({kind:"loading"});
    void readLatest(fieldRef).then(page=>{if(active)setLatest({kind:"page",page});}).catch(()=>{if(active)setLatest({kind:"error"});});
    return ()=>{active=false;};
  },[fieldRef,request.sequence,readLatest]);
  React.useEffect(() => {
    let active = true;
    void readPage(fieldRef, request.cursor)
      .then(page => { if (active) setState({ kind: "page", page }); })
      .catch(() => { if (active) setState({ kind: "error" }); });
    return () => { active = false; };
  }, [fieldRef, request, readPage]);
  function load(cursor: string | null) {
    // Discard previously displayed measurements before revalidation; no page cache.
    setState({ kind: "loading" });
    setLatest({ kind: "loading" });
    setRequest(r => ({ cursor, sequence: r.sequence + 1 }));
  }
  const start = <button type="button" className="customerWorkspaceLink" onClick={() => load(null)}>{t("重新读取", "Read again")}</button>;
  const page = state.kind === "page" && state.page.fieldRef === fieldRef ? state.page : null;
  return (
    <ProductSectionCard title={t("历史土壤观测", "Historical soil observations")}
      subtitle={t("已授权的历史点位体积含水率。不是当前状态、整块田平均值或根区均值。", "Authorized historical point volumetric water content, not current state, field mean or root-zone mean.")}>
      {readLatest && (latest.kind==="page"&&latest.page.fieldRef===fieldRef&&latest.page.status==="AVAILABLE"&&page?.status==="AVAILABLE" ? <section aria-label={t("五深度最近观测","Latest observations by depth")}>
        <h3>{t("五深度最近已授权观测（站点 TEST_ONLY）","Latest authorized station observations by depth (TEST_ONLY)")}</h3>
        <p>{t("各深度独立时间；并非实时、整田或根区状态。查询截止：","Independent timestamps; not live, field mean or root-zone state. Read cutoff:")} <time>{latest.page.asOf}</time></p>
        <div className="customerWorkspaceList">{COOK_OBSERVATION_DEPTHS.map(depth=>{const row=latest.page.rows.find(r=>r.depthMm===depth);return <article key={depth} className="customerWorkspaceEvidenceItem"><strong>{depth} mm · {row?(row.value*100).toFixed(1)+"%":t("暂无获授权观测","No authorized observation")}</strong>{row&&<p><time dateTime={row.observedAt}>{row.observedAt}</time> · {row.quality==="PASS"?t("来源质量通过","Source quality passed"):t("来源质量受限","Source quality limited")}</p>}</article>;})}</div>
      </section>:latest.kind==="loading"?<ProductLoadingState surface="customer" label={t("读取最近观测","Reading latest observations")} />:<p>{t("最近观测未显示：读取、授权或来源条件未满足。","Latest observations not displayed: read, grant or source requirements are unmet.")}</p>)}
      {state.kind === "loading" ? <ProductLoadingState surface="customer" label={t("读取历史观测", "Reading historical observations")} /> :
       state.kind === "error" || !page ? <ProductErrorState surface="customer"
         title={t("历史观测读取失败", "Observation read failed")}
         message={t("未显示旧观测。请重新读取或核对当前访问权限。", "Previous measurements are not shown. Read again or check your current access.")}
         retry={start} /> :
       page.status === "UNAVAILABLE" ? <>
         <ProductStateBlock surface="customer" kind="unavailable"
           title={t("历史观测不可用", "Observations unavailable")}
           description={page.reasons.includes("OBSERVATION_CUSTOMER_DISPLAY_PERMISSION_NOT_ESTABLISHED")
             ? t("客户展示许可未建立或已失效，不代表不存在观测。", "Customer display permission is absent or expired; this does not mean observations do not exist.")
             : t("当前读取条件尚未满足，不代表不存在观测。", "Read requirements are not met; this does not mean observations do not exist.")} />
         {start}
       </> : <>
         <p>{readLatest?t("最近记录优先 · 本页记录数","Newest first · Records on this page"):t("本页记录数", "Records on this page")}: {page.rows.length} · {t("本次分页截止", "Traversal as-of")}: <time>{page.asOf}</time></p>
         {page.rows.length>0&&<ObservationDepthChart rows={page.rows} />}
         {page.rows.length === 0 ? <ProductEmptyState surface="customer"
           title={t("已授权查询未返回历史观测", "Authorized query returned no historical observations")} /> :
           <details><summary>{t("查看本页原始观测及来源","View raw observations and sources on this page")} ({page.rows.length})</summary><div className="customerWorkspaceList">{page.rows.map(row => <article className="customerWorkspaceEvidenceItem" key={row.factId}>
             <div className="customerWorkspaceFieldCard__top">
               <strong>{row.value} fraction · {row.depthMm} mm</strong>
               <span>{row.quality === "PASS" ? t("来源质量通过", "Source quality passed") : t("来源质量受限", "Source quality limited")}</span>
             </div>
             <p>{t("观测时间（原始时区）", "Observation time (original offset)")}: <time dateTime={row.observedAt}>{row.observedAt}</time></p>
             <p>{t("近站点位测量，不等同于整田或根区状态。", "Near-site point measurement; not equivalent to field or root-zone state.")}</p>
             <ProductTechnicalDisclosure summary={t("来源与限制", "Source and limitations")} items={[
               { label: t("数据集", "Dataset"), value: row.datasetId },
               { label: t("来源标识", "Source ID"), value: row.sourceId ?? t("未提供", "Not provided") },
               { label: t("来源版本", "Source version"), value: row.sourceVersion ?? t("未提供", "Not provided") },
               { label: t("原始记录引用", "Source record reference"), value: row.sourceRecordId, monospace: true },
               { label: t("原始记录哈希", "Source record hash"), value: row.sourceRecordHash, monospace: true },
               { label: t("事实引用", "Fact reference"), value: row.factId, monospace: true },
               { label: t("事实内容哈希", "Fact content hash"), value: row.factHash, monospace: true },
               { label: t("季节 / 分区", "Season / zone"), value: row.seasonId + " / " + row.zoneId },
               { label: t("数据使用政策", "Data use policy"), value: row.usePolicy },
               { label: t("展示许可引用", "Display approval reference"), value: row.approvalRef },
               { label: t("来源限制", "Source limitations"), value: row.limitations.join(" · ") || t("未提供", "Not provided") },
             ]} />
           </article>)}</div></details>}
         <div className="customerWorkspaceFieldCard__top">
           {start}
           {page.nextCursor !== null && <button type="button" className="customerWorkspaceLink"
             onClick={() => load(page.nextCursor)}>{t("下一页", "Next page")}</button>}
         </div>
       </>}
    </ProductSectionCard>
  );
}

function ObservationDepthChart({rows}:{rows:ObservationPage["rows"]}){
 const {text:t}=useLocale();
 const times=rows.map(r=>Date.parse(r.observedAt));const start=Math.min(...times),end=Math.max(...times);
 const depths=[...new Set(rows.map(r=>r.depthMm))].sort((a,b)=>a-b);
 const colors=['#2563eb','#059669','#b45309','#7c3aed','#be123c','#475569'];
 const x=(v:number)=>42+(v-start)/Math.max(end-start,1)*518,y=(v:number)=>174-Math.max(0,Math.min(1,v))*148;
 return <div data-testid="observation-depth-chart" style={{margin:'12px 0'}}>
 <p>{t("本页分深度观测曲线（体积含水率 %）","By-depth observations on this page (VWC %)")}</p>
 <svg role="img" aria-label={t("各测量深度的历史土壤水分","Historical soil moisture by measurement depth")} viewBox="0 0 580 200" width="100%">
 {[0,.25,.5,.75,1].map(v=><g key={v}><line x1={42} x2={560} y1={y(v)} y2={y(v)} stroke="currentColor" opacity=".16"/><text x={5} y={y(v)+4} fontSize={11} fill="currentColor">{v*100}</text></g>)}
 {depths.map((d,i)=>{const points=rows.filter(r=>r.depthMm===d).sort((a,b)=>Date.parse(a.observedAt)-Date.parse(b.observedAt));const color=colors[i%colors.length];return <g key={d}>{points.map((p,j)=><React.Fragment key={p.factId}>{j>0&&Date.parse(p.observedAt)-Date.parse(points[j-1].observedAt)<=3600000&&<line x1={x(Date.parse(points[j-1].observedAt))} y1={y(points[j-1].value)} x2={x(Date.parse(p.observedAt))} y2={y(p.value)} stroke={color} strokeWidth={2}/>}<circle cx={x(Date.parse(p.observedAt))} cy={y(p.value)} r={2.5} fill={color}><title>{p.observedAt+" · "+d+" mm · "+(p.value*100).toFixed(1)+"%"}</title></circle></React.Fragment>)}</g>})}
 <text x={42} y={193} fontSize={10} fill="currentColor">{new Date(start).toISOString().slice(5,16).replace('T',' ')} UTC</text><text x={560} y={193} textAnchor="end" fontSize={10} fill="currentColor">{new Date(end).toISOString().slice(5,16).replace('T',' ')} UTC</text>
 </svg>
 <div style={{display:'flex',flexWrap:'wrap',gap:12}}>{depths.map((d,i)=><span key={d} style={{color:colors[i%colors.length]}}>{d} mm</span>)}</div></div>;
}
