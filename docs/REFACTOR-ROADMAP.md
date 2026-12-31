# SoForge Harness 架构演进与重构路线图（2026-12-30）

> **依据**：① 当前仓库代码事实（2026-12-30 盘面，HEAD `781b21c`＋1133 收口工作树，合订见 [ULTIMATE.md](ULTIMATE.md)）；② 目标态参照 [new-version/](new-version/README.md)（垂类 AI Harness 文档集 00 + 01–42：`REQ-*` 348 条、16 条红线、M0–M3、AC-01…AC-15）与 [monorepo/](monorepo/README.md)（monorepo 与渲染层 FSD 规范 P0–P3）。
> **立场**：**演进而非重写**。现有 Cordis 装配、单一工具管道、长任务四键/台账/事件投影/预设-技能归类是已经过验证的资产，路线图只做"增补治理面、补齐缺口、按切片演进"，不建第二个装配根、不换内核、不做大爆炸重构。
> **纪律**：治理先于能力 · 每片可独立验证 · 默认关闭、失败关闭 · 开关只控新增 · 先度量后优化（new-version 09 五条原则）。每波＝一个可独立交付/回滚的批次（新需求取号走五件套，自 1134 起顺延；或经拍板的登记批）；未执行臂实名登记、不计入通过；契约红线变更须点名授权（字段只增不删、枚举只增不改义）。

---

## 0. 路线图速览

```
                     ┌─────────────── 贯穿线（独立批，可与任一阶段并行） ───────────────┐
                     │ T1 B4b 第三方可执行插件（需授权）   T2 B5 真机/真模型/在线出图/装机态   │
                     │ T3 B5a 打包门禁(--dir)            T4 B6/NX-01…07 跨端与手机欠账         │
                     │ T5 monorepo P2→P3 渲染层 FSD      T6 手机测试源集/三语/真机臂         │
                     └──────────────────────────────────────────────────────────────────────┘
P0 基线收口         →  P1 = M0 治理底座       →  P2 = M1 垂类能力      →  P3 = M2 记忆两进程   →  P4 = M3 观测与演进
(2026-12-30 本批)       W1.1 终态原因字段          W2.1 风险四级审批        W3.1 ctx.memory 适配    W4.1 ctx.telemetry + 指标字典
文档归档+合订+索引       W1.2 终止验证器            W2.2 按阶段暴露裁剪      W3.2 写入分级+审核      W4.2 压缩审计/污染重置
门禁复算/指针同步        W1.3 熔断                  W2.3 可操作错误           W3.3 独立记忆 Server    W4.3 脱敏/保留期
                        W1.4 ctx.policy(+B4a)      W2.4 领域规则/技能版本化   W3.4 删除/回滚          W4.4 成本归因/模型路由
                        W1.5 四区压缩+保护项        W2.5 子任务分治评估       W3.5 降级演练           W4.5 评测集/数据飞轮
                        W1.6 审计 sink（全链+轮转）   W2.6 评测集+门禁
出口：文档四段 RC=0      出口：AC-01…06；治理不可移除   出口：AC-07…09        出口：AC-10…12         出口：AC-13…15
```

**一句话**：先补"敢不敢上线"的四件治理（终止验证、策略拦截、四区压缩、审计落盘），再补"能不能干活"的垂类能力，然后做记忆两进程，最后做观测与演进；贯穿线按授权与验证条件推进，不阻塞主线。

---

## 1. 现状基线（代码事实，2026-12-30）

### 1.1 已满足（可直接依赖，不要重做）

| 能力 | 事实 | 对应目标态 REQ（new-version 05） |
| --- | --- | --- |
| 装配与插件化 | Cordis 4.0.0-rc.16；29 编译期插件 id（24 实现＋5 空槽）；7 字段描述符；`resolveAssembly` 校验；8 bundle / 3 profile（desktop 23 / dev 24 / mcp-only 13）；`ctx.effect`/`ctx.on` 撤销 | REQ-ASM-01…05 已满足；REQ-GOV-06（生产 profile 无 dev-hmr）已满足 |
| 根服务与接缝 | 17 根服务（含 `ctx.plugins`/`ctx.packages`/`ctx.runs`/`ctx.checkpoints`） | 服务槽位齐全，仅缺 `policy`/`telemetry`/`memory` |
| 单一工具管道 | `ToolExecutionPipeline`：`policy → approval → guard → exec → post-execute`；审批闭集 5 值；被拒/取消不写 `tool/result`；授权档位三档经 `externalConfirmPolicy` 镜像 | REQ-TOOL-04 已满足；REQ-TOOL-01 注册与参数校验已满足 |
| 隔离与凭据面 | 执行面不得持有 secrets；`llm`/`comfy` 不开放句柄；`store` 只读白名单；能力面（`capabilitySurfaceOf`）≠授权面 | REQ-SKILL-01（Skill 不拥有运行与授权）已满足 |
| 长任务 | 四键 `longTask`；`runAgentLoop`；`report_unit`（含 `conclusion`）；`read_workspace`/`read_document` 白名单双层断言；`exit_plan_mode` 预算预检；台账 v1/256KiB/原子写/产物为准；确认门单元边界；事件+投影纯函数折叠 | REQ-LOOP-03（回合轴）已满足；REQ-LOOP-07 可续跑已满足 |
| 预设 / 技能归类 | 7 dedicated 预设全部 `longTask` 并走 `runAgentLoop`；8 角色 Skill 退化 `kind: skill`；3 图像技能；无子智能体/`dispatch_agent`；词表门禁 | REQ-SKILL-01/02/04 已满足 |
| 会话事件 | `session_events` 事件唯一权威、投影不落库；14 kind；上限/批量上限；轮次事件"模型可见 ⟺ 已记录" | REQ-CTX-05（摘要非唯一真相源）天然符合；REQ-NFR-02 基础上成立 |
| 工作区边界（1128） | 产出只写 `outputs/images/<会话段>/`；解析后路径包含性（含符号链接复判）；例外只走原生对话框；删除不走例外 | 治理类硬约束已落码（部分验收） |
| 调度 | `ctx.runs` 账号粒度队列、占用槽、`RunLimits`、FIFO、取消/切账号级联 | "并发与调度"已满足 |
| 附件（1133） | `AgentRunInput.documents`；编码感知解码；`read_document` 分页 | 领域能力已满足 |
| 文档与门禁 | `check:docs` 四段 RC=0；`check:ai`；`check:fsd`（P1 判据＋基线 78）；`contract-snapshot`；三语 | 工程底座可用；FSD P2/P3 未执行 |

### 1.2 缺口（按 new-version 05 附录 A 对照，五处集中缺口＋若干分项）

