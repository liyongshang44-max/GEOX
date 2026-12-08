# GEOX R2.0 — Manager Decision Workbench 产品合同 V1

> 状态：R2_0_PRODUCT_CONTRACT_DRAFT_FOR_OWNER_REVIEW  
> 施工授权：Owner 已授权启动 R2.0 产品合同与工程准备；本文件不授权 R2.1–R2.7 源码施工。  
> 基线：GEOX protected main d25eb4225a539e62890f150e988f0cbb99427d8b；Information Hub main 7e5c49fffeee96762507351c8808d140b47492e9。  
> 边界：TEST_ONLY / PRODUCTION_HOLD。R1 已正式关闭；R3 真实设备执行保持 HOLD。

## 0. 本合同要解决的问题

R1 Observe 已将真实农业数据、客户身份、历史观测、天气预报、数字孪生和浏览器工作台连接为一个限定测试客户工作流。

R2 Decide 的目标不是再增加一个 Recommendation 页面，而是让 Principal / 农场经理能够回答：

**面对一块田地当前的状态、作物季目标、农业约束和有限资源，接下来有哪些可选行动？各自的依据、预期变化、代价、风险和不确定性是什么？谁需要作出决定、谁需要批准？最后形成了什么可追溯的经营决定？**

R2 的产品价值是把 Observe 的信息转化为可解释、可比较、可追溯的人类农业经营决定。R2 不承诺自动替经理作出最终决定，也不把模型建议提升为农业真值、批准或执行授权。

产品根方向继承 GEOX Product North Star V1：

- Principal × Land × Time。
- Observe → Understand → Decide → Approve → Act → Verify → Measure → Prove → Observe again。
- Principal 保留最终经营决定权，除非另有明确治理的授权模型。
- Product Projection 和 Product UI 不产生田间真值、农艺真值、批准、执行授权、回执、Outcome 或 Attribution。

## 1. R2 产品边界

### 1.1 R2 要交付

1. 将现有 Field Program 的经营目标、作物季、预算和约束接入决策上下文。
2. 在明确的决策时点冻结可复核的证据依据。
3. 根据动作类型、田块/区域范围、作物季、适用性、证据资格和资源约束形成候选行动。
4. 用可解释的多指标方式比较候选行动，不伪造统一收益分数。
5. 由 Principal / 经理作出选择并记录理由。
6. 按现有权威链完成独立人工审批。
7. 审批通过后最多创建 OperationPlan，状态为 CREATED。
8. 通过 FOUI 只读 Action Case 回读决定、依据、审批及计划的精确关联。

### 1.2 R2 不交付

- 不自动批准、不自动派工、不自动下发农机指令。
- 不创建 Task、Dispatch、Executor Job、Receipt 或 AsExecuted。
- 不执行 OperationPlan 状态转换，不把 CREATED 改成 READY 或 DISPATCHED。
- 不将模型预测、情景比较或 ADR 检索结果包装为已验证的田间效果。
- 不承诺真实产量、利润、因果效果或 ROI。
- 不建立新的 Land Authority、AI Authority、身份体系、审批体系、独立 Planner 平台或平行数据真相源。
- 不重开 MCFT、ADR 或 B-Line 已冻结的架构/治理专项。
- 不以 R2 产品工作为由解除 TEST_ONLY / PRODUCTION_HOLD。

## 2. 产品表面与路由归属

### 2.1 新产品表面

建立独立的 **Manager Decision Workbench（农场经理决策工作台）**。

本合同定义的目标路由：

- 决策队列：/manager/decisions
- 决策详情：/manager/decisions/:decisionRef

路由分类：NEW / R2 PRODUCT CONTRACTED / NOT IMPLEMENTED。当前 apps/web/src/app/App.tsx 没有 /manager 路由或 Manager shell；这是目标产品表面，不是已存在页面。

该路径是本合同提出的 R2 canonical route 候选。它不代表当前 App 已注册该路由，也不代表已有 Manager shell 已具备决策写权限。实现前须将此产品表面与现有 Canonical Frontend Blueprint 的角色分离规则对齐。

### 2.2 不得混用的现有产品表面

