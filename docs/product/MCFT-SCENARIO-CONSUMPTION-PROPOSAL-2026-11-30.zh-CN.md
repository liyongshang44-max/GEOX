# MCFT 原生灌溉情景：产品消费合同准备

2026-11-30；状态：PROPOSAL_PENDING_MCFT_CONFIRMATION。仅合同核对，未与 MCFT 团队形成双方确认，不计作接口已交付或 PV03 科学资格。

## 已实际核对的主线源码

基线 GEOX `81eaf7253623cb26602c7c57c9337122e4de57fb`：

- `apps/server/src/domain/twin_runtime/forecast_scenario_contracts_v1.ts`
- `apps/server/src/domain/twin_runtime/scenario_math_contracts_v1.ts`
- `apps/server/src/services/mcft_field_twin_read_api_v1.ts`

既有 CAP04 合同为 `MCFT_CAP_04_THREE_SCENARIO_SET_V1`，固定选项 `NO_ACTION / IRRIGATE_NOW_15MM / IRRIGATE_NOW_25MM`，不是任意时间与灌水量 API。不能把既有合同认作本轮 PV03 后继合同已完成。

现有结果包含源 forecast/posterior/config 的精确 ref/hash、逐小时轨迹、原生区间、灌溉假设、排水/蒸散、汇总及相对 NO_ACTION 差值。`epistemic_status=ASSUMED`、`execution_status=NOT_EXECUTED`；应用效率明确 CONTROLLED_SYNTHETIC / NOT_FIELD_CALIBRATED。上述限制必须原样保留。

现有 readScenarios 是 MCFT 原生读取能力，不等于已授予经理展示权限或提供了 PV03 产品接线。产品端不直接调用纯计算函数，不申请 Operator 权限来绕过经理授权。

## 待双方确认的消费字段

| 项目 | 产品所需 | 当前来源/待确认 |
| --- | --- | --- |
| 身份与范围 | 真实经理、六维Scope、Runtime Chain、独立合法展示授权 | 复用已验收身份；确认情景用途及具体展示授权，禁止自动沿用预测 grant |
| 源身份 | source forecast、posterior、config、forcing、作物阶段的原生引用及摘要 | 使用同一精确基线；不得混合不同运行链或不同天气版本 |
| 情景输入 | 原生无灌溉基准；实际允许的时间窗和有效/请求灌水量及单位 | 主线仅固定立即15/25mm；延迟时间/可变量输入须由 MCFT 后继合同明确，产品不补算 |
| 轨迹 | 未来根区储水量、亏缺、实际/请求蒸散、排水及原生区间 | 精确原生点和字段；缺失保留未知；不重新计算水量平衡 |
| 比较 | 原生相对基准差值与科学限制 | 使用 MCFT 差值；若字段未提供则显示不可用，不以客户端计算补齐 |
| 状态 | BLOCKED/COMPLETED、reason codes、科学支持域与资格 | 不将受控合成结果升级为田块校准或行动许可 |
| 初算/续算 | exact predecessor、当前状态、预测版本和场景集身份 | 由 MCFT 确认 PV03 实际持久化及恢复合同；不重跑已接受 T14 专项 |
| GET | 读取无业务事实写入 | 复用原生只读事务；情景请求若需计算应是单独授权写命令，不能藏在 GET |
| 失败 | 未授权/跨租户拒绝、对象不成对/摘要不符拒绝、科学不足可见 | 不降级到前端公式，不制造成功轨迹 |
| 业务动作 | 方案比较而非推荐或执行 | 无最优灌溉承诺；不创建 Approval/AO-ACT/dispatch |

## 联合验收输入（尚未取得）

需 MCFT 的实际 PV03 候选/合并 SHA、版本化原生合同、允许输入、原始结果示例、科学来源/限制、状态与情景集持久化身份、读端可用性、权限与错误语义。收到后在现有工作台做最小消费接线，正常联合回归保留。

本项不阻断 T11/T13；Asset Line 保持 PARKED；不要求建设农机、库存、成本或产权模块。Production 与真实农业动作 HOLD。