| # | 缺口 | 现状（代码事实） | 目标态要求（REQ） | 归属 |
| --- | --- | --- | --- | --- |
| G-A | **终止验证器与 `terminationReason`** | 完成判据＝"一轮无工具调用"；无外部验证器、无 `terminationReason` 枚举、无 `VERIFYING` 态 | REQ-LOOP-01/02：显式状态机；终止四类之一（`verified`/`budget_exhausted`/`circuit_broken`/`human_required`）；`verified` 必带 `verifierId` 与证据引用；禁止仅凭模型声明终止 | P1（W1.1/W1.2） |
| G-B | **熔断** | 无连续失败熔断、无权限拒绝/约束违反即时熔断 | REQ-LOOP-04：同类工具连续失败 ≥K、权限拒绝、约束违反 → `circuit_broken`，保留现场可续跑 | P1（W1.3） |
| G-C | **`ctx.policy` 策略服务与治理不可覆盖** | 三空槽 `policy-approval`/`policy-quota`/`policy-egress` 已声明未实现；策略取声明值 allow/ask/deny；无"治理插件不可覆盖"启动巡检 | REQ-GOV-01/02、REQ-ASM-03/06：策略求值/审批/配额/出网服务化；治理 bundle 先加载、键不可被业务覆盖；启动巡检缺任一枚治理插件拒绝启动 | P1（W1.4，与 B4a 合流） |
| G-D | **四区压缩与保护项** | 无压缩插件（`compaction` 全仓现扫 0 命中）；会话事件有 `system/trim` 一类但无四区模型/保护项/压缩事件对 | REQ-CTX-01…07：固定区（永不压缩）/固定头（首次固化）/压缩区（历史摘要）/活跃区（最近 N 轮）；保护项注册表 100% 在场；`compaction_starting`→`compaction_complete` 成对；异步不阻塞；摘要非唯一真相；可审计；污染重置 | P1（W1.5）＋P4（W4.2/W4.3） |
| G-E | **统一审计 sink 与指标** | `ctx.audit` 已用于信任/确认等；缺全链关联 id sink、指标导出；`ctx.telemetry` 未落码（B5） | REQ-GOV-03/04：append-only 全链审计带 session/run/toolCallId 关联；"必须写"类写失败拒绝执行；指标可导出；脱敏与保留期 | P1（W1.6）＋P4（W4.1/W4.4） |
| G-F | **记忆分层与独立 Server** | 根服务无 `memory`；`store`/`checkpoints` 只覆盖工作区与台账；会话事件已是会话记忆雏形 | REQ-MEM-01…06：三层记忆（工作不落盘/会话/长期）；写入分级（低风险自动、高风险审核）；检索按 taskType；操作事件化；两进程边界；故障降级放行；删除回滚 | P3（W3.1…W3.5） |
| G-G | **按阶段工具暴露裁剪** | `capabilitySurfaceOf`＋`toolWhitelist`＋`readScope` 已定能力面；未按任务阶段动态计算可见集 | REQ-TOOL-02：可见工具集由任务阶段与权限在 `pre-step` 动态计算，禁止每轮注入全量 Schema；可见集变化有事件 | P2（W2.2） |
| G-H | **工具风险四级与审批矩阵** | 策略取值 `allow|ask|deny`（按工具声明值）；无只读/草稿/写入/发送四类绑定 | REQ-TOOL-03：风险分级四类，每类绑定审批策略；发送类无审批不可执行 | P2（W2.1，依赖 W1.4） |
| G-I | **可操作错误三要素** | 已有 `HarnessErrorCode` 闭集（含 `TOOL_*` 等）；缺统一 `retryable`/`hint` 字段 | REQ-TOOL-05：错误对象含 `code`/`retryable`/`hint`；禁止无信息通用错误 | P2（W2.3） |
| G-J | **钩子点** | 有 `tool/call`、`tool/result`、`unit`、`progress` 等事件与插件 `effect`；无 `agent/pre-step`、`compaction_starting/complete` | REQ-LOOP-05：四钩子点（`agent/pre-step`、`tools/result`、`compaction_starting`、`compaction_complete`），插件注册走可逆副作用，卸载自动撤销 | P1（W1.5）＋P2（W2.2） |
| G-K | **Loop 显式状态机与工厂注册** | `runAgentLoop` 为回合循环；状态机与工厂注册未建（`ctx.agents.setFactory` 一类） | REQ-LOOP-01、REQ-ASM-02：状态机 `IDLE → PLANNING → EXECUTING → VERIFYING → {COMPLETED|FAILED|CANCELLED|AWAITING_HUMAN}`；迁移只由 Harness 写；Loop 经工厂注册、不硬编码 | P1（W1.2） |
| G-L | **预算三轴** | 回合轴 `longTask.maxTurns` 已落且文案与上界同源；Token/时长轴未进策略 | REQ-LOOP-03：预算三轴（回合/Token/时长）可声明，超限按失败收口 | P2（W2.1 内评估） |
| G-M | **沙箱可替换槽位** | 无 shell/代码执行/网络沙箱槽位（仓内无相关工具） | REQ-GOV-05：代码执行、文件、网络经可替换槽位（本地/远程） | 按业务需要再定（P2 评估） |
| G-N | **子任务分治** | 已退场子智能体维度（1117），无 SubAgent-as-Tool | REQ-LOOP-06：按需启用、独立上下文与工具集、结构化入出参、默认关闭；四前提见 19 专项 | P2 评估（W2.5），默认关闭 |
| G-O | **领域评测与回归门禁** | 有单测/DOM 用例/契约快照/四段门禁；无黄金集/对抗集/长程集回放门禁 | 11/27/37 专项：评测集、回放与快照、门禁接线 | P2（W2.6） |
| G-P | **观测/演进面** | 无指标导出、无压缩审计查询、无污染重置命令、无脱敏与保留期 | REQ-GOV-04/07、REQ-NFR-05、REQ-CTX-06/07 | P4（W4.1…W4.4） |
| G-Q | **既有工程欠账** | B4b（需授权）、B5 真机/真模型/在线出图/装机态（未执行）、B5a 打包门禁（未接线）、B6/NX-01…NX-07、monorepo P2/P3（FSD 目录迁移未执行）、手机无测试源集/词条未三语、`ctx.telemetry`（B5） | 见 ULTIMATE §28；本次路线图「贯穿线」逐条承接 | T1…T6 |

---

## 2. 目标态架构（new-version 04/05/06–09 的合订要点）

### 2.1 目标四层（在 Cordis 之上）

```
┌──────────────────────────────────────────────────────────────────────┐
│ 治理层（治理 bundle 先加载，键不可被业务覆盖，启动巡检缺一即拒）              │
│  · 终止验证器（terminationReason / verifierId / 证据引用）                │
│  · ctx.policy（策略求值 / 审批矩阵 / 配额 / 出网）                        │
│  · 四区压缩与保护项注册表（compaction_starting/complete 事件对）            │
│  · 统一审计 sink（append-only + 关联 id + "必须写"失败拒绝执行）            │
├──────────────────────────────────────────────────────────────────────┤
│ 执行层（Loop）                                                        │
│  IDLE → PLANNING → EXECUTING → VERIFYING → {COMPLETED|FAILED|CANCELLED|AWAITING_HUMAN}
│  VERIFYING 可经 RETRY 回 EXECUTING（受上限约束）；状态迁移只由 Harness 写     │
│  Loop 经工厂注册（不硬编码在启动路径）；钩子点：agent/pre-step、tools/result、 │
│  compaction_starting、compaction_complete                                │
├──────────────────────────────────────────────────────────────────────┤
│ 上下文与记忆层                                                         │
│  · 四区：固定区（永不压缩）/ 固定头（首次固化）/ 压缩区（摘要）/ 活跃区（最近 N 轮）│
│  · 保护项注册表压缩跳过、压缩前校验在场；摘要非唯一真相（原始事件保留）         │
│  · 记忆三层：工作记忆（不落盘）/ 会话记忆（事件日志+投影）/ 长期记忆（独立 Server）│
│  · 写入分级（低风险自动 / 高风险审核）；操作事件化；故障降级放行；可删除回滚     │
├──────────────────────────────────────────────────────────────────────┤
│ 观测层                                                                │
│  · 统一审计（append-only，按 session/run/toolCallId 回溯）                │
│  · 指标导出（工具调用分布、终止原因分布、压缩节省 Token、约束违反次数）         │
│  · 脱敏（进上下文前完成）与保留期轮转；压缩审计记录                         │
└──────────────────────────────────────────────────────────────────────┘
```

### 2.2 现行实现 → 目标态的映射（不换骨架）