| 现有表面 | 既有职责 | R2 边界 |
|---|---|---|
| Customer Portal | 客户安全只读、报告、可追溯交付 | 继续只读；不承载经理命令 |
| Operator Runtime Console | Runtime 观察和 trace 检查 | 不改名为 Manager Decision Workbench |
| Admin Console | 治理和 readback | 不是生产控制驾驶舱 |
| 现有 /programs | Field Program 创建、读取及历史经营方案 UI | 复用领域对象；不把旧页面直接改名为 R2 |
| R1 本机 Manager Observe Pilot | 限定本机 Manager 身份、田块资料和 Observe 读取 | 是可复用身份/读取基础，不等于已存在的正式 R2 路由或决策命令工作台 |

Manager Decision Workbench 是新的产品表面，但不是新的身份或 authority domain。不得把 Customer、Operator、Admin 三个既有 shell 合并成通用后台。

## 3. 用户角色与权力边界

必须区分产品角色、身份认证和领域命令权限。界面上显示“经理”不代表服务端已授予决策或审批权限。

| 产品角色 | 产品职责 | 当前技术事实及限制 |
|---|---|---|
| Principal / 农场经理 | 确定经营目标、比较方案、作出最终经营选择 | Product North Star 定义的产品主体；不是新增 AuthRole |
| Manager 身份 | 读取被授权田块及现有 Manager 产品功能 | 当前 ManagerActionV1 仅含田块、土壤文档、作物审查相关动作，没有 DECIDE、REQUEST_APPROVAL 或 APPROVE |
| Agronomist | 农艺解释、科学适用性审查、提供专业意见 | 现有 agronomist 技术角色有 recommendation/prescription/water_response 等权限；不因此获得 approval.decide |
| Operator | 按现有权限提交候选审批请求、创建 OperationPlan | 现有 operator scope 包含 recommendation.approval_request、operation.plan.create 等；不等于 Principal 的经营决定权 |
| Approver | 对审批请求独立批准或拒绝 | 当前 approval.decide 仅允许 approver/admin；现有服务拒绝自我审批 |
| Customer | 查看被授权的客户产品投影 | FOUI / Customer Portal 只读 |
| Executor | 按单独授权执行已批准任务 | 属于 R3 / 执行链，不属于 R2 |

### 3.1 当前明确的 Manager 权限缺口

实际源码核验结果：

- AuthRole 枚举没有 manager。
- ManagerActionV1 仅有 CREATE_FIELD、UPDATE_FIELD、READ_FIELD_GEOMETRY、READ_SOIL_DOCUMENT、UPLOAD_SOIL_DOCUMENT、CONFIRM_SOIL_DOCUMENT、REQUEST_CROP_REVIEW、READ_CROP_REVIEW。
- Manager Authorizer 使用正式身份断言及精确 Land Grant；不签发或交换凭据。
- 现有 Recommendation Approval Request 命令使用 AO-ACT scope；推荐候选提交审批的特化路径要求 recommendation.approval_request。
- Approval Decision 使用 approval.decide，并要求 approver/admin。
- 现有 OperationPlan 创建路径要求 operation.plan.create，由 Operator/Admin 技术权限执行。

因此：

1. 不得把 Manager 自动映射为 admin 或 operator。
2. 不得因为 Principal 有最终经营决定权，就推断其已有 approval.decide。
3. 不得把 Principal 的方案选择与 Approver 的审批合并为一个动作。
4. 不得在浏览器隐藏按钮来替代服务端授权。
5. R2 的 Manager 决策命令必须在后续工作包中绑定现有 Principal 身份、精确 scope 和权威命令所有者；在此之前命令能力应为 NOT_AUTHORIZED / NOT_YET_AVAILABLE，而不是假装可用。
6. 本合同不新增 AuthRole、ManagerAction、token scope、grant、ACL 或身份映射。

如果同一自然人同时承担 Principal 与 Approver，仍必须分别满足现有身份/权限及 self-approval 防护；不能用同一请求者身份绕过独立审批。

## 4. Manager Decision Workbench 的核心工作流

    Principal × Land × Season
            |
            v
    Field Program / 经营目标与约束
            |
            v
    Decision-Time Basis / 决策时点依据
            |
            v
    Action Eligibility / 适用性与证据资格
            |
            v
    Candidate Actions / 候选行动
            |
            v
    Scenario Comparison / 方案比较
            |
            v
    Principal Selection / 经理选择与理由
            |
            v
    Approval Request / 独立人工审批
            |
            v
    Approval Decision / 批准或拒绝
            |
            v
    OperationPlan CREATED
            |
            v
    FOUI Action Case / 只读回读

### 4.1 决策队列

决策队列应呈现需要 Principal 处理的真实事项，例如：

