import React from "react";
import { Link, useParams } from "react-router-dom";
import { useSession } from "../../../auth/useSession";
import ErrorState from "../../../components/common/ErrorState";
import SectionSkeleton from "../../../components/common/SectionSkeleton";
import {
  acceptWorkAssignment,
  arriveWorkAssignment,
  fetchWorkAssignmentDetail,
  submitWorkAssignment,
  type WorkAssignmentItem,
} from "../../../api/humanAssignments";
import { ApiError } from "../../../api/client";
import { fetchTaskTrajectory, fetchOperationDetail, type OperationDetailResponse } from "../../../api/operations";
const ALLOW_SUBMIT_FROM_ACCEPTED = /^(1|true|yes|on)$/i.test(String((globalThis as any)?.__GEOX_CONFIG__?.WORK_ASSIGNMENT_ALLOW_SUBMIT_FROM_ACCEPTED ?? ""));

function formatWindow(startTs?: number, endTs?: number): string {
  if (!startTs || !endTs) return "-";
  const start = new Date(startTs).toLocaleString("zh-CN", { hour12: false });
  const end = new Date(endTs).toLocaleString("zh-CN", { hour12: false });
  return `${start} ~ ${end}`;
}

function safeJsonText(data: unknown): string {
  if (!data) return "{}";
  try {
    return JSON.stringify(data, null, 2);
  } catch {
    return "{}";
  }
}


function parseApiErrorCode(error: unknown): string {
  if (!(error instanceof ApiError) || !error.bodyText) return "";
  try {
    const payload = JSON.parse(error.bodyText);
    return String(payload?.error ?? "").trim().toUpperCase();
  } catch {
    return "";
  }
}

function parseApiFieldErrors(error: unknown): Array<{ field: string; code: string; message: string }> {
  if (!(error instanceof ApiError) || !error.bodyText) return [];
  try {
    const payload = JSON.parse(error.bodyText);
    return Array.isArray(payload?.field_errors) ? payload.field_errors : [];
  } catch {
    return [];
  }
}

function getAssignmentFriendlyError(error: unknown, fallback: string): string {
  const errorCode = parseApiErrorCode(error);
  if (errorCode === "INVALID_STATUS_TRANSITION") {
    return "任务状态已变化，正在刷新最新状态";
  }
  if (errorCode === "CONFLICT") {
    return "任务状态已变化，正在刷新最新状态";
  }
  if (errorCode === "ASSIGNMENT_EXPIRED") {
    return "任务已超时，无法继续该动作";
  }
  return fallback;
}

