# SoForge Harness 终极文档（2026-12-30 合订版）

> **本文是什么**：把 2026-12-30 之前产生的全部仓内文档（10 份根级专项、4 份 design-preview、11 个需求目录 × 5 份五件套、72 件 test-evidence，共 **141 件**）合订为一份自洽的现行事实与规范文本。旧稿原件曾归档至仓内 `docs/archive/2026-12-30/`（清单 `MANIFEST.tsv` / `MANIFEST.sha256` / `README.md`），该归档目录已于 2027-01-01 按用户要求整目录清空（本文即其唯一合订面；已跟踪件可经 git 历史回溯），`docs/` 根级与归档面均不再保留旧稿副本。
> **不纳入本文的文档**：`docs/spec/`（垂类 AI Harness 目标态文档集，00 + 01–42，2026-12-30 落盘）、`docs/monorepo/`（monorepo 与渲染层 FSD 规范，2026-12-30 落盘）——它们不属于"今天以前"，原样保留在仓，是本合订版的对照系与演进目标来源；`docs/REFACTOR-ROADMAP.md` 是依据本文事实与 spec 目标态制定的架构演进与重构路线图。
> **事实基准**：`git HEAD = 781b21c`（branch `main`）＋工作树内 1133 收口批的未提交改动（`git status --porcelain` 可复算）。文档与代码冲突时**以代码为准**；本文每条可复算事实尽量给出文件路径或命令，**旧稿中已退场的口径（如六语、形态轴、四身份、`awaiting-confirmation`）一律以"已退场"标注，不得当作现态引用**。
> **状态词表**（全文统一）：**已实现**＝代码在仓且单测/门禁复算为绿；**已落码**＝代码在仓、未完成独立验收；**部分验收**＝有明名未执行臂；**未执行**＝本机无环境/端点/授权，不计通过；**计划**＝仅登记在 `docs/REFACTOR-ROADMAP.md` 或 `docs/spec/`，代码未动。

## 目录

- **第一篇 产品与需求**：§1 定位与终极需求 · §2 路线范围与在册客户端 · §3 当前版本范围 · §4 需求编号体系 · §5 历史轮次台账（1114–1133） · §6 差距与残余 · §7 验收基线与工程命令
- **第二篇 架构与实现事实**：§8 分层总图 · §9 Cordis 内核与装配模型 · §10 插件编制 · §11 根服务 · §12 隔离即权限与工具管道 · §13 Agent 预设 · §14 Skill 体系 · §15 长任务模型（Agent Long Task Spec） · §16 存储与持久化 · §17 工作区边界与产出约束 · §18 文档附件与编码解码 · §19 协议、事件与 IPC · §20 客户端（桌面 / 手机） · §21 工程、门禁与依赖
- **第三篇 规范**：§22 长任务规范要点 · §23 预设规范要点 · §24 AI 约束（AGENT.md / SKILL.md） · §25 UI 规范要点
- **第四篇 演进与治理**：§26 决策时间线 · §27 1119 目标态蓝图合订 · §28 vNext 待办登记（B4a–B6 / NX-*） · §29 归档登记（2026-12-18 与 2026-12-30 两批） · §30 取证结论与未执行面合订
- **附录**：A 旧文档 → 本文映射表 · B 事实复算命令表 · C 术语表

---

# 第一篇 产品与需求

## 1. 定位与终极需求

**SoForge Harness** 是垂类 Super Agent 的 AI Harness 软件（参照 DeepSeek Harness / DSH 范式）：一套核心执行体（Cordis 内核 + 能力包 + 宿主 + 瘦客户端），领域能力以 Agent 预设与 Skill 声明式挂在旁边，内核不感知领域。终极需求五条（N1–N5，合订自旧 `docs/REQUIREMENTS.md` 首表）：

| 编号 | 需求 | 现状与判据 |
| --- | --- | --- |
| N1 | 垂类 Super Agent 的 AI Harness 软件，不是通用 Agent 平台。领域能力：小说→剧本→分镜→原画，以及角色／场景／怪物／武器／载具／电商／餐饮／家具视觉；内核与插件架构独立于领域 | 已实现：7 枚 dedicated 预设 + 8 枚角色 Skill + 3 枚内置图像技能，内核零领域词 |
| N2 | **所有预设 Agent 支持 Agent Long Task Spec** | 7 枚预设全部声明 `longTask`、全部走 `runAgentLoop`（1126 起并链，1127 后 7/7）；`report_unit`／`read_workspace`／预算／确认门／台账／投影／摘要齐备 |
| N3 | 只有 **Agent 预设**可称 Agent；其他能力一律作为 **Skill** | 7 枚 dedicated 预设（`AGENT_IDENTITY_RECORDS` 唯一声明点）；3 枚内置图像技能 + 8 枚角色 Skill 包（`kind: skill`）；无子智能体 / `dispatch_agent` 维度 |
| N4 | 桌面端是当前唯一**已全面落地并可验证**的产品形态；移动端 `apps/phone` 自 2026-12-19 经用户授权**正式在册**；Web 端 `apps/web` 自 2027-01-02 在册（本机单用户形态，已落码、部分验收，见 1141）（在册＝路线地位，不等于已验收，验收欠账见 NX-05…NX-07 与 1130 验收） | `apps/desktop`（Electron + React）已落地；`apps/phone`（Android / Compose，单模块 `:app`）在仓在册、部分验收 |
| N5 | 目标态架构成立：可查询的插件描述符、统一目录包服务、长任务服务化、可管理目录预设 | 已实现：`ctx.plugins`、`ctx.packages`、`ctx.runs`、`ctx.checkpoints`、6 条 `preset:*` 通道与设置页管理 |

**唯一 Agent 类目口径**（不可违背）：只有 Agent 预设拥有独立座位、独立运行、自己的 `longTask` 策略与可用能力面；其余能力（含原 8 枚"资产角色"）一律是 Skill（声明式能力包，由 `skill_load` 装载正文，不拥有独立运行）。预设与技能正文不得出现"调起另一个 Agent"的声明或指令；跨角色协同只有两种合法形态：**技能装载**与**工作区文件接力**。词表由 `scripts/check-agent-keywords.mjs`（C-09a–e，7 条规则）机检。

## 2. 路线范围与在册客户端

- **在册客户端三枚**：桌面 `apps/desktop`、移动端 `apps/phone`、Web `apps/web`（`soforge-web`，2027-01-02 用户要求落地的本机单用户形态，1141 已落码、部分验收）。
- **CLI 不在本版本路线内**；Web 端与服务端宿主在册（`host/src/web` 本机单用户 Node 宿主 + `apps/web` 浏览器桥接 + 共用界面 `packages/harness-ui`）；`design/*` 旧设计稿已归档出仓（`git ls-files design` = 0），**`apps/phone` 不属该批归档结果**（`git ls-files apps/phone` 非空），自 2026-12-19 经用户授权正式在册（登记见旧 `VERSION-NEXT-BACKLOG.md` 的 `NX-08`，已合订入本文 §28）。
- **在册 ≠ 已验收**：手机侧真机臂与单元层本轮未执行（`apps/phone/app/src` 只有 `main` 一个源集，无 `test`/`androidTest`）；在册只改变路线地位。
- **判据边界**：`scripts/check-package-boundaries.mjs` 的扫描面只有 TS 侧（`packages/*`／`core/`／`host/`／渲染层），不含 `apps/phone`；手机面约束落在工程内（依赖面收在 AndroidX/Compose、无测试源集、真机臂未执行），手机改动须自带编译臂（`./gradlew --offline --no-build-cache --rerun-tasks`）与盘上判据。
- **手机工程特殊约束**：单模块 `:app`，namespace `com.soforge.mobile`，源目录 `src/main/kotlin`；依赖只取 AndroidX/Compose/Material3/Datastore/Navigation/coroutines，**明确不引入** Hilt/KSP/Retrofit/OkHttp/Room/Coil/kotlinx-serialization（`app/build.gradle.kts` 尾注是裁定，不是能力缺口）；`local.properties`（只写 `sdk.dir`）属机器本地文件，被 `apps/phone/.gitignore` 排除；该目录没有 `package.json`，不经 npm 装配。手机是核心执行体的**第二具宿主投影**：不复用 TS `core/`，长任务四键/台账/确认门/运行归档在 Kotlin 侧按同口径独立实现；两侧形制不一致时登记偏差、不擅自单边对齐（偏差见 1130 实施方案 §8）；MCP 面与桌面 IPC 契约不因手机扩键。

## 3. 当前版本范围（1133 收口后的实现面）

自 2026-12-14 起历史五件套与逐轮取证台账不进仓，只留当批验收报告与归档副本。截至 2026-12-30 的现行有效实现面（由 1114–1133 各轮五件套合订）：

| 领域 | 现行事实 |
| --- | --- |
| 内核与插件 | Cordis 4 内核；`HARNESS_PLUGIN_IDS` 29 枚编译期 id（24 实现 + 5 空槽）；7 字段 `PluginDescriptor`；`resolveAssembly` 校验非法描述符与未知 config 键；`ctx.plugins` 只读投影；全局内建 17 根服务；7 个 bundle + 3 个 profile（desktop 23 / dev 24 / mcp-only 13） |
| 目录包与预设 | `ctx.packages`（`UnifiedPackagesService`）统一聚合技能与预设目录包；6 条 `preset:*` 通道 + `PresetPackagesSection` 设置页；信任确认/撤销写 `presets.trust` / `skills.trust` 审计；7 枚 dedicated 预设；8 枚角色 Skill |
| 长任务 | `runAgentLoop` 唯一步骤循环；`longTask` 四键 `{maxTurns, unitChars, readScope, progressMode:'off'|'unit'}`；`report_unit`（含可选 `conclusion` ≤200 字）；`read_workspace` 白名单双层断言；`exit_plan_mode` 预算预检 fail-closed；台账 `.soforge/long-task/<sha16(sessionId)>/<sha16(runId)>.json`（v1 / 256 KiB / 原子写 / 产物为准）；`foldSessionEvents` → `SessionProjection.longTask`；确认门只在 `before-unit`／`after-unit` |
| 调度与运行 | `ctx.runs` 账号粒度队列；`RunLimits` 默认 1／3，范围 1–4／0–16，`maxQueuedPerAccount=0` 合法；FIFO 出队；取消与账号切换/退出级联；`agents:run-limits` 只读通道；占用槽 `running`（`awaiting-confirmation` 已随确认门腿退场，出队到首帧 `running` 前有瞬态 `#starting`） |
| 协议与 IPC | `HARNESS_METHODS` 10；`HARNESS_EVENT_TYPES` 5；`HarnessErrorCode` 闭集只增；`AgentRunStatus` 7 值；`SESSION_EVENT_KINDS` 19；IPC 通道约 112 条（`app:*`／`window:*`／`auth:*`／`comfy:*`／`harness:*`／`llm:*`／`models:*`／`agents:*`／`tool:*`／`engine:*`／`files:*`／`workspace:*`／`session:*`／`data:*`／`skill:*`／`plugins:*`／`confirm:*`／`preset:*`）；MCP 四工具不变，长任务与目录包新能力只走桌面 IPC |
| 存储 | `WorkspaceDb`：`:memory:` SQLite + AES-256-GCM 加密快照；`SCHEMA_VERSION = 8`；10 张表；旧库不逐级迁移、命中即隔离重建；台账不落 DB、不改 schema（`conclusion` 不入台账） |
| 工作区边界（1128） | ComfyUI 产出只写当前工作区 `outputs/images/<会话段>/`；目标位置按**解析后路径**判定包含性（含符号链接复判）；工作区外禁止新建/覆盖/移动/删除；唯一例外＝用户显式自担风险且经原生对话框指认绝对路径（默认取消的逐次确认，审计只记 `basename` 与路径哈希），删除类不走例外 |
| 附件与解码（1133） | 编码感知解码 BOM → UTF-8 → GB18030；`AgentRunInput.documents`；`read_document` 分页工具；`TextDecoding/workspace/textDecoding.ts`；`WorkspaceUserMessage` 附件卡 |
| 界面 | 三语 zh-CN／en-US／ko-KR（1118 由六值收窄）；`soforge-design` 公共包组件（1104 起 `ui/*` 整包删除）；`SessionLongTaskCard`（`data-testid="long-task-card"`、`long-task-summary`、`long-task-unit-conclusion`）；`composer-budget-hint`；`PresetPackagesSection`；视口 1320×860 / 1024×700 |
| 门禁 | `npm run check:docs` = check-five-piece → check-doc-refs → check-package-boundaries → check-agent-keywords；另有 `check:ai`、`check:fsd`、`lint`(oxlint)、`contract-snapshot --check`、`smoke:desktop` |

## 4. 需求编号体系与登记规则

**两套编号并存，互不混用**：
- `REQ-<域>-NN`（旧 `docs/REQUIREMENTS.md` 的需求台账编号，域＝`A` 架构/装配、`G` 长任务与治理、`H` 宿主与契约、`D` 数据、`P` 安全、`L` 配置/启动、`U` 界面/前端），在本文 §3 与 §28 中保留为稳定引用；不新增。
- `docs/spec/` 的目标态编号 `REQ-LOOP/TOOL/SKILL/CTX/MEM/GOV/NFR/ASM/ORCH-…`（41 个文件前缀共 348 条），由 `docs/REFACTOR-ROADMAP.md` 承接，与旧 REQ 不映射合并、按差距逐条对齐。
- **轮次需求号**：4 位年份式编号（1114、1115、…、1133），每个有效需求在 `docs/02-需求/<需求号>-<名称>/` 下固定 5 份（需求清单 / 方案评估 / 实施方案 / 方案验收 / 前端对接文档）；编号闭环（`R-/D-/I-/AC-/FE-/E-` 引用必须在本目录有定义处，引用他需求写成 `10xx D-01`）与互链由 `check-five-piece` 复算。`docs/02-需求/` 于 2026-12-30 整批归档后仓内暂空，规则保留，新需求开工时按原形制建目录（门禁对空集放行）。
- **唯一 Agent 类目词表规则**：C-09a–e 见 §24。

**文档纪律**：改动同批复算计数与链接；引用本 checkout 不存在的规范/规划编号（`STD-NN`/`ARC-NN`/`ADR-N`）须在同一行给出出处；不把计划写成实测；未执行臂写"未执行"，不计入通过面。

## 5. 历史轮次台账（1114–1133）

合订自 `docs/02-需求/` 11 个目录（55 件）与旧 `docs/REQUIREMENTS.md` §2 尾注。所有轮次五件套原件原在归档 `docs/archive/2026-12-30/docs/02-需求/`（该归档目录已于 2027-01-01 清空）。