- 决策等待经理选择；
- 证据不足，需要补充资料；
- 农艺适用性需要审查；
- 行动窗口即将关闭；
- 候选方案受资源 UNKNOWN / PROVISIONAL 限制；
- 决策已提交审批；
- 审批完成，待形成 OperationPlan。

队列顺序是产品展示排序，不是新的领域风险分数、农艺严重度或命令权。每条事项必须绑定到来源权威或明确的产品治理依据。没有真实事项时返回空集合；不得把“没有记录”显示成“无需行动”。

### 4.2 决策详情

每个决策详情至少分为：

1. **当前田块情况**：Field、Zone、Season、Crop、当前状态、天气及观测。
2. **决策时点依据**：在作出决定时实际可见的 State、Forecast、Scenario、Evidence、Knowledge、Policy、Permission 和 Action Window 引用。
3. **适用性与限制**：适用动作、证据资格、数据新鲜度、来源权利、缺失条件和不确定性。
4. **候选方案**：不行动、立即行动、延迟行动及其他由既有合法模型产生的选项。
5. **方案比较**：农业影响、时间窗口、资源需求、估算成本、风险、假设和失败条件。
6. **经理选择**：选中方案、选择理由、拒绝/延迟理由、选择人和决策时间。
7. **审批状态**：审批请求、审批人、批准/拒绝及理由。
8. **作业计划**：仅显示真实 OperationPlan 对象及其当前状态。
9. **来源与历史**：精确 refs、hash、source、effective time、evidence cutoff、后续变化及限制。

## 5. Decision-Time Basis 与证据合同

### 5.1 当前世界和决策时点世界必须分离

永久不变量：

CURRENT_PROJECTION != HISTORICAL_REPLAY != DECISION_TIME_SNAPSHOT

不得用当前 MCFT State 替代历史决策时点依据。无法精确重建决策时点时，投影必须显示 PARTIAL / UNAVAILABLE，并给出原因。

每个决策时点应尽可能精确绑定：

- tenant / project / group / field / zone / season / crop；
- decision_time 与 evidence cutoff；
- MCFT State / Forecast / Scenario refs；
- source fact refs、source-owned hashes 和 derivation/model versions；
- ADR Knowledge Claim / DecisionProblem / Applicability refs；
- Decision Eligibility policy / permission / action-window refs；
- 资源声明、资源来源、计量单位、有效时间和验证状态；
- assumptions、uncertainty、limitations 和 freshness。

没有来源提供的 digest，不由 Product Projection 自行伪造。展示层不得把非 authority ref 提升为 authority ref。

### 5.2 现有决策合同可复用，但不能夸大成熟度

当前 main 已有：

- CalculationResultV1：计算结果，authority_state = CALCULATION_ONLY。
- CandidateDecisionV1：候选提议，authority_state = CANDIDATE_ONLY；B-06a 注释明确没有 production producer。
- DecisionEligibilityDecisionV1：资格判断；PASS 不等于审批，且没有 Approval / Plan / Task / Execution authority。
- DecisionEligibilityRuntimeV1：B-07e 运行接缝；无 HTTP route，不创建 Approval、Plan、Task 或执行事实。
- DecisionEpisodeV1：B-08a trace/projection contract，authority_state = TRACE_ONLY；语义所有权登记将其生产 assembler 标记为 FUTURE_TARGET_REFERENCE，而非生产 producer。

因此 R2.2 应优先复用这些既有语义和 schema，但必须补足真正的 source binding、生产调用者、持久化/回读和产品投影连接。不得仅因类型、builder 或 acceptance fixture 存在，就宣称已有完整决策依据 Runtime。

## 6. 候选行动与方案比较规则

### 6.1 首个贯通动作族：灌溉

首个 R2 Core vertical slice 选择灌溉，原因是 GEOX 已有 Field Program、土壤水分、天气、灌溉计算、情景和审批/计划相关资产。

但“已有灌溉代码”不代表已存在可直接上线的灌溉决策器。

### 6.2 不允许虚构方案或统一评分

- 不将 confidence、rule performance 或候选排序分数解释为经营效用。
- 不把 Field Program 的 low / medium / high 优先级直接当作数值权重。
- 在没有经确认的目标值、资源单位、成本口径和约束之前，使用逐指标比较及可解释的 Pareto 取舍。
- 不得生成无证据的“最佳方案”或“推荐灌水量”。
- 每个选项必须展示其输入、来源、假设、计算版本、适用范围、预期影响、风险和不确定性。
- 缺失数据不得默认成 0；资源 UNKNOWN 不得被转换成可行。