export default function HumanAssignmentDetailPage(): React.ReactElement {
  const { assignmentId = "" } = useParams();
  const {role} = useSession();
  const ownWork = role === "operator" || role === "executor";
  const [loading, setLoading] = React.useState<boolean>(true);
  const [submitting, setSubmitting] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string>("");
  const [notice, setNotice] = React.useState<string>("");
  const [item, setItem] = React.useState<WorkAssignmentItem | null>(null);
  const [trajectory, setTrajectory] = React.useState<any | null>(null);
  const [operation, setOperation] = React.useState<OperationDetailResponse | null>(null);
  const [note, setNote] = React.useState<string>("");
  const [actualSeedCount, setActualSeedCount] = React.useState<string>("");
  const [actualCompletion, setActualCompletion] = React.useState<string>("");
  const [recordedStart, setRecordedStart] = React.useState<{assignmentId: string; ts: number} | null>(null);
  const [declaredStart, setDeclaredStart] = React.useState<string>("");
  const [declaredLabor, setDeclaredLabor] = React.useState<string>("");
  const candidateSeedCount = (item?.own_task?.parameters as {seed_count?: unknown} | undefined)?.seed_count;
  const fopSeedPlan = ownWork && /^fop_measure_[0-9a-f]{64}$/.test(item?.origin_ref_id ?? "") && item?.own_task?.action_type === "SEED" && typeof candidateSeedCount === "number" && Number.isSafeInteger(candidateSeedCount) && candidateSeedCount > 0 ? candidateSeedCount : null;
  const ordinaryOwnWork = ownWork && fopSeedPlan === null;
  const exactStart = recordedStart?.assignmentId === item?.assignment_id ? recordedStart?.ts : undefined;
  const [exceptionType, setExceptionType] = React.useState<string>("NONE");
  const [declaredOutcome, setDeclaredOutcome] = React.useState<"" | "executed" | "not_executed">("");
  const [exceptionCode, setExceptionCode] = React.useState<string>("");
  const [coverageKind, setCoverageKind] = React.useState<"field" | "point" | "manual">("field");
  const [coverageRef, setCoverageRef] = React.useState<string>("");
  const [durationMinutes, setDurationMinutes] = React.useState<number>(10);
  const [workerCount, setWorkerCount] = React.useState<number>(1);
  const [fuelLiters, setFuelLiters] = React.useState<string>("");
  const [electricKwh, setElectricKwh] = React.useState<string>("");
  const [waterLiters, setWaterLiters] = React.useState<string>("");
  const [chemicalMl, setChemicalMl] = React.useState<string>("");
  const [consumableName, setConsumableName] = React.useState<string>("");
  const [consumableAmount, setConsumableAmount] = React.useState<string>("");
  const [consumableUnit, setConsumableUnit] = React.useState<string>("");
  const [evidenceRefsText, setEvidenceRefsText] = React.useState<string>("");
  const [fieldErrors, setFieldErrors] = React.useState<Array<{ field: string; code: string; message: string }>>([]);

  const reload = React.useCallback(async () => {
    if (!assignmentId) return;
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const assignment = await fetchWorkAssignmentDetail(assignmentId);
      setItem(assignment);
      if (ownWork) {
        // The scoped assignment response is the source of own-task details.
        // Do not request manager-wide trajectory/operation data.
        setTrajectory(null);
        setOperation(null);
      } else if (assignment?.act_task_id) {
        const trajRes = await fetchTaskTrajectory(assignment.act_task_id);
        setTrajectory(trajRes?.payload ?? null);
        const operationPlanId = String(trajRes?.payload?.operation_plan_id ?? "");
        if (operationPlanId) {
          const op = await fetchOperationDetail(operationPlanId);
          setOperation(op);
        } else {
          setOperation(null);
        }
      }
    } catch (err: any) {
      setError(String(err?.message ?? "加载失败"));
    } finally {
      setLoading(false);
    }
  }, [assignmentId, ownWork]);

  const shouldForceRefreshForError = React.useCallback((err: unknown): boolean => {
    const code = parseApiErrorCode(err);
    return code === "INVALID_STATUS_TRANSITION" || code === "CONFLICT";
  }, []);

  const applyActionError = React.useCallback(async (err: unknown, fallback: string): Promise<void> => {
    setError(getAssignmentFriendlyError(err, fallback));
    if (shouldForceRefreshForError(err)) {
      await reload();
    }
  }, [reload, shouldForceRefreshForError]);

  React.useEffect(() => {
    setActualSeedCount("");
    setActualCompletion("");
    setRecordedStart(null);
    setDeclaredStart("");
    setDeclaredLabor("");
    setDeclaredOutcome("");
    void reload();
  }, [reload]);

  React.useEffect(() => {
    const fallbackRef = String(item?.own_task?.field_id ?? operation?.field_id ?? trajectory?.field_id ?? "").trim();
    if (!coverageRef && fallbackRef) setCoverageRef(fallbackRef);
  }, [coverageRef, item?.own_task?.field_id, operation?.field_id, trajectory?.field_id]);

  const handleAccept = async (): Promise<void> => {
    if (!item) return;
    setSubmitting(true);
    setNotice("");
    try {
      await acceptWorkAssignment(item.assignment_id);
      setNotice("已接单");
      await reload();
    } catch (err: any) {
      await applyActionError(err, String(err?.message ?? "接单失败"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleArrive = async (): Promise<void> => {
    if (!item) return;
    setSubmitting(true);
    setNotice("");
    try {
      const result = await arriveWorkAssignment(item.assignment_id);
      const at = Date.parse(result.changed_at ?? "");
      // Only the original acknowledged start response for this own task
      // is used. updated_ts_ms can also be changed by reassignment.
      if (ownWork && result.ok && result.assignment_id === item.assignment_id && Number.isSafeInteger(at)) {
        setRecordedStart({assignmentId: item.assignment_id, ts: at});
      }
      setNotice("已更新为执行中");
      await reload();
    } catch (err: any) {
      await applyActionError(err, String(err?.message ?? "更新状态失败"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (): Promise<void> => {
    if (!item) return;
    setSubmitting(true);
    setNotice("");
    setError("");
    setFieldErrors([]);
    const now = Date.now();
    try {
      if (!coverageRef.trim()) {
        setFieldErrors([{ field: "execution_coverage.ref", code: "REQUIRED", message: "覆盖范围引用不能为空" }]);
        setError("请填写覆盖范围引用（如 field_id/网格编码）");
        return;
      }
      if (exceptionType !== "NONE" && !exceptionCode.trim()) {
        setFieldErrors([{ field: "exception.code", code: "REQUIRED", message: "存在异常时必须填写异常码" }]);
        setError("存在异常时必须填写异常码");
        return;
      }
      if (ordinaryOwnWork && exceptionType !== "NONE" && !declaredOutcome) {
        setError("有异常时请确认本次实际作业结果。");
        return;
      }
      const seedActual = actualSeedCount.trim() === "" ? null : Number(actualSeedCount);
      const endTs = ownWork && actualCompletion ? Date.parse(actualCompletion) : now;
      const ownStart = exactStart ?? (declaredStart ? Date.parse(declaredStart) : NaN);
      const actualSpan = Math.max(1, Math.ceil((endTs - ownStart) / 60000));
      const ownLabor = declaredLabor.trim() ? Number(declaredLabor) : actualSpan;
      if (ordinaryOwnWork && (!Number.isSafeInteger(ownStart) || !Number.isSafeInteger(endTs) || ownStart > endTs || endTs > now || !Number.isSafeInteger(ownLabor) || ownLabor < 1 || ownLabor > 1440 || ownLabor > actualSpan)) {
        setError("请确认实际开始、完成时间及工时；未取得原开始记录时须如实补报。");
        return;
      }
      if (fopSeedPlan !== null && (seedActual === null || !Number.isSafeInteger(seedActual) || seedActual < 0 || seedActual > fopSeedPlan || (seedActual === 0 && exceptionType === "NONE"))) {
        setFieldErrors([{ field: "observed_parameters.seed_count", code: "INVALID_VALUE", message: "请填写本人实际播种粒数；未执行须填写异常" }]);
        setError("实际播种粒数必须如实填写，不能用计划量代替。");
        return;
      }
      if (fopSeedPlan !== null && (item.status !== "ARRIVED" || !Number.isSafeInteger(item.updated_ts_ms) || !Number.isSafeInteger(endTs) || item.updated_ts_ms > endTs || endTs > now)) {
        setError("请先确认到场，实际完成时间须在到场后、当前时间以前。");
        return;
      }
      const toMaybeNumber = (v: string): number | undefined => {
        if (!v.trim()) return undefined;
        const n = Number(v);
        return Number.isFinite(n) ? n : undefined;
      };
      const manualEvidenceRefs = evidenceRefsText
        .split("\n")
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, 50)
        .map((ref) => ({ kind: "manual_ref", ref }));
      const consumableAmountNum = toMaybeNumber(consumableAmount);
      if (consumableName.trim() && consumableAmountNum == null) {
        setFieldErrors([{ field: "resource_usage.consumables[0].amount", code: "INVALID_NUMBER", message: "耗材数量必须是有效数字" }]);
        setError("耗材数量必须是有效数字");
        return;
      }
      const consumables = consumableName.trim() && consumableAmountNum != null
        ? [{ name: consumableName.trim(), amount: consumableAmountNum, unit: consumableUnit.trim() || undefined }]
        : [];
      if (fopSeedPlan !== null && seedActual !== null) consumables.push({name:"种子",amount:seedActual,unit:"SEEDS"});
      const structuredUsage = {
        fuel_l: toMaybeNumber(fuelLiters),
        electric_kwh: toMaybeNumber(electricKwh),
        water_l: toMaybeNumber(waterLiters),
        chemical_ml: toMaybeNumber(chemicalMl),
        consumables,
      };
      const hasStructuredUsage =
        structuredUsage.fuel_l != null ||
        structuredUsage.electric_kwh != null ||
        structuredUsage.water_l != null ||
        structuredUsage.chemical_ml != null ||
        structuredUsage.consumables.length > 0;
      if (!hasStructuredUsage) {
        setFieldErrors([{ field: "resource_usage", code: "REQUIRED", message: "请至少填写一项耗材/能耗字段" }]);
        setError("请至少填写一项耗材/能耗字段，不能仅提交文本备注");
        return;
      }
      if (manualEvidenceRefs.length < 1) {
        setFieldErrors([{ field: "logs_refs", code: "REQUIRED", message: "请至少填写一条已有证据引用" }]);
        setError("请至少填写一条已有证据引用");
        return;
      }
      await submitWorkAssignment(item.assignment_id, {
        execution_time: {
          start_ts: fopSeedPlan !== null ? item.updated_ts_ms : ordinaryOwnWork ? ownStart : Number(trajectory?.start_ts ?? now - 10 * 60 * 1000),
          end_ts: endTs,
        },
        execution_coverage: {
          kind: coverageKind,
          ref: coverageRef.trim(),
        },
        labor: {
          duration_minutes: fopSeedPlan !== null ? Math.max(1, Math.ceil((endTs - item.updated_ts_ms) / 60000)) : ordinaryOwnWork ? ownLabor : Math.max(1, Math.round(durationMinutes)),
          worker_count: workerCount,
        },
        resource_usage: structuredUsage,
        exception: {
          type: exceptionType,
          code: exceptionCode.trim() || undefined,
          detail: note.trim() || undefined,
        },
        location_summary: {
          geohash: trajectory?.geohash ? String(trajectory.geohash) : undefined,
          path_points: Array.isArray(trajectory?.points) ? trajectory.points.length : undefined,
          distance_m: Number(trajectory?.distance_m ?? 0) || undefined,
          remark: note.trim() || undefined,
        },
        // This entry has no admitted photo custody/byte-upload port. Only
        // existing references are declared; no client-generated object keys.
        observed_parameters: ownWork ? (fopSeedPlan !== null ? {seed_count: seedActual} : {}) : {note},
        logs_refs: manualEvidenceRefs,
        status: (fopSeedPlan !== null && seedActual === 0) || (ordinaryOwnWork && exceptionType !== "NONE" && declaredOutcome === "not_executed") ? "not_executed" : "executed",
      });
      setNotice("提交成功");
      await reload();
    } catch (err: any) {
      setFieldErrors(parseApiFieldErrors(err));
      await applyActionError(err, String(err?.message ?? "提交失败"));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <SectionSkeleton kind="detail" />;
  if (error && !item) return <ErrorState title="任务详情不可用" message={error} onRetry={() => void reload()} />;
  if (!item) return <ErrorState title="任务不存在" message="请返回列表重试" onRetry={() => void reload()} />;

  const taskTitle = operation?.program_name ? `${operation.program_name} / 人工执行` : `人工任务 ${item.assignment_id}`;
  const fieldLabel = item.own_task?.field_id || operation?.field_name || operation?.field_id || trajectory?.field_id || "-";
  const actionType = String(item.own_task?.action_type ?? operation?.task?.action_type ?? operation?.plan?.action_type ?? "未知动作");
  const parameterPayload = item.own_task?.parameters ?? operation?.task?.parameters ?? operation?.task?.parameter_json ?? operation?.plan?.parameters ?? {};
  const windowLabel = formatWindow(Number(item.own_task?.time_window_start_ts ?? trajectory?.start_ts ?? 0), Number(item.own_task?.time_window_end_ts ?? trajectory?.end_ts ?? 0));
  const fallbackContext = item.fallback_context ?? null;

  return (
    <div className="productPage">
      <section className="card sectionBlock">
        <div className="sectionHeader">
          <div>
            <div className="eyebrow">GEOX / 人工执行详情</div>
            <h1 className="pageTitle">{taskTitle}</h1>
            <div className="pageLead">按任务信息执行并提交回执。</div>
          </div>
          <div className="row">
            <Link className="btn" to="/human-assignments">返回列表</Link>
            <button className="btn" onClick={() => void reload()} disabled={submitting}>刷新</button>
          </div>
        </div>
      </section>

      <section className="card section" style={{ marginTop: 16 }}>
        <div className="kv"><span className="k">任务标题</span><span className="v">{taskTitle}</span></div>
        <div className="kv"><span className="k">地块</span><span className="v">{fieldLabel}</span></div>
        <div className="kv"><span className="k">时间窗</span><span className="v">{windowLabel}</span></div>
        <div className="kv"><span className="k">动作类型</span><span className="v">{actionType}</span></div>
        <div className="kv"><span className="k">接单截止</span><span className="v">{item.accept_deadline_ts ? new Date(item.accept_deadline_ts).toLocaleString("zh-CN", { hour12: false }) : "-"}</span></div>
        <div className="kv"><span className="k">到场截止</span><span className="v">{item.arrive_deadline_ts ? new Date(item.arrive_deadline_ts).toLocaleString("zh-CN", { hour12: false }) : "-"}</span></div>
        <div className="kv"><span className="k">超时时间</span><span className="v">{item.expired_ts ? new Date(item.expired_ts).toLocaleString("zh-CN", { hour12: false }) : "-"}</span></div>
        <div className="kv"><span className="k">超时原因</span><span className="v">{item.expired_reason || "-"}</span></div>
        <div className="kv"><span className="k">来源</span><span className="v">{item.origin_type === "auto_fallback" ? "自动转人工" : "人工派发"}</span></div>
        <div className="kv"><span className="k">转人工原因</span><span className="v">{fallbackContext?.reason_message || fallbackContext?.reason_code || "-"}</span></div>
        <div className="kv"><span className="k">失败重试</span><span className="v">{fallbackContext?.retry_count != null || fallbackContext?.max_retries != null ? `${fallbackContext?.retry_count ?? "-"} / ${fallbackContext?.max_retries ?? "-"}` : "-"}</span></div>
        <div className="kv"><span className="k">触发条件</span><span className="v">{Array.isArray((fallbackContext as any)?.takeover_conditions) && (fallbackContext as any).takeover_conditions.length ? (fallbackContext as any).takeover_conditions.join(" / ") : "-"}</span></div>
        <div className="kv"><span className="k">设备状态</span><span className="v">{fallbackContext?.device?.status || "-"}</span></div>
        <div className="kv"><span className="k">设备标识</span><span className="v">{fallbackContext?.device?.device_name || fallbackContext?.device?.device_id || "-"}</span></div>
        <div className="kv" style={{ alignItems: "flex-start" }}>
          <span className="k">操作参数</span>
          <pre className="v" style={{ margin: 0, whiteSpace: "pre-wrap" }}>{safeJsonText(parameterPayload)}</pre>
        </div>
        {fallbackContext ? (
          <div className="kv" style={{ alignItems: "flex-start" }}>
            <span className="k">失败上下文</span>
            <pre className="v" style={{ margin: 0, whiteSpace: "pre-wrap" }}>{safeJsonText(fallbackContext)}</pre>
          </div>
        ) : null}
      </section>

      <section className="card section" style={{ marginTop: 16 }}>
        <h3 className="h3">执行提交</h3>
        {fopSeedPlan !== null ? <div className="row" style={{ marginTop: 12 }}>
          <label style={{ minWidth: 80 }} htmlFor="fop-seed-actual">实际播种（粒）</label>
          <input id="fop-seed-actual" className="input" type="number" min={0} max={fopSeedPlan} step={1} value={actualSeedCount} onChange={(e) => setActualSeedCount(e.target.value)} placeholder="本人实际完成粒数" />
          <span className="muted">计划 {fopSeedPlan} 粒；未播种请填 0 并说明异常。</span>
          <label htmlFor="fop-seed-completed">实际完成时间（补报时填写）</label>
          <input id="fop-seed-completed" className="input" type="datetime-local" step="0.001" value={actualCompletion} onChange={(e) => setActualCompletion(e.target.value)} />
          <span className="muted">留空表示现在完成并提交。</span>
        </div> : null}
        {ordinaryOwnWork ? <div className="row" style={{ marginTop: 12 }}>
          {exactStart !== undefined ? <span className="muted">已记录开始：{new Date(exactStart).toLocaleString("zh-CN", {hour12:false})}</span> : <>
            <label htmlFor="own-work-started">实际开始时间（未取得原记录时补报）</label>
            <input id="own-work-started" className="input" type="datetime-local" step="0.001" value={declaredStart} onChange={e=>setDeclaredStart(e.target.value)} />
          </>}
          <label htmlFor="own-work-completed">实际完成时间（补报时填写）</label>
          <input id="own-work-completed" className="input" type="datetime-local" step="0.001" value={actualCompletion} onChange={e=>setActualCompletion(e.target.value)} />
          <span className="muted">留空表示现在完成并提交；如有停工，可补报实际工时。</span>
        </div> : null}
        <p className="muted" style={{ marginTop: 8 }}>本入口尚不支持上传照片原件，请填写已有证据引用。GEOX 不会把本地文件名当作已保存的图片。</p>

        <div className="row" style={{ marginTop: 12 }}>
          <label style={{ minWidth: 80 }}>覆盖范围</label>
          <select className="input" value={coverageKind} onChange={(e) => setCoverageKind(e.target.value as "field" | "point" | "manual")}>
            <option value="field">田块</option>
            <option value="point">点位</option>
            <option value="manual">人工范围</option>
          </select>
          <input
            className="input"
            placeholder="覆盖范围引用（必填）"
            value={coverageRef}
            onChange={(e) => setCoverageRef(e.target.value)}
          />
        </div>

        <div className="row" style={{ marginTop: 12 }}>
          <label style={{ minWidth: 80 }}>异常类型</label>
          <select className="input" value={exceptionType} onChange={(e) => {setExceptionType(e.target.value); setDeclaredOutcome("");}}>
            <option value="NONE">无异常</option>
            <option value="WEATHER">天气</option>
            <option value="MACHINE">设备异常</option>
            <option value="MATERIAL_SHORTAGE">耗材不足</option>
            <option value="SAFETY">安全风险</option>
            <option value="FIELD_BLOCKED">地块阻塞</option>
            <option value="OTHER">其他</option>
          </select>
          <input
            className="input"
            placeholder="异常码（可选）"
            value={exceptionCode}
            onChange={(e) => setExceptionCode(e.target.value)}
          />
        </div>

        {ordinaryOwnWork && exceptionType !== "NONE" ? <div className="row" style={{marginTop:12}}>
          <label htmlFor="own-work-outcome">实际作业结果</label>
          <select id="own-work-outcome" className="input" value={declaredOutcome} onChange={e=>setDeclaredOutcome(e.target.value as ""|"executed"|"not_executed")}>
            <option value="">请选择实际结果</option>
            <option value="executed">有实际作业（异常或部分完成如实说明）</option>
            <option value="not_executed">未开展作业</option>
          </select>
          <span className="muted">提交未执行不代表完成或效果成立，消耗仍按实际反馈。</span>
        </div> : null}
        <div className="row" style={{ marginTop: 12 }}>
          <label style={{ minWidth: 80 }}>工时/人力</label>
          {fopSeedPlan !== null ? <span className="muted">工时按已记录的开始与实际完成时间计算</span> : ordinaryOwnWork ? <input className="input" type="number" min={1} max={1440} value={declaredLabor} onChange={e=>setDeclaredLabor(e.target.value)} placeholder="实际工时(分钟，停工时填写)" /> : <input className="input" type="number" min={1} max={1440} value={durationMinutes} onChange={(e) => setDurationMinutes(Math.max(1, Number(e.target.value || 1)))} placeholder="工时(分钟)" />}
          <input className="input" type="number" min={1} value={workerCount} onChange={(e) => setWorkerCount(Math.max(1, Number(e.target.value || 1)))} placeholder="人数" />
        </div>

        <div className="row" style={{ marginTop: 12 }}>
          <label style={{ minWidth: 80 }}>耗材/能耗</label>
          <input className="input" type="number" min={0} value={fuelLiters} onChange={(e) => setFuelLiters(e.target.value)} placeholder="燃油(L)" />
          <input className="input" type="number" min={0} value={electricKwh} onChange={(e) => setElectricKwh(e.target.value)} placeholder="电耗(kWh)" />
          <input className="input" type="number" min={0} value={waterLiters} onChange={(e) => setWaterLiters(e.target.value)} placeholder="水耗(L)" />
          <input className="input" type="number" min={0} value={chemicalMl} onChange={(e) => setChemicalMl(e.target.value)} placeholder="药剂(ml)" />
        </div>

        <div className="row" style={{ marginTop: 12, alignItems: "flex-start" }}>
          <label style={{ minWidth: 80, marginTop: 8 }}>耗材条目</label>
          <input className="input" value={consumableName} onChange={(e) => setConsumableName(e.target.value)} placeholder="耗材名称（选填）" />
          <input className="input" type="number" min={0} value={consumableAmount} onChange={(e) => setConsumableAmount(e.target.value)} placeholder="耗材数量" />
          <input className="input" value={consumableUnit} onChange={(e) => setConsumableUnit(e.target.value)} placeholder="单位（袋/瓶/kg）" />
        </div>

        <div className="row" style={{ marginTop: 12, alignItems: "flex-start" }}>
          <label style={{ minWidth: 80, marginTop: 8 }}>证据引用</label>
          <textarea
            className="input"
            style={{ width: "100%", minHeight: 72 }}
            value={evidenceRefsText}
            onChange={(e) => setEvidenceRefsText(e.target.value)}
            placeholder="每行一条引用（如 bucket://path/to/object 或外部证据ID）"
          />
        </div>

        <div className="row" style={{ marginTop: 12, alignItems: "flex-start" }}>
          <label style={{ minWidth: 80, marginTop: 8 }}>补充说明</label>
          <textarea
            className="input"
            style={{ width: "100%", minHeight: 96 }}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="补充说明（可选，不可替代结构化字段）"
          />
        </div>

        <div className="row" style={{ marginTop: 12 }}>
          {item.status === "ASSIGNED" ? <button className="btn" onClick={() => void handleAccept()} disabled={submitting}>接单</button> : null}
          {item.status === "ACCEPTED" ? <button className="btn" onClick={() => void handleArrive()} disabled={submitting}>开始执行</button> : null}
          {(item.status === "ARRIVED" || (item.status === "ACCEPTED" && ALLOW_SUBMIT_FROM_ACCEPTED)) ? (
            <button className="btn primary" onClick={() => void handleSubmit()} disabled={submitting}>提交</button>
          ) : null}
          <span className="pill">当前状态：{item.status}</span>
        </div>
        {notice ? <div className="muted" style={{ marginTop: 8 }}>{notice}</div> : null}
        {error ? <div className="muted" style={{ marginTop: 8 }}>异常：{error}</div> : null}
        {fieldErrors.length ? (
          <div className="muted" style={{ marginTop: 8 }}>
            字段错误：{fieldErrors.map((x) => `${x.field}(${x.code})`).join("；")}
          </div>
        ) : null}
      </section>
    </div>
  );
}