| 轮次 | 主题 | 要点与归口 | 归档态 |
| --- | --- | --- | --- |
| 1114 | 预设 Agent 对话链与章节落盘 | 012 轮：`turn/user`／`turn/assistant` 事件与 `turns` 投影（"模型可见 ⟺ 已记录"）；形态轴（`AGENT_RUN_MODES`、`AgentRunInput.mode`、`forms`）按 1114 D-01 整面退场；章节写盘工具 `workspace.write` 复用 `skillId/skillName` 承载确认载荷；1113 批起的草稿档层（`draft` 源）；1119 蓝图的 D-01…D-07 在此后展开 | 已实现 |
| 1115 | 桌面骨架存续与崩溃兜底 | 桌面壳层恢复与崩溃兜底；`inputPokes` 日志字面量 | 已实现 |
| 1117 | 子智能体维度退场与预设目录化 | 删 `dispatch_agent`／子智能体维度；8 枚资产角色改为 `kind: skill` 角色 Skill 包（1127 落位）；预设目录包装载三根 project/custom/user；C-09 词表门禁来源 | 已实现 |
| 1118 | 三语适配收敛 | `AppLocale` 六值 → 三值 `zh-CN`/`en-US`/`ko-KR`；老存档越界值读时归一并启动首轮写回；`locale-surface-retired.test.ts` | 已实现 |
| 1119 | Agent-Harness 垂类 DSH 应用目标态重塑（design-preview 蓝图／细化设计／实施方案） | D-01…D-07 决策、G-01…G-16 差距、B0–B6 批次、`ctx.*` 接缝目标 19–21 条；**不是需求五件套**，登记在 `design-preview/`，合订入本文 §27 | 归档 |
| 1126 | 目标定位修订与全预设长任务对齐 | 7 枚 dedicated 预设全部并链 `runAgentLoop`；`longTask` 四键口径定稿（默认 24／1200／[]／unit）；`agent-script`（120／4000／[]／unit）、`agent-novelist`（18／1200／['outputs/articles']／unit） | 已实现 |
| 1127 | AI-Harness 目标态重塑与桌面落地 | B1 插件描述符 + `ctx.packages`；B2 `ctx.runs`/`ctx.checkpoints`/`report_unit.conclusion`/`agents:run-limits`/`agents:budget-estimate`/6 条 `preset:*` + 设置页；B3 三语收窄、schema 7→8 去 `parent_run_id` 列与索引、`parentRunId`/`dispatchedByRunId`/`listAgentRunsByParent` 退场；`AgentPresetDescriptor.longTask` 唯一投影 | 已入库 `25b572c`／`eddd900`；验收通过（20 处 `路径:行` 硬锚后改「路径＋符号名」） |
| 1128 | ComfyUI 产出工作区边界与越界例外 | `workspace-containment.ts` 读写两侧共用；解析后路径包含性（含符号链接复判）；输出只写 `outputs/images/<会话段>/`；唯一例外＝原生对话框指认绝对路径 + 默认取消逐次确认 + 审计 basename/哈希；删除不走例外；15 条 AC＝通过 4／部分通过 9／未执行 2（在线出图、真机两跳例外、装机态、文件级真符号链接臂） | 已入库 `f78d8a2`（代码）、`7499dae`（测试）、`2e83662`/`07fd481`/`cbde05e`（文档）；**第二轮独立验收＝部分验收** |
| 1129 | 测试面取证批（轻② flake 修因 + 符号链接真证据升级） | 按定档不建五件套目录；判据归口 1128 方案验收第二轮；改动入库 `7499dae`／`cbde05e`／`d90c0fa` | 无目录（刻意），判决记 1128 验收 |
| 1130 | 跨端工作区手机落码与 PC 登记 | 手机侧四板块落码（真盘对账／确认门接审批链／环境·预设按端真实化／续跑接档）；「PC 作为工作区」桌面侧只登记未落码；Kotlin 侧独立实现长任务四键/台账/确认门，偏差登记实施方案 §8；**部分验收**：编译臂 RC=0，真机全臂与单元层未执行（无测试源集） | 代码与文档随 2026-12-19 收口提交入库；2026-12-19 `NX-08` 正式在册 `apps/phone` |
| 1131 | 长任务贯通与不兼容面退场 | 确认门挂起态 `awaiting-confirmation` 随确认门腿退场（占用槽单值 `running` + 瞬态 `#starting`）；`progressMode` 第三值 `'step'` 随 R-05 退场（闭集 `'off'|'unit'`）；`R-01` 台账读腿；残留 `N-1`…`N-6` 与两处覆盖缺口；验收＝**部分通过（PASS with named gaps）**，未执行臂＝装机态、真模型端到端、真机卡片可见性、文件级符号链接臂 | 代码入库 `3b058bc`（父 `4ffabd9` 为文档取数基线） |
| 1132 | 手机端 PC 工作区云端遥控 | **立项轮只交付文档**；走既有云端中转、桌面为执行体、手机作遥控；归口 NX-01…NX-04 | 未跟踪（仅归档副本 + 工作树）；文档在归档 `docs/02-需求/1132-*` |
| 1133 | 小说文件附件与长任务拆解分析 | 编码感知解码（BOM→UTF-8→GB18030）；附件卡 `WorkspaceUserMessage`；`AgentRunInput.documents`；`read_document` 分页工具；`TextDecoding/workspace/textDecoding.ts`；`agent-script` 长任务拆解分析 | 已落码并验收通过（工作树收口，未跟踪面见归档） |

## 6. 差距与残余

### 6.1 缺口台账（GAP-01…GAP-07，合订自旧 `REQUIREMENTS.md`）

| 编号 | 内容 | 归口 |
| --- | --- | --- |
| GAP-01 | 5 枚编译期空槽（`tool-llm-text`、`skill-provider-extension`、`policy-approval`/`quota`/`egress`）未实现；`ctx.policy`／可选 `ctx.workflows`／`ctx.modelAdapters` 未立项 | B4a；见 §28 与 ROADMAP |
| GAP-02 | 第三方可执行插件包与子进程隔离未实现；第三档 `signed-executable` 默认不加载 | B4b；需单独授权；不在当前版本 |
| GAP-03 | `ctx.telemetry`、LT-14 真模型 E2E、完整真机臂（在途卡片／空态／终态双档视口） | B5；LT-14 本机无端点，**未执行** |
| GAP-04 | 真实 ComfyUI 在线出图、安装态（打包后签名／升级）与全量既有设置页视觉走查 | **未执行**；不把 DOM 用例或预置投影当通过 |
| GAP-05 | 打包态 `resources/presets` 目录内容随包分发未验证；管理 UI 与 IPC 已落 | 后继打包批 |
| GAP-06 | 自动产物识别、跨运行共键显式映射、独立终态摘要之外的扩展（如 `artifactPath` 进摘要） | backlog；未授权 |
| GAP-07 | 1128 产出边界红线：helper、拒绝码穿信封、三语文案、读取侧同源断言、作用域分类机检、例外通道已落码已入库、第二轮独立验收＝部分验收；未执行面＝在线出图 AC-01／真机两跳例外 AC-08／装机态 AC-15（现盘 `dist/` 六枚产物只有 Electron 外壳、无 `app.asar`）／**文件级**真符号链接臂（目录级 `junction` 已取真证据） | 决策面已清空（Q-01…Q-10 全裁定，含「删除不走例外」「无档位」两条作废候选）；余为取证条件（环境/授权），非落码 |

### 6.2 契约残余（R1–R3，合订自旧 `docs/CONTRACTS.md`）

- **R1 — 审计可见性差异，不是放行面差异**：传输层自写审计行用对端自报的 `client`（`packages/harness-runtime/src/mcp.ts` 的 `skills.*` 成功/失败支各一处），harness 层写的带 `mcp:` 前缀。同一次外部调用在 `harness-audit.jsonl` 里同时出现 `agent` 与 `mcp:agent` 两种形态；放行判定只看加前缀后的作用域，不受影响。
- **R2 —（已修，保留登记）**：`skill_load` 应用链曾漏透传档位两枚（`policyOverride`/`policyReason`）；第 20 轮已补双 spread 并加装配锁 `host/tests/main/agent-load-skill-tier.test.ts`（6 例）。`SKILL_LOAD_TOOL` 声明值仍 `allow`，默认档零注入零新问，最严档（`ask-every-time`）要应答；装载支刻意未叠 `planReadOnly()`（"规划态是否禁装载"口径未签，待拍）。
- **R3 —（未修，登记）**：设置页"原地重选同一档"不重新授权宿主位。根因在公共包 `soforge-design` 的 `useControllableState` 以 `Object.is` 同值早退（设置页那条轴要"每次询问 → 完全访问"两跳才恢复；芯片轴 `AuthTierMenu`／`AuthTierChip` 可原地复位）。改公共包属框架源仓另批授权，本仓未动。
- **1113 批差量登记**：生效链五层（`session > workspace > builtin > registry` + 内存草稿层 `draft`，草稿层不进 `resolveEffectiveTier`）；推送点 7 枚 + 工作区指针写点 7 枚 = 14 枚入口能改宿主位；Q-01 草稿档跨会话粘滞、Q-02 工作区指针移动时按默认链重镜像（fail-closed 多问一次）。
- **1114 I-09 差量**：章节写盘确认载荷复用 `skillId`（归一后期望相对路径）/`skillName`（工具名（该路径）），不开协议新位；审计行不含路径；确认框可能显示未加序号的期望名，实际落点以工具结果为准；界面回显相对路径半边未落码，不得称已回显。

## 7. 验收基线与工程命令

```bash
# 门禁四段（当前盘面 RC=0）：五件套 → 文档引用 → 包边界 → Agent 词表
npm run check:docs
# 其它闸门
npm run check:ai        # AGENT.md / SKILL.md 约束聚合检查
npm run check:fsd       # 渲染层 FSD 六层依赖规则（R-FSD-01…09 + 基线）
npm run lint            # oxlint
node scripts/contract-snapshot.mjs --check   # 契约快照
npm run smoke:desktop   # 桌面冒烟
# 契约快照/类型/测试（workspace 全量）
npm run typecheck && npm run test
# 手机编译臂（真编译须带 --no-build-cache --rerun-tasks）
cd apps/phone && ./gradlew --offline --no-build-cache --rerun-tasks
```

- 归档时点 `check:docs` 读数：11 个需求目录 × 5 份、56 份文档、2 条引用豁免、包边界 8 条、词表 7 条 / 42 槽 / 4 夹具，RC=0。
- 清理后（2026-12-30 归档后）`docs/02-需求/` 为空、`docs/REQUIREMENTS.md` 不再存在：`check-five-piece` 与 `check-doc-refs` 对空集放行，`check-package-boundaries` 与 `check-agent-keywords` 照旧；复算结果以 `npm run check:docs` 实跑为准（见 §29）。
- 环境提示：`package.json` engines 要求 Node `>=24.16.0`；本机为 Node v22.x 时 `pretest` 的 `check-node` 会提示。
- 验收纪律：未执行臂（真机、真模型 E2E、在线 ComfyUI、装机态、文件级符号链接）不得计入通过；`dist/` 无 `app.asar` 时不得声称"打包成功"。

---

# 第二篇 架构与实现事实

## 8. 分层总图

**四层**（自外向内）：

```
形态层（客户端 UI）      apps/desktop（Electron 45 + React 19）   apps/phone（Kotlin / Compose，独立实现）
        │  只消费协议与投影（桌面经 preload → IPC；手机经 Kotlin 侧同口径通道）
客户端核心 core/         形态无关领域/端口/应用服务/BFF API/协议数据层（桌面渲染层经 @core 复用；手机不复用）
        │  宿主实现端口并暴露协议
宿主层 host/src/main     内核装配（Cordis）、系统绑定、IPC 投影（·host/src/main/bindings/ipc/*）、WorkspaceDb、台账、工作区边界
        │  挂载/装配
协议栈 packages/harness-* 9 包：core（内核/装配/描述符）、protocol（纯类型与校验）、domain（投影/类型）、
                         runtime（工具管道/网关/MCP 传输）、tool、skill、agent、llm、audit 等能力包
```

**依赖与边界不变量**（由 `scripts/check-package-boundaries.mjs` 复算，8 条）：
1. `packages/*` 零 `electron`；
2. 包间零深路径、包间不互相 import（只经内核服务 `ctx.<service>` 交互）；
3. `core/` 自包含（不引用 `apps/*`、`host/*`）；
4. `host/src` 不引用 `core` 或渲染层；
5. 客户端不直连模型、引擎或数据库；
6. 受控例外：技能目录包与预设目录包为目录装载面（`harness-skill/skills/*`、`harness-agent/agents/*`）；根路径不得取 `process.cwd()`；
7. 主机侧组合根 `host/src/main/index.ts` → `createHarnessPlugins` → `createAgentHostPlugins` 装配链固定（带测试锁）；
8. 渲染层经 `@core` 的入口只许 `shared/api/**` 与 slice `api/**`（`check:fsd` 的 R-FSD-06；P1 判据已落码，基线 78 条，P2/P3 目录迁移未执行）。

**仓库目录**：`core/`（52 个 TS 文件）、`host/`（主进程 + 绑定 + IPC 投影 + main 测试）、`packages/`（9 个 `harness-*` 包）、`apps/desktop`、`apps/phone`、`scripts/`（门禁与打包代理）、`config/`（`config.yaml`、`config.local.example.yaml`）、`gates/`（契约快照 `mcp-tools.snapshot.json` 等）、`docs/`。

## 9. Cordis 内核与装配模型

- **内核**：`cordis@4.0.0-rc.16`，只负责插件加载/卸载、依赖管理、服务与事件；没有特权内核，也没有第二个装配根。
- **一切能力皆插件**：模型适配、ComfyUI 工具、技能、Agent 预设（编译期身份记录 + 目录包）、存储、传输、长任务策略与工具工作流都是插件或能力包。**注册是副作用**：必须走 `ctx.effect` 或 `ctx.on`，插件卸载时自动撤销。
- **服务定位，不 import 实现**：消费方按 `ctx.<service>` 取能力，插件用 `inject` 声明依赖；依赖未就绪保持 `PENDING`，提供方消失时依赖方自动卸载、恢复后重载。内核提供 `reloadPlugin` / `disposePlugin` 按插件重载；`ctx.plugins` 给出只读描述符目录（`ctx.plugins.list()`）。
- **装配三件套**：
  - **bundle**（8 个，`HARNESS_BUNDLES`，定义在 `host/src/main/harness-bundles.ts`）：`desktop-core`、`comfy`、`llm`、`agents`、`transport-desktop`、`transport-mcp`、`mcp-core`、`dev-tools`。
  - **profile**（3 个：`desktop` / `dev` / `mcp-only`，`HARNESS_PROFILES`）：`PROFILE_BUNDLES` 逐 profile 列 bundle 集；生产 desktop 23 枚插件、dev 24 枚（含 `dev-hmr`）、mcp-only 13 枚。
  - **plugin descriptor**（7 字段：`id`、`kind`、`version`、`capabilities`、`configSchema`、`trustTier`、`source`）；`resolveAssembly` 消费目录、校验非法描述符与未知 config 键（fail-closed，未知 config 键拒绝）。
- **配置落地**：`config/` 内置默认 → `config.yaml` → `config.local.yaml` → 环境变量（REQ-L-01，schema 字段只增不改）；`PublicAppConfig`（`desktop-config.ts`）只暴露渲染层可见项；`agent:` 段（`historyRounds` / `historyMaxChars`）不进公开配置、不暴露给渲染层/ MCP。
- **宿主层职责**：`host/src/main/index.ts` 组合根；`harness-kernel-host.ts` 内核宿主与 `KernelHostStatus`（`services` 投影 15 枚，不含 `models`/`checkpoints`）；`harness-plugins.ts` 插件装配；`harness-agent-host.ts` Agent 宿主（网关、运行、台账、通道投影）；`bindings/ipc/*` 桌面 IPC；`workspace-db.ts` 存储；`workspace-long-task.ts` 台账文件；`workspace-read.ts` / `workspace-output.ts` / `workspace-containment.ts` 工作区读写与边界；`confirm-native.ts` 原生确认。

## 10. 插件编制

**29 枚编译期 id**（`HARNESS_PLUGIN_IDS`，`packages/harness-core/src/assembly.ts`）＝ **24 实现 + 5 空槽**：

