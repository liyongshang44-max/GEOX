# T11 玉米与大豆集中科学审核包（候选，2026-11-30）

状态：CANDIDATE / HUMAN_SCIENTIFIC_REVIEW_PENDING。面向同一目标田块的作物经营比较，不是 Knowledge Release，不授予正式科学资格、客户许可或农业动作权限。

本包组织十类科学问题，保留不能支持判断的空缺。它是可开展集中审核的材料包，不表示十类知识均已合格。资料为本轮实际打开的原始论文/科研机构技术资料；网页与 PDF 文本定位已核对，未下载归档原始字节，故不声明本轮新增 SourceArtifact SHA-256 或 K02 字节资格。

## 1. 使用边界与现有知识

- 已有正式知识：必须以实际 ADR 运行时精确 KnowledgeRelease、成员 AuthorityRef、科学用途及有效权利回读为准。本包不根据论文存在或历史 CI 成功推定正式成员。
- 已有大豆 Rotundo 2024 材料：保留现有 ADR `docs/design_partner/geox-e2e01-wp2/soy-review-ready.json` 中的原始记录；本轮不扩展其检索用途为田块适用性或玉米比较资格。
- 已定位既有候选源记录：ADR #234 合并 a0ae0d8c179387eeaa7fa73a5b4e2672f6762735 下的 t11-crop-candidates.json 与 acquire-t11-crop-sources.py；其中 CORN-LAIDIG-2025-01 的来源作物值为 MAIZE，SOY-SCHOVING-2020-01 为 SOYBEAN，二者均明确 UNSIGNED_CANDIDATE_ONLY。保留原候选身份，不另造已审核结果。
- 复用已选 Laidig 2025、Schoving 2020；新增 WUR、ILVO、FAO 资料补足经营问题，不以两篇论文宣称全覆盖。
- 本表全部新增条目保持候选；存在来源问题或条件缺失的条目标为 HOLD。未更改 ADR K01–K06、未写入正式 Release。
- 目标荷兰参考田块不是本包任一实验田。KNMI 站点多年资料不是该田块实测，也不是 2027 年天气预报。任何经营比较均须分别保留作物、品种、目标季节、实际资料版本及科学限制。

## 2. 原始来源与实验支持域