### 6.3 两类既有灌溉情景不可混为一个模型

当前源码至少存在两类不同的情景资产：

1. H15 irrigation_scenario_set_v1：以72h降雨/ET0输入和72h有效灌溉量进行比较，使用水状态、灌溉需求、天气预报及 sensing window；选项为 no_action、irrigate_10mm、irrigate_20mm、irrigate_22mm、delay_3d，且 recommended_option_id 固定为 null、derivation 标记 comparison_only / no_recommendation。
2. H34 root_zone_irrigation_scenario_builder_v1：7 天 daily forecast，固定 NO_ACTION、10/20/30mm day0 和延迟 3 天灌 20mm；要求精确 tenant/project/group/field/zone、7 个 daily forecast、source state id 和 determinism hash。

两者不能仅因都叫 irrigation scenario 就互换。当前检索未发现这两个 builder 已形成 R2 Manager 的生产决策调用链。R1 Cook 72h hourly Twin 也不能未经模型合同验证就补成 H34 的 7 天 daily 输入。

因此 R2.3 必须先完成模型输入/输出、scope、horizon、evidence authority 和实际调用者的核对，再选择一个首个可贯通模型。此前对话中出现的 15mm / 25mm 选项不是当前源码依据，本合同不采用。

## 7. 资源、成本和科学适用性约束

### 7.1 水资源可行性

- FDW water ledger 是逐田块人工/外部声明及 UNKNOWN 读取，不具有 calculation_authority 或 execution_authority。
- GEOX resource_usage 是历史消耗，不等于当前可用供水容量。
- 已有检索未定位正式 water_right / water_quota / water_source 资产台账。
- 泵、阀、流量、供水窗口、人员、库存和水权缺少有效证据时，availability 必须是 UNKNOWN / PROVISIONAL。
- 不得把水分观测或经理声明当作法定水权或已验证供水容量。

### 7.2 Planner 灌溉单位缺陷

当前 planner/compiler_v1.ts 将 water_used_l 与 max_irrigation_mm_per_day × 1000 直接比较，没有乘实际田块面积，也未在该约束段完整表达期间内既有用水与新增用量；缺失 water_usage 会默认 0。

物理换算应遵循：

1 mm × 1 m² = 1 L

因此，在实际复用 Planner 灌溉硬约束之前，必须有精确面积、单位、期间、既有用水来源和拟用水量，并对缺失数据 fail-closed。不得把现有静态错误作为 R2 决策可行性的依据。

### 7.3 成本与收益

- Program Cost 目前存在不同 currency 被直接汇总的源码缺陷；不得混合 USD/EUR/CNY 或擅自引入 FX。
- 两套既有成本模型用途和单位不同，必须区分估算、记录实际和已验证账目。
- 固定费率只能标注为估算，不能显示为客户实际成本。
- 现有 ROI 默认假设不等于 realized ROI。
- 真实产量、利润及因果效果未建立前，必须显示 NOT_ESTABLISHED / UNKNOWN。

### 7.4 ADR / MCFT 证据边界

- ADR DecisionProblem 可表达 objective、actionSpace、constraints、horizon、field、season、zone；R2 必须按具体 action type 建立精确 scope 与 applicability binding。
- GEOX 当前 Manager ADR evidence 投影明确为 RETRIEVAL_EVIDENCE_NON_SCIENTIFIC，action_authority=false、applicability_authority=false。检索命中不是农业行动建议。
- Manager Native Review 当前是 crop review 工作流，不等于灌溉等所有 action 的通用适用性审查。
- MCFT 点位观测、根区状态、模型传播、观测同化和科学资格必须分别展示。Cook R1 的 LIMITED 点位支持和 stale historical forecast 不得直接升级成田块当前根区决策依据。

## 8. Approval 与 OperationPlan 边界

复用现有审批和作业计划链，不新建审批系统。

当前实际源码边界：

- Recommendation Approval Request Builder 只接受特定 ROOT_ZONE_SCENARIO_SELECTION / IRRIGATION_CANDIDATE_FROM_SCENARIO 候选。
- Approval Decision Builder 只接受 recommendation-derived approval request，记录批准或拒绝，并阻止自我审批。
- OperationPlanFromApprovalDecision Builder 只接受 approved recommendation-derived decision，创建 operation_plan_v1，状态为 CREATED。
- H38 路径不创建 Task、Dispatch、Receipt、ROI 或 Field Memory，也不执行 OperationPlan transition。