| 组 | 插件 id | 说明 |
| --- | --- | --- |
| 内核基线 | `runtime-core`、`store-workspace-db`、`auth-bridge`、`audit-jsonl`、`confirm-native` | 运行时核心、存储、认证桥、JSONL 审计、原生确认 |
| 模型/引擎 | `llm-gateway`、`comfy-gateway`、`engine-comfyui` | LLM 网关、Comfy 网关、ComfyUI 引擎生命周期 |
| 技能 | `skill-registry`、`skill-provider-builtin`、`skill-provider-custom`、**`skill-provider-extension`（空槽）** | 内置/自定义提供方；扩展提供方未实现 |
| 工具 | `tool-registry`、`tool-comfy-image`、**`tool-llm-text`（空槽）** | 图像四工具已实现；LLM 文本工具未实现 |
| Agent | `agent-runtime` + 7 枚预设插件：`agent-script`、`agent-storyboard`、`agent-artist`、`agent-retail-ops`、`agent-video-blogger`、`agent-ad-creative`、`agent-novelist` | 与 `AGENT_IDENTITY_RECORDS` 尾序同集（`agent-runtime` 承载执行器） |
| 传输 | `transport-mcp`、`transport-ipc` | MCP（HTTP 127.0.0.1 + Bearer + Origin/Host 校验）与桌面 IPC |
| 策略（空槽） | **`policy-approval`、`policy-quota`、`policy-egress`** | 三枚策略插件未实现；`ctx.policy` 未立项（GAP-01 / B4a） |
| 开发 | `dev-hmr` | 仅 dev profile |

**枚举**：
- `PLUGIN_KINDS`（10）：`service-provider`、`tool`、`skill-package`、`agent-preset`、`workflow-template`、`model-adapter`、`transport`、`policy`、`host-binding`、`engine`。
- `PLUGIN_TRUST_TIERS`（4）：`builtin`、`trusted-directory`、`signed-executable`、`untrusted`；**第三档 `signed-executable` 默认不加载**（B4b 未授权，无子进程隔离）。
- `PluginSource`：`bundle:<name>` 或 `dir:<root>:<path>`；目录装载受信任档管控，需显式信任并写审计（`skills.trust` / `presets.trust`）。

**设置面**：`ctx.plugins` 只读描述符目录；设置中心「插件」面板经 `plugins:*` 通道列描述符；"Agent 预设"页 `PresetPackagesSection` 经 6 条 `preset:*` 通道管理目录预设（非内置包列表、来源根启停/路径、信任确认/撤销、不可用原因；只列 7 枚 dedicated 座位，8 角色 Skill 在技能面）。

## 11. 根服务（17 枚）

内核内建 **17 个根服务**（`ctx.<name>`）：`store`、`auth`、`audit`、`confirm`、`skills`、`tools`、`packages`、`harness`、`llm`、`models`、`comfy`、`engine`、`mcp`、`agents`、`plugins`、`runs`、`checkpoints`。`KernelHostStatus.services` 投影 15 枚（不含 `models` 与 `checkpoints`）。

| 服务 | 职责（要点） | 声明/实现位置 |
| --- | --- | --- |
| `store` | `WorkspaceDb` 封装：workspace/session/run/step/事件/资产/技能/预设设置；只对执行面开放只读白名单端口 | `host/src/main/workspace-db.ts` |
| `auth` | 账号态、登录/登出/令牌过期事件；账号切换触发运行级联取消与镜像复位（`auth/account-changed`） | `host/src/main/harness-plugins.ts` 等 |
| `audit` | JSONL 审计（`harness-audit.jsonl`）：确认、信任、自动放行、拒绝均留痕 | 宿主 + `packages/harness-*/audit` |
| `confirm` | 确认与审批应答端口（应用内对话框；无应答面落 `unavailable`，不回落原生框） | `host/src/main/bindings/confirm-native.ts` |
| `skills` | 技能注册表与调用（`skills.list`/`skills.invoke`）；装载 `skill_load` | `packages/harness-skill` |
| `tools` | 工具注册表（`IMAGE_TOOL_IDS` 4 枚 + 长任务工具 + 工作区读写工具） | `packages/harness-tool` |
| `packages` | `UnifiedPackagesService`：技能与预设目录包统一聚合、对账、启停与信任（`ctx.packages`，1127 B1）；旧 `skillPackages`/`reconcileSkillRoots` 不保留别名；两套 provider 盘格式与状态文件不变；`skill:*` DTO 12/5 键不扩面 | `packages/harness-skill/src/package-descriptor.ts`、`host/src/main/harness-plugins.ts` |
| `harness` | 宿主内核对客户端的 describe/projection 面（`host.describe`） | `host/src/main/harness-kernel-host.ts` |
| `llm` | LLM 网关（只经 `AgentGateway.completeText` 暴露给执行面，不开放句柄） | `packages/harness-llm` |
| `models` | 模型连接与远端型号（不投影到 `KernelHostStatus.services`） | `host/src/main/...`、`apps/desktop/src/shared/model-presets.ts` |
| `comfy` | ComfyUI 客户端/引擎管理；执行面不开放句柄，工具经注册表调用 | `packages/harness-runtime`、`harness-comfy` |
| `engine` | 引擎生命周期（启动/探活/停止/离线态 `engine_offline`） | 宿主引擎管理 |
| `mcp` | MCP 传输服务：四工具、Bearer、Origin/Host 校验 | `packages/harness-runtime/src/mcp.ts` |
| `agents` | Agent 网关（`AgentGateway`）：执行、历史读取、技能装载、步骤持久化；7 预设描述符 | `packages/harness-agent`、`host/src/main/harness-agent-host.ts` |
| `plugins` | 只读描述符目录 `ctx.plugins` | `packages/harness-core/src/kernel.ts` |
| `runs` | 账号粒度调度队列 `ctx.runs`：占用槽、`RunLimits`（默认 1/3，范围 1–4 / 0–16）、FIFO、取消级联、`estimateBudget` | `packages/harness-agent/src/run-scheduler.ts` |
| `checkpoints` | 长任务台账服务 `ctx.checkpoints`，与网关同实例；续跑对账；产物为准 | `host/src/main/workspace-long-task.ts` |

## 12. 隔离即权限与工具管道

**封闭执行面（`AgentGateway`）**：Agent 循环只经网关运行；可持有工具句柄，但每次调用必须先过单一管道：
```
policy（allow | ask | deny） → approval（闭集） → guard（参数/能力面校验） → exec → post-execute
```
实现：`packages/harness-runtime/src/tool-pipeline.ts`；管道冻结（只读引用）。

**审批闭集**：`allowed-once`（只授本次）、`allowed-session`（只授当前管道会话内存，账号切换即清空）、`rejected`、`cancelled`、`unavailable`。无应答面即 `unavailable`。

**执行面句柄禁运**：
- 不得持有 `secrets` 句柄；凭据不进执行面、协议、日志、审计、任务快照（REQ-P-01）。
- `llm` 不开放句柄（只经 `AgentGateway.completeText`）；`comfy` 不开放句柄（工具经注册表调用）；`store` 只按当前 workspace/session 命名空间开放**只读白名单端口**（如 `readArtifact`），写只走宿主侧 `persistRun` / `persistStep`。

**能力面 ≠ 授权面**：预设声明 `toolWhitelist`、`longTask.readScope` 与长任务 `report_unit` 都是能力暴露面（`capabilitySurfaceOf`），在调用边界（`ToolExecutionPipeline`）校验，**不构成授权**；授权判定一律来自运行期 `policy → approval → guard` 管道。能力字符串（技能/工具 id）只用于展示与审计，不用于强制。

**授权档位（三档）**：`ask-every-time`（逐次询问）、`auto-approve`（默认档，零注入零新问）、`full-access`（免应答；宿主在管道之前注入 `allow` 并写 `skills.autoapprove` 审计行）。档位经**进程级单值镜像** `externalConfirmPolicy` 传到宿主（`external-confirm-policy.ts` / `app-ipc.ts` 写侧唯一通道，无读回、无重试）。
- 生效链五层：`session > workspace > builtin > registry` + 内存草稿层 `draft`（1113 批，草稿层不进 `resolveEffectiveTier`）。
- 回收与镜像：五条复位腿（宿主切账号 `runtime.cancelOwner` + `setExternalConfirmPolicy(null)`；渲染层挂载同步；主动登出；令牌过期；同机换账号不登出）＋ prefs 侧 7 枚推送点 ＋ 工作区指针 7 枚写点（合计 14 枚能改宿主位的入口）。失败方向：抬档落空＝多问一次（保守）；回收推 `ask` 落空＝少问一次（fail-open，仅靠下一次成功推送纠正）。
- 已知残余：R3（设置页同值重选不重授权，根因在 `soforge-design` 的 `useControllableState` `Object.is` 早退）；R1（审计 `client` 前缀形态差异）；Q-01/Q-02（草稿档跨会话粘滞；工作区指针移动按默认链重镜像 fail-closed）。

**凭据与信任**：含可执行内容的目录包须显式信任并写审计（`skills.trust` / `presets.trust`）；第三方可执行插件默认不加载（B4b）。

## 13. Agent 预设

**唯一声明点**：`AGENT_IDENTITY_RECORDS`（`packages/harness-agent/src/identity.ts`）——7 枚 dedicated 记录；差异只走该单源 + 不可派生的 `packages/harness-agent/agents/<short>/AGENT.md` 与夹具。`AGENT_PRESET_MANIFEST`（`presets/index.ts`）按尾序同集；目录包装载经 `parsePresetMarkdown` / `PresetPackageProvider` 读同语义声明，唯一投影到 `AgentPresetDescriptor.longTask`（不手写第二份声明面）。

| # | 预设 id | 名称 | `longTask` 声明 | 备注 |
| --- | --- | --- | --- | --- |
| 1 | `agent-script` | 剧本统筹智能体 | `{ maxTurns: 120, unitChars: 4000, readScope: [], progressMode: 'unit' }` | 1133 起承载小说文件附件与长任务拆解分析 |
| 2 | `agent-storyboard` | 分镜统筹智能体 | `{}`（默认 24 / 1200 / [] / unit） | |
| 3 | `agent-artist` | 原画智能体 | `{}` | |
| 4 | `agent-retail-ops` | 网店运营智能体 | `{}` | |
| 5 | `agent-video-blogger` | 视频博主智能体 | `{}` | |
| 6 | `agent-ad-creative` | 广告创意智能体 | `{}` | |
| 7 | `agent-novelist` | 小说创作智能体 | `{ maxTurns: 18, unitChars: 1200, readScope: ['outputs/articles'], progressMode: 'unit' }` | 唯一带读取白名单的内置预设 |

- **预设组成**：身份记录字段（`id`、`name`、`description`、`payloadRequired`、`routingKeywords`、`longTask?` 等；`sessionShape` 随 1131 R-06 退场、`forms` 随 1114 D-01 退场）＋ `AGENT.md` 正文 ＋ 技能绑定（`skillScope`）＋ 输入提示（`inputHints`）＋ 描述符投影（`presetId`/`name`/`description`/`skillScope`/`inputHints`/`plan` 概要/`longTask`）。
- **装载与信任**：目录包三根（`project` / `custom` / `user`）；坏包只降级该包；信任状态持久在预设状态文件；内置 7 枚恒为 `builtin`。
- **协同**：只有技能装载与工作区文件接力两种；无 `dispatch_agent`、无子智能体维度、无 `parentRunId`/`dispatchedByRunId`/`listAgentRunsByParent`（1127 B2/B3 退场，schema 7→8 去 `parent_run_id` 列与 `idx_agent_runs_parent` 索引）。
- **预设规范要点见 §23**。

## 14. Skill 体系

- **内置 11 份 `SKILL.md`**（`packages/harness-skill/skills/<name>/SKILL.md`）：
  - 3 枚内置图像技能：`t2i`（文生图）、`edit`（图编辑，支持多参考图 1–4 张）、`archive`（归档/历史）。
  - 8 枚角色 Skill 包（`kind: skill`，原 8 枚"资产智能体"在 1127 塌成技能）：`character`、`scene`、`monster`、`weapon`、`vehicle`、`ecommerce`、`food`、`furniture`。
- **工具面**：`IMAGE_TOOL_IDS` 4 枚（`image.t2i` / `image.edit` / `image.archive` / `image.custom`）；使用方：`harness-tool`、`harness-skill`、`harness-agent`。
- **加载方式**：`skill_load` 是常驻能力面工具，把角色/技能 SKILL.md 正文并入当前 Agent 上下文（不是独立运行）；装载走同一工具管道（默认档 `allow` 零注入；`ask-every-time` 档要应答；被拒写 `confirmation:'denied'` 留痕）；装载只读正文、不执行不写盘；`planReadOnly()` 不叠在装载支（口径待拍，见 R2）。
- **技能类型**：`SkillCategory = 'comfyui' | 'llm-text'`；来源 `builtin | custom | extension`；作用域 `host | agent:<id>`；`llm-text` 不对外（MCP 面不暴露）；`agents.*` 默认不注册到 MCP。
- **目录包**：自定义技能与预设由 `ctx.packages` 统一管理（`custom_skills` 表 + 状态文件）；"扩展"提供方是空槽（`skill-provider-extension`）。

## 15. 长任务模型（Agent Long Task Spec）

一次长任务＝一个 Agent 预设的一次运行；长任务不是第二套循环或第二个装配根。规范正文要点见 §22，本节给出实现事实：

**四键契约 `AgentLongTaskPolicy`**（协议类型，全部可选）：
- `maxTurns`：默认 `24`，范围 1–500。
- `unitChars`：默认 `1200`，范围 1–200000。
- `readScope`：默认 `[]`（不可读）；仅相对路径；拒绝绝对路径/盘符/反斜杠/`~`/`.`/`..`/控制字符；**任一条目非法整表作废**。
- `progressMode`：闭集 `'off' | 'unit'`，默认 `'unit'`（原第三值 `'step'` 随 1131 R-05 退场，已入库 `3b058bc`）。

**预算约束**：`ceil(总量 / unitChars) ≤ maxTurns`；`exit_plan_mode` 提交计划时预检——清单单元数超 `maxTurns` 时在写任何 `plan/set`/`unit` 事件前以 `invalid_arguments` 拒绝（fail-closed）。启动前预算提示 `estimateLongTaskBudget` 复用 `longTaskBudgetProblem`，退化三值 `LongTaskEstimateDegradedReason = 'no-long-task' | 'empty-input' | 'estimate-unavailable'`，经 `agents:budget-estimate` / `ctx.runs.estimateBudget` 到 composer 提示位；**只提示不阻断**，`exit_plan_mode` 预检仍是唯一强制点。

**步骤循环 `runAgentLoop`**：
- 交付单元必须有稳定 `key`（续跑与事件都用它指代，不得用序号代替）；不得中途截断已开始的单元。
- 完成判据：一轮无工具调用（`{"calls":[]}` 或纯文本）；最终回复必须是交付清单；回合超限按执行失败收口（错误文案与循环上界读同一个解析值），不得静默"完成"。
- **能力面 `capabilitySurfaceOf`**：`skill_load`、`enter_plan`、`exit_plan_mode` 常驻；`report_unit` 仅在 `unitReporting` 时注入（`longTaskRulesOf`）；`read_workspace` 按 `readScope` 非空开放；`read_document`（1133）用于附件分页读取。预设 `toolWhitelist` 与能力面均在调用边界校验。
- 结算步输出标记（1114/1116）：`agent/step.output` 可选 `text` / `reasoning` / `incomplete` / `broken`（轮次步模型输出为未闭合调用块时置位，不写 `text`、连带 `incomplete: true`）；`BROKEN_BLOCK_RECOVERIES` 恢复上限，超限整轮以 `execution_failed` 落 `failed`，不静默报完成。