| 目标组件 | 现行落点 | 演进动作 |
| --- | --- | --- |
| 治理 bundle / 启动巡检 | 现无；`HARNESS_BUNDLES` 8 个、`PROFILE_BUNDLES` 3 profile | 新增治理 bundle（先于业务加载）＋ `resolveAssembly` 增加"治理服务键不可覆盖"校验与启动自检；三空槽 `policy-*` 落地 |
| 终止验证器 | `runAgentLoop` 完成判据＝无工具调用；无 `VERIFYING` | 在 `packages/harness-agent` 增加状态机层与验证器端口；把现有判据包装为默认验证器（保留 7 预设行为）；新增 `terminationReason`/`verifierId` 只增字段 |
| `ctx.policy` | `ToolExecutionPipeline` 的 policy 段；工具声明 `allow/ask/deny` | policy 段改调 `ctx.policy`（未启用时回落声明式策略，行为逐字不变）；风险四级矩阵与审批绑定；治理键保护 |
| 四区压缩 | `session_events` 有 `system/trim`；无压缩插件 | 新增 `compaction_starting`/`compaction_complete` 事件（kind 只增）；压缩服务放治理包；保护项注册表；与 `system/trim` 分工：trim 为硬裁剪/fail-closed，compaction 为语义摘要/可异步 |
| 统一审计 sink | `ctx.audit`（JSONL）＋信任/确认/自动放行等行 | 扩展为全链 sink：只增关联字段、保留期轮转、必须写类失败拒绝执行；与 `ctx.telemetry` 分离（审计是事实，指标是读数） |
| 按阶段暴露裁剪 | `capabilitySurfaceOf` 静态能力面 | `pre-step` 钩子按阶段（规划/执行/验证）动态计算 `visibleTools`；变化发事件；`toolWhitelist`/`readScope` 仍为能力面、授权仍在管道 |
| 可操作错误 | `HarnessErrorCode` 闭集 | 错误对象只增可选 `retryable`/`hint`；映射表入 protocol/domain；MCP 四工具不改形状（默认不扩） |
| 记忆 | 无 `memory` 服务；`session_events` 已承担会话记忆 | `ctx.memory` 适配插件（Harness 进程内）+ 长期记忆独立 Server（另进程）；写入分级与审核入口；故障降级 |
| 观测指标 | `ctx.telemetry` 未落码（B5） | M3 落码：no-op 默认、属性清洗（无凭据/绝对路径）、span 生命周期；指标字典对齐 42 手册 |

### 2.3 目标态骨架已对齐的部分（无需重构）

- **插件与装配**（REQ-ASM-01…05）：已在 1127 落码；新增只需按同形制加描述符/ bundle/profile 计数。
- **单一管道**（REQ-TOOL-04）：已冻结，只允许在 policy 段外接 `ctx.policy` 求值，**不得**新增第二条放行路径。
- **事件唯一权威**（REQ-CTX-05 / NFR-02）：`session_events` 已是唯一权威，压缩摘要/记忆都不得替代事件日志。
- **长任务与台账**（REQ-LOOP-03/07）：四键/预算/台账/续跑已落；终止验证器与熔断是增量。
- **Skill 归类**（REQ-SKILL-01/02/04）：唯一 Agent 类目与硬/软约束分流已落；领域规则引擎（10 专项）在此基础上扩。

---

## 3. 差距矩阵

### 3.1 需求域 × 现状 × 目标 × 归口

| 需求域（new-version 05） | 现状 | 目标要点 | 缺口编号 | 归口 |
| --- | --- | --- | --- | --- |
| REQ-LOOP-01 状态机 | 回合循环，无显式 `VERIFYING` 态与迁移事件 | 显式状态机，迁移只由 Harness 写；事件可重建状态序列 | G-K | P1-W1.2 |
| REQ-LOOP-02 终止可验证 | 模型不调工具即完成；无 `terminationReason` | 终止四类之一；`verified` 必带 `verifierId` + 证据；禁止仅凭模型声明 | G-A | P1-W1.1/W1.2 |
| REQ-LOOP-03 预算三轴 | 回合轴已落、文案与上界同源；Token/时长未进策略 | 三轴可声明；超限失败收口 | G-L | P2-W2.1 |
| REQ-LOOP-04 熔断 | 无 | 同类工具连续失败 ≥K / 权限拒绝 / 约束违反 → `circuit_broken`，保留现场 | G-B | P1-W1.3 |
| REQ-LOOP-05 钩子点 | 有事件与 effect；无 `agent/pre-step`、无 compaction 事件对 | 四钩子点；插件卸载自动撤销 | G-J | P1-W1.5 / P2-W2.2 |
| REQ-LOOP-06 子任务分治 | 无（已退场子智能体维度） | SubAgent-as-Tool，默认关闭，四前提成立才评估启用 | G-N | P2-W2.5（默认关） |
| REQ-LOOP-07 可续跑 | 台账+产物对账已落；跨运行共键映射待办 | 事件重建、幂等 key | — | 已满足；GAP-06 余项 |
| REQ-TOOL-01/04/06 注册/管道/观测事件 | 已满足（单一管道、参数校验、拒/取消不写 result） | 保持 | — | 不重做 |
| REQ-TOOL-02 按需暴露 | 静态能力面；无阶段裁剪 | `pre-step` 动态可见集；变化有事件 | G-G | P2-W2.2 |
| REQ-TOOL-03 风险四级 | allow/ask/deny 声明值 | 只读/草稿/写入/发送四类 + 审批矩阵 | G-H | P2-W2.1（依赖 W1.4） |
| REQ-TOOL-05 可操作错误 | 错误码闭集；缺 retryable/hint | 三要素（code/retryable/hint） | G-I | P2-W2.3 |
| REQ-SKILL-01/02/04 | 已满足（唯一 Agent 类目、硬/软分流、两种协同） | 保持；硬约束可机检（REQ-SKILL-03 归 P2） | — | 不重做 |
| REQ-SKILL-03 约束机检 | `check:ai` + 词表门禁（部分） | 每条硬约束登记归属层与判据、门禁输出强制点文件 | — | P2-W2.4 |
| REQ-CTX-01…07 四区压缩 | 无压缩插件；`system/trim` 一类存在 | 四区、保护项、事件对、异步、非唯一真相、可审计、污染重置 | G-D | P1-W1.5；P4-W4.2/W4.3 |
| REQ-MEM-01…06 记忆分层 | 无 `memory`；会话事件为会话记忆雏形 | 三层、写入分级、检索分流、事件化、两进程、删除回滚 | G-F | P3-W3.1…W3.5 |
| REQ-GOV-01/02 权限与审批 | 管道前置判定 + confirm 服务；策略未抽 `ctx.policy` | `ctx.policy` 服务化、审批决策入审计可回溯策略条款 | G-C | P1-W1.4 |
| REQ-GOV-03/04 审计与指标 | `ctx.audit` 行；无统一 sink 与指标导出 | append-only 全链 sink（关联 id）+ 指标导出 | G-E | P1-W1.6；P4-W4.1 |
| REQ-GOV-05 沙箱槽位 | 无 shell/代码执行/网络工具 | 可替换沙箱槽位（本地/远程） | G-M | P2 评估（按业务） |
| REQ-GOV-06/07 | 生产 profile 无 dev-hmr（已满足）；脱敏与保留期待建 | 动态加载默认关（保持）；脱敏进上下文前完成、保留期可配 | G-P | P4-W4.4 |
| REQ-NFR-01…05 | 事件可重建、bundle 扩展已满足；外部故障降级/压缩延迟/保留期未建 | 降级放行、pre-step 延迟预算（P95≤50ms 建议）、合规配置 | — | P1/P3/P4 各自出口 |
| REQ-ASM-01…06 | 01–05 已满足；03/06 治理不可覆盖与启动自检未建；02 Loop 工厂未建 | 治理 bundle 先加载、启动自检、Loop 经工厂注册 | G-C/G-K | P1-W1.2/W1.4 |
| REQ-ORCH（19 专项） | 长任务基本盘已落；子任务分治四前提未评 | 先评四前提再决定是否立项 | G-N | P2-W2.5 |
| 领域专项（10–34） | 领域规则/评测/成本/路由/飞轮等未建 | 按阶段选做（见 §5） | G-O/G-P | P2/P4 |

