import React from "react";
import CustomerNativeTwinPanelV1 from "../../manager/CustomerNativeTwinPanelV1";
import type {CustomerNativeTwin} from "../../../api/managerWorkspaceV1";
import { Link } from "react-router-dom";
import {
  readCustomerOverviewV1,
  type CustomerOverviewProjectionV1,
  type ProductApiSingleResponseV1,
  type ProductCollectionStatusV1,
} from "../../../api/productProjection";
import {
  ProductBoundaryBanner,
  ProductEmptyState,
  ProductErrorState,
  ProductLoadingState,
  ProductMetricTile,
  ProductPageHeader,
  ProductPageShell,
  ProductSectionCard,
  ProductStateBlock,
  ProductStatusBadge,
} from "../../../design-system/product";
import { localizedText, useLocale, type LocaleCode, type LocalizedCopy } from "../../../lib/locale";
import "./CustomerWorkspacePage.css";
import CustomerObservationHistory from "./CustomerObservationHistory";
import HistoricalForecastPanelV1 from "../../manager/HistoricalForecastPanelV1";
import AdrEvidencePanelV1 from "../../manager/AdrEvidencePanelV1";
import ScientificResultPanelV1 from "../../manager/ScientificResultPanelV1";
import type { AdrEvidence } from "../../../api/managerWorkspaceV1";
import ManagedFieldLandReadPanelV1 from "./ManagedFieldLandReadPanelV1";
import ManagedFieldObserveContextPanelV1 from "./ManagedFieldObserveContextPanelV1";
import ManagedFieldRecordedContextPanelV1 from "./ManagedFieldRecordedContextPanelV1";
import { COOK_OBSERVATION_FIELD, readManagerObserveFields, readManagerObservationHistory, readManagerHistoricalForecast, readManagerReviewInventory, readManagerScientificResult, readManagerKnowledgeEvidence, type ManagerReviewInventory, type ManagerScientificView, type ManagerHistoricalForecastView, type ManagerObserveField, type ManagerObserveTransport } from "../../../api/observationHistoryContract";