**工具面**：
- `report_unit`：报交付单元；只增可选 `conclusion`（≤200 字；空串/空白视为不提供；超长或非串拒绝且零写入）；`unit` 事件与 `SessionProjection.longTask.units[].conclusion?` 只增；`conclusion` 不入台账。
- `read_workspace`：只读白名单；宿主真实根/符号链接/普通文件/UTF-8/64 KiB **双层断言**（工具层 `packages/harness-tool/src/workspace/read.ts` + 宿主 `host/src/main/workspace-read.ts`）；返回不含绝对路径。
- `read_document`：附件分页读取（1133）；文档正文不进每轮模型输入，清单 `{name, chars}` 由 `documentsManifestOf` 暴露。
- `exit_plan_mode` / `enter_plan`：计划提交与预算预检。
- 工作区写盘工具 `workspace.write`：`policy: 'ask'` 每文件一次显式确认；规划态 `planReadOnly` 压成 `deny`（优先于任何档位）。

**进度事件与投影**：
- `unit` / `progress` 事件进 `session_events`；`foldSessionEvents` 是纯函数（同一事件序列两次折叠全等、乱序按 `seq` 排序后不变、重放幂等）；`SessionProjection.longTask` 由折叠得出、**不落库**（唯一权威是事件日志）；无事件时为未知态（`known: false`），界面走"本会话未记录"支。
- 不变量：每张卡自带折叠上界 `derivedFromSeq`（同快照内共享 `watermark`）；单卡 `n/m` 自洽且 `m ≥ n`（`done` 现算，不独立存计数器）；刷新单调不跳位（计划骨架只增不减、终态步骤不回退）。
- 事件存储上限（`session-projection.ts`）：`SESSION_EVENT_MAX_BYTES = 64 KiB`、`SESSION_EVENT_KIND_MAX_CHARS = 64`、`SESSION_EVENT_MAX_PER_SESSION = 2000`、`SESSION_EVENT_BATCH_MAX = 200`、`SESSION_EVENT_BATCH_MAX_BYTES = 1 MiB`（超限整批拒写，不逐条截断）；`kind` 封闭词表但存储按字符串收，未知 kind 折叠时忽略（枚举只增不改义）；`SESSION_EVENT_TRIM_KINDS` 可裁剪，`turn/user`/`turn/assistant` 永不裁剪。
- **会话事件 19 种 `SESSION_EVENT_KINDS`**（`packages/harness-domain/src/session-projection.ts`）：`plan/set`、`plan/step`、`plan/mode`、`goal/set`、`todo/write`、`tool/call`、`tool/result`、`system/trim`、`skill/load`、`agent/select`、`turn/user`、`turn/assistant`、`unit`、`progress`、`loop/state`、`loop/verify`、`compaction_starting`、`compaction_complete`、`tool/visible`（1136 按阶段工具暴露：仅可见集/阶段变化时写，折叠进 `SessionProjection.toolVisible`）。三投影（计划/目标/清单）+ `selection`（首值权威）+ `turns`（"模型可见 ⟺ 已记录"）+ `longTask` + `loop`/`context` + `toolVisible`。

**台账与续跑**：
- 路径：`<workspace>/.soforge/long-task/<sha16(sessionId)>/<sha16(runId)>.json`；版本 v1；单文件 ≤256 KiB；**原子写**（临时文件 + rename）；**产物为准**（工作区实际产物优先，台账回填不伪造 `conclusion`）。
- 台账不落 DB、不改 schema；续跑按工作区台账对账（1131 R-01 台账读腿）；`ctx.checkpoints` 与网关同实例。

**确认门**：只落单元边界 `before-unit` / `after-unit`（`long-task-gates.ts`）；非产物 `ask` 在单元中间拒绝且不触达审批弹窗；`awaiting-confirmation` 挂起态已随确认门腿退场（占用槽单值 `running` + 瞬态 `#starting`）。

**失败与终态**：`AgentRunStatus` 7 值：`queued`、`running`、`succeeded`、`partial`、`failed`、`cancelled`、`interrupted`；启动装配把在途运行统一标 `interrupted` 并保留 `outputs`（不跨重启续跑）；枚举只增不改义；`agent_runs` 旧库命中即整库隔离重建。

**步骤 kind 两轴**：`AgentStepKind = 'skill' | 'gate' | 'persist' | 'llm'` 是**声明轴**（预设/计划步骤表与门计数用它校验）；**运行快照轴** `recordOf` 只产 `llm` 与 `skill`（`gate`/`persist` 不对应独立运行步）。曾增 `llm`（1070 计划内文本步骤）与 `skipped` 运行状态（`RunStatus`，共 5 值）也属只增枚举。

**UI 反馈契约**（详见 §25）：`SessionLongTaskCard`（`data-testid="long-task-card"`）只读 `SessionProjection.longTask`；终态摘要区 `long-task-summary` 与逐单元结论 `long-task-unit-conclusion`（无结论不占位，非终态/compact 不渲染）；`composer-budget-hint` 三态（估算/越界/退化，桥缺失或调用失败静默降级）。

## 16. 存储与持久化

- **`WorkspaceDb`**（`host/src/main/workspace-db.ts`）：运行时以 `:memory:` SQLite 承载查询，落盘为 **AES-256-GCM 加密快照**；`SCHEMA_VERSION = 8`（1127 B3 单向抬版：去 `parent_run_id` 列与 `idx_agent_runs_parent` 索引，保留 `idx_agent_runs_user`）；**10 张表**：
  `workspaces`、`sessions`、`sync_state`、`skill_settings`、`custom_skills`、`assets`、`agent_settings`、`agent_runs`、`agent_steps`、`session_events`。
- **旧库策略**：不逐级迁移、无迁移脚本；命中旧版本即**隔离重建**（旧库改名隔离后新建），历史运行不批量改写、不跨重启续跑；`interruptActiveAgentRuns()` 在启动装配时把在途（`queued`/`running`）标 `interrupted` 并保留 `outputs`（旧库残留的 `awaiting-confirmation` 行既不中断也不归一，按"不留兼容也不批量改写"口径；`agent-run-reconciliation.test.ts` 的 legacy 臂复算）。
- **会话事件表 `session_events`**：`(session_id, seq)` 主键，键序即日志序；事件是唯一权威，投影不落库（每次折叠）；`SESSION_EVENT_MAX_PER_SESSION = 2000`、单事件 64 KiB、单批 200 行 / 1 MiB（见 §15）。
- **台账文件**：`.soforge/long-task/<sha16(sessionId)>/<sha16(runId)>.json`（v1 / 256 KiB / 原子写 / 产物为准 / `conclusion` 不入台账），不落 DB、不改 schema。
- **审计**：`harness-audit.jsonl`（宿主与传输层追加；`skills.trust`、`presets.trust`、`skills.autoapprove`、确认与拒绝均留痕；审计行不含工作区绝对路径）。
- **授权档位偏好**：落盘但不走 WorkspaceDb——渲染层 prefs 命名空间 `soforge.authRunTier`，键形如 `session.<id>` / `ws.<id>`，各带 `owner` 字段（按账号归属过滤与删除）。
- **工作区消息与附件**：会话文档 `WorkspaceMessageDoc` 联合（`schemaVersion` 保持 1；`kind: 'agent'` 等多态）；1133 附件卡由 `WorkspaceUserMessage` 渲染；产物图存引用不存 URL。

## 17. 工作区边界与产出约束（1128 红线）

- **产出位置**：ComfyUI 产出只写当前工作区目录内的 `outputs/images/<会话段>/`。
- **判定方式**：目标位置按**解析后路径**判定包含性（`host/src/main/workspace-containment.ts`，读写两侧共用），含符号链接复判；不靠输入字符串归一。
- **禁止面**：工作区目录外禁止新建、覆盖、移动、删除。
- **唯一例外**：用户显式自担风险且经**宿主原生对话框**指认绝对路径；默认取消的**逐次**确认；审计只记 `basename` 与路径哈希；**删除类一律不走例外**；例外通道只接受原生对话框返回的绝对路径（拒绝码穿信封、三语文案、作用域分类机检、读取侧同源断言均已落码）。
- **实现面**：`workspace-containment.ts`（新建）、`workspace-output.ts` 与 `bindings/media-protocol.ts`（原硬编码 `'outputs'` 字面改取常量）、`workspace-read.ts`（读取侧同源断言 + `readScope` 双层断言，返回不含绝对路径）。
- **状态**：已落码已入库（代码 `f78d8a2`、测试 `7499dae`、文档 `2e83662`/`07fd481`/`cbde05e`）；第二轮独立验收＝**部分验收**（15 条 AC＝通过 4／部分通过 9／未执行 2：在线出图 AC-01、真机两跳例外 AC-08、装机态 AC-15、文件级真符号链接臂；目录级 `junction` 已取真证据）。决策面已清空（Q-01…Q-10 全裁定，含"删除不走例外""无档位"两条作废候选）。
- **章节写盘 `workspace.write`**：`policy: 'ask'` 每枚文件一次显式确认；规划态由宿主 `planReadOnly` 压成 `deny`（优先于任何档位），拒绝即不产生文件；确认载荷复用 `skillId`（归一后期望相对路径）/`skillName`（工具名（该路径））；实际落点以工具结果为准（`已写入 <relPath>（N 字节）`），界面回显相对路径半边未落码。

## 18. 文档附件与编码解码（1133）

- **入口**：`AgentRunInput.documents`（宿主协议只增字段）；`normalizeRunDocuments` 单源归一：**最多 8 份**、文件名 ≤200 字符、单份 ≤2,000,000 字符、CRLF→LF、空白/非法丢弃、空名回落 `文档 N`。
- **模型可见面**：`documentsManifestOf` 只向每轮模型输入暴露 `{name, chars}` 清单，全文不进每轮输入；`payloadTextOf` / `validateInput` 把文档正文计入载荷与预算（有文档无文字也可通过）；**不进 MCP 四工具**。
- **读取**：`read_document` 分页工具（长任务能力面的一部分），用于附件按页读取。
- **编码感知解码**：BOM → UTF-8 → GB18030 顺序探测（`apps/desktop/src/renderer/src/workspace/textDecoding.ts`；1133 落码，覆盖小说 TXT 常见编码）。
- **界面**：`WorkspaceUserMessage` 附件卡（三语 `workspace.json` 词条；`apps/desktop/src/renderer/src/components/workspace/WorkspaceUserMessage.tsx`）。
- **预设联动**：`agent-script` 承载小说文件附件与长任务拆解分析（`unitChars: 4000`、`maxTurns: 120`）。
- **状态**：已落码并验收通过。

## 19. 协议、事件与 IPC

**协议事实源**：`packages/harness-protocol/src/`（`index.ts` + `desktop-ipc.ts` + `desktop-config.ts` + `desktop-models.ts` + `desktop-engine.ts` + `desktop-types.ts`），纯类型与纯校验，不依赖 Node/Electron/内核。`HARNESS_PROTOCOL_VERSION = 1`。

**`HARNESS_METHODS`（10）**：`host.describe`、`skills.list`、`skills.invoke`、`runs.get`、`runs.cancel`、`agents.list`、`agents.run`、`agents.run.get`、`agents.run.cancel`、`sessions.list`。

**`HARNESS_EVENT_TYPES`（5）**：`run/updated`、`skills/changed`、`host/status`、`agent/step`、`agent/token`。`HarnessEvent` 载体在 protocol；`agent/step` 是整步快照且**唯一事实源**（`output` 可带 `text`/`reasoning`/`incomplete`/`broken`）；`agent/token` 是推送腿不是契约面（载荷 `AgentTokenDelta = { agentRunId, stepId, channel: 'content' | 'reasoning', text }`；桌面 IPC 投影 `agentTokenEvent: 'agents:token-event'`；只向存活窗口广播；**一律不落盘**：不进 `persistStep`、不进会话事件、不进审计日志、不进任务快照；渲染层按 `AGENT_STREAM_FLUSH_MS` 合并窗口归并，终态即作废在途读数）。

**`HarnessErrorCode` 闭集（只增不改义）**：`invalid_arguments`、`not_authenticated`、`access_denied`、`skill_disabled`、`permission_denied`、`capability_denied`、`extension_disabled`、`confirmation_denied`、`run_limit`、`quota_exceeded`、`engine_offline`、`provider_offline`、`run_not_found`、`parent_cancelled`、`execution_failed`、`service_unavailable`、`plugin_unavailable`、`forbidden`、`TOOL_APPROVAL_REJECTED`、`TOOL_APPROVAL_CANCELLED`、`TOOL_APPROVAL_UNAVAILABLE`、`TOOL_ABORTED`、`TOOL_UNKNOWN`、`TOOL_ARGS_INVALID`、`TOOL_ENVIRONMENT_UNAVAILABLE`、`SKILL_NOT_FOUND`、`SKILL_BODY_TOO_LARGE`。校验函数 `isHarnessErrorCode`。

- **1137 可操作错误（只增可选）**：`RunError` 与 `IpcResult` 失败支 `error` 增 `retryable?: boolean`、`hint?: string`；`describeError`（`packages/harness-protocol/src/error-hints.ts`）覆盖全码（1138 后 28 码）默认可重试性与中文短句 `hint`（≤200 字），显式错误覆盖优先于工具级 `errorHints`、二者优先于默认表，未知码走通用兜底；`HarnessRunError` 与 MCP 四工具信封保持两字段不加新键。
- **1138 领域规则与硬约束**：`HarnessErrorCode` 27→28 只增 `CONSTRAINT_VIOLATION`（`describeError` 映射为不可重试、熔断即时码；规则 deny 经 `tool-pipeline.ts` 产出该码，普通策略 deny 仍 `TOOL_APPROVAL_REJECTED`）；`HARD_CONSTRAINTS`（`packages/harness-domain/src/hard-constraints.ts`，10 条 HC-01…HC-10，归属层/强制点文件+符号/判据测试+用例名，`removableBySkill` 恒 false）由 `packages/harness-domain/scripts/check.mjs` 在 `npm run check:ai` 复算；`policy.rules`（`AppConfig.policy`）经 domain `normalizePolicyRules`/`evaluatePolicyRules` 在 `createPolicyService` 同一 `ctx.policy` 链路求值（deny 优先 ask，缺字段/越界/重复 id 拒绝加载），命中回调写审计行（`kind: 'policy'`、`policyRef`、`decision`、`reason: policy-rule:<id>`）；Skill 目录包 frontmatter 只增 `compat`（10 键）并校验 `version` 语义版本、不兼容禁用给 `unavailableReason`（`load`/`setPackageEnabled` fail closed），正文越权声明由 `findSkillOverreachClaims` 在 `check:ai` 扫描；`npm run check:constraints` 临时移除 `packages/harness-skill/skills` 后在 `finally` 还原并运行硬约束用例集。

**其它协议枚举**：
- `AgentRunStatus`（7）：`queued`、`running`、`succeeded`、`partial`、`failed`、`cancelled`、`interrupted`。
- `AgentStepKind`（4，声明轴）：`skill`、`gate`、`persist`、`llm`；运行快照轴只产 `llm`/`skill`。
- `AgentLongTaskPolicy` 四键；`RunLimits`；`LongTaskEstimateDegradedReason`（3）。
- `AppLocale` 三值（`APP_LOCALES`：`zh-CN`、`en-US`、`ko-KR`）；`HostKind = 'desktop' | 'headless' | 'remote'`。
- `SkillCategory`（`comfyui` | `llm-text`）、`SkillSource`（`builtin` | `custom` | `extension`）、`SkillScope`（`host` | `agent:<id>`）、`ConfirmationPolicy`（`per-call` | `first-egress` | `none`）、`SkillParameterKind`（`number` | `text` | `boolean` | `image`）。
- `AgentPresetDescriptor`：`presetId`/`name`/`description`/`skillScope`/`inputHints`/`plan` 概要/`longTask`；形态轴字段（`forms`/`sessionShape`/`mode`）已退场，不设别名。