### 3.2 与现行 backlog 的合流

| 现行 backlog | 本路线图归口 | 说明 |
| --- | --- | --- |
| B4a 空槽补齐与 `ctx.policy` | **P1-W1.4**（与其合并） | 三空槽 `policy-approval`/`policy-quota`/`policy-egress` 实现为 `ctx.policy` 策略/配额/出网；`tool-llm-text`、`skill-provider-extension` 在 B4a 内分别评估（后者随 T1 B4b） |
| B4b 第三方可执行插件 | **T1（贯穿线）** | 需用户明确授权；默认不加载；不在主线 |
| B5 观测/真机/真模型 | **T2（验证臂，贯穿线）+ P4-W4.1（`ctx.telemetry`）** | `ctx.telemetry` 落码在 M3 波；真机/真模型/在线出图/装机态按环境条件推进 |
| B5a 打包门禁（`--dir`） | **T3（贯穿线）** | 三件前置（`dist/**` 句柄锁、无交互登录路径、表述纪律）满足后再接线 |
| B6 跨端工作区 + NX-01…NX-08 | **T4（贯穿线）+ T6（手机欠账）** | NX-01 未拍板前不动桌面码；NX-05/06/07 为手机侧欠账；NX-08 已关闭 |
| 1132 手机端 PC 工作区云端遥控（立项轮） | **T4** | 只交文档；待 NX-01 拍板后取号落码 |
| monorepo P2/P3 渲染层 FSD | **T5（贯穿线，可与主线并行）** | 纯移动+改导入+改别名，不顺手改行为 |
| GAP-01…07 / 残留 R1–R3 / 1113–1114 差量 | 分别落入 P1/P2/P4 与 T2/T3 | 见 ULTIMATE §6 |
| 既有残留（§3 of ULTIMATE §28） | 随触及批次清理 | 不单独立项 |

### 3.3 明确不做（Non-goals）

- 不重写为第二套装配根/第二套循环；不换 Cordis 内核；不恢复形态轴（`forms`/`mode`/`AGENT_RUN_MODES`）、子智能体/`dispatch_agent`、四身份、六语。
- 不把治理开关做成可关的 `deny` 规则、必须写的审计或审批段（new-version 09 原则 4）。
- 不新增 Web/CLI 客户端；不在 `apps/phone` 复用 TS `core/`；不在未经授权时加载第三方可执行插件或引入新依赖/新数据库引擎。
- 不改 MCP 四工具形状、不扩 `skill:*` DTO 键面（未经点名授权）；新能力只走桌面 IPC。
- 不做大爆炸重构；每波独立提交、独立回滚（开关回落或版本回退，无数据迁移）。

---

## 4. 关键决策记录（ADR）

> 格式：Status / Context / Decision / Consequences。状态：**Proposed**＝待拍板；**Accepted**＝本路线图采纳为默认方案（如与用户拍板冲突以拍板为准）。

### ADR-01 演进而非重写：保留 Cordis 装配与四层分层
- **Status**：Accepted
- **Context**：现行装配（29 插件 id、17 根服务、8 bundle/3 profile、描述符目录、`ctx.packages`/`ctx.runs`/`ctx.checkpoints`）已通过验收；new-version 04 要求的"治理 bundle 先加载、Loop 工厂注册"可在同骨架内增量达成。
- **Decision**：不新建内核或装配根；治理能力以新插件/新 bundle 加入；Loop 在 `packages/harness-agent` 内分层（状态机 + 验证器端口），`runAgentLoop` 演进为实现而非被替换；不保留旧别名（1127 先例）。
- **Consequences**：改动分散在小批次、可回滚；代价是 `harness-agent` 需引入内部状态机边界，测试面增加状态迁移用例。

### ADR-02 治理底座先行并不可覆盖
- **Status**：Accepted
- **Context**：new-version 05 §6.4/REQ-ASM-03/06 要求治理 bundle 先于业务加载、服务键不可被业务覆盖、启动巡检缺任一枚治理插件即拒绝启动；09 原则 1"治理先于能力"。
- **Decision**：新增治理 bundle（承载终止验证器、`ctx.policy`、四区压缩、审计 sink）；`resolveAssembly` 增加治理键保护（业务声明同键即启动失败并点名）；启动自检检查治理插件均 ACTIVE；新治理面默认关闭但开启后 fail-closed；开关只控新增，不控 deny/审计/审批。
- **Consequences**：profile 计数与 `AGENTS.md` 计数需同批更新；业务插件错误覆盖治理键从"静默覆盖"变为"启动失败"（破坏性但有明确报错）；测试需加"注入覆盖治理键→启动失败"用例。

### ADR-03 终止验证器：把现有完成判据包装为默认验证器
- **Status**：Proposed（待 Q-01 拍板接口归属）
- **Context**：现行完成判据＝一轮无工具调用，7 枚预设置信该行为；REQ-LOOP-02 要求终止四类之一、`verified` 必带 `verifierId` 与证据。
- **Decision**：终态快照/终态事件只增 `terminationReason ∈ {verified, budget_exhausted, circuit_broken, human_required}` 与 `verifierId?`、`evidence?`；默认验证器 `default-no-tool-call` 包装现行判据（行为逐字不变）；验证器端口可插拔（平台提供默认，业务可注册）；`VERIFYING` 态在不通过时经 `RETRY` 回 `EXECUTING`（受上限约束）；不通过不得落 `COMPLETED`。
- **Consequences**：需要 Loop 状态机层（W1.2）；旧运行记录无 `terminationReason` 时读侧按 `verified` 默认（只读兼容，不批量改写）；`AgentRunStatus` 7 值不变（`partial`/`failed` 语义不变）。

### ADR-04 熔断：可配阈值、保留现场
- **Status**：Accepted
- **Context**：无熔断，失败会打到回合上限才收口；REQ-LOOP-04 要求同类工具连续失败 ≥K、权限拒绝、约束违反即熔断。
- **Decision**：阈值 K 可配（默认值走配置，不进冻结协议）；熔断落 `failed` 终态且 `terminationReason = circuit_broken`；保留台账与产物现场，可续跑；权限拒绝类熔断即时（无需计数）。
- **Consequences**：需要事件/快照只增字段记录熔断原因与计数；与长任务台账续跑对账兼容；测试需注入连续失败断言第 K 次终止。

### ADR-05 `ctx.policy` 与 B4a 三空槽合流；管道不变
- **Status**：Accepted
- **Context**：`policy-approval`/`policy-quota`/`policy-egress` 已声明未实现；工具管道 `policy` 段现取声明值；REQ-GOV-01/02 要求权限检查由治理插件承担、审批决策入审计可回溯策略条款。
- **Decision**：以三空槽为实现载体，对外暴露单一 `ctx.policy` 服务（策略求值、审批矩阵、配额读取 `ctx.runs` 预算、出网策略三段）；`ToolExecutionPipeline` 的 policy 段改为向 `ctx.policy` 求值，未启用治理时回落现有声明式策略（"未启用时行为逐字不变"）；审批闭集与授权档位三档语义**不变**；风险四级（只读/草稿/写入/发送）映射到审批矩阵（W2.1）。
- **Consequences**：治理 bundle 与服务键需先于业务加载；审计行必须带策略条款引用（`policyReason` 既有）以便回溯；不得新增第二条放行路径（静态检查执行入口唯一）。