const COPY = {
  eyebrow: { zh: "GEOX · 客户工作台", en: "GEOX · Customer workspace" },
  title: { zh: "农场经营工作台", en: "Farm workspace" },
  lead: { zh: "按授权范围查看地块、当前状态可用性、经营事项与证据覆盖。", en: "Review authorized fields, current-state availability, operating items, and evidence coverage." },
  boundaryTitle: { zh: "只读产品投影", en: "Read-only Product Projection" },
  boundaryDescription: { zh: "数据来自服务端授权的 FOUI Product API。该页面不创建决策、审批、任务、派发或执行记录。", en: "Data comes from the server-authorized FOUI Product API. This page does not create decisions, approvals, tasks, dispatches, or execution records." },
  unavailableNotEmpty: { zh: "数据不可用不代表没有待处理事项，也不代表没有执行或没有结果。", en: "Unavailable data does not mean there are no open items, no execution, or no outcomes." },
  generatedAt: { zh: "投影生成时间", en: "Projection generated at" },
  summary: { zh: "地块覆盖", en: "Field coverage" },
  totalFields: { zh: "授权地块", en: "Authorized fields" },
  currentFields: { zh: "当前指针已解析", en: "Current pointers resolved" },
  limitedFields: { zh: "受限地块", en: "Limited fields" },
  unavailableFields: { zh: "不可用地块", en: "Unavailable fields" },
  attention: { zh: "需要关注", en: "Attention" },
  attentionUnavailable: { zh: "关注事项暂不可用", en: "Attention items unavailable" },
  attentionEmpty: { zh: "当前投影未返回关注事项", en: "No attention items returned by this projection" },
  attentionEmptyDescription: { zh: "这不是“没有风险”或“无需处理”的结论。", en: "This is not a conclusion that there is no risk or no work to do." },
  fields: { zh: "授权地块", en: "Authorized fields" },
  fieldsLead: { zh: "地块名称、面积与状态仅在来源提供时显示。", en: "Field names, areas, and states are shown only when provided by their sources." },
  noFields: { zh: "当前范围未返回地块", en: "No fields returned for this scope" },
  noFieldsDescription: { zh: "请核对当前登录身份及服务端授权范围。", en: "Check the signed-in identity and server-authorized scope." },
  fieldNameUnavailable: { zh: "地块名称未提供", en: "Field name not provided" },
  areaUnavailable: { zh: "面积未提供", en: "Area not provided" },
  currentCondition: { zh: "根区状态", en: "Root-zone state" },
  reportingState: { zh: "投影状态", en: "Projection state" },
  attentionState: { zh: "关注标记", en: "Attention marker" },
  openField: { zh: "打开地块工作区", en: "Open field workspace" },
  operations: { zh: "近期作业", en: "Recent operations" },
  operationsUnavailable: { zh: "作业集合未接入", en: "Operations collection not connected" },
  reports: { zh: "报告", en: "Reports" },
  reportsUnavailable: { zh: "报告集合未接入", en: "Reports collection not connected" },
  errorTitle: { zh: "工作台暂不可用", en: "Workspace unavailable" },
  errorMessage: { zh: "无法读取当前授权范围内的产品投影。请稍后重试或联系系统管理员。", en: "The Product Projection for the authorized scope could not be read. Retry later or contact the system administrator." },
  unavailable: { zh: "不可用", en: "Unavailable" },
  limited: { zh: "受限", en: "Limited" },
  available: { zh: "可读取", en: "Available" },
  currentResolved: { zh: "当前指针已解析（不代表时间新鲜度）", en: "Current pointer resolved (not a freshness claim)" },
  limitedResolved: { zh: "当前状态受限", en: "Current state limited" },
  notResolved: { zh: "当前状态不可用", en: "Current state unavailable" },
  attentionUnknown: { zh: "未知", en: "Unknown" },
  attentionYes: { zh: "服务端返回有关注标记", en: "Server returned an attention marker" },
  attentionNo: { zh: "服务端返回无关注标记", en: "Server returned no attention marker" },
  operationEmpty: { zh: "当前投影未返回作业记录", en: "No operations returned by this projection" },
  reportEmpty: { zh: "当前投影未返回报告", en: "No reports returned by this projection" },
} satisfies Record<string, LocalizedCopy>;

function t(copy: LocalizedCopy, locale: LocaleCode): string {
  return localizedText(copy, locale);
}

function formatTime(value: string | null | undefined, locale: LocaleCode): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString(locale === "en-US" ? "en-US" : "zh-CN");
}

function badgeStatus(status: ProductCollectionStatusV1): "available" | "partial" | "unavailable" {
  if (status === "AVAILABLE") return "available";
  if (status === "LIMITED") return "partial";
  return "unavailable";
}

function collectionStatusLabel(status: ProductCollectionStatusV1, locale: LocaleCode): string {
  if (status === "AVAILABLE") return t(COPY.available, locale);
  if (status === "LIMITED") return t(COPY.limited, locale);
  return t(COPY.unavailable, locale);
}

function conditionLabel(status: ProductCollectionStatusV1, locale: LocaleCode): string {
  if (status === "AVAILABLE") return t(COPY.available, locale);
  if (status === "LIMITED") return t(COPY.limited, locale);
  return t(COPY.notResolved, locale);
}

function reportingLabel(state: "CURRENT" | "LIMITED" | "UNAVAILABLE", locale: LocaleCode): string {
  if (state === "CURRENT") return t(COPY.currentResolved, locale);
  if (state === "LIMITED") return t(COPY.limitedResolved, locale);
  return t(COPY.notResolved, locale);
}