**桌面 IPC 投影**（`desktop-ipc.ts`，约 112 条通道）：前缀分族 `app:*`、`window:*`、`auth:*`、`comfy:*`、`harness:*`、`llm:*`、`models:*`、`agents:*`、`tool:*`、`engine:*`、`files:*`、`workspace:*`、`session:*`、`data:*`、`skill:*`、`plugins:*`、`confirm:*`、`preset:*`。变更纪律：只增不删、枚举只增不改义；长任务/目录包新能力只走桌面 IPC（不新增 MCP 工具或字段）；DTO 键数锁定：`skill:*` DTO 12/5 键不扩面；预设包 DTO 15 键包 / 6 键根；新增通道实例：`agents:run-limits`（只读）、`agents:budget-estimate`、6 条 `preset:*`（列包/列根/设根/启停/确认信任/撤销信任）、`agents:token-event`。
- 信封形制由 `harness-protocol` 校验函数与宿主 `bindings/ipc/*` 实现；拒绝码穿信封；通道声明→宿主注册→preload 订阅三点一致由 `host/tests/main/*` 与 `apps/desktop/tests/renderer/*` 装配锁复算。

**MCP 四工具**（`packages/harness-runtime/src/mcp.ts`，`transport-mcp` 插件，HTTP on 127.0.0.1 + Bearer token + Origin/Host 校验；MCP 面冻结已解除但本批不扩；新能力只走桌面 IPC；快照基线 `gates/mcp-tools.snapshot.json`，`node scripts/contract-snapshot.mjs --check`）：

| 工具 | 语义 |
| --- | --- |
| `skills.list` | 列出宿主层 `comfyui` 类别技能（含启停过滤与不可用原因） |
| `skills.invoke` | 逐次确认后提交生成；授权档位 `full-access` 时宿主在管道前注入 `allow` 并写 `skills.autoapprove` 审计行；确认作用域 `client` 加 `mcp:` 前缀；`params` 封闭、未知字段拒绝；内置 `edit` 支持 `references` 1–4 张（与单数 `reference` 互斥） |
| `runs.get` | 按 `runId` 取运行快照（幂等，终态不可逆） |
| `runs.cancel` | 取消在途运行并回传 ComfyUI stop 结果（失败进快照与审计） |

- 协议版本串：`2025-03-26` / `2025-06-18` / `2025-11-25` / `2026-07-28`（legacy 与 modern 双分发）；`llm-text` 类技能默认不对 MCP 暴露；`agents.*` 默认不注册。
- 宿主→客户端（HTTP）另有 `HARNESS_METHODS` 与事件；客户端直连面不做别的。

**轮次与会话历史**（1114 I-04/I-05）：一问一答以 `turn/user`、`turn/assistant` 两 kind 进 `session_events`，载荷 `{role, text, runId, presetId}`；写侧唯一入口 `host/src/main/session-turns.ts::appendTurnEvent`，挂在 `persistRun`（用户轮记在首次持久化、助手轮只记 `succeeded` 终稿），按 `(runId, role)` 幂等；无 `sessionId` 的 MCP 面不参与轮次面；读侧 `readAgentHistory` 经网关只读成员 `sessionHistory(sessionId, excludeRunId)` 在执行时取数并拼在本次输入前；上限在 `config/config.yaml` 的 `agent.historyRounds`/`agent.historyMaxChars`（**未冻结**，OPEN-13），不进 `PublicAppConfig`；越界整段回落默认并留 `[turns] 历史上限不合法` 告警；轮次事件永不裁剪（`SESSION_EVENT_TRIM_KINDS` 不含它们），满库无可裁行时整批 fail-closed 拒写、写侧留痕、不改运行语义。

## 20. 客户端（桌面 / 手机）

### 20.1 桌面 `apps/desktop`

- **形态**：Electron `45.8.3` + React 19 + electron-vite；产品名 `SoForge Harness`；主进程入口 `out/main/index.js`，electron-vite 主进程入口指向 `../../host/src/main/index.ts`；packages 装配 `@soforge/desktop`。
- **渲染层现状**：`apps/desktop/src/renderer/src/` 为**平铺目录**（`components/`、`workspace/`、`services/`、`runtime/`、`layouts/`、`styles/`、`i18n/`、`locales/`、`hooks/`、`assets/`、`ui/`、`App.tsx`、`crash.ts`）——FSD **P1 判据已落码**（`scripts/check-renderer-fsd.mjs` + `renderer-fsd-baseline.json` 78 条 + `.oxlintrc.json` + `check:fsd`/`lint`/`lint:renderer`），**P2（六层骨架迁移）与 P3（业务目录收敛）未执行**；目标六层 `app`(6)/`pages`(5)/`widgets`(4)/`features`(3)/`entities`(2)/`shared`(1)，`@core` 只许从 `shared/api/**` 与 slice `api/**` 进入（R-FSD-06）。
- **组件来源**：`soforge-design` 公共包（1104 起 `ui/*` 整包删除，渲染层组件一律来自公共包；R-FSD-08 只许 `shared/ui/**` 与 `app/**` 用 `soforge-design`）。
- **三语**：`locales/zh-CN`、`en-US`、`ko-KR`；词条目录无退场档位；老存档越界值读时归一并启动首轮写回（`locale-surface-retired.test.ts`）。
- **关键界面面**（testid 与组件）：
  - `SessionLongTaskCard`（`long-task-card`、`long-task-summary`、`long-task-unit-conclusion`）——只读 `SessionProjection.longTask`；无结论不占位、非终态/compact 不渲染。
  - `WorkspaceComposer`（`composer-budget-hint` 三态：估算/越界/退化；桥缺失或调用失败静默降级）、`composerOwnership.ts`（`ComposerOwnership = 'agent' | 'free'`，`free` 是直调链标记、不进协议、不发 `agents:run`）。
  - `WorkspaceUserMessage`（附件卡，1133）、`AuthTierMenu`/`AuthTierChip`、`SettingsAuthTierSection`、`SettingsAgentPresetsPanel`、`PresetPackagesSection`、`ToolApprovalDialog`、`PluginsPanel`。
- **流式**：`services/agent-stream.ts`（`AGENT_STREAM_FLUSH_MS` 合并窗口）；`agent/token` 只推不落盘。
- **视口验收**：1320×860 / 1024×700 双档。

### 20.2 手机 `apps/phone`

- **形态**：Android / Kotlin / Jetpack Compose，单模块 `:app`，namespace `com.soforge.mobile`，源目录 `src/main/kotlin`；`app/src` 只有 `main` 源集（**无 `test`/`androidTest`，故无单元层**）。
- **依赖闭集**：AndroidX / Compose / Material3 / Datastore / Navigation / coroutines；**明确不引入** Hilt、KSP、Retrofit、OkHttp、Room、Coil、kotlinx-serialization（`app/build.gradle.kts` 尾注为裁定）。
- **构建臂**：`./gradlew --offline`（真编译须带 `--no-build-cache --rerun-tasks`）；`local.properties` 只写 `sdk.dir`、被 `.gitignore` 排除；无 `package.json`。
- **定位**：核心执行体的第二具宿主投影——**不复用 TS `core/`**；长任务四键/台账/确认门/运行归档在 Kotlin 侧按同口径独立实现；两侧形制不一致登记偏差、不单边对齐（偏差见 1130 实施方案 §8）；MCP 面与桌面 IPC 契约不因手机扩键。
- **1130 落码四板块**：真盘对账、确认门接审批链、环境·预设按端真实化、续跑接档；「PC 作为工作区」桌面侧只登记未落码（NX-01…NX-04）；1132 为立项轮只交文档（手机端 PC 工作区云端遥控，走既有云端中转、桌面为执行体、手机作遥控）。
- **状态**：**部分验收**——编译臂 RC=0，真机全臂与单元层未执行；2026-12-19 `NX-08` 正式在册。

## 21. 工程、门禁与依赖

**workspace 布局**：根 `package.json` 用 npm workspaces（`apps/*`、`packages/*`；1104 起 `ui/*` 整包删除，本仓无待发布包）。`apps/phone` 不入 npm 装配。维护决策见 `docs/monorepo/`（维持 npm workspaces，不引 Turborepo/pnpm；oxlint 替代 ESLint）。

**依赖版本**（2026-12-30 盘面）：`typescript ^7.1.2`、`vite ^8.4.6`、`vitest ^5.1.2`、`electron 45.8.3`、`cordis 4.0.0-rc.16`、`oxlint ^1.100.0`。`package.json` engines：Node `>=24.16.0`。

**根脚本**：

| 脚本 | 命令 | 说明 |
| --- | --- | --- |
| `check:docs` | `check-five-piece && check-doc-refs && check-package-boundaries && check-agent-keywords` | 文档四段闸门 |
| `check:ai` | `node scripts/check-ai-constraints.mjs` | 7 枚 `AGENT.md` + 11 份 `SKILL.md` 结构/约束聚合（3 个包内入口） |
| `check:fsd` | `node scripts/check-renderer-fsd.mjs` | 渲染层 FSD R-FSD-01…09 + 基线 78 条（P3 后降为 0 并并入 check:docs 第五段——**未执行**） |
| `lint` / `lint:renderer` | `oxlint` / `oxlint apps/desktop/src/renderer/src` | 静态检查 |
| `contract-snapshot` | `node scripts/contract-snapshot.mjs --check` | MCP 四工具/通道快照对比（`--write` 需单独授权） |
| `smoke:desktop` | `node scripts/smoke-desktop.mjs` | 桌面冒烟 |
| `pretest` | `node scripts/check-node.mjs` | Node 版本守卫 |
| `dev:desktop` / `build` / `test` / `typecheck` | workspace 代理 | 常规开发 |
| `dist` / `dist:client` / `dist:desktop` | `scripts/release-pack.cjs` | 打包代理；B5a `--dir` 档门禁**未接线** |

**门禁行为细则**：
- `check-five-piece`：只读 `docs/02-需求/**` 子目录（2026-12-30 归档后为空，脚本对空集放行并给出说明）；并**无条件**检查 `docs/README.md` 与 `docs/REQUIREMENTS.md` 的相对 `.md` 链接不断链、`02-需求` 索引不重复登记（后者已不存在则跳过）。规则：每目录恰 5 份、文件名 `{需求号}-{名称}-{类型}.md`、H1、`| 项 | 值 |` 文档头（需求号/状态/关联文档）、`## N.` 章节连续、五路互链、编号闭环（`R-/D-/I-/AC-/FE-/E-`）、相对 .md 链接存在、`STD-/ARC-/ADR-` 需同行出处。
- `check-doc-refs`：扫描面＝`docs/REQUIREMENTS.md` + `docs/02-需求/**`（现均已归档→空集）；弱断言（`符号:行`）占比上限 45%；逐行豁免 `<!-- doc-ref:ignore 原因 -->`；不扫 `docs/ULTIMATE.md`、`docs/REFACTOR-ROADMAP.md`、`docs/README.md` 与 `AGENTS.md`（该四件为不入闸面）。
- `check-package-boundaries`：TS 侧 8 条（见 §8），不含 `apps/phone`。
- `check-agent-keywords`：C-09a–e 唯一 Agent 类目词表（7 条规则 / 42 槽 / 4 夹具）；禁"子智能体/调度智能体/dispatch_agent"等词形出现在预设与技能正文；判据出处与本文 §24 对应。
- `check:ai`：校验 `AGENT.md`（7）/`SKILL.md`（11）的 frontmatter、必需章节、约束强度分级与禁止项；聚合 3 个包内入口脚本。
- `check:fsd`：R-FSD-01…09，基线文件 `scripts/renderer-fsd-baseline.json`（78 条存量违规，只减不增）；脚本在探针下 RC 1 并带规则号。

---

# 第三篇 规范

## 22. 长任务规范要点（Agent Long Task Spec 合订条文）

> 规范原件（旧 `docs/DESIGN-LONG-TASK-SPEC.md`）已归档；本节是条文级合订，实现面见 §15。

- **LT-01 唯一 Agent 类目**：只有 Agent 预设可称 Agent；其他能力一律是 Skill。预设与技能正文不得出现"调起另一个 Agent"的声明或指令；跨角色协同只有技能装载与工作区文件接力两种形态；不得恢复 `dispatch_agent`、子智能体维度或旧字段别名。
- **LT-02 长任务＝一预设的一次运行**：唯一循环 `runAgentLoop`，不建第二套循环或第二个装配根；运行身份＝`runId`（不再有父运行/子运行）。
- **LT-03 四键契约**：`longTask { maxTurns=24 (1–500), unitChars=1200 (1–200000), readScope=[] (仅相对路径、非法整表作废), progressMode='off'|'unit'（默认 'unit'）}`，全部可选；策略由预设自身声明（内置＝`AGENT_IDENTITY_RECORDS` 字段；目录包＝`parsePresetMarkdown`/`PresetPackageProvider` 同语义），唯一投影 `AgentPresetDescriptor.longTask`；不得手写第二份声明面。
- **LT-04 预算**：`ceil(总量 / unitChars) ≤ maxTurns`。`exit_plan_mode` 提交计划时预检——清单单元数超 `maxTurns` 时在写任何 `plan/set`/`unit` 事件前以 `invalid_arguments` 拒绝。启动前预算提示只提示不阻断；`exit_plan_mode` 预检是唯一强制点。
- **LT-05 交付单元**：必须有稳定 `key`（续跑与事件都用它指代，不得用序号代替）；不得中途截断已开始的单元；每单元完成时经 `report_unit` 上报（可带 `conclusion`，≤200 字，空串/空白视为不提供，超长/非串拒且零写入）。
- **LT-06 完成与失败**：完成判据＝一轮无工具调用（`{"calls":[]}` 或纯文本）；最终回复必须是交付清单；回合超限按执行失败收口（错误文案与循环上界读同一个解析值），不得静默"完成"。
- **LT-07 能力面**：`skill_load`、`enter_plan`、`exit_plan_mode` 常驻；`report_unit` 仅在 `unitReporting` 时注入；`read_workspace` 按 `readScope` 非空开放；`read_document` 用于附件分页读取。预设 `toolWhitelist` 与 `readScope` 是能力暴露面（`capabilitySurfaceOf`），校验在调用边界，不构成授权；授权一律来自 `policy → approval → guard`。
- **LT-08 读取边界**：`readScope` 仅相对路径；工具层与宿主层双层断言（真实根/符号链接/普通文件/UTF-8/64 KiB）；返回不含绝对路径；越界拒绝。
- **LT-09 进度与投影**：`unit`/`progress` 事件落 `session_events`；折叠纯函数（幂等/乱序不变/两次全等）；投影不落库、无事件为未知态；单卡 `n/m` 自洽且 `m ≥ n`；刷新单调不跳位；不跨卡做计数恒等断言。
- **LT-10 台账与续跑**：`.soforge/long-task/<sha16(sessionId)>/<sha16(runId)>.json`（v1 / ≤256 KiB / 原子写 / 产物为准）；`conclusion` 不入台账；续跑按工作区台账对账，回填不伪造 `conclusion`；不跨重启续跑（在途标 `interrupted`）。
- **LT-11 确认门**：只落 `before-unit` / `after-unit`；非产物 `ask` 在单元中间拒绝且不触达审批弹窗；挂起态 `awaiting-confirmation` 已退场。
- **LT-12 失败与降级**：预算估算退化三值 `no-long-task` / `empty-input` / `estimate-unavailable`；枚举只增不改义；`broken` 截断轮次步不写 `text`、连带 `incomplete: true`；`BROKEN_BLOCK_RECOVERIES` 超限落 `failed`。
- **LT-13 UI 反馈契约**：`SessionLongTaskCard` 只读 `SessionProjection.longTask`；`data-testid`：`long-task-card`、`long-task-summary`、`long-task-unit-conclusion`、`composer-budget-hint`；无结论不占位；非终态与 `compact` 不渲染摘要区；预算提示桥缺失或调用失败静默降级。
- **LT-14 步骤 kind 两轴**：声明轴 `AgentStepKind = 'skill' | 'gate' | 'persist' | 'llm'`（预设/计划步骤表与门计数校验用）；运行快照轴 `recordOf` 只产 `llm`/`skill`；两轴不得互当。
- **LT-15 会话轮次**：轮次问答以 `turn/user`、`turn/assistant` 进事件表；"模型可见 ⟺ 已记录"；下一轮历史只从 `session_events` 重建；用户轮记首次持久化、助手轮只记 `succeeded` 终稿；无 `sessionId` 不参与；轮次事件永不裁剪。