### ADR-06 四区压缩：事件只增、摘要非真值、与 trim 分工
- **Status**：Proposed（待 Q-03 拍板阈值与固定头固化时机）
- **Context**：无压缩插件；`session_events` 有 `system/trim`（硬裁剪，fail-closed）；REQ-CTX-01…07 要求四区模型、保护项、压缩事件对、异步、非唯一真相、可审计。
- **Decision**：在 `SESSION_EVENT_KINDS` 只增 `compaction_starting`、`compaction_complete`（成对、带前后 Token、压缩率、保留 key、被压缩区间）；四区（固定区/固定头/压缩区/活跃区）作为上下文装配的视图与配置，**不改**原始事件记录；保护项注册表在治理插件（业务初始化时声明；压缩跳过；压缩前校验在场、缺失拒压并告警）；压缩异步不阻塞主循环；`system/trim`（硬裁剪）与 compaction（语义摘要）分工写明：trim 保安全上界，compaction 保语义连续；污染重置（REQ-CTX-06）只需"按台账/事件恢复并新开会话"的命令，不复用会话上下文。
- **Consequences**：`SESSION_EVENT_MAX_PER_SESSION=2000` 容量需与压缩记录共存（压缩记录也占事件位，需预算）；折叠投影只增字段；摘要删除后可重放（AC-06）。

### ADR-07 按阶段工具暴露：能力面之上加动态可见集
- **Status**：Accepted
- **Context**：`capabilitySurfaceOf` 已静态计算能力面；REQ-TOOL-02 要求按阶段与权限在 `pre-step` 动态计算可见集，禁止每轮注入全量 Schema。
- **Decision**：新增 `agent/pre-step` 钩子：输入＝阶段（规划/执行/验证）+ 预设能力面 + 权限策略；输出 `visibleTools`（可见集⊂全量）；可见集变化发事件；`toolWhitelist`/`readScope` 仍是能力面，授权仍在管道；不改变 `Skill`/`Tool` 注册契约。
- **Consequences**：需要阶段词表（只增枚举）与可见集事件；与现 `capabilitySurfaceOf` 双轨计算时以交集为准；对 7 预设默认行为不变（默认可见集＝现行能力面）。

### ADR-08 可操作错误：只增字段、MCP 不扩
- **Status**：Accepted
- **Context**：`HarnessErrorCode` 闭集覆盖失败分类；REQ-TOOL-05 要求 `code`/`retryable`/`hint` 三字段。
- **Decision**：错误响应对象只增可选 `retryable: boolean` 与 `hint: string`（映射表在 protocol/domain，含默认映射与工具级覆盖）；`HarnessErrorCode` 不改义、不删；MCP 四工具信封形状不变（除非点名授权重算 `contract-snapshot`）；桌面 IPC 信封可携带新字段并同批改快照。
- **Consequences**：协议快照需按授权更新；渲染层错误呈现可选用 `hint`（不强制）；测试需断言"无信息通用错误"不出现。

### ADR-09 记忆两进程：会话记忆复用事件日志，长期记忆独立 Server
- **Status**：Proposed（待 Q-02/P-Q01 拍板审核人与 Server 进程/传输模型）
- **Context**：`session_events` 已是会话记忆；根服务无 `memory`；REQ-MEM-01…06 要求三层、写入分级、两进程、降级、删除回滚。
- **Decision**：工作记忆＝活跃区（不落盘，纯内存）；会话记忆＝`session_events` + 投影（已满足，仅补检索接口）；长期记忆＝新 `ctx.memory` 适配插件（Harness 进程内）+ 独立记忆 Server（另进程，传输模型待拍板：本机 HTTP/stdio 二选一）；写入分级（低风险自动写、高风险进 `pending_review` 审核、无审核拒并留审计）；记忆操作事件化（含 `sessionId`/记录 id）；Server 下线主循环降级放行并告警；删除/回滚后检索不可见；模型 Key/凭据不进记忆服务。
- **Consequences**：新增服务需五件套与授权；不建第二真相源（记忆写入事件化）；进程生命周期与 B5a/装机态交互需评估。

### ADR-10 观测与审计：审计是事实、指标是读数
- **Status**：Accepted（`ctx.telemetry` 落码时间归 P4-W4.1/B5）
- **Context**：`ctx.audit` 已有 JSONL 行但缺关联 id 全链与轮转；`ctx.telemetry` 未落码（GAP-03/B5）。
- **Decision**：`ctx.audit` 升级为统一 append-only sink：只增关联字段（`sessionId`/`runId`/`toolCallId`/`agentId`）、必须写类写失败拒绝执行、保留期轮转可配；`ctx.telemetry` 独立落地（no-op 默认、属性清洗去凭据/绝对路径、span 生命周期），指标字典对齐 new-version 42；脱敏规则与保留期归属治理插件（REQ-GOV-07/NFR-05）。
- **Consequences**：审计写入面性能与磁盘轮转需要预算；两服务职责分离（审计不可关、指标可降级）；新服务需授权。

### ADR-11 评测与回归门禁：三类集、回放与快照
- **Status**：Proposed（待 Q-04 触发条件量化）
- **Context**：有单测/DOM 用例/契约快照/四段门禁；无黄金集/对抗集/长程集回放门禁。
- **Decision**：建三类评测集（黄金集/对抗集/长程集，参考 11/27/37 专项）；回放与快照对比接入门禁（`check:eval` 一类，先作为独立脚本，稳定后再评估是否并入 `check:docs` 第五段）；对抗样本重点覆盖提示注入（25 专项）；评测不替代现有单测与契约快照。
- **Consequences**：评测集维护有 owner 与阈值（09 §7 门禁 8）；长程集成本需预算；门禁数量变化需同步 README/AGENTS 计数。

### ADR-12 跨端与手机：保持独立实现，先拍板 NX-01
- **Status**：Accepted
- **Context**：手机侧 Kotlin 独立实现长任务四键/台账/确认门；NX-01 通道形态未拍板；1132 只交文档。
- **Decision**：不强行对齐 TS `core/`；偏差登记；NX-01 拍板前不动桌面码；任一跨端通道先定鉴权与凭据面（模型 Key 只在本机宿主、通道不得携带凭据）；端轴字段入协议时只增不删；NX-04 的 `allowed-session` 补档前先定义手机侧会话寿命与失效点。
- **Consequences**：B6 落码时间取决于拍板；手机侧工程欠账（NX-05/06/07）独立批次推进。

### ADR-13 渲染层 FSD P2/P3 与文档门禁
- **Status**：Accepted
- **Context**：`monorepo/04` 定下 P1 已落码（判据+基线 78 条）、P2/P3 未执行；`check:fsd` 尚为独立脚本未并入 `check:docs`。
- **Decision**：P2 只做目录骨架迁移（纯移动+改导入+改别名，不改行为）；P3 业务目录收敛、基线清零，并把 `check:fsd` 并入 `check:docs` 第五段（同批改 README/AGENTS 段数口径）。每批单独提交、单独回滚。
- **Consequences**：迁移期两套别名并存的 tsconfig 调整；行为改动一律另开批。

### ADR-14 打包门禁与验证臂：先前置后接线
- **Status**：Accepted
- **Context**：B5a 未接线；现盘 `dist/` 无 `app.asar`；`dist/**` 有句柄锁。
- **Decision**：B5a 按三前置推进（解句柄锁/改仓外输出、无交互登录路径、表述纪律）；不纳 NSIS（`--dir` 档）；B5 未执行臂（LT-14、真机双视口、在线 ComfyUI、装机态、文件级符号链接）按环境条件逐项取证，落码前文档不得写"已接入/已通过"。
- **Consequences**：装机态验证解锁依赖 B5a；未执行臂在 ULTIMATE §30 与各批验收里实名登记。

---

## 5. 分阶段路线（波次、出口判据、回滚）

### P0 基线收口（第 0 波，2026-12-30 本批，登记批）