R2 应复用上述边界和现有审批权威。若后续动作族需要其他候选来源，应增加最小、精确的 source adapter，而不是复制审批系统。

R2 Core 的退出状态最多是：

APPROVED DECISION → OPERATION_PLAN CREATED

不允许：

CREATED → READY → DISPATCHED

也不允许通过 legacy READY-plan helper 或其他旧 Operator 路径绕过 H38 CREATED-only 边界。

## 9. FOUI 与 Action Case

FOUI 永久保持：

NON_AUTHORITATIVE_PRODUCT_PROJECTION_ONLY

FOUI 仅允许 GET / HEAD；禁止 POST / PUT / PATCH / DELETE。

目标只读 API namespace 继承既有 Product Data Contract：

- GET /api/product/v1/action-cases/:caseRef
- GET /api/product/v1/decision-time/:decisionRef
- GET /api/product/v1/capabilities

上述是已冻结 namespace/contract target，不表示当前 API 已实现。当前 product_v1.ts 仅提供 overview、fields、field workspace；customer_product_projection_builder_v1.ts 明确 ACTION_CASE_BUILDER_NOT_IMPLEMENTED，Decision-Time 和 Capability Availability 尚未接通。

Action Case 是组合投影，不是新的领域状态机。必须保留：

- exact predecessor/source fact/digest linkage；
- current context 与 decision-time basis 的区分；
- Candidate、Eligibility、Approval Request、Approval Decision、OperationPlan、Task、Dispatch、Receipt、AsExecuted、Acceptance、Outcome 等独立 authority refs；
- 缺失对象为 null / UNAVAILABLE，不得合成对象；
- presentation phase 只表达展示状态，不提升 authority；
- 所有 command interaction 都必须转向 owning domain command boundary 并重新认证/授权。

## 10. R2 工作包与依赖顺序

| 工作包 | 内容 | 主要依赖 | 预期交付 |
|---|---|---|---|
| R2.0 | 产品合同、Manager Workbench 路由和角色边界 | 本合同 | 产品合同、权限矩阵、流程、验收及源码依赖 |
| R2.1 | Field Program 结构化目标、预算、约束及版本化编辑 | R2.0 | 复用 field_program_v1 的最小扩展，不新建 Production Goal 数据库；同时解决 Manager 的精确 Program 命令权限和版本化写入口 |
| R2.2 | Decision-Time Basis 精确快照及证据绑定 | R2.0 | 精确 scope/time/source refs/limitations/uncertainty |
| R2.3 | 灌溉候选行动与情景比较 | R2.1 + R2.2 | 一个输入/输出和证据链均可复核的候选行动纵向切片 |
| R2.4 | 多田块滚动资源分配 | R2.3 + 已验证资源 availability | 限定范围、经理复核的跨田块资源优先级与时间窗口/冲突比较；未知资源不假装可用，不构建全农场自主规划器 |
| R2.5 | Principal 决策记录、既有审批链、OperationPlan CREATED | R2.3；依赖精确 Principal/Approver/Operator 权限绑定 | 决策理由、独立审批、CREATED-only plan |
| R2.6 | FOUI Action Case / Decision-Time / Capability Availability 与 Manager UI | R2.5 authority facts | 只读、精确关联、可追溯客户投影 |
| R2.7 | 扩展施肥、植保、巡检、播种及作物/季节计划 | 公共决策合同成熟 | 逐动作类型增加适配器，不重建公共框架 |

R2.1 与 R2.2 可并行；R2.3 依赖二者；R2.4 与 R2.5 可在候选合同稳定后并行。R2.4 仅做有界、经理参与的资源分配，不做自主全农场规划。R2.6 依赖真实决策/审批事实；R2.7 复用公共框架逐项扩展。

## 11. R2 Core 验收标准

R2 Core 不是“推荐页面可打开”，而是完整、可追溯的人类决策工作流。至少满足：