## 23. 预设规范要点（DESIGN-PRESET-SPEC 合订条文）

- **PS-01 组成**：一个 Agent 预设＝身份记录（`packages/harness-agent/src/identity.ts`，7 枚 dedicated）＋`packages/harness-agent/agents/<short>/AGENT.md` 正文＋技能绑定（`skillScope`）＋输入提示（`inputHints`）＋可选 `longTask` 声明；描述符由身份记录投影生成（`presetId`/`name`/`description`/`skillScope`/`inputHints`/`plan` 概要/`longTask`）。
- **PS-02 声明唯一性**：身份记录是内置预设的**唯一声明点**；`AGENT.md` 为不可派生正文；`longTask` 只声明一次并唯一投影到 `AgentPresetDescriptor.longTask`；目录包预设经 `parsePresetMarkdown` 读同语义声明；不得手写第二份声明面、不得在描述符里另写一份策略。
- **PS-03 目录包与信任**：目录包三根 `project` / `custom` / `user`；统一由 `ctx.packages`（`UnifiedPackagesService`）聚合、对账、启停与信任；坏包只降级该包、不拖垮其它包；含可执行内容须显式信任并写 `presets.trust` / `skills.trust` 审计；`signed-executable` 档默认不加载；不保留 `skillPackages`/`reconcileSkillRoots` 旧别名；两套 provider 盘格式与状态文件不变。
- **PS-04 技能绑定**：预设可绑定技能作用域 `agent:<id>`；内置 7 枚预设与 8 枚角色 Skill 的对应关系通过 `skillScope` 表达；角色 Skill 以 `kind: skill` 装载正文、不拥有独立运行。
- **PS-05 协同**：跨角色协同只有技能装载与工作区文件接力两种合法形态；禁止"调起另一个 Agent"、禁止子智能体/`dispatch_agent`；上一角色落盘、下一角色读取。
- **PS-06 预算上限**：预设声明的 `maxTurns`/`unitChars` 必须满足 `ceil(总量/unitChars) ≤ maxTurns`；目录包预设同口径；计划提交预检 fail-closed。
- **PS-07 单元与落盘**：交付单元稳定 `key`；落盘约定在工作区 `outputs/` 下按约定子路径（如 `outputs/articles`、`outputs/images/<会话段>/`）；交付清单形状＝逐单元「结论（done/failed/skipped＋一句理由）＋产物路径」；`readScope` 与落盘路径须自洽。
- **PS-08 骨架与模板**：新增预设走"身份记录 + AGENT.md + 夹具"骨架；不得复用"形态轴"字段（`forms`/`sessionShape`/`mode` 已退场）；不得新增第二套循环；新增预设插件需同步编译期插件 id 表、bundle、夹具与门禁计数。
- **PS-09 安全红线**：预设/技能正文不得要求执行面持有 secrets、不得声明越 `readScope` 的读取、不得绕过工具管道、不得声称绕过确认门；工作区写入一律走 `workspace.write`（ask）或产出边界约束。
- **PS-10 管理面**：设置中心「Agent 预设」页经 6 条 `preset:*` 通道管理目录预设（列包、列根、设根、启停、确认信任、撤销信任）；只列 7 枚 dedicated 座位，8 角色 Skill 在技能面；DTO 15 键包/6 键根不扩面。

## 24. AI 约束（AGENT.md / SKILL.md / RESOLUTION.md 与 check:ai）

- **受管文件**：`packages/harness-agent/agents/<short>/AGENT.md` × 7（`script`、`storyboard`、`artist`、`retail-ops`、`video-blogger`、`ad-creative`、`novelist`）与 `packages/harness-skill/skills/<name>/SKILL.md` × 11（3 内置图像技能 `t2i`/`edit`/`archive` + 8 角色 Skill `character`/`scene`/`monster`/`weapon`/`vehicle`/`ecommerce`/`food`/`furniture`）；`RESOLUTION.md` 为解析/核验说明件。现读复算：7 枚 AGENT.md / 11 份 SKILL.md。
- **结构**：每件必须有 frontmatter（标识字段如 `name`、`description`；SKILL 以 `kind: skill` 声明）与规范章节（角色定位、能力面与工具、工作流程、约束、输出/落盘约定）；正文面向模型，不写实现细节与内部路径；不出现"调起另一个 Agent""子智能体""调度智能体""dispatch_agent"等词形。
- **约束强度分级**：正文约束按强度分级书写（硬约束＝必须/禁止，越界即失败；软约束＝应当；建议＝可以），硬约束须可被验收或门禁复算；同一约束不得在不同章节自相矛盾。
- **门禁**：`npm run check:ai` = `scripts/check-ai-constraints.mjs` 聚合 3 个包内入口，检查 frontmatter、章节齐备、禁止词形与约束声明；`check-agent-keywords`（C-09a–e 词表，现读 7 条 / 42 槽 / 4 夹具）机检唯一 Agent 类目词表（`scripts/check-agent-keywords.mjs` 现文为词表规则唯一声明点）。两者在 `check:docs` 后段与独立脚本各跑一次。
- **词表判据出处**：唯一 Agent 类目与 Skill 归类（本文 §1、§22 LT-01、§23 PS-05）；判据逻辑以脚本现文为准。

## 25. UI 规范要点（DESIGN.md 合订）

- **组件来源**：渲染层组件一律来自公共包 `soforge-design`（三套主题令牌、受控组件语义、焦点环自证）；1104 起 `ui/*` 整包删除、`soforge-design` 是唯一公共组件包；不得在渲染层自写重复基础组件；`check:fsd` R-FSD-08 限定 `soforge-design` 只许 `shared/ui/**` 与 `app/**` 导入。
- **主题与令牌**：三主题经 `soforge-design` 令牌切换；不得硬编码色值/圆角/阴影；深浅主题下对比度、焦点环与选中态一致（1104 批取证覆盖 skins、focus-ring、post-unpin 等）。
- **三语**：`zh-CN` / `en-US` / `ko-KR`；所有用户可见字符串进 `locales/<lang>/*.json`；不得在 TSX 中写死可见文案；退场档位词条不得残留；老存档越界值读时归一并启动首轮写回；词条"现文是否仍为真"由三语同批审。
- **布局与视口**：桌面验收视口 1320×860 与 1024×700 两档；关键界面（工作区/输入区/长任务卡/设置页/预设包管理）在两档下不溢出、不遮挡、可操作。
- **长任务界面**（详见 §22 LT-13）：`SessionLongTaskCard`（`long-task-card`、`long-task-summary`、`long-task-unit-conclusion`）——只读 `SessionProjection.longTask`、未知态走"本会话未记录"支、无结论不占位、非终态/compact 不渲染摘要区；`WorkspaceComposer` 的 `composer-budget-hint` 三态（估算/越界/退化，只提示不阻断，桥缺失或调用失败静默降级）。
- **目录包界面**：设置中心「Agent 预设」页 `PresetPackagesSection`（非内置包列表、来源根启停/路径、信任确认/撤销、不可用原因）；只列 7 枚 dedicated 座位；8 角色 Skill 在技能面；技能面与插件面板（`PluginsPanel`）只读投影。
- **交互与无障碍**：危险操作（删除、覆盖、越界例外）默认取消；确认对话框复用 `ToolApprovalDialog`；`data-testid` 用 kebab-case 稳定命名（界面契约，供 DOM 用例与取证锁）。
- **状态约束**：渲染层不直连模型/引擎/数据库（只经 `@core` → 宿主 IPC/事件投影）；`@core` 只从 `shared/api/**` 与 slice `api/**` 进入（R-FSD-06）；FSD 六层目标见 §20.1。

---

# 第四篇 演进与治理

## 26. 决策时间线

| 批次/节点 | 决策或落地 | 后果（现状） |
| --- | --- | --- |
| 1068 插件化重构 B0–B13 | 能力从「Electron 单体 + 附加 MCP 服务」迁到「Cordis 内核 + 能力包 + 宿主 + 瘦客户端」 | 一切能力皆插件；17 根服务；29 编译期插件 id；3 profile |
| 1070 隔离即权限 | 封闭 `AgentGateway` + 单一工具管道 `policy → approval → guard → exec → post-execute`；审批闭集；`llm`/`comfy` 不开放句柄；`store` 只读白名单端口；凭据不进执行面 | 工具管道冻结（只读引用）；隔离断言成测试面 |
| 1087–1093 事件与门禁 | `check:ai` 聚合；会话事件表 `session_events`："先记日志、再算状态"，事件唯一权威、投影不落库；`agent/select` 首值权威 | 事件 14 种；`SESSION_EVENT_*` 上限；投影纯函数 |
| 1097 授权档位 | 逐次确认与三档授权（ask-every-time/auto-approve/full-access）经进程级单值镜像；五条回收腿 | 抬档落空＝多问一次；回收落空 fail-open（登记） |
| 1104 UI 适配 | UI 框架全面适配 `soforge-design`；`ui/*` 整包删除，渲染层组件来自公共包 | 公共包唯一组件源；R-FSD-08 |
| 1106–1107 调度与预设扩展 | 调度持久化与授权收口（schema 6→7 加 `parent_run_id`，后被 1127 去除）；尾追加三枚用户面预设 | 7 枚 dedicated 预设定型前身 |
| 1114 形态轴退场（D-01） | 删除 `AGENT_RUN_MODES`、`AgentRunInput.mode`、`forms`、`AGENT_RUN_MODE_SPECS`、`composerModes.ts` 等；轮次事件 `turn/user`/`turn/assistant`；`agent/token` 推送腿；章节写盘 `workspace.write`；草稿档层 | 不再有"形态"差异轴；"模型可见 ⟺ 已记录"；token 不落盘 |
| 1116 截断标记 | `agent/step.output.broken`（轮次步未闭合调用块）；`BROKEN_BLOCK_RECOVERIES` | 截断不写 `text`；超限 `execution_failed` |
| 1117 子智能体退场 | 删 `dispatch_agent`/子智能体维度；8 资产角色保留为 `kind: skill` 角色 Skill 包；C-09 词表门禁 | 唯一 Agent 类目口径固化 |
| 1118 三语收敛 | `AppLocale` 六值 → `zh-CN`/`en-US`/`ko-KR`；老存档越界值读时归一并首轮写回 | 三语现态 |
| 1119 蓝图 | design-preview 蓝图/细化设计/实施方案：D-01…D-07、G-01…G-16、B0–B6、`ctx.*` 接缝 | 1127 的施工依据（§27） |
| 1126 长任务并链 | 目标定位修订；7 枚预设全部声明 `longTask` 并走 `runAgentLoop` | 7/7 并链；四键默认值定稿 |
| 1127 目标态重塑 B1–B3 | 插件描述符目录 + `ctx.packages`（B1）；`ctx.runs`/`ctx.checkpoints`/`report_unit.conclusion`/预算提示/6 条 `preset:*` + 设置页（B2）；三语收窄、schema 7→8 去父运行列/索引、父字段退场（B3，点名授权） | 已入库 `25b572c`/`eddd900`；验收通过 |
| 1128 产出边界红线（+1129 证据） | `workspace-containment.ts`、`outputs/images/<会话段>/`、解析后路径包含性、例外通道只走原生对话框、删除不走例外 | 已入库 `f78d8a2`；第二轮独立验收＝部分验收（4 通过/9 部分/2 未执行） |
| 1130 跨端工作区 | 手机侧四板块落码、Kotlin 独立实现长任务；桌面侧只登记；**2026-12-19 用户授权 `apps/phone` 正式在册**（NX-08 收口） | 两枚在册客户端；部分验收；NX-01…NX-07 在册欠账 |
| 1131 不兼容面退场 | `progressMode` `'step'` 退场（R-05）；`awaiting-confirmation` 退场（R-02/R-06）；`sessionShape` 退场（R-06）；台账读腿（R-01） | 已入库 `3b058bc`；PASS with named gaps |
| 1132 手机遥控立项 | 只交文档：手机作遥控、桌面作执行体、走既有云端中转 | 归口 NX-01…NX-04；不动码 |
| 1133 附件与拆解 | 编码感知解码、`AgentRunInput.documents`、`read_document`、附件卡、`agent-script` 拆解分析 | 已落码并验收通过 |
| 2026-12-30 文档治理（本批） | 141 件旧文档归档（原至仓外，2026-12-31 迁回 `docs/archive/2026-12-30/`）；合订为本文；新建 `docs/REFACTOR-ROADMAP.md`；重建 `docs/README.md` | 2026-12-31 复核：仓外副本已清除，旧稿仅存于仓内 `docs/archive/2026-12-30/`；2027-01-01 按用户要求该归档目录亦整目录清空（已跟踪件仅 git 历史可回溯） |

## 27. 1119 目标态蓝图合订（design-preview，已归档）

**定位**：1119 蓝图是 1127 落地的直接依据。它识别出「内核原则没破，破的是目录数据」——当时 37 枚插件 id、8 bundle、3 profile 写在 `packages/harness-core/src/assembly.ts` 的裸常量里，且长任务调度/台账/结论契约/目录包服务未服务化。**七项决策（D-01…D-07）**：

| 编号 | 决策 | 结论（已拍板） |
| --- | --- | --- |
| D-01 | 插件装载与信任模型 | 统一描述符目录 + 三档信任（`builtin`/`trusted-directory`/`signed-executable`）；第三档 B4b 才开、默认不加载、需单独授权；不进程内开放 |
| D-02 | 预设包 / 技能包格式统一 | 共用脊柱 `ctx.packages` + 各自扩展键，**盘格式不变**；`ctx.skillPackages` 改名 `ctx.packages` 不建别名；旧 `reconcileSkillRoots` 不保留 |
| D-03 | 长任务调度模型 | 升格 `ctx.runs`：队列粒度＝账号、活跃槽闭集、队列上限闭集可配、会话内 FIFO、取消与账号切换级联、迁移对照用例 |
| D-04 | 交付清单 / 逐单元结论契约 | `report_unit` 只增可选 `conclusion` + `SessionProjection.longTask` 只增 + 终态摘要卡（需单独授权，B2 前置放行） |
| D-05 | 预算与审批门 | 启动前预算提示（只提示不阻断）+ `exit_plan_mode` 预检唯一强制点；确认门只落单元边界 |
| D-06 | 契约红线变更与授权点 | 字段只增不删、枚举只增不改义；点名授权（形态轴退场、三语收窄、`conclusion`/`parentRunId` 等）才可改红线；豁免点名式、不延伸 |
| D-07 | `ctx.*` 服务接缝增删 | 1119 时点现读 14 枚可选服务；目标新增 `plugins`/`packages`/`runs`/`checkpoints`（B1–B3 已落码，现 17 根服务），后续 B4a/B5 条件新增 `policy`/`telemetry`（以及按需立项的 `workflows`/`modelAdapters`） |

**差距（G-01…G-16）**：16 条差距覆盖插件描述符缺失、目录包双轨、调度未服务化、台账未服务化、结论契约缺失、预算提示缺失、确认门挂起态、父运行字段残留、形态轴残留、六语残留、手机端与预设目录化等；逐条原文原在归档 `docs/archive/2026-12-30/docs/design-preview/1119-*.md`（归档已于 2027-01-01 清空）。