| 项 | 内容 | 出口判据 |
| --- | --- | --- |
| 文档归档 | 141 件旧文档归档至 `docs/archive/2026-12-30/`（MANIFEST.tsv/sha256） | 归档清单 141 件、sha256 校验一致 |
| 合订与路线图 | `docs/ULTIMATE.md`、`docs/REFACTOR-ROADMAP.md` | 两文件落盘；索引重建 `docs/README.md` |
| 清理与指针 | 删除已归档旧 docs；更新 `AGENTS.md`、根 `README.md` 等引用指向新文档 | `npm run check:docs` RC=0；旧路径链接不再指向不存在的仓内文件（归档路径注明仓内 `docs/archive/2026-12-30/`，2026-12-31 已由仓外迁回） |
| 门禁复算 | `check:docs` 四段、`check:ai`、`check:fsd`、`lint` 现状读数 | 见 ULTIMATE §29.4 回填 |

回滚：从归档根按 MANIFEST 恢复（`git show HEAD:docs/<path>` 亦可）。

### P1 = M0 治理底座（与 B4a 合流；出口：AC-01…AC-06；移除任一治理插件启动即拒）

| 波次 | 切片 | 主要改动面（预估） | 判据（出口） | 依赖 | 回滚 |
| --- | --- | --- | --- | --- | --- |
| **W1.1** | 终态原因字段与投影增量 | `harness-protocol` 类型（只增 `terminationReason`/枚举）；`harness-domain` 投影/快照只增；折叠单测；`contract-snapshot` 按授权重算 | 类型/快照字段只增；旧记录读兼容；单测全绿 | 无 | 关字段开关/回退提交（无数据迁移） |
| **W1.2** | 终止验证器 + Loop 显式状态机 + 工厂注册 | `harness-agent`：状态机（IDLE/PLANNING/EXECUTING/VERIFYING/终态）、验证器端口与默认验证器 `default-no-tool-call`、`verified` 带 `verifierId`+证据、`RETRY` 上限、`ctx.agents.setFactory` 一类注册；7 预设行为逐字不变回归 | AC-01 通过："模型声称完成但验证器未通过"不落 COMPLETED；状态序列可由事件重建；无模型输出直落终态路径 | W1.1 | 开关回落旧循环分支（行为逐字不变） |
| **W1.3** | 熔断 | 连续失败计数（同类工具）、权限拒绝即时熔断、约束违反熔断；`circuit_broken`；现场保留可续跑 | AC-02 通过：第 K 次后 `circuit_broken`；续跑对账一致 | W1.2 | 关闭熔断开关（回到原失败处理） |
| **W1.4** | `ctx.policy` + B4a 三空槽 + 治理 bundle 先加载 + 启动巡检 | 实现 `policy-approval`/`policy-quota`/`policy-egress`（或以一插件多能力，对外单一 `ctx.policy`）；`ToolExecutionPipeline` policy 段接 `ctx.policy`（未启用回落现行）；治理 bundle 在 `HARNESS_BUNDLES`/`PROFILE_BUNDLES` 前置；`resolveAssembly` 治理键保护；启动自检 | AC-05 通过（越权在审批前被拒、审计留痕、无结果事件）；注入覆盖治理键→启动失败并点名；缺任一治理插件→启动拒；`AGENTS.md` 计数（24/29/5/23/24 起复算）同批更新 | 无（可与 W1.1 并行） | 关 `ctx.policy` 开关回落声明式策略；卸载治理 bundle 回退 profile |
| **W1.5** | 四区压缩 + 保护项 + 钩子点 | 只增 `compaction_starting`/`compaction_complete` 事件；压缩服务（治理包）；保护项注册表；固定区逐字节不变/固定头首压固化；异步不阻塞；压缩记录（前后 Token/压缩率/保留 key/区间）；`agent/pre-step` 钩子（为 W2.2 预留）；与 `system/trim` 分工 | AC-04 通过（固定区逐字节不变、保护项 100% 在场）；AC-06 通过（删摘要重放一致）；AC-15 通过（压缩中模型调用异步不阻塞）；事件成对且带上限内预算 | W1.1 | 关压缩开关（无压缩＝原行为） |
| **W1.6** | 统一审计 sink | `ctx.audit` 只增关联字段（session/run/toolCallId/agentId）；必须写类写失败拒绝执行；保留期轮转；策略条款引用入审计 | AC-14 通过（按 session/run/toolCallId 全链可查）；必须写写失败拒绝执行用例；保留期生效 | W1.4 | 轮转开关可关（审计不可关） |

**P1 出口总判据**：AC-01…AC-06、AC-13、AC-14、AC-15 通过（其中 AC-13 启动失败属性在 W1.4 验收，AC-15 在 W1.5）；`npm run check:docs`、`check:ai`、单测全绿；新服务/插件计数同批落文档；未执行臂实名。

### P2 = M1 垂类能力（出口：AC-07…AC-09；删掉全部 Skill 硬约束用例仍全绿）

| 波次 | 切片 | 要点 | 判据 | 依赖 |
| --- | --- | --- | --- | --- |
| **W2.1** | 风险四级与审批矩阵 + 预算三轴评估 | 只读/草稿/写入/发送四类，绑定审批策略；发送类无审批不可执行；Token/时长预算轴进策略（评估，可拆子批） | AC-09 通过（发送类无审批被拒并给可操作错误）；AC-07 通过（删 Skill 硬约束用例全绿） | W1.4 |
| **W2.2** | 按阶段工具暴露裁剪 | `agent/pre-step` 动态计算 `visibleTools`（阶段×权限×能力面）；变化有事件；默认行为＝现行能力面 | AC-08 通过（单轮可见 Schema ⊂ 全量且随阶段变化）；延迟预算 P95≤50ms（建议，可配） | W1.5 |
| **W2.3** | 可操作错误 `retryable`/`hint` | 错误对象只增两字段；默认映射；工具级覆盖；MCP 形状不变 | REQ-TOOL-05 用例；无信息通用错误 0 命中 | W1.4/W2.1 |
| **W2.4** | 领域规则引擎（10 专项）与 Skill 版本化（18 专项）+ 硬约束机检（REQ-SKILL-03） | 硬约束登记归属层与判据、门禁输出强制点文件；Skill 版本包与兼容治理 | 每条硬约束有判据；`check:ai` 扩展或新增 `check:skills`；版本兼容用例 | 无（可与 W2.1 并行） |
| **W2.5** | 子任务分治评估（REQ-LOOP-06 / 19 专项四前提） | 默认关闭；先评估四前提（上下文复杂度、变更频率、工具集独立性、入出参结构化）是否成立；不成立则不做 | 评估结论登记（不做也登记）；若做：默认配置不注册该工具 | W2.2/W2.4 |
| **W2.6** | 评测集与门禁（11/27/37 专项） | 黄金集/对抗集/长程集、回放与快照、门禁接线（ADR-11） | 三类集达阈值；`check:eval`（独立脚本）RC=0；对抗集含提示注入用例 | W1.2/W2.1 |

### P3 = M2 记忆两进程（出口：AC-10…AC-12；停 Server 主循环仍收口）

| 波次 | 切片 | 要点 | 判据 | 依赖 |
| --- | --- | --- | --- | --- |
| **W3.1** | `ctx.memory` 接口与适配层 | 三层接口；工作记忆不落盘；会话记忆复用 `session_events`+投影；长期记忆接口占位；操作事件化 | 三层各有读写/检索接口；工作记忆无落盘面 | W1.5（压缩提取事件） |
| **W3.2** | 写入分级与审核 | 低风险自动写；高风险进 `pending_review`；无审核拒并留审计 | AC-11 通过（高风险自动写被拒并进 pending_review） | W3.1 + W1.6 |
| **W3.3** | 独立记忆 Server（进程/传输拍板后） | 进程边界（Harness 内适配插件 / Server 独立）；凭据不进；协议只增 | AC-10 通过（停 Server 主循环完成、降级有告警）；进程拓扑图入文档 | W3.1 |
| **W3.4** | 删除/回滚与超期驳回 | 按用户/会话/记录删除；删除后检索不可见；回滚 | AC-12 通过（删后检索命中 0） | W3.2/W3.3 |
| **W3.5** | 降级演练与容量 | 外部依赖下线演练；容量/延迟读数 | 降级演练记录入验收；指标有读数 | W3.3 |