1. Manager Decision Workbench 使用已认证 Principal / Manager 身份，只能读取被授予的 tenant/project/group/field/zone scope。
2. Program 目标、季节和约束具有明确来源、单位、版本和编辑者；未提供的目标保持 UNKNOWN。
3. 决策时点依据可精确重建；所有来源、hash、时间、模型版本和限制均可回读。
4. Candidate 与 Eligibility 精确绑定同一 scope、decision_time、context snapshot、crop-stage state 和 evidence refs。
5. Eligibility PASS 不等于 Approval；ADR DecisionResult 不等于 Manager 选择；Manager 选择不等于 Approval。
6. 比较选项使用同一可比较的 horizon、输入、单位和来源；不把不可比模型并排伪装为同等精度。
7. 多指标及资源状态可解释；无全局虚构 rank score；资源 UNKNOWN 不得默认为 0 或可用。
8. Principal 选择、理由、身份、decision_time 可审计；Approver 独立批准/拒绝，self-approval 被拒绝。
9. 批准后仅能创建精确关联的 OperationPlan CREATED；不存在 Task、Dispatch、Receipt、执行或真实设备动作。
10. FOUI Action Case 能按 exact refs 回读 Decision-Time Basis、审批和计划；无对象时保留 null/UNAVAILABLE。
11. Cross-tenant、cross-project、cross-group、cross-field、cross-zone、过期权限、缺失来源和重复提交均 fail-closed。
12. 所有产品状态、模型输出和执行事实均保留 TEST_ONLY / PRODUCTION_HOLD 的真实资格边界。

## 12. R2.0 已确认事实与待解决依赖

### 已确认、优先复用

- FieldProgram V1、Program state/portfolio/timeline/cost/SLA/efficiency projections。
- MCFT State/Forecast/Scenario 和精确 source refs。
- ADR DecisionProblem / DecisionResult 及既有 A07/A08 读取边界。
- CandidateDecision / DecisionEligibility / DecisionEpisode 的现有 schema 与受限 runtime seam。
- Recommendation Approval Request / Approval Decision / OperationPlan CREATED builders。
- FOUI ProductProjectionEnvelope / GovernedActionCase / CapabilityAvailability / Attention 的既有语义合同。
- Manager Formal Identity / Land Grant / 现有 field/crop-review actions。
- 人员、作业、资源消耗、成本和 FOP Water Ledger 的现有领域对象。

### 仍未解决，必须在对应工作包中处理

1. Manager Principal 身份到决策命令的精确权限绑定。
2. Manager Workbench route/shell 尚未注册。
3. Program 数值目标结构、编辑/版本化入口和权限范围不足：FieldProgram schema 只有五类优先级、约束和预算，没有结构化目标产量数值字段或 zone_id；ProgramNewPage 将 target_yield 写入 notes，programs.ts 将 residue/water/cost priority 固定为 medium、预算默认 CNY；POST /api/v1/programs 要求 ao_act.task.write，当前 role matrix 仅 admin 的通配 scope 覆盖该权限；未发现正式版本化编辑 PUT/PATCH 路径。
4. CandidateDecision 生产 producer、DecisionEpisode 生产 assembly/持久化和产品读取尚未形成完整调用链。
5. H15 72h 与 H34 7d 灌溉情景的模型选择、scope 和 runtime caller 未收敛。
6. Planner 水量面积换算、缺失用水默认 0 的静态缺陷。
7. 水权、水源、泵容量和资源可用性缺乏完整权威数据。
8. Program Cost 混币汇总风险及成本估算/实际口径分离。
9. ADR action-specific applicability 与 GEOX field/season/zone 的精确绑定。
10. FOUI Action Case、Decision-Time、Capability Availability 实现缺失。

这些是 R2 工作包的真实依赖，不构成 R1 重新打开条件，也不授权在 R2.0 阶段提前开发新 API、数据库、角色或算法。

## 13. R2.0 自身完成条件

R2.0 仅在以下材料具备时视为完成：

- 产品目标、核心用户、产品表面及路由归属明确；
- Principal / Manager / Agronomist / Operator / Approver / Customer / Executor 的产品职责与技术权限分离；
- Decision-Time Basis、Candidate、Eligibility、Approval、OperationPlan、Action Case 的对象关系明确；
- FOUI 只读与 owning-domain command 边界明确；
- R2.1–R2.7 依赖、缺口、验收和施工顺序明确；
- 既有能力、候选实现、纯合同、运行回执和未知状态没有混为一谈；
- 本合同经过 Owner review，并按现有 GEOX 仓库流程采用。

R2.0 不以新增代码、数据库、CI、QCP、权限、角色或生产发布作为完成条件。

## 14. 参考源码与既有合同

以下均按本合同基线 GEOX main d25eb4225a539e62890f150e988f0cbb99427d8b 核对：