**批次（B0–B6）**：B0 基线与取数；B1 描述符目录 + `ctx.packages`；B2 `ctx.runs`/`ctx.checkpoints`/`conclusion`/预算提示/`preset:*` 通道与设置页；B3 三语收窄 + schema 8 + 父运行退场；B4a 空槽补齐与 `ctx.policy`（未执行，见 §28）；B4b 第三方可执行插件（未授权）；B5 `ctx.telemetry` 与真机/真模型/在线出图（未执行）；B6 跨端工作区（1130 手机侧落码、桌面侧登记）。

**待拍板（Q-01…Q-06，均选 B 档）**：Q-01 插件信任三档；Q-02 目录包统一 `ctx.packages`；Q-03 第三档延迟到 B4b 且默认不加载；Q-04 调度升格 `ctx.runs`；Q-05 `report_unit` 只增 `conclusion` + 摘要卡；Q-06 其余契约授权点逐项点名。

## 28. vNext 待办登记（旧 VERSION-NEXT-BACKLOG 合订）

### 28.1 后继批次（未授权不扩围）

| 批次 | 事项 | 现状 | 目标/判据 |
| --- | --- | --- | --- |
| **B4a 空槽补齐与策略服务** | `tool-llm-text` | 声明未实现、未入 bundle | 实现文本工具并收编进 `llm` bundle；更新描述符 source/计数 |
| | `skill-provider-extension` | 声明未实现 | 随 B4b 第三方可执行插件一并评估；默认仍不加载 |
| | `policy-approval` / `policy-quota` / `policy-egress` | 声明未实现 | 实现 `ctx.policy` 服务，接 `ToolExecutionPipeline` 策略/审批段与 `ctx.runs` 预算读取；**仍不得绕过管道** |
| | 可选 `ctx.workflows` / `ctx.modelAdapters` | 未立项 | 仅在需求成立时评估；新服务须五件套与授权 |
| | `AGENTS.md` 计数（24/29/5/23/24） | 当前值 | B4a 后复算并同批更新 |
| **B4b 第三方可执行插件包**（需单独授权） | 子进程隔离宿主 / `signed-executable` 信任档 | 未实现、默认不加载 | 需用户明确授权进程模型/可能新依赖；安全契约五条：签名与轮换、能力白名单、凭据零暴露、资源与崩溃隔离、安装态审计 |
| | 第三方可执行技能包 | 当前只支持声明式目录包 | 未授权前不加载；不改变现有目录包信任语义 |
| **B5 观测、真机与真模型验证** | `ctx.telemetry`（REQ-O） | 未落码 | 评估 no-op 默认、attributes 清洗（无凭据/绝对路径）、span 生命周期；新服务需授权 |
| | LT-14 真模型长任务 E2E | **未执行**（本机无模型端点/密钥） | 用户提供桌面模型连接后跑：多章续写、`report_unit` 调用序列、`read_workspace` 白名单、截断恢复、取消/续跑与进度事件回放 |
| | 真机双视口全臂 | **未执行** | 1320×860 / 1024×700：长任务紧凑条/终态摘要/空态、预算提示三态、目录预设管理、座位 7 项与技能 8 项；记录几何与截图 |
| | 在线 ComfyUI 出图 / 安装态 | **未执行** | 真实引擎像素、打包后签名/升级/资源路径（含 `resources/presets` 分发）；不以预置投影或 DOM 用例替代 |
| **B5a 桌面打包门禁（`--dir` 档）** | 门禁形态（决定登记，非实测） | 仓内无打包门禁：`scripts/` 10 件脚本零 `electron-builder`/`app.asar`/`isPackaged`/`--dir` 命中；根 `package.json` 无打包类 script | 显式把目标压到 `--dir`；**不纳 NSIS**（要写系统、要签名、通知不可自动化） |
| | 三件前置（缺一不纳） | 三件全未满足 | ① 解掉仓内 `dist/**` 句柄锁或永久改仓外输出；② 给装机态一条**无交互登录**路径（未登录时 `skillRoots`/`skillListPackages`/`presetRoots` 等）；③ 表述纪律：落码前任何文档/回报不得写「打包门禁已存/已接入」 |
| **B6 跨端工作区**（详见 28.2） | 手机侧已落码、桌面侧只登记未落码 | 见 NX-01…NX-08 | — |
| **W2.5 子任务分治评估（1139）** | 是否引入 SubAgent-as-Tool | 已评估：**不做、默认关闭**；四前提（显式结构化契约、独立评测集、上下文隔离、失败可归因）均未成立，见 `docs/02-需求/1139-M1子任务分治评估/` | 仅当 D-02 四组门槛全部满足并另开五件套、获用户授权后重启评估；未来形态为工具而非 Agent 维度，不恢复退场维度 |
| **W2.6 评测集与回归门禁（1140）** | 黄金/对抗/长程三类只读夹具 + `check:eval` 基线与阈值门禁（ADR-11） | 已落码并验收通过（工作树、未提交）：离线回放驱动真实循环/管道/压缩/投影/策略/错误提示/越权扫描；黄金 10 / 对抗 17（八类每类 ≥2、四关注面覆盖）/ 长程 5 全通过，`npm run check:eval` RC=0；产品运行时零改动；见 `docs/02-需求/1140-M1评测集与回归门禁/` | 真模型评测集与 LT-14 真模型端到端**未执行**（无端点/密钥）；W3 `ctx.memory` 落地后补记忆读写黄金用例；对抗每类扩至 ≥10 与是否并入 `check:docs` 第五段留待后续批拍板 |

### 28.2 NX-01…NX-08（B6 与在册欠账）

| 编号 | 事项 | 现状（登记证据） | 目标/判据 |
| --- | --- | --- | --- |
| NX-01 | 跨端通道形态未拍板（需求清单 Q-01） | 1132 实施方案 §6 是**草案**：倾向复用桌面既有 IPC 投影、手机作遥控端，不新增 MCP 工具（R-13）；盘上无任何跨端监听、鉴权或配对代码 | 拍板后按新需求取号走五件套；任一「局域网/远端」形态先定鉴权与凭据面——模型 Key 只在本机宿主、通道不得携带凭据；未定前**不动桌面码** |
| NX-02 | 端轴字段未进协议 | `workspaceEnd`（`desktop`/`mobile`）与 `workspaceRef` 只在实施方案 §6，未进 `harness-protocol`；桌面 `core`/`host` 本批零改动 | 入协议时字段只增不删、枚举只增不改义，同批改 `contract-snapshot` 与桌面消费方；手机侧 `Run.workspaceId`（`phone:<目录名>`）是手机自有格式，不升为对外协议字段 |
| NX-03 | 桌面侧「手机作为工作区」现场镜像未落码 | 桌面读 DB session 行 + 工作区台账，无手机归档（`.soforge/runs/`）读取腿；手机 PC 档工作区候选池仍是种子数据 | 待拍板后落码；不以种子数据充当已接通 |
| NX-04 | 门裁决无「会话内记住」等价档 | 手机侧门只支持 `allowed-once`/`rejected`/`cancelled` 语义，无 `allowed-session`（不存在"管道会话"主体） | 补档前先定义手机侧会话寿命与失效点（切端/切工作区/账号切换），与 `ToolExecutionPipeline` 闭集同名同义；不得自造第四套枚举 |
| NX-05 | 手机真机全臂 12 条未执行 | 本批只有编译臂（AC-14）+ 盘上静态判据 | 冷启动恢复、产物优先臂、门卡三态实点、收尾门数=0、跨运行接档、两端预设计数、Key 两态、发起页提示、现场臂等逐条取证 |
| NX-06 | 手机工程无测试源集 | `apps/phone/app/src/` 只有 `main`；`app/build.gradle.kts` 无 `test`/`androidTest` 依赖 | 建 `test` 源集后先锁四条纯函数：归档未知键/版本不符整份拒收、`reconcileArchive` 三硬口径计数、`phoneSessionId` 命名空间稳定、`visibleInContext` 过滤归属 |
| NX-07 | 手机侧界面词条未三语化 | `res/values/strings.xml` 25 枚 chrome 串；对账行/门卡/恢复指引正文为屏内中文常量 | 与桌面同口径收敛到三语资源；判据是"每语现文是否仍为真"，不把内部 id 投进文案 |
| NX-08 | `apps/phone` 在册性与仓规表述冲突 | **已拍板收口（2026-12-19）**：用户授权「正式将移动端注册」；`AGENTS.md` 在册面已翻正（在册客户端两枚；2027-01-02 起为三枚含 Web） | 已关闭；在册≠已验收 |
| NX-09 | Web 端已登录核心链路与真模型臂未执行 | 1141 已落码 `apps/web`（本机单用户）并在未登录态完成浏览器实点；已登录链路需平台账号/许可服务，真模型端到端无端点 | 在有平台服务与模型端点的机器上补已登录核心链路实点（登录→工作区→会话→Agent 运行）与真模型臂；不把传输/装配级用例写成实点 |

### 28.3 既有残留（不阻塞当前版本，合订自旧 VERSION-NEXT-BACKLOG §3）

打包态 `resources/presets` 缺映射、`dist/` 残件、句柄锁、个别子智能体词形残留、时区脆弱测试 F-9、测试台账与部分行锚历史化等；完整逐条原文原在归档 `docs/archive/2026-12-30/docs/VERSION-NEXT-BACKLOG.md` §3（归档已于 2027-01-01 清空）。

### 28.4 执行约束

后继批次未授权不扩围；新能力先取号走五件套（或经拍板登记为无目录取证批）；代码/测试/文档/门禁同批收口；计划不得写成实测；未执行臂实名登记、不计入通过面；契约红线改动必须点名授权（字段只增不删、枚举只增不改义）。

## 29. 归档登记

> **2027-01-01 状态**：仓内归档面已按用户要求清空——`docs/archive/` 整目录删除（`docs/brand/` 亦于同日删除）。以下为历史登记，归档路径不再存在于工作树；已跟踪件可经清空前的 git 提交回溯（`git show HEAD:docs/archive/2026-12-30/docs/<relpath>`，提交清空后改用清空提交的父提交），未跟踪件（1132/1133 需求目录与部分取证 PNG）已无副本。

### 29.1 2026-12-18 批（旧稿清理，此前已完成）

- 归档根 `D:/code/_docs-archive-2026-12-18/`（**历史外置路径**，按仓内相对路径镜像；该目录本机已不存在，本仓归档面亦已于 2027-01-01 清空），`MANIFEST.tsv`（relpath/reason/bytes/sha256/md5/last commit）、`MANIFEST.sha256`、`MANIFEST.md`；源为 HEAD `bd1ab89` 工作树（含 4 处未提交 design 修改）。
- 规模：**310 个已跟踪文件 / 19,305,880 B**（310/310 sha256/md5/字节数复验一致）。分组：旧 design-preview 11 份；对外稿层 `docs/news/**` 10 份；旧五件套 13 目录 × 5 = 65 份；移动端 `apps/phone`（180 已跟踪）与 `design/mobile*`（22）—**更正**：`apps/phone` 实际未随批删除、2026-12-19 起正式在册（见 §29.3 更正条）；旧桌面设计稿 `design/desktop/**` 17 份；旧根级 4 份（`UI-UPSTREAM-BACKLOG.md`、`DESIGN-AGENTS-SKILLS.md`、`ARCHITECTURE.drawio`、旧 `README.md`）；退场门禁 `scripts/check-news-copy.mjs` 1 份。
- 未归档删除面：`design/mobile/screenshots/` 66 个未跟踪截图；`apps/phone` 下被忽略的构建产物（约 1796 文件，可重建）。
- 门禁调整：`check:docs` 去掉 `check-news-copy`（4 段）；`check-doc-refs` 的 `FLAT_DIRS = []`；`check-agent-keywords` 注释出处改指向现行文档；`check-five-piece` 的 `EXTERNAL_IDS = []`；1115/1126 方案验收补两处 `<!-- doc-ref:ignore -->` 以维持弱断言占比闸门。

### 29.2 2026-12-30 批（本批：旧文档全量归档）

- **归档根**：`docs/archive/2026-12-30/`（**仓内**，镜像 `docs/` 相对路径；**2027-01-01 按用户要求整目录清空**），清单 `MANIFEST.tsv`（列：relpath / group / reason / bytes / sha256 / git_tracked / last_commit）、校验 `MANIFEST.sha256`、摘要 `README.md`。（2026-12-31 修正：本批初版曾落在仓外 `D:/code/_docs-archive-2026-12-30/`，已整目录迁回此处并清掉仓外产物，旧路径不再使用。）
- **规模：141 件**——root-docs 10（372,323 B：`README.md`、`ARCHITECTURE.md`、`AI-CONSTRAINTS.md`、`ARCHIVE-REGISTER.md`、`CONTRACTS.md`、`DESIGN-LONG-TASK-SPEC.md`、`DESIGN-PRESET-SPEC.md`、`DESIGN.md`、`REQUIREMENTS.md`、`VERSION-NEXT-BACKLOG.md`）；design-preview 4（314,212 B：`1076b-…md` + `1119-…` 三份）；02-需求 11 目录 × 5 = 55（1,563,399 B：1114、1115、1117、1118、1126、1127、1128、1130、1131、1132、1133）；test-evidence 72（3,347,511 B：1098×2、1101a×2、1104×65、1106-pre-bump×1）。
- **未跟踪件**：1132、1133 两份需求目录与部分取证 PNG 为工作树未跟踪内容，原仓内归档 `docs/archive/2026-12-30/` 是唯一副本（git 历史不可回溯）；该归档已于 2027-01-01 清空，未跟踪件不再有任何副本（其内容已在本文吸收）。
- **保留在仓**：`docs/spec/`、`docs/monorepo/`（均 2026-12-30 落盘）、`docs/ULTIMATE.md`、`docs/REFACTOR-ROADMAP.md`、重建的 `docs/README.md`；旧稿原件原在 `docs/archive/2026-12-30/docs/`（2027-01-01 已清空；不入门禁扫描面：`check-doc-refs` 只扫 `docs/REQUIREMENTS.md` 与 `docs/02-需求/**`）。
- **恢复**：归档目录已于 2027-01-01 删除。已跟踪件可经 git 历史回溯：`git show HEAD:docs/archive/2026-12-30/docs/<relpath>`（清空提交落地前）；提交清空后改用清空提交的父提交或更早版本（如 `git show 2efdd65^:docs/<path>`，在 2026-12-30 归档提交之前）。未跟踪件已无副本。
- **清理后门禁读数**：见 §29.4。

### 29.3 归档更正登记

- **2026-12-19 更正**：2026-12-18 归档登记 §2 中"移动端 202 件（`apps/phone` 180 + `design/mobile*` 22）"是归档根清单数，但工作树实际删除的只有 `design/mobile*`；`apps/phone` 未随批出仓，仍在被后续批次落码，并自 2026-12-19 起与 `apps/desktop` 并列正式在册（`NX-08`）。在册只改变路线地位、不改变验收态（见 §2、§28.2）。
- **2026-12-30 更正**：本批归档含 1132/1133 两份**未跟踪**需求目录；其内容已在本文 §5/§18 与 `docs/REFACTOR-ROADMAP.md` 中吸收，不依赖仓内原件。

### 29.4 清理后复算（2026-12-30 实跑）

