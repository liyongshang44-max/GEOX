import React from "react";
import { readObservationHistory } from "../../../api/observationHistory";
import type { ObservationPage } from "../../../api/observationHistoryContract";
import { ProductEmptyState, ProductErrorState, ProductLoadingState, ProductSectionCard,
  ProductStateBlock, ProductTechnicalDisclosure } from "../../../design-system/product";
import { useLocale } from "../../../lib/locale";

type State = { kind: "loading" } | { kind: "error" } | { kind: "page"; page: ObservationPage };
export default function CustomerObservationHistory({ fieldRef, readPage = readObservationHistory }: {
  fieldRef: string;
  readPage?: (fieldRef: string, cursor: string | null) => Promise<ObservationPage>;
}) {
  const { text: t } = useLocale();
  const [request, setRequest] = React.useState<{ cursor: string | null; sequence: number }>({ cursor: null, sequence: 0 });
  const [state, setState] = React.useState<State>({ kind: "loading" });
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
    setRequest(r => ({ cursor, sequence: r.sequence + 1 }));
  }
  const start = <button type="button" className="customerWorkspaceLink" onClick={() => load(null)}>{t("重新读取", "Read again")}</button>;
  const page = state.kind === "page" && state.page.fieldRef === fieldRef ? state.page : null;
  return (
    <ProductSectionCard title={t("历史土壤观测", "Historical soil observations")}
      subtitle={t("已授权的历史点位体积含水率。不是当前状态、整块田平均值或根区均值。", "Authorized historical point volumetric water content, not current state, field mean or root-zone mean.")}>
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
         <p>{t("本页记录数", "Records on this page")}: {page.rows.length} · {t("本次分页截止", "Traversal as-of")}: <time>{page.asOf}</time></p>
         {page.rows.length === 0 ? <ProductEmptyState surface="customer"
           title={t("已授权查询未返回历史观测", "Authorized query returned no historical observations")} /> :
           <div className="customerWorkspaceList">{page.rows.map(row => <article className="customerWorkspaceEvidenceItem" key={row.factId}>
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
           </article>)}</div>}
         <div className="customerWorkspaceFieldCard__top">
           {start}
           {page.nextCursor !== null && <button type="button" className="customerWorkspaceLink"
             onClick={() => load(page.nextCursor)}>{t("下一页", "Next page")}</button>}
         </div>
       </>}
    </ProductSectionCard>
  );
}