- Product North Star：docs/product/GEOX-PRODUCT-NORTH-STAR-V1.md
- Canonical Frontend Blueprint：docs/frontend-productization/GEOX-FRONTEND-CANONICAL-BLUEPRINT-V1.md
- Product Data Contract Succession：docs/frontend-productization/GEOX-PRODUCT-DATA-CONTRACT-SUCCESSION-V1.md
- FOUI Wave-01：docs/product_projection/GEOX-FOUI-PROJECTION-CONTRACT-WAVE-01-V1.md
- Field Program schema：packages/contracts/src/schema/field_program_v1.ts
- Program routes：apps/server/src/routes/programs_core_v1.ts
- Program UI/API：apps/web/src/features/programs/pages/ProgramNewPage.tsx、apps/web/src/api/programs.ts
- Planner：apps/server/src/domain/planner/compiler_v1.ts
- Manager identity：apps/server/src/auth/manager_authority_v1.ts
- AO-ACT roles：apps/server/src/domain/auth/roles.ts
- Approval route：apps/server/src/routes/control_approval_request_v1.ts
- Approval request/decision builders：apps/server/src/domain/approval/
- OperationPlan CREATED builder：apps/server/src/domain/operations/operation_plan_from_approval_decision_builder_v1.ts
- Candidate / Eligibility / DecisionEpisode contracts：apps/server/src/contracts/
- DecisionEligibility runtime seam：apps/server/src/domain/decision/decision_eligibility_runtime_v1.ts
- Root-zone irrigation scenario builder：apps/server/src/domain/soil_water/root_zone_irrigation_scenario_builder_v1.ts
- H15 irrigation scenario projection：apps/server/src/projections/irrigation_scenario_set_v1.ts
- FOUI builder：apps/server/src/product_projection/customer/customer_product_projection_builder_v1.ts
- Product routes：apps/server/src/routes/product_v1.ts

Information Hub 的现有能力、运行资产和已知问题记录是工程继承索引，不替代本合同或各领域 authority。

---

**本合同只冻结 R2 产品体验和权限/数据边界，不冻结新的 Runtime 架构，也不改变任何既有 domain authority。R2.0 通过后，再按工作包逐项取得实际施工授权。**


## 15. R2.0 源码依赖分类矩阵

以下分类来自 protected main 的静态源码核对。REUSE 表示已有对象/实现可复用；INTEGRATE 表示已有能力但未接入目标产品链；FIX BEFORE USE 表示存在已知缺陷，不能作为硬约束或决策依据；CONTRACT ONLY 表示只有 schema/语义合同或受限 seam；MISSING 表示目标产品能力尚未实现。分类不等于运行验收通过。