- **`npm run check:docs` → RC=0（四段全过）**：
  - `check-five-piece`：当次 `docs/02-需求` 下暂无需求目录（历史五件套已归档；其后 1134–1140 已落盘 7 个目录，读数见各批验收），索引断链与历史规划引用溯源检查已执行；
  - `check-doc-refs`：当次扫描 0 份文档（`docs/REQUIREMENTS.md` + `docs/02-需求` 现存目录为空集），强/弱断言 0，死路径 0、简写锚 0；
  - `check-package-boundaries`：通过（packages/* 无 electron、无未公开深路径、core 自包含、host 不引用客户端层、六层依赖矩阵通过）；
  - `check-agent-keywords`：通过（C-09a 身份记录 7 条 / 预设目录包 7 枚；一级词条槽 42；夹具正确命中 2、误派 0；投影快照 == 身份记录）。
- **`npm run check:ai` → RC=0**：3 个包内检查入口通过（7 份 `AGENT.md` + 11 份内置技能 + 分辨率词表 + `AGENT_PRESET_MANIFEST` 7 条）。
- **`npm run check:fsd` → RC=0**：扫描 147 个源文件 + 渲染层 css，新增违规 0，基线豁免 104 项（基线条目 78 条，只缩不增）。
- **文档计数**（2026-12-31 复算，含 1134–1140 批次落盘后的 `soforge/` 与 `02-需求/`）：`find docs -name '*.md' -not -path 'docs/archive/*' | wc -l` = **97**＝根级 3（`README.md`、`ULTIMATE.md`、`REFACTOR-ROADMAP.md`）+ `spec/` 44（README + 00–42）+ `monorepo/` 7（README + 01–06）+ `soforge/` 8（README + 01–07）+ `02-需求/` 35（1134–1140 七目录 × 5）。（2027-01-01 注：`new-version/` 更名 `spec/`；`docs/archive/` 与 `docs/brand/` 已于同日整目录删除，归档内 71 份 md 与 70 件取证/脚本不在盘，故 `find docs -name '*.md' | wc -l` 同为 97；`docs/` 顶层现为 `README.md`、`ULTIMATE.md`、`REFACTOR-ROADMAP.md`、`02-需求/`、`monorepo/`、`spec/`、`soforge/`，以 `docs/README.md` §6 为准。）
- **归档校验**（2026-12-31 历史读数；2027-01-01 归档已清空，命令不可复算）：`find docs/archive/2026-12-30/docs -type f | wc -l` = **141**；`cd docs/archive/2026-12-30 && sha256sum -c MANIFEST.sha256` RC=0（141/141 一致）。
- **仓外产物清理（2026-12-31）**：原仓外 `D:/code/_docs-archive-2026-12-30/` 整目录迁入 `docs/archive/2026-12-30/` 后删除（含 3 个一次性改写脚本，未随迁）；本会话在 `/tmp` 写的 4 个门禁日志同步删除。经用户明确要求：**未经同意不再向仓库工作区外写入任何文件**；本次已复核仓内文档不再引用该仓外路径。（2027-01-01 仓内 `docs/archive/` 亦按用户要求整目录清空。）
- **同批指针更新**（旧文档路径 → 新文档/归档）：`AGENTS.md`（正文、验收注释、§5 指针表、§6 交接条）、根 `README.md`（文档列表与范围表述）、`.agents/skills/five-piece-writing-standard/SKILL.md`、`.agents/skills/new-requirement-five-piece/SKILL.md`、`.agents/skills/harness-agent-architecture/SKILL.md`（含服务数 14→17 这处过时事实的订正）、`.agents/skills/dependency-version-governance/SKILL.md`、`apps/phone/README.md`。
- **保留未改的引用**：源码与测试注释、`packages/harness-agent/agents/*/AGENT.md`、`packages/harness-domain/RESOLUTION.md`、`scripts/*.mjs` 注释中仍可能提到旧文档名（如 `docs/CONTRACTS.md`、`docs/DESIGN-LONG-TASK-SPEC.md`）——它们不是链接目标、不入门禁扫描面（`check-doc-refs` 只扫 `REQUIREMENTS.md` + `02-需求/**`），本轮未逐条改写；如需清理可另开机械替换批（改前须复跑 `check:ai`/`check:agent-keywords` 与相关单测）。

## 30. 取证结论与未执行面合订

- **仓内取证面已清空**：自 2026-12-14 起逐轮取证台账不进仓；2026-12-30 本批把剩余 `docs/test-evidence/` 72 件（1098×2、1101a×2 张 1024×700/1320×860 实点截图、1104×65、1106-pre-bump×1）全部移至仓内归档 `docs/archive/2026-12-30/docs/test-evidence/`（原位于 `docs/test-evidence/`）；完整清单原见归档 `MANIFEST.tsv`（归档已于 2027-01-01 清空）。这些件**不入门禁**（`check-doc-refs` 不扫 test-evidence）。
- **1104 取证类别**（soforge-design 适配批，65 件）：静态审计（locale census / strict locale、pkgdist fullscan、pipe audit、report table audit、restore proof、focus-ring selfref、pinpair、post-unpin、hold-at-head）；真机读数（skins 1024/1320、locale tiers、rm overlays/thumb、backdrop/tab route、legs2/legs5）；闸门 rc 表（`1104-gate-rc.tsv`、`1104-closure-gate-rc.tsv`）；CTL arms 与探针脚本。
- **已取真证据（合订结论）**：目录级 `junction` 符号链接臂（1128）；宿主+渲染层单测臂与 DOM 用例（`long-task-card-dom`、`composer-budget-hint-dom`、`preset-packages-dom`、`settings-agent-presets-dom`、`auth-tier-storage`、`workspace-db-schema` 3 例 + `workspace-db-rebuild` 17 例 + parent 3 例等）；三语词条退场锁；FSD 基线与探针 RC 1 带规则号；契约快照零差异。
- **未执行面总表（不计入通过）**：

| 未执行臂 | 原因/条件 | 归口 |
| --- | --- | --- |
| LT-14 真模型长任务 E2E | 本机无模型端点/密钥 | B5；`GAP-03` |
| 真机双视口全臂（长任务卡/预算提示/预设管理） | 未走查 | B5；`GAP-03` |
| 在线 ComfyUI 出图 | 无在线引擎 | B5；`GAP-04`/`GAP-07` AC-01 |
| 装机态（打包后签名/升级/资源路径） | 现盘 `dist/` 六枚产物只有 Electron 外壳、无 `app.asar` | B5/B5a；`GAP-04`/`GAP-05` |
| 文件级真符号链接臂 | 仅目录级 junction 已取真证据 | 1128 AC-07 余项 |
| 手机真机全臂 12 条与单元层 | 无测试源集；真机未跑 | NX-05/NX-06 |
| 端到端「草稿档 → 该轮外部技能应答」真机链路 | 登录门与临时档案无工作区绑定 | 1113 差量（服务层转交例 + 装配锁承接） |

---

# 附录

## 附录 A 旧文档 → 本文映射表

| 旧文档（原归档于 `docs/archive/2026-12-30/docs/`，2027-01-01 已清空） | 合订位置 |
| --- | --- |
| `README.md`（旧索引、阅读顺序、计数约定） | 卷首、§29 |
| `REQUIREMENTS.md`（v7.9；N1–N5、REQ-A/G/H/D/P/L/U、GAP-01…07、验收基线） | §1–§7、§28 |
| `ARCHITECTURE.md`（分层、Cordis、插件编制、服务、宿主、客户端、门禁） | §8–§21 |
| `CONTRACTS.md`（MCP 四工具、错误闭集、IPC 投影、授权档位与确认面、轮次事件、残余 R1–R3、差量附录） | §6.2、§12、§16–§19 |
| `DESIGN-LONG-TASK-SPEC.md`（唯一 Agent 类目、长任务模型、四键、事件与投影、台账、确认门、失败降级、UI 契约、步骤 kind 两轴） | §15、§22 |
| `DESIGN-PRESET-SPEC.md`（预设组成、装载与信任、声明唯一性、技能绑定、协同、预算、落盘、模板） | §13、§23 |
| `AI-CONSTRAINTS.md`（AGENT.md/SKILL.md 结构、frontmatter、强度分级、check:ai） | §24 |
| `DESIGN.md`（主题、组件宿主、三语、长任务与目录包界面、视口） | §25 |
| `VERSION-NEXT-BACKLOG.md`（B4a/B4b/B5/B5a/B6、NX-01…08、§3 残留、§4 约束） | §6.1、§28 |
| `ARCHIVE-REGISTER.md`（2026-12-18 批登记、2026-12-19 更正） | §29.1、§29.3 |
| `design-preview/1076b-enabled-可选池与每会话模型-语义裁定.md` | §12（授权档位模型语义）、§27（契约授权点背景） |
| `design-preview/1119-Agent-Harness-垂类DSH-AI应用目标态重塑蓝图.md`、`-细化设计.md`、`-实施方案.md` | §27 |
| `02-需求/1114-预设Agent对话链与章节落盘/`（5 件） | §5、§19（轮次事件/流式/写盘）、§26 |
| `02-需求/1115-桌面骨架存续与崩溃兜底/`（5 件） | §5、§20.1 |
| `02-需求/1117-子智能体维度退场与预设目录化/`（5 件） | §5、§13、§14、§24 |
| `02-需求/1118-三语适配收敛/`（5 件） | §5、§19、§25 |
| `02-需求/1126-目标定位修订与全预设长任务对齐/`（5 件） | §5、§13、§15 |
| `02-需求/1127-AI-Harness目标态重塑与桌面落地/`（5 件） | §5、§11、§13、§15–§16、§27 |
| `02-需求/1128-ComfyUI产出工作区边界与越界例外/`（5 件） | §5、§17、§30 |
| `02-需求/1130-跨端工作区手机落码与PC登记/`（5 件） | §2、§5、§20.2、§28.2 |
| `02-需求/1131-长任务贯通与不兼容面退场/`（5 件） | §5、§15（退场项）、§26 |
| `02-需求/1132-手机端PC工作区云端遥控/`（5 件，未跟踪） | §5、§28.2（NX-01…NX-04） |
| `02-需求/1133-小说文件附件与长任务拆解分析/`（5 件，未跟踪） | §5、§18 |
| `test-evidence/` 72 件（1098、1101a、1104×65、1106-pre-bump） | §30 |

## 附录 B 事实复算命令表

| 事实 | 复算命令（Git Bash，仓库根） |
| --- | --- |
| 工作区状态与提交 | `git rev-parse --short HEAD`；`git status --porcelain \| wc -l` |
| 插件 id 与 profile | `grep -c "^  '" packages/harness-core/src/assembly.ts`（或 `sed -n '19,51p'`）；`grep -n "HARNESS_PROFILES" packages/harness-core/src/assembly.ts` |
| 插件种类 / 信任档 | `grep -n -A12 "PLUGIN_KINDS = \[" packages/harness-core/src/plugin-descriptor.ts`；`grep -n -A6 "PLUGIN_TRUST_TIERS"` |
| 内置预设置 | `grep -c "^    id: 'agent-" packages/harness-agent/src/identity.ts`（现读 7） |
| longTask 声明 | `grep -n -A6 "longTask: {" packages/harness-agent/src/identity.ts` |
| SKILL/AGENT 计数 | `ls packages/harness-skill/skills/`（11）；`ls packages/harness-agent/agents/`（7） |
| 会话事件种类 | `grep -n -A25 "SESSION_EVENT_KINDS = \[" packages/harness-domain/src/session-projection.ts`（19） |
| 存储版本与表数 | `grep -n "SCHEMA_VERSION =" host/src/main/workspace-db.ts`（8）；`grep -c "CREATE TABLE IF NOT EXISTS" host/src/main/workspace-db.ts`（10） |
| 协议方法/事件/错误码 | `sed -n '18,70p' packages/harness-protocol/src/index.ts` |
| MCP 四工具快照 | `node scripts/contract-snapshot.mjs --check` |
| 文档门禁 | `npm run check:docs`（四段） |
| AI 约束 | `npm run check:ai` |
| FSD 判据 | `npm run check:fsd`；基线 `scripts/renderer-fsd-baseline.json`（78 条） |
| 归档校验（历史；2027-01-01 归档已清空，不可复算） | `cd docs/archive/2026-12-30 && sha256sum -c MANIFEST.sha256`（按清单形制核对） |
| 归档计数（历史；2027-01-01 归档已清空） | `find docs/archive/2026-12-30/docs -type f \| wc -l`（141） |

## 附录 C 术语表

| 术语 | 含义 |
| --- | --- |
| Harness | 本产品：垂类 Super Agent 的 AI Harness（内核＋能力包＋宿主＋瘦客户端） |
| Cordis | 内核框架（`cordis@4.0.0-rc.16`）：插件加载/卸载、依赖管理、服务与事件 |
| bundle / profile | 插件集与运行形态（desktop / dev / mcp-only）；8 bundle / 3 profile |
| plugin descriptor | 7 字段插件描述符（id/kind/version/capabilities/configSchema/trustTier/source）；`ctx.plugins` 只读投影 |
| 根服务 | 内核内建 17 个 `ctx.<name>` 服务（store/auth/audit/confirm/skills/tools/packages/harness/llm/models/comfy/engine/mcp/agents/plugins/runs/checkpoints） |
| Agent 预设 | 唯一可称 Agent 的类目：独立座位、独立运行、自带 `longTask` 与能力面；7 枚 dedicated |
| Skill | 声明式能力包（`kind: skill`），由 `skill_load` 装载正文，不拥有独立运行；3 图像技能 + 8 角色 Skill |
| Long Task Spec | 长任务规范：一次运行=一预设长任务；四键 `{maxTurns, unitChars, readScope, progressMode}` |
| 交付单元 | 长任务的最小交付粒度，稳定 `key`；`report_unit` 上报（可带 `conclusion`） |
| 台账 | `.soforge/long-task/<sha16(sessionId)>/<sha16(runId)>.json`（v1/256KiB/原子写/产物为准） |
| 确认门 | 只在单元边界 `before-unit`/`after-unit` 的确认 |
| 工具管道 | `policy → approval → guard → exec → post-execute`（`tool-pipeline.ts`，冻结） |
| 审批闭集 | `allowed-once` / `allowed-session` / `rejected` / `cancelled` / `unavailable` |
| 授权档位 | `ask-every-time` / `auto-approve` / `full-access`；经 `externalConfirmPolicy` 镜像到宿主 |
| 能力面 | `capabilitySurfaceOf`：预设声明暴露的能力集合（工具白名单/readScope/report_unit），调用边界校验、不构成授权 |
| 事件唯一权威 | `session_events` 是日志真值，投影（计划/目标/清单/选择/轮次/长任务）每次折叠、不落库 |
| 会话投影 | `SessionProjection`（含 `longTask`）；由 `foldSessionEvents` 纯函数得出 |
| `AgentRunStatus` | 7 值运行状态：queued/running/succeeded/partial/failed/cancelled/interrupted |
| 步骤 kind 两轴 | 声明轴 `skill/gate/persist/llm`；运行快照轴只产 `llm/skill` |
| `preset:*` | 6 条目录预设管理通道（列包/列根/设根/启停/确认信任/撤销信任） |
| 目录包三根 | 预设与技能目录包来源：`project` / `custom` / `user` |
| 工作区边界 | 1128 红线：产出只写 `outputs/images/<会话段>/`，解析后路径包含性，例外只走原生对话框指认绝对路径 |
| `soforge-design` | 渲染层唯一公共组件包（三主题、受控组件、焦点环） |
| FSD | 渲染层六层架构（app/pages/widgets/features/entities/shared）；P1 判据落码、P2/P3 未执行 |
| `ULTIMATE.md` / `REFACTOR-ROADMAP.md` | 本文（旧文档合订）与架构演进路线图 |
| `spec/` | 垂类 AI Harness 目标态文档集（00 + 01–42；REQ-* 348 条、16 条红线、M0–M3、AC-01…15） |
| `monorepo/` | monorepo 与渲染层 FSD 规范（P0–P3 迁移路线） |
| AC-xx / REQ-xx / GAP-xx / NX-xx | 验收项 / 需求编号 / 缺口 / vNext 待办编号（见本文 §4、§6、§28） |