| ID | 原始来源与精确入口 | 本轮证据定位 | 实验/资料条件与支持域 | 不确定性与审核限制 |
| --- | --- | --- | --- | --- |
| L25 | Laidig, Feike, Brandes & Piepho (2025), DOI [10.1007/s00122-025-05085-6](https://link.springer.com/article/10.1007/s00122-025-05085-6) | Materials and methods → Variety trials / traits；Results → Time trends for grain maize / forage maize；Table 2、Fig. 5 | 德国 1987–2023 品种试验与全国农场统计，区分籽粒和青贮利用方式；混合模型时间趋势 | 不是同一田块随机经营方案试验；德国统计不直接代表荷兰目标田；产量口径不同，不混用干物质与籽粒 |
| S20 | Schoving et al. (2020), DOI [10.3389/fpls.2019.01755](https://www.frontiersin.org/journals/plant-science/articles/10.3389/fpls.2019.01755/full) | Materials and Methods → EXP1/EXP2/EXP3、Table 2；Simple Phenology Algorithm；Discussion 中 5.61 days 段落 | 10 品种 MG 000–II；Toulouse 光温盆栽参数化；西南法国灌溉田间试验，2013/2014/2017/2018；75 验证点 | 摘要称五站点，Table 2/EXP3 列四个田间地点，须集中审核核对站点口径；极早/极晚盆栽处理冷害后排除；不能移植至缺水田或未知荷兰品种 |
| W18 | WUR (2018), [Handboek snijmaïs](https://www.wur.nl/upload_mm/c/8/8/16671496-8b7a-4db3-8861-747c2fe65a4d_Handboek%20Snijmais%202019.pdf) | §2.2（印刷页16、23）、§3.5 pH 与 Table 3.2–3.4、§7.3 Zaaitijd、§10.2.3 Droogte en nachtvorst | 荷兰青贮玉米综合技术手册；不是单一受控试验；数值需对应土壤/品种/年份 | 2018年12月出版（URL文件名含2019）技术背景；不用于当年法规或最新品种许可；不把青贮成熟标准转成籽粒成熟要求 |
| IC | ILVO, [Klimaat en bodem – Soja](https://nieuweteelten.ilvo.be/nl/sojateelt/klimaat-en-bodem) | 正文第1–4段：温度/霜冻、土壤/水分、pH；网页无印刷页码 | 佛兰德大豆栽培综合资料；未提供该网页阈值的独立试验设计和置信区间 | 50% 土壤含水量缺少量纲/基准；180天和14小时为概括性表述，不能作为全部成熟组硬门槛；pH 检测法未注明 |
| IV25 | ILVO/CRA-W, [Sojarassen 2025 原始表](https://ilvo.vlaanderen.be/uploads/documents/Rassenoverzicht_tabel_soja_2025NL.pdf) 及 [2025-05-12 试验说明](https://ilvo.vlaanderen.be/nl/nieuws/vier-nieuwe-sojarassen-op-de-belgische-rassenlijst-tonen-veel-potentieel) | PDF 各品种行与脚注1–3；试验说明 → Officiële rassenonderzoek | 比利时多地点品种试验；年份数因品种不同；2024 湿年；正式列表不等于目标田资格 | 相对产量不是 t/ha，也不是未来收益；早熟1–9分不是 MG；无田块重复级数据/方差，不制造显著性或排名概率 |
| P23 | Xu et al. (2023), [10.3389/fpls.2023.1006245](https://www.frontiersin.org/journals/plant-science/articles/10.3389/fpls.2023.1006245/full) | Methods → Study site / Experimental design / Leaf stages；Abstract；Results | 中国新乡2018–2020，FK139/JNK728/ZD958，8播期、随机区组3重复；灌溉避免水分胁迫 | 温带类型不等于荷兰品种；叶尖定义不同于完全展开叶；未建立目标田参数 |
| F | FAO, [Irrigation Water Management, Chapter 3: Crop Water Needs](https://www.fao.org/4/S2022E/s2022e07.htm) | §3.2.4 Table 8；§3.3.4 Table 14 及表前限制 | 教学性气候/生育期作物用水范围，不是荷兰目标田试验 | 只能背景说明；总耗水不是灌溉定额，不等于有效降雨；不得替代 MCFT 参数与计算 |

W18 版权页为2018、§3.5才是酸碱度章节，不能用URL中的2019或Table 3.2误作出版年/章节。W18 版权页保留所有权利；本包仅作短引文和事实摘要，不将免费下载推定为全文复制、模型外发或客户展示许可。其他来源也需按既有 K01 和权利流程核定具体用途。

短原文锚点仅用于复核定位，不替代全文审核：

- L25：“grain yield gaps”。
- S20：“RMSE of 5.61 days”。
- W18：“Deze dient minimaal 8-10 °C te zijn.”；“De optimale pH verschilt per grondsoort”。
- IC：“pH tussen 5,5 en 7”。
- IV25：“Aantal jaar in proef”。
- P23：“leaves with visible tips”。
- F：“rough estimate”。

上述原文的科学含义、数值及条件见下面候选；未获取的实验参数不填写为零，不生成推定值。

## 3. 按科学问题集中审核的候选

每行同时给出科学含义、参数/单位、适用条件、禁用外推和具体资料需求。编号只用于本审核包，不构成新 Registry 或资格层级。所有行的审查人、审查日期、K03/K04 决定均未填写。

| 问题 | 玉米候选（CORN；来源别名 MAIZE） | 大豆候选（SOYBEAN） | 集中审核问题 / 尚缺资料 |
| --- | --- | --- | --- |
| 1 品种及熟期 | C01，L25 Methods → maturity groups：早/中/晚及籽粒/青贮口径须分开；不由一种用途推断另一种成熟日期 | S01，S20 EXP1/EXP2：MG 000–II 范围内参数按品种建立；IV25 早熟分不换算 MG | 荷兰目标品种、利用方式、当地成熟验证缺失；两个评级体系不能直接比较 |
| 2 生育阶段/积温 | C02，W18 §2.2 Table 2.1：叶期、开花、灌浆、成熟分阶段；表中日期是示意，不是固定历法 | S02，S20 SPA：VC/R1/R5/R7 分阶段光温响应；PDD 为生理发育日，不等同简单 GDD | 玉米具体品种基温/上限/阶段热量需求未建立；不得在经理端发明积温模型 |
| 3 光周期 | C03，P23 Abstract/Results：该试验总叶数/穗下叶数变化主要关联 V7–V11 光周期；限定该地三品种，不推定荷兰品种效应 | S03，S20 SPA：品种与成熟组光周期敏感性；IC 固定14小时描述不能替代品种函数 | C03 目标域适用性仍 HOLD；P23 叶尖期不直接映射 W18 展开叶期；大豆不强加普遍14小时阈值 |
| 4 播种/出苗 | C04，W18 §7.3：播深土温最低8–10°C为当地栽培条件，水氧亦须满足；不使用空气温度代替 | S04，IC 第1段：土温10°C为空间/品种未细分的栽培描述；S20 EXP1 实验萌发基温不是播种建议 | 土温深度、连续日期、种床水分与种子批次缺失；两个作物的来源阈值不能直接推出可播日期 |
| 5 成熟/霜冻 | C05，W18 §7.3/§10.2.3：早播与成熟期霜冻均需关注；没有目标田损害温时阈值 | S05，IC 第1段与 S20 EXP2：幼苗霜冻/极端播期冷害风险；排除的冷害处理不构成有效预测域 | KNMI TN 可描述站点历史霜日，不能推出田面/冠层霜冻或2027成熟成功率 |
| 6 土壤/水力/根区 | C06，W18 §2.2 Root development：潜在根深依赖土壤天气，不能视为田块实际根深 | S06，IC 第2段：通气/保水兼顾，过湿限氧；“50%”缺少基准，HOLD 该数值 | 实际剖面、压实层、地下水、排水、有效根深、田间持水量和萎蔫点缺失；不得从土壤类型补造水力参数 |
| 7 pH | C07，W18 §3.5、Tables 3.2–3.4：pH-KCl 目标随土类/有机质/黏粒变化，不选统一阈值 | S07，IC pH段：5.5–7为未注明检测法的综合适生描述，方法确认前 HOLD 数值比较 | pH-water 与 pH-KCl 不等同；目标报告必须保留检测法、深度、日期、单位及原始行 |
| 8 阶段水分需求 | C08，W18 §10.2.3：花期干旱影响结实、花后影响充实，尚无目标田剂量曲线 | S08，IC 第2段：开花/结荚需水；F Table 14 大豆450–700、玉米500–800 mm/全生育期仅作背景 | 范围重叠不能用来选最优作物或算灌水量；须由 MCFT 消费经过审核的具体阶段/水力参数 |
| 9 地域/气候支持域 | C09，L25 Trial sites：德国成熟组布局与气候要求相关；不能直接外推目标荷兰田 | S09，S20 EXP3：法国灌溉验证与荷兰高纬田块存在域差；IV25 比利时试验为邻近域证据，非同域证明 | 目标纬度、品种、灌溉/雨养、历史气候代表性和土壤差异须显式列出，未知保持 UNRESOLVED |
| 10 产量/经营风险 | C10，L25 Table 2/Fig.5：1987→2023 籽粒试验-农场差30.1→22.6%；青贮15.1→32.1%，分母为试验产量 | S10，IV25 表头/脚注：相对豆产量、蛋白率、最低荚位、倒伏分别记录，不转为田块绝对产量或利润 | 价格、干燥/收获成本、市场用途、病害及轮作限制未评估；无合法“最优作物”结论 |

S20 的 5.61 天是指定验证集上的发育期预测 RMSE，不能成为目标田误差带、霜冻概率或适用性分数。摘要与实验章节的站点数、VE/VC 起点表述须在同一次人工审核中核清，不能为了统一数字改写原文。

## 4. 冲突、验证缺口与当前不能支持的判断

| 项目 | 当前处理 | 可改善判断的实际输入 |
| --- | --- | --- |
| 实验萌发温度 vs 栽培播种土温 | 测量对象/环境不同，分别保留，不合并为统一阈值 | 品种、种床土温、含水及出苗观测 |
| 生育期概括天数 vs 品种光温模型 | 固定180天/14小时不用于筛除所有大豆品种 | 指定品种成熟组、播期与当地验证 |
| 土壤 pH 检测法不一致 | 不换算、不比较为“满足/不满足” | 原始检测法及适用条件匹配 |
| 站点气象 vs 田块/冠层条件 | 保留空间代表性未知 | 地形/距离/站点支持域审核、必要田块资料 |
| 年度品种平均 vs 目标田产量 | 不产生绝对产量、收益或推荐评分 | 同域多年品种试验及经营输入 |
| 缺少玉米光周期/分阶段 GDD、双作物病害/轮作依据 | 明确知识缺口，不用页面文案补齐 | 对应原始试验与合法科学审核 |
| 资料齐全但知识用途未资格化 | 仍不宣称适用性建立 | 现有 K03/K04 审核和 K06 正常发布程序；本轮不自动发布 |

## 5. 一次性人工科学审核入口（复用 K01–K06）

按上表问题一起审核，不逐论文向 Owner 零散申请。

1. K01：核定原始来源、版本、授权与可读取范围；网页动态版本和 PDF 原字节须保存精确摘要，未归档保持缺口。
2. K02：逐候选核对证据位置、忠实科学含义、参数口径、实验条件及支持域；C03 目标品种效应与含量纲歧义条目不得补造。
3. K03：独立核查来源忠实性、S20 实验口径及冲突；记录明确同意/修改/拒绝、理由及审核人。
4. K04：分别裁决允许用途和语义前提；证据检索资格不自动扩展到田块适宜性、参数使用或动作权限。
5. K05：保留冲突和组合依赖；未建立双作物比较资格时不制造综合排名。
6. K06：只有经过原生授权的审核结果可进入正式 Release；本包本身和工程测试不触发该步骤。

本轮审核状态：所有新增候选 PENDING；没有记录任何未发生的人审或正式发布。

## 6. CORN/MAIZE、A07 与 A08 的实际接线边界

产品经营问题将新输入 MAIZE 规范为既有 CORN；SOYBEAN 保持独立。别名折叠后重复的作物列表拒绝，不能把 CORN+MAIZE 当两种作物。历史已保存对象及科学 AuthorityRef 不重写；ADR 既有 crop.code=maize 的语义值仍需原生映射/上下文绑定，不通过修改历史知识摘要处理。

已读取 ADR 精确版本 a7a058a6d4b6cce97727af3553cc21d9d79d572b：

- A07 的原生策略是 ALL_RELEASE_MEMBERS_BY_KIND，contextSummaryMode=NONE；返回 exact Release 的可检索成员，不提供作物/地域语义筛选。不能把 A07 候选集命中直接称为玉米/大豆适用。
- 现有 GEOX 工作流会逐一调用 A08 对所有候选评价，不做本地 top-K。需要针对每个候选作物建立各自明确的 crop.code 上下文和用途，防止两个作物值造成歧义。
- T14 已验收联合 fixture 使用 CORN_IRRIGATION_APPLICABILITY；不计作 CROP_SUITABILITY_REVIEW 双作物经营评价。

待取得的实际回执必须包含：输入别名与规范作物、目标 field/资料版本、实际 A01/A04 refs、A07 release/query/candidate refs、逐知识 A08 transport_status/scientific_use_status/限制/缺失，以及原文权利。跨作物拒绝由真实语义/授权检查证明；地域不适用或缺失分别记录原生 CONFLICT/UNRESOLVED，不改变 A07 冻结合同。

本轮仅有源码合同核对及候选修复，不声明原生 A07/A08 双作物经理业务已运行。Bonhomme 1994（10.2135/cropsci1994.0011183X003400010028x）已核对出版社摘要，但 PDF 访问仍回到摘要页；本轮不把它记为全文已审候选。

## 7. T13 当前交付与未完成项

同一真实会话、同一合法田块、两个候选作物、已有气候与土壤资料，均复用现有 Manager Authority 和 FDW 测试环境。使用 T12 新建 successor，而非改写 baseline；保留 ContextManifest、原生知识/评价引用和资料版本。真实资料不足时显示不足和补充项；不生成最优作物结论。

实际源码缺口：prepareNativeReviewPlanV1 当前只从土壤报告/气候快照生成 datums，并把两种作物映射为 action_space；尚无逐候选作物的原生 crop.code 上下文。不能把两个不同 crop.code 值放入同一个 manifest 后宣称分别评价；A08 对同语义多值会返回 AMBIGUOUS/UNRESOLVED。projectRecordedScientificResultV1 当前有意只展示机器状态与缺失语义，不包含被限制的阈值、目标值和原文。要呈现“为什么”，须在既有展示授权下接上对应可展示证据，不能直接解除投影限制。

尚未完成：真实双作物 A08 HTTP、同会话浏览器连续业务、补充资料后的原生 successor、对应 PostgreSQL/ADR 回执。现有 T10/T14 测试不替代这些证据。本轮没有新增身份系统、资产管理或科学治理框架。

## 8. 边界

T10/T14 CLOSED；FDW #7 Draft 不合并不部署；T16 PARKED，AS01–AS15 留 backlog；B-Line 仅修实际缺陷。正式科学发布、第三次正式运行、客户生产和真实农业动作 HOLD。