### P4 = M3 观测与演进（出口：AC-13…AC-15 通过（其中 AC-13/15 在 P1 已验）＋指标可导出、删记忆后检索为 0）

| 波次 | 切片 | 要点 | 判据 |
| --- | --- | --- | --- |
| **W4.1** | `ctx.telemetry`（B5）与指标字典（42 手册） | no-op 默认、attributes 清洗（无凭据/绝对路径）、span 生命周期；指标导出接口；看板数据源 | 指标可导出；属性清洗用例；新服务授权后落码 |
| **W4.2** | 压缩审计查询 | 按 session 查压缩记录（前后 Token、压缩率、保留 key、区间） | REQ-CTX-07 用例 |
| **W4.3** | 上下文污染重置（REQ-CTX-06） | 按台账/事件恢复并新开会话的命令与用例 | 命令与用例；不污染新会话 |
| **W4.4** | 脱敏与保留期（REQ-GOV-07/NFR-05） | 脱敏在进上下文前完成、规则可插拔；审计保留期可配 | 敏感样本进上下文前已打码；保留期生效有审计 |
| **W4.5** | 成本归因（30 专项）、模型路由（14/20/29 专项）、数据飞轮（21 专项） | 每任务 token/调用成本读数；路由策略；持续改进运营（选做） | 成本基线与预算读数（09 门禁 9）；评测驱动改进 |

### 贯穿线（独立批，可与任一 P 并行）

| 线 | 内容 | 现在能做的 | 触发/前置 |
| --- | --- | --- | --- |
| **T1 B4b** | 第三方可执行插件包与子进程隔离；`skill-provider-extension` 空槽落地 | 不授权不做（默认不加载） | 用户明确授权进程模型/依赖；安全契约五条 |
| **T2 B5 验证** | LT-14 真模型 E2E、真机双视口全臂、在线 ComfyUI 出图、装机态 | 先补可离线部分（DOM 用例、契约快照、静态判据）；联网/真机条件到位再取 | 模型端点/密钥、在线引擎、打包件（依赖 T3） |
| **T3 B5a 打包门禁** | `--dir` 档门禁；三前置 | 前置可先做：解 `dist/**` 句柄锁/改仓外输出、无交互登录路径、表述纪律 | 三前置满足后接线；不纳 NSIS |
| **T4 B6 / NX-01…04** | 跨端通道与手机遥控 PC 工作区 | 先拍板 NX-01（通道形态、鉴权、凭据面）；拍板后按新需求取号走五件套 | 用户拍板 NX-01；凭据不过通道 |
| **T5 monorepo P2→P3** | 渲染层 FSD 骨架迁移与业务收敛 | P2 可立即开工（纯移动+改别名）；P3 随后；基线只减不增 | `npm run typecheck`、vitest 全绿、`check:fsd` 基线下降；P3 后并 `check:docs` 第五段 |
| **T6 手机欠账** | NX-05 真机全臂 12 条、NX-06 测试源集、NX-07 词条三语 | NX-06 建 `test` 源集并锁四条纯函数；NX-07 收敛三语；NX-05 真机条件到位后取 | 编译臂 `./gradlew --offline --no-build-cache --rerun-tasks`；真机 |
| **T7 文档治理常态** | 每批同批复算 ULTIMATE/ROADMAP 相关节与 ADR；归档登记 | 新 ADR 落本文件 §4；新批次完成后更新 ULTIMATE §5/§29 | `check:docs` RC=0 |

**依赖关系**：W1.1 → W1.2 → W1.3；W1.4 独立可先行；W1.5 依赖 W1.1；W1.6 依赖 W1.4；W2.x 依赖 P1 对应项；W3.x 依赖 W1.5/W1.6；W4.x 依赖 P1–P3 读数面；贯穿线不阻塞主线。

---

## 6. 每波开工与收口模板

**开工（立项）**：
1. 取号走五件套（或拍板登记为无目录登记批）：需求清单写范围/不在范围、影响面（协议字段只增？schema 是否变？门禁计数变化？）、回滚策略（开关/版本回退）、未执行臂预告。
2. 对齐红线：字段只增不删、枚举只增不改义、点名授权才可改红线、治理不可覆盖、检查在管道、幂等 key、事件唯一权威、不建第二真相源、默认关闭失败关闭、开关只控新增。
3. 评估是否触及冻结面：`tool-pipeline.ts` 冻结（只读引用）、MCP 四工具快照（`contract-snapshot --check`）、`KernelHostStatus.services` 投影、`skill:*` DTO 键面。

**收口（DoD）**：
- 代码 + 测试（含回归"未启用时行为逐字不变"）+ 文档（五件套/ULTIMATE 相关节）+ 门禁（`check:docs`、`check:ai`、`check:fsd`、`lint`、`contract-snapshot --check`、相关单测）同批；计数复算；未执行臂实名；新 ADR 落本文件 §4；新归档/清理同批登记。
- 禁止：把计划写成实测；未执行臂计入通过；无证据声称"打包成功/已接入"；同批混入行为改动与目录迁移。

---

## 7. 验收矩阵（new-version 05 §11 的 AC-01…AC-15 → 本项目落地）

| AC | 场景 | 判据 | 对应 REQ | 归口波次 | 本项目复算方式（建议） |
| --- | --- | --- | --- | --- | --- |
| AC-01 | 模型声称完成但验证器未通过 | 状态不落 `COMPLETED`，转 `EXECUTING` 或 `FAILED` | REQ-LOOP-02 | P1-W1.2 | 验证器返回失败的注入用例：终态 `terminationReason ≠ verified` 或状态仍 EXECUTING/FAILED；无"模型直落终态"路径静态断言 |
| AC-02 | 工具连续失败 K 次 | 终止原因 `circuit_broken`，现场可续跑 | REQ-LOOP-04 | P1-W1.3 | 注入连续失败断言第 K 次 `circuit_broken`；台账/产物仍在 |
| AC-03 | `maxTurns=N` 构造 | 第 N+1 轮前失败，文案含 N | REQ-LOOP-03 | 已满足（回归锁） | 现有回合上限用例保留；文案与上界同源断言 |
| AC-04 | 压缩含保护项的会话 | 固定区逐字节不变，保护项 100% 在场 | REQ-CTX-01/02 | P1-W1.5 | 压缩前后固定区字节对比；保护项注册表在场断言 |
| AC-05 | 越权工具调用 | 审批前被拒，审计留痕，无执行结果事件 | REQ-TOOL-04、REQ-GOV-01 | P1-W1.4 | 构造越权调用：拒 + 审计行 + 无 `tool/result` 事件 |
| AC-06 | 删除压缩摘要后重放 | 任务状态可重建一致 | REQ-CTX-05、REQ-NFR-02 | P1-W1.5 | 删摘要后按事件重放折叠，状态一致 |
| AC-07 | 删除全部 Skill | 硬约束用例仍全绿 | REQ-SKILL-02 | P2-W2.1/W2.4 | 移除 Skill 目录跑硬约束用例集全绿 |
| AC-08 | 全量工具注入对比 | 单轮可见 Schema ⊂ 全量，且随阶段变化 | REQ-TOOL-02 | P2-W2.2 | 各阶段 `visibleTools` 真子集断言 + 事件记录 |
| AC-09 | 发送类工具无审批 | 调用被拒并给出可操作错误 | REQ-TOOL-03/05 | P2-W2.1/W2.3 | 无审批发送类调用被拒；错误含 `retryable`/`hint` |
| AC-10 | 外部记忆 Server 下线 | 主循环完成，降级有告警 | REQ-MEM-05、REQ-NFR-01 | P3-W3.3/W3.5 | 停 Server 后跑通一轮并断言降级告警 |
| AC-11 | 高风险记忆自动写入 | 被拒并进 `pending_review` | REQ-MEM-02 | P3-W3.2 | 高风险写入用例断言拒 + pending_review + 审计 |
| AC-12 | 删除长期记忆 | 检索命中为 0 | REQ-MEM-06 | P3-W3.4 | 删后检索 0 命中 |
| AC-13 | 治理插件被业务 bundle 覆盖 | 启动失败并点名 | REQ-ASM-03/06 | P1-W1.4 | 注入覆盖治理键的 bundle，启动失败并点名 |
| AC-14 | 审计回溯 | 按 session/run/toolCallId 全链可查 | REQ-GOV-03 | P1-W1.6 | 一条链的审计行按三类关联 id 全量查得 |
| AC-15 | 压缩并发 | 压缩期间模型调用不被阻塞 | REQ-CTX-03、REQ-NFR-04 | P1-W1.5 | 并发用例：压缩进行中主循环继续；延迟读数低于预算 |

