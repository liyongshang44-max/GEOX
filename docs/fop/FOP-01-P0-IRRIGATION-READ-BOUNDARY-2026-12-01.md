# GEOX FOP-01 — 三项 P0 差分的可执行合同（只读设计，非施工授权）

**Decision input:** CTO \`AUTHORIZE_FOP_PHASE_01\`（现阶段仅审计、业务设计、差分准备）。  
**Exact source:** GEOX protected main \`baec23ff9867126d257bc67274fde5806f212886\`; FDW main \`29857d41dbfa7b8ac6256d53e2e490bf98115bc7\`; FDW #13 candidate \`64deb916ee60e6abab5ff1b16a6352118340f942\`，OPEN/TEST_ONLY、未合并。  
**Scope:** 单次灌溉经营事件的 **只读** 业务投影；不新建数据库、不执行 Task、不变更旧投影/科学源码，不从历史研究推导现场结论。此文件是最小实施合同/否决矩阵，**不是已部署或已运行验收的证明**。

## P0-1 — Case 与原生执行事实：只允许有权威的精确引用

### 已确认的缺陷

- GEOX \`apps/server/src/projections/program_state_v1.ts\` 的 \`recommendationRows\`、\`operationPlanRows\`、\`actTaskRows\` 允许在缺少 \`program_id\`、\`operation_plan_id\` 等显式绑定时按 field/season 等信息 fallback。该逻辑只能做旧 Program 汇总，不是单事件审计链的来源。
- FDW #13 \`src/product-service.mjs\` 已有 \`CASE\` \`id/version/content_hash\` 精确历史引用与业务决定；但没有授权的 FDW P16 Case ⇄ GEOX Operation Plan 的原生跨产品同事件锚点。相同田块、作物季、时间或人工说明 **不能补成锚点**。
- P16 \`APPROVE\` 是业务同意，不是 GEOX \`approval_decision_v1\`，不携带 \`ao_act.task.write\` 或 dispatch 权限。

### 最小只读锚点 \`FOP_CASE_LINK_V0\`（建议合同，非现存原生 Fact）

\`\`\`text
tenant_id/project_id/group_id/field_id [四元范围，精确校验]
fdw_identity_mapping_ref + mapping_version + current_field_read_grant
fdw_case_ref = {kind:"CASE",id,version,content_hash} [FDW 历史版本已查验]
fdw_decision_ref = {case_ref, decision_kind, decision_version_or_exact_history_ref}
geox_approval_request_fact_id? [原生来源]
geox_approval_decision_fact_id? [独立正式权限的来源]
geox_operation_plan_fact_id? + operation_plan_id? [原生链接]
link_provenance_ref [原生、服务端可信且当前有权消费的**同事件**绑定证据]
link_verification = EXACT_VERIFIED | UNLINKED | CONFLICT | DENIED
\`\`\`

1. 绑定由**服务端受信源读取并验证**，不得接受浏览器/经理自由文本的 \`operation_plan_id\` 即为已绑定。缺少已存在且可验证的同事件锚点时输出 \`UNLINKED\`，**不写新绑定 Fact**。
2. 只有 \`EXACT_VERIFIED\` 才允许下探 \`Approval→Plan→Task→Receipt→AsExecuted→Acceptance\`。每一环必须核对原始 Fact ID、原生关系、租户四元范围、zone、source lane 及引用权限；每一步缺失都标成该步 \`UNLINKED/UNKNOWN\`，不得继续推断下游。
3. P16 \`REJECT/DEFER\` 不要求存在执行链；显示 \`NO_ACTION_BUSINESS_DECISION\`，不能因“缺少 Task”判事件失败。P16 \`MODIFY\` 使旧 version/review/link 非当前，必须重新取得当前 Case 精确引用。
4. 同一 Case 匹配多份 Plan/Receipt 但无确定性来源 → \`CONFLICT\`；按最后修改时间、名称、field_id、season_id、Program dashboard fallback 猜一条 **禁止**。既有 \`operation_state_v1\` 是 Operation 详情读 SSOT，不是凭空生成 Case→Operation 外键的许可。
5. FDW #13 的当前 BUSINESS grant 只在 TEST_ONLY CI 中签发；未合并、未形成生产跨产品 OAuth 权限。首版读取在没有独立正式授权时返回 \`DENIED/UNAVAILABLE\`，不可偷偷复用 \`ao_act.task.write\`。

**最低验收：** 同田块两次灌溉和错作物季不串联；改 Case 版本后旧链不被继承；伪造原生 Fact ID 不绑定；真实 \`APPROVE\` 但无 Approval Request 不生成 Plan/Task；\`DEFER/REJECT\` 的业务结论能独立展示。

## P0-2 — Outcome：执行、验收、农业变化是三个独立值

### 已确认的缺陷

- \`acceptance_result_v1\` 的 PASS 只回答执行是否符合验收规则。\`program_feedback_v1.ts\` 的 ON_TRACK/稳定执行与 \`program_efficiency_v1.ts\` 分数不能代表田间发生积极变化。
- \`water_response_verification_from_acceptance_v1.ts\` 有严格的 Acceptance/AsExecuted/前后状态/时序门与 \`RESPONDED/PARTIAL_RESPONSE/NO_RESPONSE_OBSERVED/NOT_VERIFIABLE/CONFLICTING_EVIDENCE\` 判定；**但其“前后状态”是状态对象/估计值，不能仅凭 input_status=OK 自动证明现场实测、适宜深度与空间代表性**。
- \`docs/twin_kernel/OUTCOME_ROI_BOUNDARY_GATE_CONTRACT_V0.json\` 明写 P27 \`controlled_fixture_gate\`，不是生产 Outcome endpoint；\`OUTCOME_REVIEW_PAYLOAD_SCHEMA_V0.json\` 禁止因果、产量、利润或经营优化声明。

### 投影分区（只读，不新增 Outcome 引擎）

\`\`\`text
execution = NOT_STARTED | INTENT_ONLY | REPORTED | EVIDENCE_VERIFIED | UNKNOWN
  + {receipt_ref?, as_executed_ref?, source_lane, human_or_device_or_simulated}
acceptance = PASS | FAIL | PARTIAL | NEEDS_REVIEW | INSUFFICIENT_EVIDENCE | UNKNOWN
  + {acceptance_fact_id?, policy_ref?, formal_source_lane?}
outcome = PENDING_MEASUREMENT | UNKNOWN | INSUFFICIENT_MEASUREMENT |
          CONFLICTING_EVIDENCE | OBSERVED_CHANGE | OBSERVED_NO_CHANGE
  + {pre_measurement_refs[], post_measurement_refs[], native_water_response_ref?,
     observation_window, scope/depth/unit, limitations[]}
agronomic_causal_effect = NOT_ESTABLISHED [FOP-01 immutable]
\`\`\`

- \`OBSERVED_CHANGE\` 仅表示在合格且可比的证据下观测到变化，不代表“灌溉导致改变”，更不表示产量、利润或干预效果。不能把原生 \`RESPONDED\` 不经观察数据门自动改称“目标达成”。
- Outcome 证据必备：明确的事件前目标/基线时间与内容、可追溯 **观测源**、前后时间窗及顺序、field/zone/depth/units 对齐、数据使用与显示授权、采样空间代表性以及质量门。任何一项缺失保持 \`UNKNOWN/INSUFFICIENT_MEASUREMENT\`；若后测尚未到期为 \`PENDING_MEASUREMENT\`。
- 明确区分 \`observed_at\`（田间采集）与 \`computed_at\`（状态模型出结果）；后者不能替代前者。研究归档的 6 组/1296点和历史 T13 32项不得作为当前田块灌前/灌后实测。
- 原生 \`water_response_verification_v1\` 仅作为一个有边界的来源引用，不触发其写 POST；P27 Outcome Review 亦不在只读 GET 中启动/写入。
- 缺少执行时可以得到合法的业务 \`DEFER\`，Outcome \`PENDING/UNKNOWN\`，不能强迫产生作业或正向结果。

**最低验收：** Receipt 显示实际 20 mm 且 Acceptance PASS，但无合格前后实测 → Outcome \`UNKNOWN\`；同样输入有前后观测但采样深度不一致 → \`INSUFFICIENT_MEASUREMENT\`；只是 MCFT forecast delta → \`UNKNOWN\`；正式时序可比观测 → 最多 \`OBSERVED_CHANGE\`，\`agronomic_causal_effect\` 仍为 \`NOT_ESTABLISHED\`。

## P0-3 — 成本：无数据、真实零值、可溯源实际值必须严格分开

### 已确认的缺陷

- \`program_cost_v1.ts\` 对不存在的费用初始化 \`total_cost:0\`，\`num(null/undefined/NaN)\` fallback 到 0，\`resource_usage_totals\` 所有品类默认 0。
- \`programs_core_v1.ts\` 的 \`POST .../resource-usage\` 使用 \`Number(... ?? 0)||0\`，缺失数值入库即变成 0；存量这种记录的**真实缺失状态已不可从该数字逆推出**。
- \`domain/agronomy/cost_model.ts\` 采用硬编码演示单价，不具备票据、地区、币种和适用日期证明。旧 Program \`total_cost\` 是**兼容性聚合**，不是本次灌溉事件的正式实际成本。

### 首版事件费用读合同

五类桶：\`WATER, ENERGY, LABOR, EQUIPMENT, OTHER\`。每桶：

\`\`\`text
basis_status = NO_RECORD | UNKNOWN | MEASURED_ZERO | RECORDED_ACTUAL | CONFLICT
value = number|null [NO_RECORD/UNKNOWN/CONFLICT 必须为 null]
source_fact_id, source_record_id, source_type, source_lane, provenance_ref
quantity, unit, unit_price, currency, price_effective_at, actual_amount
measurement_or_invoice_at, evidence_refs[], limitations[]
\`\`\`

- \`NO_RECORD\` = 根本没有原始账目/计量；\`UNKNOWN\` = 有记录但不足以证明完整、可信计量或来源；\`MEASURED_ZERO\` 必须有**可信计量零值的原始证据**，不能由 null/missing/0 转换；\`RECORDED_ACTUAL\` 必须可核对原始计量/票据和单位币种；\`CONFLICT\` 代表重复、金额相抵、口径冲突或币种/范围混杂且不可解。
- \`source:"manual"\` 的自报数字不能自动作为可信水表、电表读数；仅可标记 \`REPORTED_UNVERIFIED/UNKNOWN\`。缺少 source evidence 的历史“0”一律不得证明 \`MEASURED_ZERO\`。
- \`actual_total\` 只有**要求覆盖的桶**都有被认可的来源、相同币种/一致核算期间且没有重复费用时才是数字；否则 **\`null\` + \`UNKNOWN/INCOMPLETE\`**，可以单独显示 “已核实部分金额”，但不能称总成本。
- \`budget_variance\` 仅在预算版本、币种、期间与总成本完整匹配时计算，否则 null。不得从一次灌溉推断 yield uplift、利润、ROI 或节水的因果归属。
- 前端不得读取旧 Program \`total_cost:0\` 直接作为正式经营事件实耗；旧投影保持兼容，不在未经授权时直接重写或迁移历史 facts。

**最低验收：** 无用水事实=NO_RECORD/null，明确签名水表零读数=MEASURED_ZERO/0，只有手工 \`water_l:0\`=UNKNOWN/null，能源缺失时总额 null，USD+CNY 混币总额 null，重复发票不重复累加，演示单价不进入实际金额。

## 只读最小读对象 \`FOP_IRRIGATION_EVENT_READ_V0\`（建议形状）

\`\`\`json
{
  "schema_version":"fop_irrigation_event_read_v0",
  "scope":{"tenant_id":"...","project_id":"...","group_id":"...","field_id":"..."},
  "case":{"source":"FDW_P16_TEST_ONLY","id":"...","version":1,"content_hash":"..."},
  "case_link":{"status":"UNLINKED","provenance_ref":null},
  "business_decision":{"kind":"DEFER","authoritative_for_execution":false},
  "science":{"mode":"HISTORICAL_RESEARCH_ONLY","current_observed_root_zone":"HOLD"},
  "operation":{"operation_plan_id":null,"task_id":null,"receipt_fact_id":null},
  "execution":{"status":"NOT_STARTED","source_lane":"NONE"},
  "acceptance":{"verdict":"UNKNOWN","source_fact_id":null},
  "outcome":{"status":"PENDING_MEASUREMENT","agronomic_causal_effect":"NOT_ESTABLISHED",
             "pre_measurement_refs":[],"post_measurement_refs":[]},
  "cost":{"basis_status":"UNKNOWN","total_actual_cost":null,"currency":null,
          "required_buckets":["WATER","ENERGY","LABOR","EQUIPMENT"],"buckets":[]},
  "rights":{"production":false,"device_execution":false}
}
\`\`\`

**注意：上面的 JSON 是合同设计示例，不是某个真实事件的快照。** 正式只读服务从 FDW/GEOX 有权消费的源记录中计算，不能相信客户自己提供的 \`rights\` 字段或精确链接。

## 现有工程复用点与实施差分

**保持不改**：\`program_state_v1.ts\` 旧汇总、\`program_cost_v1.ts\` 旧兼容视图、原有审批/Plan/Task/Receipt/Acceptance/WaterResponse/P27–P30 合同、MCFT、B-Line、参考田块研究。新消费者不依赖 legacy \`/api/v1/customer/*\`，只通过治理的 \`/api/product/v1/*\`。

**建议下一轮 CTO 授权的最多四个生产文件/一组测试**：

1. \`apps/server/src/product_projection/customer/irrigation_outcome_case_v1.ts\` **新增** 纯只读 join+权限+UNKNOWN 映射（唯一新领域投影，禁止写）。
2. \`apps/server/src/routes/product_v1.ts\` **小修改** GET \`/api/product/v1/fields/:fieldRef/irrigation-events/:caseId\`，复用 Product read scope、字段显示权及标准拒绝响应；只能在跨库授权就绪时读取 FDW。
3. \`apps/web/src/api/irrigationOutcomeCase.ts\` **新增** 只读契约。
4. \`apps/web/src/features/manager/\` **小组件** Execution/Acceptance/Outcome/Cost 四分区，收到 401/403、撤权、scope 变化后清空所有证据。
5. \`apps/server/test/\` + \`scripts/acceptance/\` **负向验收**，不调用真实 Dispatch、Outcome/P27 写入、ROI/Field Memory 写入。

**必须先确认的权威输入**：FDW #13 是否获正式复用/合并；Keycloak \`canonical_tenant_ref\` 与 GEOX tenant/field 绑定；服务器可信“同一次事件锚点”的真实来源与读取权限。无法证明时仅能返回 \`UNLINKED\`，不能凭假造数据获得正向全链 PASS。以上输入未获授权前不修改正式身份、安全或控制面。

## 验收矩阵（下一阶段执行，当前只定义）

| ID | 输入条件 | 必须结果 |
|---|---|---|
| L01 | 两个同田块不同 Case/Plan | 不发生跨 Case 关联 |
| L02 | Case version/decision 改动 | 旧链接不是当前链接 |
| L03 | 没有确认证据锚点 | UNLINKED，不生成模拟 Task |
| L04 | 伪造来源 Fact ID / 越租户/字段 | DENIED 或 CONFLICT，禁止泄漏 |
| L05 | APPROVE 但正式审批缺失 | business approved，operation unlinked，execution none |
| L06 | DEFER/REJECT | no action 有效，不要求 receipt |
| O01 | Receipt/Acceptance PASS，后观测缺失 | outcome UNKNOWN/PENDING_MEASUREMENT |
| O02 | pre/post 为纯预测/研究计算 | outcome UNKNOWN |
| O03 | 深度、field/zone、采样时间冲突 | outcome INSUFFICIENT/CONFLICTING |
| O04 | 合格前后观测有变化 | OBSERVED_CHANGE；因果 NOT_ESTABLISHED |
| C01 | 完全无成本记录 | NO_RECORD；total null |
| C02 | 人工填 0、没有计量来源 | UNKNOWN；total null |
| C03 | 可信表计 0 + 精确零值来源 | MEASURED_ZERO；该桶 0 |
| C04 | ENERGY 或 LABOR 必要桶缺失 | total null，不以其他桶和代总额 |
| C05 | 混币/重复单据/冲突源 | CONFLICT；total null |
| S01 | GET 期间已撤权/登录到期 | 不泄漏 Case/科学/成本 |
| S02 | GET 无授权写动作 | facts/approval/task/dispatch/receipt/outcome/ROI/Memory 无增量 |
| S03 | 研究科学源，缺真实观测 | NO_PROMOTION；不创建正式推荐 |
| S04 | 页面失去授权 | 清除先前展示，不再显示旧结果 |

**STOP:** 本文件进入 CTO 的下一阶段差分裁决。当前不得将“设计中三项问题已被定界”写成“运行时三项问题已修复”；未经新授权不合并本文件，不修改生产运行代码、权限或现有数据。
