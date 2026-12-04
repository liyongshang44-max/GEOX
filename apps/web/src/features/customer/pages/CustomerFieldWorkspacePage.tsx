import React from "react";
import { Link, useParams } from "react-router-dom";
import {
  readCustomerFieldWorkspaceV1,
  type FieldWorkspaceProjectionV1,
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

const COPY = {
  eyebrow: { zh: "GEOX · 地块工作区", en: "GEOX · Field workspace" },
  title: { zh: "地块工作区", en: "Field workspace" },
  lead: { zh: "查看该地块已授权的当前状态、经营记录与证据覆盖。", en: "Review authorized current state, operating records, and evidence coverage for this field." },
  back: { zh: "返回农场工作台", en: "Back to farm workspace" },
  boundaryTitle: { zh: "只读产品投影", en: "Read-only Product Projection" },
  boundaryDescription: { zh: "当前页面不创建决策、审批、任务、派发、执行或验收记录。", en: "This page does not create decisions, approvals, tasks, dispatches, execution, or acceptance records." },
  generatedAt: { zh: "投影生成时间", en: "Projection generated at" },
  fieldNameUnavailable: { zh: "地块名称未提供", en: "Field name not provided" },
  areaLabel: { zh: "面积", en: "Area" },
  areaUnavailable: { zh: "面积未提供", en: "Area not provided" },
  currentCondition: { zh: "当前根区状态", en: "Current root-zone state" },
  reportingState: { zh: "状态指针", en: "State pointer" },
  unavailable: { zh: "不可用", en: "Unavailable" },
  limited: { zh: "受限", en: "Limited" },
  available: { zh: "可读取", en: "Available" },
  currentResolved: { zh: "当前指针已解析（不代表时间新鲜度）", en: "Current pointer resolved (not a freshness claim)" },
  notResolved: { zh: "当前状态不可用", en: "Current state unavailable" },
  limitedResolved: { zh: "当前状态受限", en: "Current state limited" },
  waterFraction: { zh: "可用水比例", en: "Available-water fraction" },
  depletion: { zh: "田间持水量亏缺", en: "Depletion from field capacity" },
  storageMean: { zh: "根区储水量均值", en: "Root-zone water storage mean" },
  storageStddev: { zh: "储水量标准差", en: "Storage standard deviation" },
  storageInterval: { zh: "储水量区间", en: "Storage interval" },
  stressNotEstablished: { zh: "水分胁迫判断尚未建立", en: "Water-stress interpretation not established" },
  confidenceNotEstablished: { zh: "置信度尚未建立", en: "Confidence not established" },
  conditionUnavailable: { zh: "当前根区状态未建立", en: "Current root-zone state not established" },
  conditionUnavailableDescription: { zh: "页面不会用历史值、默认值或其他地块数据补齐当前状态。", en: "The page will not fill current state from historical values, defaults, or another field." },
  changes: { zh: "近期变化", en: "Recent changes" },
  actionCases: { zh: "待处理事项", en: "Open action cases" },
  operations: { zh: "近期作业", en: "Recent operations" },
  evidence: { zh: "证据覆盖", en: "Evidence coverage" },
  fieldEvidence: { zh: "地块状态证据", en: "Field-condition evidence" },
  executionEvidence: { zh: "执行证据", en: "Execution evidence" },
  executionEvidenceUnavailable: { zh: "执行证据摘要未接入", en: "Execution evidence summary not connected" },
  executionEvidenceBoundary: { zh: "当前字段投影没有 Dispatch、Outbox、Receipt 的逐事件状态。不可用不代表未执行，也不能把未知结果解释为失败。", en: "This field projection does not contain per-event Dispatch, Outbox, or Receipt states. Unavailable does not mean not executed, and an unknown outcome must not be interpreted as failure." },
  outcomes: { zh: "观察结果", en: "Observed outcomes" },
  attribution: { zh: "归因状态", en: "Attribution state" },
  history: { zh: "历史记录", en: "History" },
  capabilities: { zh: "能力可用性", en: "Capability availability" },
  unavailableCollection: { zh: "该数据集合暂不可用", en: "This data collection is unavailable" },
  emptyCollection: { zh: "当前投影未返回记录", en: "No records returned by this projection" },
  noFieldRef: { zh: "缺少地块引用", en: "Field reference missing" },
  errorTitle: { zh: "地块工作区暂不可用", en: "Field workspace unavailable" },
  errorMessage: { zh: "无法读取该地块的授权产品投影。请核对登录身份与访问范围。", en: "The authorized Product Projection for this field could not be read. Check the signed-in identity and access scope." },
  notEstablished: { zh: "未建立", en: "Not established" },
  established: { zh: "已建立", en: "Established" },
  observedAt: { zh: "观测时间", en: "Observed at" },
  artifactCountUnavailable: { zh: "数量未提供", en: "Count not provided" },
  capabilityItem: { zh: "能力状态", en: "Capability state" },
  preview: { zh: "预览", en: "Preview" },
  notYetAvailable: { zh: "尚未提供", en: "Not yet available" },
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

function collectionLabel(status: ProductCollectionStatusV1, locale: LocaleCode): string {
  if (status === "AVAILABLE") return t(COPY.available, locale);
  if (status === "LIMITED") return t(COPY.limited, locale);
  return t(COPY.unavailable, locale);
}

function reportingLabel(state: "CURRENT" | "LIMITED" | "UNAVAILABLE", locale: LocaleCode): string {
  if (state === "CURRENT") return t(COPY.currentResolved, locale);
  if (state === "LIMITED") return t(COPY.limitedResolved, locale);
  return t(COPY.notResolved, locale);
}

function EvidenceState(props: {
  title: string;
  status: ProductCollectionStatusV1;
  artifactCount: number | null;
  locale: LocaleCode;
}) {
  const { title, status, artifactCount, locale } = props;
  return (
    <article className="customerWorkspaceEvidenceItem">
      <div className="customerWorkspaceFieldCard__top">
        <strong>{title}</strong>
        <ProductStatusBadge status={badgeStatus(status)} label={collectionLabel(status, locale)} />
      </div>
      <p>{artifactCount === null ? t(COPY.artifactCountUnavailable, locale) : String(artifactCount)}</p>
    </article>
  );
}

export default function CustomerFieldWorkspacePage(): React.ReactElement {
  const { fieldRef } = useParams<{ fieldRef: string }>();
  const { locale } = useLocale();
  const [result, setResult] = React.useState<ProductApiSingleResponseV1<FieldWorkspaceProjectionV1> | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    if (!fieldRef) {
      setResult(null);
      setFailed(true);
      setLoading(false);
      return () => { active = false; };
    }
    setLoading(true);
    setResult(null);
    setFailed(false);
    void readCustomerFieldWorkspaceV1(fieldRef)
      .then((value) => {
        if (value.projection.field_ref !== fieldRef) throw new Error("PRODUCT_FIELD_RESPONSE_MISMATCH");
        if (active) { setResult(value); setFailed(false); }
      })
      .catch(() => { if (active) { setResult(null); setFailed(true); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fieldRef]);

  const pageTitle = t(COPY.title, locale);
  if (loading || (result && result.projection.field_ref !== fieldRef)) {
    return <ProductPageShell surface="customer" width="wide" ariaLabel={pageTitle} className="customerWorkspacePage">
      <ProductLoadingState surface="customer" label={pageTitle} description={t(COPY.lead, locale)} />
    </ProductPageShell>;
  }
  if (failed || !result) {
    return <ProductPageShell surface="customer" width="wide" ariaLabel={t(COPY.errorTitle, locale)} className="customerWorkspacePage">
      <ProductErrorState surface="customer" title={t(COPY.errorTitle, locale)} message={fieldRef ? t(COPY.errorMessage, locale) : t(COPY.noFieldRef, locale)} />
    </ProductPageShell>;
  }

  const field = result.projection;
  const displayName = field.identity.display_name?.trim() || t(COPY.fieldNameUnavailable, locale);
  const water = field.current_condition.root_zone_water;

  return (
    <ProductPageShell
      surface="customer"
      width="wide"
      ariaLabel={displayName}
      className="customerWorkspacePage"
      top={<ProductPageHeader
        eyebrow={t(COPY.eyebrow, locale)}
        title={displayName}
        lead={t(COPY.lead, locale)}
        metadata={t(COPY.generatedAt, locale) + " · " + formatTime(result.generated_at, locale)}
        secondaryActions={<Link className="customerWorkspaceLink" to="/customer/workspace">{t(COPY.back, locale)}</Link>}
        nonclaim={t(COPY.boundaryDescription, locale)}
      />}
    >
      <ProductBoundaryBanner
        tone="readOnly"
        title={t(COPY.boundaryTitle, locale)}
        description={t(COPY.executionEvidenceBoundary, locale)}
        items={[
          t(COPY.conditionUnavailableDescription, locale),
          t({ zh: "投影状态不是数据新鲜度或科学置信度结论。", en: "Projection state is not a freshness or scientific-confidence conclusion." }, locale),
        ]}
      />

      <ProductSectionCard title={t(COPY.currentCondition, locale)} subtitle={t(COPY.reportingState, locale) + " · " + reportingLabel(field.reporting_state.state, locale)} status={<ProductStatusBadge status={badgeStatus(field.current_condition.status)} label={collectionLabel(field.current_condition.status, locale)} />}>
        {field.current_condition.status === "AVAILABLE" && water ? (
          <>
            <div className="customerWorkspaceMetricGrid customerWorkspaceMetricGrid--three">
              <ProductMetricTile label={t(COPY.waterFraction, locale)} value={String(water.available_water_fraction)} unit="fraction" source="Canonical MCFT state projection" />
              <ProductMetricTile label={t(COPY.depletion, locale)} value={String(water.depletion_from_field_capacity_mm)} unit="mm" source="Canonical MCFT state projection" />
              <ProductMetricTile label={t(COPY.storageMean, locale)} value={String(water.root_zone_water_storage_mm.mean)} unit="mm" source="Canonical MCFT state projection" />
            </div>
            <div className="customerWorkspaceFacts customerWorkspaceFacts--two">
              <div><dt>{t(COPY.storageStddev, locale)}</dt><dd>{String(water.root_zone_water_storage_mm.stddev)} mm</dd></div>
              <div><dt>{t(COPY.storageInterval, locale)}</dt><dd>{String(water.root_zone_water_storage_mm.interval_low)}–{String(water.root_zone_water_storage_mm.interval_high)} mm</dd></div>
              <div><dt>{t(COPY.stressNotEstablished, locale)}</dt><dd>{t(COPY.notEstablished, locale)}</dd></div>
              <div><dt>{t(COPY.confidenceNotEstablished, locale)}</dt><dd>{t(COPY.notEstablished, locale)}</dd></div>
              <div><dt>{t(COPY.observedAt, locale)}</dt><dd>{formatTime(field.current_condition.effective_at, locale)}</dd></div>
              <div><dt>{t(COPY.areaLabel, locale)}</dt><dd>{field.identity.area !== null ? String(field.identity.area) + " " + (field.identity.area_unit ?? "") : t(COPY.areaUnavailable, locale)}</dd></div>
            </div>
          </>
        ) : (
          <ProductStateBlock
            kind={field.current_condition.status === "LIMITED" ? "degraded" : "unavailable"}
            surface="customer"
            title={t(COPY.conditionUnavailable, locale)}
            description={t(COPY.conditionUnavailableDescription, locale)}
          />
        )}
      </ProductSectionCard>

      <CustomerObservationHistory key={field.field_ref} fieldRef={field.field_ref} />

      <div className="customerWorkspaceTwoColumn">
        <ProductSectionCard title={t(COPY.changes, locale)} status={<ProductStatusBadge status={badgeStatus(field.recent_changes.status)} label={collectionLabel(field.recent_changes.status, locale)} />}>
          {field.recent_changes.status !== "AVAILABLE" ? (
            <ProductStateBlock kind={field.recent_changes.status === "LIMITED" ? "degraded" : "unavailable"} surface="customer" title={t(COPY.unavailableCollection, locale)} />
          ) : field.recent_changes.items.length === 0 ? (
            <ProductEmptyState surface="customer" title={t(COPY.emptyCollection, locale)} />
          ) : (
            <div className="customerWorkspaceList">
              {field.recent_changes.items.map((item) => (
                <article className="customerWorkspaceListItem" key={item.change_ref}>
                  <div><strong>{item.display_title}</strong>{item.display_summary ? <p>{item.display_summary}</p> : null}<small>{formatTime(item.event_at, locale)}</small></div>
                </article>
              ))}
            </div>
          )}
        </ProductSectionCard>

        <ProductSectionCard title={t(COPY.actionCases, locale)} status={<ProductStatusBadge status={badgeStatus(field.open_action_cases.status)} label={collectionLabel(field.open_action_cases.status, locale)} />}>
          {field.open_action_cases.status !== "AVAILABLE" ? (
            <ProductStateBlock kind={field.open_action_cases.status === "LIMITED" ? "degraded" : "unavailable"} surface="customer" title={t(COPY.unavailableCollection, locale)} />
          ) : field.open_action_cases.items.length === 0 ? (
            <ProductEmptyState surface="customer" title={t(COPY.emptyCollection, locale)} />
          ) : (
            <div className="customerWorkspaceList">
              {field.open_action_cases.items.map((item) => (
                <article className="customerWorkspaceListItem" key={item.action_case_projection_id}>
                  <div><strong>{item.display_title}</strong><small>{item.composition_status === "EXACT_REF_LINKED" ? t({ zh: "精确引用已关联", en: "Exact reference linked" }, locale) : item.composition_status === "PARTIAL_REF_LINKED" ? t({ zh: "部分引用已关联", en: "Partial reference linked" }, locale) : t({ zh: "引用未解析", en: "Reference unresolved" }, locale)}</small></div>
                </article>
              ))}
            </div>
          )}
        </ProductSectionCard>
      </div>

      <ProductSectionCard title={t(COPY.operations, locale)} status={<ProductStatusBadge status={badgeStatus(field.recent_operations.status)} label={collectionLabel(field.recent_operations.status, locale)} />}>
        {field.recent_operations.status !== "AVAILABLE" ? (
          <ProductStateBlock kind={field.recent_operations.status === "LIMITED" ? "degraded" : "unavailable"} surface="customer" title={t(COPY.unavailableCollection, locale)} />
        ) : field.recent_operations.items.length === 0 ? (
          <ProductEmptyState surface="customer" title={t(COPY.emptyCollection, locale)} />
        ) : (
          <div className="customerWorkspaceList">
            {field.recent_operations.items.map((item) => (
              <article className="customerWorkspaceListItem" key={item.operation_ref}>
                <div><strong>{item.display_title}</strong><small>{formatTime(item.event_at, locale)}</small></div>
                <ProductStatusBadge status="readOnly" label={t({ zh: "只读回读", en: "Read-only readback" }, locale)} />
              </article>
            ))}
          </div>
        )}
      </ProductSectionCard>

      <ProductSectionCard title={t(COPY.evidence, locale)}>
        <div className="customerWorkspaceEvidenceGrid">
          <EvidenceState title={t(COPY.fieldEvidence, locale)} status={field.evidence_summary.field_condition.status} artifactCount={field.evidence_summary.field_condition.artifact_count} locale={locale} />
          <EvidenceState title={t(COPY.executionEvidence, locale)} status={field.evidence_summary.execution_evidence.status} artifactCount={field.evidence_summary.execution_evidence.artifact_count} locale={locale} />
        </div>
        {field.evidence_summary.execution_evidence.status !== "AVAILABLE" ? (
          <ProductStateBlock kind={field.evidence_summary.execution_evidence.status === "LIMITED" ? "degraded" : "unavailable"} surface="customer" title={t(COPY.executionEvidenceUnavailable, locale)} description={t(COPY.executionEvidenceBoundary, locale)} />
        ) : null}
      </ProductSectionCard>

      <div className="customerWorkspaceTwoColumn">
        <ProductSectionCard title={t(COPY.outcomes, locale)} status={<ProductStatusBadge status={badgeStatus(field.observed_outcomes.status)} label={collectionLabel(field.observed_outcomes.status, locale)} />}>
          {field.observed_outcomes.status !== "AVAILABLE" ? (
            <ProductStateBlock kind={field.observed_outcomes.status === "LIMITED" ? "degraded" : "unavailable"} surface="customer" title={t(COPY.unavailableCollection, locale)} />
          ) : field.observed_outcomes.items.length === 0 ? (
            <ProductEmptyState surface="customer" title={t(COPY.emptyCollection, locale)} />
          ) : (
            <div className="customerWorkspaceList">
              {field.observed_outcomes.items.map((item) => (
                <article className="customerWorkspaceListItem" key={item.outcome_ref}>
                  <div><strong>{item.display_summary}</strong><small>{formatTime(item.observed_at, locale)}</small></div>
                  <ProductStatusBadge status={item.attribution_state === "ESTABLISHED" ? "available" : item.attribution_state === "NOT_ESTABLISHED" ? "partial" : "unavailable"} label={item.attribution_state === "ESTABLISHED" ? t(COPY.established, locale) : item.attribution_state === "NOT_ESTABLISHED" ? t(COPY.notEstablished, locale) : t(COPY.unavailable, locale)} />
                </article>
              ))}
            </div>
          )}
        </ProductSectionCard>

        <ProductSectionCard title={t(COPY.history, locale)} status={<ProductStatusBadge status={badgeStatus(field.history_summary.status)} label={collectionLabel(field.history_summary.status, locale)} />}>
          <div className="customerWorkspaceFacts">
            <div><dt>{t(COPY.history, locale)}</dt><dd>{collectionLabel(field.history_summary.status, locale)}</dd></div>
            <div><dt>{t(COPY.observedAt, locale)}</dt><dd>{formatTime(field.history_summary.latest_event_at, locale)}</dd></div>
          </div>
        </ProductSectionCard>
      </div>

      <ProductSectionCard title={t(COPY.capabilities, locale)} status={<ProductStatusBadge status={badgeStatus(field.capability_availability.status)} label={collectionLabel(field.capability_availability.status, locale)} />}>
        {field.capability_availability.status !== "AVAILABLE" ? (
          <ProductStateBlock kind={field.capability_availability.status === "LIMITED" ? "degraded" : "unavailable"} surface="customer" title={t(COPY.unavailableCollection, locale)} />
        ) : field.capability_availability.items.length === 0 ? (
          <ProductEmptyState surface="customer" title={t(COPY.emptyCollection, locale)} />
        ) : (
          <div className="customerWorkspaceList">
            {field.capability_availability.items.map((item) => (
              <article className="customerWorkspaceListItem" key={item.capability_id}>
                <strong>{t(COPY.capabilityItem, locale)}</strong>
                <ProductStatusBadge status={item.customer_state === "AVAILABLE" ? "available" : item.customer_state === "LIMITED" ? "partial" : item.customer_state === "PREVIEW" ? "future" : "unavailable"} label={item.customer_state === "AVAILABLE" ? t(COPY.available, locale) : item.customer_state === "LIMITED" ? t(COPY.limited, locale) : item.customer_state === "PREVIEW" ? t(COPY.preview, locale) : t(COPY.notYetAvailable, locale)} />
              </article>
            ))}
          </div>
        )}
      </ProductSectionCard>
    </ProductPageShell>
  );
}