// The existing FOUI entry can be composed with a verified FDW gateway session.
// The ordinary Client route remains unchanged. Never infer Manager authority
// from local storage, URL parameters, a Client role, or an unavailable provider.
export type ManagerObserveSession = { sessionKey: string; transport: ManagerObserveTransport };
export default function CustomerWorkspacePage({ manager }: { manager?: ManagerObserveSession } = {}): React.ReactElement {
  if (manager) {
    if (!manager.sessionKey) throw new Error("MANAGER_OBSERVE_SESSION_REQUIRED");
    return <ManagerObserveWorkspace key={manager.sessionKey} transport={manager.transport} />;
  }
  return <ClientWorkspace />;
}

function ManagerObserveWorkspace({ transport }: { transport: ManagerObserveTransport }): React.ReactElement {
  const { text: t } = useLocale();
  const [fields, setFields] = React.useState<ManagerObserveField[] | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [field, setField] = React.useState("");
  const [revision, setRevision] = React.useState(0);
  const readPage = React.useCallback((id: string, cursor: string | null) =>
    readManagerObservationHistory(transport, id, cursor,id===COOK_OBSERVATION_FIELD?"recent":undefined), [transport]);
  const readLatest=React.useCallback((id:string)=>readManagerObservationHistory(transport,id,null,"latest"),[transport]);

  React.useEffect(() => {
    let active = true;
    setFields(null); setField(""); setFailed(false);
    void readManagerObserveFields(transport)
      .then(value => { if (active) { setFields(value); if(value.length===1)setField(value[0].field_id); } })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [transport, revision]);

  function refresh() {
    setFields(null); setField(""); setFailed(false); setRevision(v => v + 1);
  }
  const selected = fields?.find(f => f.field_id === field);
  return <ProductPageShell surface="customer" width="wide" ariaLabel={t("田块观察", "Field Observe")} className="customerWorkspacePage"
    top={<ProductPageHeader title={t("田块观察", "Field Observe")} lead={t("查看自己管理的田块、状态、气象及已有科学证据。", "Observe your managed field, state, weather and recorded scientific evidence.")} />}>
    <ProductBoundaryBanner tone="readOnly" title={t("只读观察", "Read-only Observe")}
      description={t("田块访问与来源展示许可独立。历史观测不是当前根区状态。", "Land access and source display grants are independent. Historical observations are not current root-zone state.")} />
    <ProductSectionCard title={t("我的田块", "My fields")}>
      <button type="button" className="customerWorkspaceLink" onClick={refresh}>{t("重新读取田块", "Read fields again")}</button>
      {failed ? <ProductErrorState surface="customer" title={t("田块读取失败", "Field read failed")} message={t("请核对正式经理登录及土地授权。", "Check formal manager sign-in and land grants.")} /> :
        fields === null ? <ProductLoadingState surface="customer" label={t("读取授权田块", "Reading authorized fields")} /> :
        fields.length === 0 ? <ProductEmptyState surface="customer" title={t("没有获授权的田块", "No authorized fields")} /> :
        <div className="customerWorkspaceList">{fields.map(f => <article className="customerWorkspaceListItem" key={f.field_id}>
          <div><strong>{f.name}</strong><p>{f.field_id}</p></div>
          <button type="button" className="customerWorkspaceLink" aria-pressed={field === f.field_id} onClick={() => setField(f.field_id)}>{t("查看田块", "View field")}</button>
        </article>)}</div>}
    </ProductSectionCard>
    {selected && <React.Fragment key={selected.field_id}>
      <ManagedFieldLandReadPanelV1 field={selected} transport={transport} soilDocumentsBound={selected.field_id!==COOK_OBSERVATION_FIELD} />
      <ManagedFieldObserveContextPanelV1 fieldRef={selected.field_id} transport={transport} />
      <CustomerObservationHistory fieldRef={selected.field_id} readPage={readPage} readLatest={selected.field_id===COOK_OBSERVATION_FIELD?readLatest:undefined} />
      {selected.field_id===COOK_OBSERVATION_FIELD&&<CookNativeTwinReadV1 transport={transport} /> }
      <ManagerHistoricalForecast fieldRef={selected.field_id} transport={transport} />
      {selected.field_id===COOK_OBSERVATION_FIELD ? <ProductSectionCard title={t("历史农业问题", "Recorded agronomic questions")}><p>{t("当前站点观察场景未绑定独立农业问题读取授权。","Independent crop-review read authorization is not bound in this station observation profile.")}</p></ProductSectionCard> : <ManagerRecordedReviews fieldRef={selected.field_id} transport={transport} />}
      <ManagedFieldRecordedContextPanelV1 fieldRef={selected.field_id} transport={transport} />
    </React.Fragment>}
  </ProductPageShell>;
}

function ManagerHistoricalForecast({fieldRef,transport}:{fieldRef:string;transport:ManagerObserveTransport}):React.ReactElement {
  const {text:t,locale}=useLocale();
  const [result,setResult]=React.useState<ManagerHistoricalForecastView|null>(null);
  const [loading,setLoading]=React.useState(true),[failed,setFailed]=React.useState(false);
  const [runId,setRunId]=React.useState(""),[revision,setRevision]=React.useState(0);
  React.useEffect(()=>{
    let active=true;
    setResult(null);setLoading(true);setFailed(false);setRunId("");
    void readManagerHistoricalForecast(transport,fieldRef)
      .then(value=>{if(active){setResult(value);setRunId(value.runs[0]?.forecast_ref.object_id??"");}})
      .catch(()=>{if(active)setFailed(true);})
      .finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[transport,fieldRef,revision]);
  const refresh=()=>{setResult(null);setRunId("");setFailed(false);setLoading(true);setRevision(v=>v+1);};
  return <ProductSectionCard title={t("历史水分预测与情景","Historical water forecasts and scenarios")}>
    <button type="button" className="customerWorkspaceLink" onClick={refresh}>{t("重新读取预测","Read forecasts again")}</button>
    {loading?<ProductLoadingState surface="customer" label={t("读取历史预测","Reading historical forecasts")}/>:
      failed||!result?<ProductErrorState surface="customer" title={t("历史预测读取失败","Forecast read failed")} message={t("未显示旧预测，请核对数据来源及授权。","Previous forecasts are not shown; check the data source and permission.")}/>:
      <>
        <HistoricalForecastPanelV1 language={locale==="en-US"?"en":"zh"} forecast={result} runId={runId} onRunChange={setRunId}/>
        {result.status==="AVAILABLE"&&<p>{t("展示许可引用","Display approval reference")}: {result.approvalRef}</p>}
      </>}
  </ProductSectionCard>;
}

function ManagerRecordedReviews({fieldRef,transport}:{fieldRef:string;transport:ManagerObserveTransport}):React.ReactElement {
 const {text:t}=useLocale();
 const [inventory,setInventory]=React.useState<ManagerReviewInventory|null>(null);
 const [failed,setFailed]=React.useState(false),[loading,setLoading]=React.useState(false);
 const [review,setReview]=React.useState(""),[revision,setRevision]=React.useState(0);
 React.useEffect(()=>{
  if(!revision)return;
  let active=true;
  void readManagerReviewInventory(transport,fieldRef).then(value=>{if(active)setInventory(value);})
    .catch(()=>{if(active)setFailed(true);}).finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[fieldRef,transport,revision]);
 const refresh=()=>{setInventory(null);setReview("");setFailed(false);setLoading(true);setRevision(v=>v+1);};
 return <ProductSectionCard title={t("历史农业问题","Recorded agronomic questions")}>
  <button type="button" className="customerWorkspaceLink" onClick={refresh}>{t("读取历史问题","Read recorded questions")}</button>
  {loading?<ProductLoadingState surface="customer" label={t("读取授权问题","Reading authorized questions")}/>:
   failed?<ProductErrorState surface="customer" title={t("问题读取失败","Question read failed")} message={t("需要独立农业问题读取授权。","An independent crop-review read grant is required.")}/>:
   inventory&&<>
    {inventory.more_history_available&&<p>{t("仅显示最近100条记录。","Only the most recent 100 records are shown.")}</p>}
    {!inventory.reviews.length?<ProductEmptyState surface="customer" title={t("授权范围内未返回历史问题","No recorded questions returned in the authorized scope")}/>:
     <div className="customerWorkspaceList">{inventory.reviews.map(r=><article className="customerWorkspaceListItem" key={r.review_id}>
       <div><strong>{r.review_id}</strong><p>{r.crop_codes.map(c=>c==="CORN"?t("玉米","Corn"):c==="SOYBEAN"?t("大豆","Soybean"):c).join(" / ")} · {r.target_start_date} — {r.target_end_date}</p></div>
       <button type="button" aria-pressed={review===r.review_id} className="customerWorkspaceLink" onClick={()=>setReview(r.review_id)}>{t("查看记录","View record")}</button>
     </article>)}</div>}
    {inventory.reviews.some(r=>r.review_id===review)&&<ManagerRecordedReview key={review} fieldRef={fieldRef} reviewId={review} transport={transport}/>}
   </>}
 </ProductSectionCard>;
}
function ManagerRecordedReview({fieldRef,reviewId,transport}:{fieldRef:string;reviewId:string;transport:ManagerObserveTransport}):React.ReactElement {
 const {text:t,locale}=useLocale();
 const [scientific,setScientific]=React.useState<ManagerScientificView|null>(null),[evidence,setEvidence]=React.useState<AdrEvidence|null>(null);
 const [kind,setKind]=React.useState<"scientific"|"evidence"|null>(null),[revision,setRevision]=React.useState(0),[loading,setLoading]=React.useState(false),[failed,setFailed]=React.useState(false);
 React.useEffect(()=>{
  if(!kind)return;
  let active=true;
  const read=kind==="scientific"?readManagerScientificResult(transport,fieldRef,reviewId).then(v=>{if(active)setScientific(v);}):readManagerKnowledgeEvidence(transport,fieldRef,reviewId).then(v=>{if(active)setEvidence(v);});
  void read.catch(()=>{if(active)setFailed(true);}).finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[kind,revision,fieldRef,reviewId,transport]);
 const read=(next:"scientific"|"evidence")=>{setScientific(null);setEvidence(null);setFailed(false);setLoading(true);setKind(next);setRevision(v=>v+1);};
 const language=locale==="en-US"?"en":"zh";
 return <section>
  <p>{t("只读历史评价，不申请新评价，也不产生种植或作业建议。","Read-only recorded assessments; no new assessment or planting or execution advice.")}</p>
  <button type="button" onClick={()=>read("scientific")}>{t("查看科学适用性与缺口","Read applicability and gaps")}</button>{" "}
  <button type="button" onClick={()=>read("evidence")}>{t("查看农业知识证据","Read agricultural knowledge evidence")}</button>
  {loading?<ProductLoadingState surface="customer" label={t("读取授权记录","Reading authorized record")}/>:failed?<ProductErrorState surface="customer" title={t("记录读取失败","Record read failed")} message={t("未保留旧内容，请核对独立展示许可。","Previous content cleared; check independent display rights.")}/>:<>
    {scientific&&<ScientificResultPanelV1 key={reviewId+":"+scientific.valid_until} language={language} scientific={scientific}/>}
    {evidence&&<AdrEvidencePanelV1 key={reviewId+":"+evidence.valid_until} language={language} evidence={evidence}/>}
  </>}
 </section>;
}

function ClientWorkspace(): React.ReactElement {
  const { locale } = useLocale();
  const [result, setResult] = React.useState<ProductApiSingleResponseV1<CustomerOverviewProjectionV1> | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    void readCustomerOverviewV1()
      .then((value) => { if (active) { setResult(value); setFailed(false); } })
      .catch(() => { if (active) { setResult(null); setFailed(true); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const title = t(COPY.title, locale);
  if (loading) {
    return <ProductPageShell surface="customer" width="wide" ariaLabel={title} className="customerWorkspacePage">
      <ProductLoadingState surface="customer" label={title} description={t(COPY.lead, locale)} />
    </ProductPageShell>;
  }
  if (failed || !result) {
    return <ProductPageShell surface="customer" width="wide" ariaLabel={t(COPY.errorTitle, locale)} className="customerWorkspacePage">
      <ProductErrorState surface="customer" title={t(COPY.errorTitle, locale)} message={t(COPY.errorMessage, locale)} />
    </ProductPageShell>;
  }

  const overview = result.projection;
  const summary = overview.reporting_summary;

  return (
    <ProductPageShell
      surface="customer"
      width="wide"
      ariaLabel={title}
      className="customerWorkspacePage"
      top={<ProductPageHeader
        eyebrow={t(COPY.eyebrow, locale)}
        title={title}
        lead={t(COPY.lead, locale)}
        metadata={t(COPY.generatedAt, locale) + " · " + formatTime(result.generated_at, locale)}
        nonclaim={t(COPY.unavailableNotEmpty, locale)}
      />}
    >
      <ProductBoundaryBanner
        tone="readOnly"
        title={t(COPY.boundaryTitle, locale)}
        description={t(COPY.boundaryDescription, locale)}
        items={[
          t(COPY.unavailableNotEmpty, locale),
          t({ zh: "当前投影状态不构成数据新鲜度承诺。", en: "Projection state is not a data-freshness guarantee." }, locale),
        ]}
      />

      <ProductSectionCard title={t(COPY.summary, locale)} subtitle={t(COPY.generatedAt, locale) + " · " + formatTime(result.generated_at, locale)}>
        <div className="customerWorkspaceMetricGrid">
          <ProductMetricTile label={t(COPY.totalFields, locale)} value={summary.total_fields} unit={locale === "en-US" ? "fields" : "块"} source="FOUI Product API" />
          <ProductMetricTile label={t(COPY.currentFields, locale)} value={summary.current_fields} unit={locale === "en-US" ? "fields" : "块"} source="FOUI Product API" />
          <ProductMetricTile label={t(COPY.limitedFields, locale)} value={summary.limited_fields} unit={locale === "en-US" ? "fields" : "块"} source="FOUI Product API" />
          <ProductMetricTile label={t(COPY.unavailableFields, locale)} value={summary.unavailable_fields} unit={locale === "en-US" ? "fields" : "块"} source="FOUI Product API" />
        </div>
      </ProductSectionCard>

      <ProductSectionCard
        title={t(COPY.attention, locale)}
        status={<ProductStatusBadge status={badgeStatus(overview.attention_items.status)} label={collectionStatusLabel(overview.attention_items.status, locale)} />}
      >
        {overview.attention_items.status !== "AVAILABLE" ? (
          <ProductStateBlock
            kind={overview.attention_items.status === "LIMITED" ? "degraded" : "unavailable"}
            surface="customer"
            title={t(COPY.attentionUnavailable, locale)}
            description={t(COPY.unavailableNotEmpty, locale)}
          />
        ) : overview.attention_items.items.length === 0 ? (
          <ProductEmptyState
            surface="customer"
            stateKind="empty"
            title={t(COPY.attentionEmpty, locale)}
            description={t(COPY.attentionEmptyDescription, locale)}
          />
        ) : (
          <div className="customerWorkspaceList">
            {overview.attention_items.items.map((item) => (
              <article className="customerWorkspaceListItem" key={item.attention_id}>
                <div>
                  <strong>{item.display_title}</strong>
                  {item.display_summary ? <p>{item.display_summary}</p> : null}
                  <small>{formatTime(item.event_at, locale)}</small>
                </div>
                <ProductStatusBadge status="readOnly" label={item.triage_bucket === "WAITING" ? t({ zh: "等待中", en: "Waiting" }, locale) : item.triage_bucket === "NEEDS_REVIEW" ? t({ zh: "需要复核", en: "Needs review" }, locale) : t({ zh: "信息受限", en: "Information limited" }, locale)} />
              </article>
            ))}
          </div>
        )}
      </ProductSectionCard>

      <ProductSectionCard title={t(COPY.fields, locale)} subtitle={t(COPY.fieldsLead, locale)}>
        {overview.field_previews.length === 0 ? (
          <ProductEmptyState surface="customer" title={t(COPY.noFields, locale)} description={t(COPY.noFieldsDescription, locale)} />
        ) : (
          <div className="customerWorkspaceFieldGrid">
            {overview.field_previews.map((field) => (
              <article className="customerWorkspaceFieldCard" key={field.field_ref}>
                <div className="customerWorkspaceFieldCard__top">
                  <div>
                    <h3>{field.identity.display_name?.trim() || t(COPY.fieldNameUnavailable, locale)}</h3>
                    <p>{field.identity.area !== null ? String(field.identity.area) + " " + (field.identity.area_unit ?? "") : t(COPY.areaUnavailable, locale)}</p>
                  </div>
                  <ProductStatusBadge status={badgeStatus(field.current_condition.status)} label={conditionLabel(field.current_condition.status, locale)} />
                </div>
                <dl className="customerWorkspaceFacts">
                  <div>
                    <dt>{t(COPY.reportingState, locale)}</dt>
                    <dd>{reportingLabel(field.reporting_state.state, locale)}</dd>
                  </div>
                  <div>
                    <dt>{t(COPY.attentionState, locale)}</dt>
                    <dd>{field.attention.has_attention === true ? t(COPY.attentionYes, locale) : field.attention.has_attention === false ? t(COPY.attentionNo, locale) : t(COPY.attentionUnknown, locale)}</dd>
                  </div>
                  <div>
                    <dt>{t(COPY.currentCondition, locale)}</dt>
                    <dd>{formatTime(field.current_condition.effective_at, locale)}</dd>
                  </div>
                </dl>
                <Link className="customerWorkspaceLink" to={"/customer/workspace/fields/" + encodeURIComponent(field.field_ref)}>
                  {t(COPY.openField, locale)}
                </Link>
              </article>
            ))}
          </div>
        )}
      </ProductSectionCard>

      <div className="customerWorkspaceTwoColumn">
        <ProductSectionCard
          title={t(COPY.operations, locale)}
          status={<ProductStatusBadge status={badgeStatus(overview.recent_operations.status)} label={collectionStatusLabel(overview.recent_operations.status, locale)} />}
        >
          {overview.recent_operations.status !== "AVAILABLE" ? (
            <ProductStateBlock kind={overview.recent_operations.status === "LIMITED" ? "degraded" : "unavailable"} surface="customer" title={t(COPY.operationsUnavailable, locale)} description={t(COPY.unavailableNotEmpty, locale)} />
          ) : overview.recent_operations.items.length === 0 ? (
            <ProductEmptyState surface="customer" title={t(COPY.operationEmpty, locale)} description={t(COPY.unavailableNotEmpty, locale)} />
          ) : (
            <div className="customerWorkspaceList">
              {overview.recent_operations.items.map((item) => (
                <article className="customerWorkspaceListItem" key={item.operation_ref}>
                  <div>
                    <strong>{item.display_title}</strong>
                    <p>{item.field_display_name || t(COPY.fieldNameUnavailable, locale)}</p>
                    <small>{formatTime(item.event_at, locale)}</small>
                  </div>
                  <ProductStatusBadge status="readOnly" label={t({ zh: "记录回读", en: "Read back" }, locale)} />
                </article>
              ))}
            </div>
          )}
        </ProductSectionCard>

        <ProductSectionCard
          title={t(COPY.reports, locale)}
          status={<ProductStatusBadge status={badgeStatus(overview.latest_reports.status)} label={collectionStatusLabel(overview.latest_reports.status, locale)} />}
        >
          {overview.latest_reports.status !== "AVAILABLE" ? (
            <ProductStateBlock kind={overview.latest_reports.status === "LIMITED" ? "degraded" : "unavailable"} surface="customer" title={t(COPY.reportsUnavailable, locale)} description={t(COPY.unavailableNotEmpty, locale)} />
          ) : overview.latest_reports.items.length === 0 ? (
            <ProductEmptyState surface="customer" title={t(COPY.reportEmpty, locale)} description={t(COPY.unavailableNotEmpty, locale)} />
          ) : (
            <div className="customerWorkspaceList">
              {overview.latest_reports.items.map((item) => (
                <article className="customerWorkspaceListItem" key={item.report_ref}>
                  <div>
                    <strong>{item.display_title}</strong>
                    <small>{item.availability === "AVAILABLE" ? t(COPY.available, locale) : item.availability === "LIMITED" ? t(COPY.limited, locale) : t(COPY.unavailable, locale)}</small>
                  </div>
                  <ProductStatusBadge status="readOnly" label={t({ zh: "只读", en: "Read only" }, locale)} />
                </article>
              ))}
            </div>
          )}
        </ProductSectionCard>
      </div>
    </ProductPageShell>
  );
}

// Optional privileged read is explicit, never a prerequisite to station history.
function CookNativeTwinReadV1({transport}:{transport:ManagerObserveTransport}){
 const {text:t}=useLocale(),[result,setResult]=React.useState<CustomerNativeTwin|null>(null),[status,setStatus]=React.useState<'idle'|'loading'|'unavailable'>('idle');
 const load=async()=>{setResult(null);setStatus('loading');try{
  const response=await transport('/api/v1/manager/fields/'+COOK_OBSERVATION_FIELD+'/customer-native-twin',{method:'GET',cache:'no-store',redirect:'error',credentials:'same-origin',headers:{accept:'application/json'}});
  if(!response.ok)throw Error('TWIN_UNAVAILABLE');
  const x=await response.json() as CustomerNativeTwin,n=x.native,scope=(n as unknown as {request_scope?:Record<string,unknown>}).request_scope;
  if(x.ok!==true||x.action_authority!==false||n.schema_version!=='mcft_customer_native_runtime_read_v1'||n.test_only!==true||n.formal_eligible!==false||n.production_eligible!==false||!scope||scope.tenant_id!=='tenant_test_cook'||scope.project_id!=='project_test_cook'||scope.group_id!=='group_test_cook'||scope.field_id!==COOK_OBSERVATION_FIELD||scope.season_id!=='season_test_winter_wheat'||scope.zone_id!=='zone_test_station_context'||n.runtime_chain_id!=='test:cook-r1-native-gfs-v1'||!n.state_record?.object_ref||!n.forecast_record?.object_ref||!Array.isArray(n.forecast?.points)||n.forecast.points.length!==72||n.forecast.points.some((p,i)=>p.horizon_hour!==i+1||p.mass_balance_error_mm!=='0.000000'))throw Error('TWIN_CONTRACT');
  setResult(x);setStatus('idle');
 }catch{setStatus('unavailable');}};
 return <ProductSectionCard title={t('Cook 原生数字孪生（TEST_ONLY）','Cook native digital twin (TEST_ONLY)')}><p>{t('模式传播至预测基准整点，不代表当前根区实测。仅在独立显示授权及原生事实配对可用时读取。','Model-projected reference hour, not measured current root-zone conditions. Read only with an independent display grant and a native persisted pair.')}</p><button type="button" disabled={status==='loading'} onClick={()=>void load()}>{t('读取数字孪生状态与72小时预测','Read twin state and 72-hour forecast')}</button>{status==='unavailable'&&<p>{t('原生预测或独立显示授权暂不可用。','Native forecast or independent display authorization unavailable.')}</p>}{result&&<CustomerNativeTwinPanelV1 language={t('zh','en')==='zh'?'zh':'en'} result={result} projectedReference />}</ProductSectionCard>;
}