**项目侧硬门禁**（每波收口复跑）：`npm run check:docs` RC=0；`npm run check:ai` RC=0；`npm run check:fsd` RC=0 且基线不增；`npx oxlint` 0 errors；`node scripts/contract-snapshot.mjs --check` RC=0（按授权重算除外）；`npm run typecheck`、`npm run test` 全绿；手机改动附编译臂与盘上判据。

---

## 8. 风险、开放问题与待拍板

### 8.1 来自 new-version 05 §12 的开放问题（沿用编号）

| 编号 | 问题 | 归属 | 建议默认（未拍板前按此假设设计，记录在案） |
| --- | --- | --- | --- |
| Q-01 | 终止验证器的验证接口由业务方还是平台提供？ | REQ-LOOP-02 / P1-W1.2 | 平台提供默认 `default-no-tool-call` 验证器 + 可插拔端口，业务可注册专属验证器 |
| Q-02 | 高风险记忆的审核人是人工、规则还是双人？ | REQ-MEM-02 / P3-W3.2 | 先规则+人工 `pending_review` 入口，双人审核后续可配 |
| Q-03 | 压缩阈值按 Token 绝对数还是占比？固定头固化时机？ | REQ-CTX-01/03 / P1-W1.5 | 占比+绝对数双阈值可配（默认按占比），固定头在首次压缩时固化 |
| Q-04 | 子任务分治的触发条件如何量化？ | REQ-LOOP-06 / P2-W2.5 | 默认关闭；先评 19 专项四前提，不成立则不做 |
| Q-05 | 沙箱形态（本地/远程）与出网策略？ | REQ-GOV-05 / P2 评估 | 按业务需要再定；当前工具面无代码执行面，不预建 |
| Q-06 | 审计保留期与脱敏规则归属？ | REQ-GOV-07/NFR-05 / P4-W4.4 | 保留期可配（默认按合规基线），脱敏规则由治理插件提供 |

### 8.2 本项目新增待拍板

| 编号 | 问题 | 影响 |
| --- | --- | --- |
| P-Q01 | 记忆独立 Server 的进程模型与传输（本机 HTTP / stdio 二选一；是否复用 MCP 通道） | W3.3 架构与 B5a 装机态 |
| P-Q02 | `ctx.policy` 服务与三空槽的关系：三插件各自实现共暴露一个 `ctx.policy`，还是一插件多能力（对外服务键单一） | W1.4 插件计数与 profile 数 |
| P-Q03 | `terminationReason` / `retryable` / `hint` 是否进 MCP 四工具信封 | 进则需点名授权 + `contract-snapshot --write` 重算 |
| P-Q04 | 四区压缩与 `system/trim` 的分工口径（trim 是否保留、压缩触发是否复用 trim 上限） | W1.5 语义与事件容量 |
| P-Q05 | `AgentRunStatus` 是否需要新终态（当前 7 值已覆盖 partial/failed/interrupted；新增须只增且点名授权） | W1.1/W1.2 状态机映射 |
| P-Q06 | 手机侧 `allowed-session` 的会话寿命与失效点（NX-04） | T4/T6 |
| P-Q07 | B5a 首前置的处置：解 `dist/**` 句柄锁还是永久改仓外输出 | T3 |
| P-Q08 | B4b 授权与签名机制、`skill-provider-extension` 空槽去留 | T1 与插件计数 |

### 8.3 风险与对策

| 风险 | 对策 |
| --- | --- |
| 新增治理服务/插件触发授权与计数连锁（AGENTS.md、bundle/profile 数、门禁夹具） | 每波同批复算计数与文档；新服务走五件套与点名授权 |
| 冻结面（`tool-pipeline.ts` 只读引用、MCP 快照、`KernelHostStatus.services` 投影）被误改 | 收口 DoD 复跑 `contract-snapshot --check` 与包边界门禁；改动冻结面须单独授权 |
| 压缩/记忆与 `SESSION_EVENT_MAX_PER_SESSION=2000`、单批 1 MiB 上限冲突 | 压缩记录计入事件预算（W1.5 设计时预算）；批量写入分片；超限整批 fail-closed 拒写保持一致 |
| 压缩摘要成为"第二真相源" | 硬性不变量：摘要可删可重放；投影不落库；AC-06 回归锁 |
| 治理插件被禁用导致静默 fail-open | 治理不可覆盖 + 启动自检（AC-13）；开关只控新增；新治理面默认关闭但开启后 fail-closed |
| 测试 flake（如 F-9 时区脆弱）与 Node 版本（engines >=24.16，本机 22.x） | 单测避免本地时区/时间依赖；CI/本机 Node 对齐；`pretest` 守卫提示 |
| 装机态/打包态验证缺失被误读为通过 | 表述纪律（ADR-14）；未执行臂在 ULTIMATE §30 与每批验收实名；`dist/` 无 `app.asar` 不得声称打包成功 |
| 与贯穿线并行的合并冲突（文档/门禁/计数） | 每波独立提交、独立回滚；文档收口集中在批末；ADR 编号顺延 |
| 手机侧偏差被单边"对齐"破坏 | 两侧形制不一致登记偏差、不擅自单边对齐；跨端先拍板 NX-01 |

---

## 9. 首批候选批次（建议顺序，取号自 1134 起顺延）

| 序 | 候选批次 | 类型 | 理由与出口 |
| --- | --- | --- | --- |
| 1 | （本批）文档归档 + ULTIMATE + REFACTOR-ROADMAP + README 重建 + 指针同步 | 登记批 | P0；出口 `check:docs` RC=0 与归档校验 |
| 2 | W1.1 + W1.2 终态原因字段 + 终止验证器 + Loop 状态机 | 五件套 | 治理底座第一块；AC-01；7 预设行为逐字不变回归 |
| 3 | W1.4 `ctx.policy` 与 B4a 三空槽 + 治理 bundle 先加载 + 启动巡检 | 五件套 | 治理不可覆盖（AC-05、AC-13）；与 GAP-01 合流；B4a 计数更新 |
| 4 | W1.5 四区压缩 + 保护项 + compaction 事件对 | 五件套 | AC-04、AC-06、AC-15；注意事件容量预算 |
| 5 | W1.3 熔断 | 五件套 | AC-02；依赖 W1.2 |
| 6 | W1.6 统一审计 sink | 五件套 | AC-14；依赖 W1.4 |
| 并行 | T5 monorepo P2 渲染层 FSD 骨架迁移 | 五件套或独立批 | 纯移动+改别名，可立即开工；不阻塞 P1 |
| 并行 | T6 NX-06 手机测试源集 / NX-07 三语 | 五件套 | 手机侧欠账；编译臂与盘上判据自带 |

> 新需求号按仓内 4 位规则顺延（1134、1135……）；五件套放 `docs/02-需求/<号>-<名称>/`，门禁 `check-five-piece` 对空集放行、新建目录后自动纳入检查。ADR 若被拍板取代，在本文件 §4 对应条目标注 Superseded 并追加新 ADR，不删旧条。