| 领域 / 当前源码 | 当前分类 | 目标工作包 | 接续规则 |
|---|---|---|---|
| Field Program：packages/contracts/src/schema/field_program_v1.ts；apps/server/src/routes/programs_core_v1.ts；apps/web/src/features/programs/pages/ProgramNewPage.tsx；apps/web/src/api/programs.ts | REUSE + FIX/INTEGRATE | R2.1 | 复用 field_program_v1；量化目标仍写入 notes，三类 priority 被硬编码 medium，预算默认 CNY；创建使用 ao_act.task.write，当前仅 admin wildcard 覆盖；无版本化编辑 PUT/PATCH。不得另建 Production Goal DB。 |
| Program Context：apps/server/src/context/field_program_context_projection_v1.ts；apps/server/src/domain/decision/candidate_decision_boundary_context_binding_v1.ts | SHADOW_ONLY / INTEGRATE | R2.1–R2.2 | 已有 CUSTOMER_GOAL / DECLARED_FIELD_PROGRAM 影子上下文绑定，不等于优化器消费或决策 authority；必须保留来源和兼容标记。 |
| Planner：apps/server/src/domain/planner/compiler_v1.ts；GET /api/v1/programs/:program_id/actions | REUSE WITH FIX BEFORE USE | R2.3 | 现有固定 IRRIGATE/INSPECT/SPRAY 候选和简单规则，不消费五维目标、不比较效用；水深/体积缺面积因子，缺失用水默认0。不能直接用作灌溉硬约束或最佳方案排名。 |
| H15 情景：apps/server/src/projections/irrigation_scenario_set_v1.ts | COMPARISON BUILDER / RUNTIME CALLER NOT LOCATED | R2.3 | 72h雨量/ET0与灌溉量比较，固定五选项，recommended_option_id=null、comparison_only=true、no_recommendation=true。需确认精确生产输入、scope和调用者。 |
| H34 情景：apps/server/src/domain/soil_water/root_zone_irrigation_scenario_builder_v1.ts | PURE BUILDER / ACCEPTANCE CALLERS ONLY | R2.3 | 七天daily forecast、field+zone、state id、forecast determinism hash等严格输入；不可用R1 72h hourly数据直接替代。 |
| Candidate / Eligibility / Episode：apps/server/src/contracts/canonical_decision_v1.ts；decision_eligibility_v1.ts；decision_episode_v1.ts；apps/server/src/domain/decision/decision_eligibility_runtime_v1.ts | CONTRACT ONLY / LIMITED RUNTIME SEAM | R2.2–R2.5 | CandidateDecision无production producer；B-07e无HTTP route且不创建Approval/Plan/Task；DecisionEpisode为TRACE_ONLY且assembler非production producer。先完成精确source binding与实际消费者，不复制新合同。 |
| ADR：apps/server/src/product_projection/customer/manager_adr_evidence_v1.ts；apps/server/src/routes/manager_adr_evidence_v1.ts；ADR DecisionProblem/Applicability | REUSE READ / INTEGRATE APPLICABILITY | R2.2–R2.3 | 当前Manager evidence是retrieval-only，action/applicability authority=false；每个action须绑定field/season/zone/action_type及精确适用性结果。 |
| Manager identity：apps/server/src/auth/manager_authority_v1.ts；apps/server/src/modules/product/registerManagerPilotModuleV1.ts | REUSE IDENTITY / MISSING DECISION COMMAND AUTHORITY | R2.0 / R2.5 | 复用正式身份、Land Grant和既有field scope；当前ManagerAction不含决策/审批动作，不能映射admin/operator或新增角色。 |
| AO-ACT roles：apps/server/src/domain/auth/roles.ts；apps/server/src/auth/ao_act_authz_v0.ts | REUSE AUTHORITY | R2.5 | operator负责既有候选审批请求和OperationPlan创建；approver/admin负责approval.decide；保持self-approval防护与field scope。 |
| Approval：apps/server/src/routes/control_approval_request_v1.ts；apps/server/src/domain/approval/recommendation_approval_request_builder_v1.ts；recommendation_approval_decision_builder_v1.ts | REUSE WITH ACTION ADAPTER | R2.5 / R2.7 | 当前特化request builder只接ROOT_ZONE_SCENARIO_SELECTION / IRRIGATION_CANDIDATE_FROM_SCENARIO；其他动作只增加精确source adapter，不重建审批系统。 |
| OperationPlan：apps/server/src/domain/operations/operation_plan_from_approval_decision_builder_v1.ts | REUSE / CREATED ONLY | R2.5 | 从approved recommendation-derived decision创建CREATED；不产生transition、Task、Dispatch、Receipt、ROI或Field Memory。 |
| FOUI：apps/server/src/routes/product_v1.ts；apps/server/src/product_projection/customer/customer_product_projection_builder_v1.ts；FOUI projection contracts | REUSE READ / MISSING ACTION CASE | R2.6 | 现有GET overview/fields/field workspace；Action Case builder NOT_IMPLEMENTED，Decision-Time/Capability Availability未绑定；只读GET/HEAD，不承载命令。 |
| Water Ledger / Assets：FDW src/water-ledger.mjs；GEOX domain/controlplane/irrigation_action_mapping_v1.ts | REUSE DECLARED DATA / UNKNOWN AVAILABILITY | R2.4 | water ledger的calculation_authority=false、execution_authority=false；没有已核实水权/配额/水源容量。未知容量不作为可行供水。 |
| Cost / ROI：apps/server/src/projections/program_cost_v1.ts；apps/server/src/routes/programs_core_v1.ts；apps/server/src/domain/agronomy/cost_model.ts；apps/server/src/domain/cost_model.ts | REUSE WITH FIX BEFORE AGGREGATION | R2.4–R2.5 | 修复混币汇总并区分估算/实账/假设；无汇率来源不做FX合并；固定费率和ROI假设不能展示为真实成本或已实现收益。 |
| Human availability：apps/server/src/routes/human_executors_v1.ts；apps/server/src/domain/human_ops_v1.ts | REUSE / AVAILABILITY NOT VERIFIED | R2.4 | 已有团队、人员、能力和work assignment对象；当前可用人员、资质有效期和实时availability未证，不得推断资源容量。 |

该矩阵是R2.0的源码依赖与接续分类，不是新增能力注册、架构合同或生产资格。后续每个工作包只在其范围内重新读取相关源码和最新中枢记录，不重跑全仓盘点。
