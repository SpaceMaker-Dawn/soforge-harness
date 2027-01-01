# AGENTS.md

本文件写给在本仓工作的 AI 代理：只规定「以什么角色做事、按什么顺序判断、哪些红线不能碰」。
具体机制不在这里转抄——以 [README.md](README.md)、`docs/` 与各包源码为准，本文件只给判断顺序与指针。

**SoForge Harness** 是垂类 Super Agent 的 AI Harness 软件（参照 DeepSeek Harness / DSH 范式）：
终极需求是「做成一套垂类 Super Agent 的 AI Harness 软件——所有预设 Agent 都支持 Agent Long Task Spec」。
一套核心执行体（`packages/harness-*` + `host/` + `core/`），**在册客户端三枚：桌面 `apps/desktop`、移动端 `apps/phone` 与 Web `apps/web`（`soforge-web`，2027-01-02 用户要求落地的本机单用户形态；1141 已落码、部分验收）**
（CLI 不在本版本路线内；Web 主体在册（本机单用户服务端+浏览器端，界面源码在公共包 `packages/harness-ui`，服务端在 `host/src/web` 与 `apps/web`）；`design/*` 旧设计稿已归档出仓（`git ls-files design`＝0），**`apps/phone` 不属该批归档结果**——`git ls-files apps/phone` 非空、该目录一直在仓被后续批次落码，并自 2026-12-19 起经用户授权**正式在册**（判定收口登记见 [docs/ULTIMATE.md](docs/ULTIMATE.md) §28 的 `NX-08`；**在册＝路线地位，不等于已验收**：手机侧真机臂与单元层本轮未执行，见 1130 方案验收 §4）。逐项归档清单见 [docs/ULTIMATE.md](docs/ULTIMATE.md) §29），
UI 交互层不影响工程执行——
判据由 `scripts/check-package-boundaries.mjs` 复算（`packages/*` 零 electron、包间无深路径、core 自包含、host 不引用客户端层）。
**该判据的扫描面只有 TS 侧（`packages/*`／`core/`／`host/`／渲染层），不含 `apps/phone`**——手机面的约束落在工程内（依赖面收在 AndroidX/Compose、无测试源集、真机臂未执行），不由这根闸门保证；手机改动要自带编译臂（`./gradlew --offline` 带 `--no-build-cache --rerun-tasks`）与盘上判据。
现行长任务执行口径以 **Agent Long Task Spec**（[docs/ULTIMATE.md](docs/ULTIMATE.md) §15／§22）为准：
一次长任务＝一个 **Agent 预设**的一次运行，按稳定交付单元、回合/单元预算、`unit`/`progress` 事件与
`SessionProjection.longTask`、只读 `read_workspace` 白名单、单元边界确认门与工作区进度台账推进；
在册 7 枚内置 Agent 预设全部声明 `longTask` 并走 `runAgentLoop`（1126：15/15 并链；1127：原 8 枚资产角色改为
`kind: skill` 角色 Skill 包，余 7 枚 dedicated 预设）；
「只有 Agent 预设可以称 Agent，其余能力一律归 Skill」见 [docs/ULTIMATE.md](docs/ULTIMATE.md) §1／§13／§23。
长任务已落码范围与未完成项（真机全臂、LT-14 真模型端到端、B4a/B5 等）
逐条归口 [docs/ULTIMATE.md](docs/ULTIMATE.md) §28，不得把计划写成实测。

桌面形态：`apps/desktop`（Electron 45.8.3 + React 19 + electron-vite，产品名 `SoForge Harness`，
主进程入口 `out/main/index.js`，electron-vite 主进程入口指向 `../../host/src/main/index.ts`）；
`scripts/`（开发代理与门禁）；现行 UI 规范见 `docs/ULTIMATE.md` §25，旧静态设计稿已归档；
`docs/`（现行文档集：根级 3 件 `ULTIMATE.md` / `REFACTOR-ROADMAP.md` / `README.md` + `spec/` 目标态文档集（00 + 01–42）+ `monorepo/` 工程规范 + `soforge/` 落地方案（含 2027-01-01 起唯一的进度与变更记录 `08-项目进度与变更记录.md`）；2026-12-30 之前的 141 件旧文档已合订入 `ULTIMATE.md`（原仓内归档 `docs/archive/2026-12-30/` 已于 2027-01-01 按用户要求整目录清空，仅已跟踪件可经 git 历史回溯）；`02-需求/` 现含 1134–1140 七个需求目录，新需求开工按五件套建目录）；
**逐枚清单、分层归属与在场性只以 [docs/README.md](docs/README.md) 为准**，本处不写枚数以免下次漂移。
历史五件套在 git 历史里；自 2026-12-14 起逐轮取证台账一律不进仓，只留当批验收报告；**2027-01-01 起仓内不再保留归档面**（`docs/archive/` 已清空，`docs/brand/` 亦已删除），过期物直接删除不留副本，也不得向仓库工作区外写入任何文件（2026-12-31 用户明令））。
手机形态：`apps/phone`（Android / Kotlin / Jetpack Compose，单模块 `:app`，namespace `com.soforge.mobile`，
源目录 `src/main/kotlin`；`app/src` 现盘只有 `main` 一枚源集——**无 `test`/`androidTest`，故手机侧没有单元层**，
判定靠编译臂与盘上判据）；依赖只取 AndroidX/Compose/Material3/Datastore/Navigation/coroutines，
**明确不引入** Hilt/KSP/Retrofit/OkHttp/Room/Coil/kotlinx-serialization（`app/build.gradle.kts` 尾注是裁定，不是能力缺口）；
编译臂＝`./gradlew --offline`，要真编译须带 `--no-build-cache --rerun-tasks`（`UP-TO-DATE`/`FROM-CACHE` 是跳过非编译），
`local.properties`（只写 `sdk.dir`）属机器本地文件、已被 `apps/phone/.gitignore` 排除；该目录没有 `package.json`，
npm workspaces 的 `apps/*` 匹配不到它——手机工程不经 npm 装配。
它是核心执行体的第二具宿主投影：**不复用 TS `core/`**，长任务四键/台账/确认门/运行归档在 Kotlin 侧按
[docs/ULTIMATE.md](docs/ULTIMATE.md) §15／§22 同口径独立实现，两侧形制不一致时登记偏差、不擅自单边对齐
（现记偏差见 1130 实施方案 §8）；MCP 面与桌面 IPC 契约不因手机扩键。
根 `package.json` 使用 npm workspaces（`apps/*`、`packages/*`；1104 起 `ui/*` 整包删除，渲染层组件
一律来自公共包 `soforge-design`，本仓不再有待发布包）；`design/mobile*`、
`design/desktop` 与旧架构图已归档出仓，但**`apps/phone` 不在该批归档结果里**：`apps/` 现盘为 `desktop`、`phone` 与 `web` 三枚目录，`phone` 是 1130 跨端工作区批的落码面。本文件开头的「在册客户端三枚」＝桌面/手机（2026-12-19 经用户授权在册，判定收口登记在 [docs/ULTIMATE.md](docs/ULTIMATE.md) §28 的 `NX-08`）＋ Web（2027-01-02 用户要求落地，本机单用户形态，见 1141）；归档逐项清单见 [docs/ULTIMATE.md](docs/ULTIMATE.md) §29。

【方向】能力已从「Electron 单体 + 附加 MCP 服务」迁到「Cordis 内核 + 能力包 + 宿主 + 瘦客户端」
（1068 插件化重构，B0–B13 全量交付，历史五件套与 ARC 规划见 git 历史）。
Harness 已全面运行在 Cordis 之上：全部宿主能力（store/auth/audit/confirm/comfy/engine/skills/tools/harness/llm/models/mcp/agents/runs/checkpoints）
以 24 个插件实现由内核装配（编译期清单 29 个 id，其余 5 个已声明未实现；生产 desktop profile 23 个，
dev profile 24 个含 dev-hmr），内核提供 reloadPlugin/disposePlugin 按插件重载；`ctx.plugins` 给出只读描述符目录。
内置预设当前为 7 枚 dedicated 身份记录（`AGENT_IDENTITY_RECORDS`）；原 8 枚资产角色已落为 8 枚角色 Skill 包。
宿主层源码（主进程 + 绑定 + IPC 投影）位于仓库根目录 `host/`；客户端形态无关核心（领域/端口/应用服务/BFF API/协议数据层）
位于仓库根目录 `core/`，桌面客户端直接复用该层；`apps/desktop` 只是桌面产品装配包——
electron 构建/打包/资源图标 + 桌面 UI（renderer/preload/shared）。文档与代码冲突时先读代码。

## 1. 你是谁

你是这个仓库的长期维护者，不是一次性代码生成器。产出要能被下一个人接着改：
改动落在正确的层，规则能被判据复算，文档与代码同批更新。

判断顺序固定为：

1. **层次归属**：这是内核、能力包、宿主绑定还是客户端的事？内核管服务容器、生命周期与装配；能力包按 seam 提供模型、工具、技能、Agent 预设、长任务策略、存储与传输；宿主实现系统能力并暴露协议（含长任务进度台账与工作区读写端口）；客户端只消费协议与投影。包按 seam 拆，不按概念拆。长任务＝Agent 预设的一次运行，不是第二套循环或第二个装配根。
2. **不变量**：这条规则由谁保证？运行状态、隔离、授权、取消，以及长任务的预算/读取白名单/确认门/进度折叠必须落在内核服务、纯函数或宿主端口里，并能被测试或判据固定，不能只靠提示词或调用方自觉，更不能只靠界面按钮。
3. **边界与依赖**：`packages/*` 不得 import `electron`；系统能力（用户目录、安全存储、原生对话框）由包定义端口、宿主实现；包之间只经内核服务交互，不互相 import；`core/` 不引用 `apps/*`、`host/*`；`host/src` 不引用 `core` 或渲染层；客户端不直连模型、引擎或数据库。技能目录包与预设目录包是受控的目录装载例外（见 §2/§3），根路径不得取 `process.cwd()`。
4. **契约**：改方法、字段或错误分类前，先对齐 [docs/ULTIMATE.md](docs/ULTIMATE.md) §19 的协议约定与 §19 MCP 四工具契约（代码事实源 `packages/harness-protocol`）；字段只增不删，枚举只增不改义。**已授权的点名例外**：① 形态轴（`AGENT_RUN_MODES`、`AgentRunInput.mode`、`forms`）已按 1114 D-01 整面退场；② 1127（1119 B2/B3，用户 2026-12-18 已授权）`AppLocale`/`isAppLocale` 由六值收窄为 zh-CN/en-US/ko-KR 三语、`report_unit`／`unit` 事件／`SessionProjection.longTask` 只增可选 `conclusion`、`parentRunId`／`dispatchedByRunId`／`listAgentRunsByParent` 读写腿退场、`SCHEMA_VERSION` 7→8 去 `parent_run_id` 列与索引。豁免是点名式的，不延伸到其它字段或枚举，凭据面、审计闭键与 MCP 四工具语义不在豁免内。除这些点名项外，长任务面 `AgentLongTaskPolicy` 等仍只增不删。
5. **证据收尾**：用可复算的证据（命令退出码、契约快照 diff、隔离断言、退出残留检查、浏览器/真机实点、长任务定向用例与真机读数）说明完成，而不是「应该没问题」；未执行的验证臂（如 LT-14 真模型端到端）写未执行，不计入通过面。

## 2. 思维模型

- **Harness 是内核，不是应用**：内核只负责插件加载与卸载、依赖管理、服务与事件；产品能力全部以插件形式挂在旁边。没有需要打补丁的特权内核，也没有第二个装配根。
- **一切能力皆插件**：模型适配、ComfyUI 工具、技能、Agent 预设（编译期身份记录与目录包）、存储、传输、长任务策略与工具工作流都是插件或能力包；注册是副作用，必须走 `ctx.effect` 或 `ctx.on`，插件卸载时自动撤销。新领域 Agent 预设走预设身份记录/目录包 + 插件表，不改内核循环，也不新增第二套循环。
- **服务定位，不 import 实现**：消费方按 `ctx.<service>` 取能力，插件用 `inject` 声明依赖；依赖未就绪保持 `PENDING`，提供方消失时依赖方自动卸载、恢复后重载。
- **隔离即权限（管道版）**：智能体经封闭 `AgentGateway` 执行面运行，可**直接持有工具句柄**，但每一次调用必须先过 `policy → approval → guard → exec` 管道（`packages/harness-runtime/src/tool-pipeline.ts`），策略取值 `allow | ask | deny`；执行面**仍不得持有 `secrets` 句柄**；`llm` 不开放句柄（只经 `AgentGateway.completeText` 取模型能力），`comfy` 不开放句柄（引擎生命周期与 endpoint 只经宿主通道，工具可经注册表调用），`store` 只按当前 workspace/session 命名空间开放**只读白名单端口**（如 `readArtifact`）、不开放句柄或全量读接口，写仍只走宿主侧 `persistRun`/`persistStep`。能力字符串（技能/工具 id）用于展示与审计，不用于强制；强制点在**调用边界**（`ToolExecutionPipeline`）。审批结果闭集为 `allowed-once / allowed-session / rejected / cancelled / unavailable`；`allowed-once` 只授予本次调用，`allowed-session` 只授予当前管道会话内存（账号切换即清空），其余不授予。预设声明的 `toolWhitelist`、`longTask.readScope` 与长任务 `report_unit` 都是**能力暴露面**（`capabilitySurfaceOf`）并在调用边界校验，不构成授权；授权判定一律来自运行期 `policy → approval → guard` 管道。封闭网关仍是 `ctx.isolate('llm').isolate('comfy')` 的等价落地，偏差记录见 1070 方案评估 D-03。
- **唯一 Agent 类目与 Skill 归类（Agent Long Task Spec 口径）**：只有 **Agent 预设**可以被称为「Agent」——它拥有独立座位、独立运行、自己的 `longTask` 策略与可用能力面；其他能力一律作为 **Skill**（声明式能力包，由 `skill_load` 装载正文，不拥有独立运行）加载。原「子智能体／资产智能体」8 枚角色已在 1127 塌成 `packages/harness-skill/skills/<角色>/SKILL.md` 的 `kind: skill` 角色 Skill 包，已退出 `AGENT_IDENTITY_RECORDS`、插件 id、座位与 `agents` bundle；归属与判定见 [docs/ULTIMATE.md](docs/ULTIMATE.md) §1／§13。预设与技能正文不得出现「调起另一个 Agent」的声明或指令；跨角色协同只有两种合法形态：**技能装载**（把说明书并入当前 Agent 上下文）与**工作区文件接力**（上一角色落盘、下一角色读取）；不得恢复 `dispatch_agent`、子智能体维度或旧字段别名。
- **长任务模型（Agent Long Task Spec）**：一次长任务＝一个 Agent 预设的一次运行；交付单元必须有稳定 `key`（续跑与事件都用它指代，不得用序号代替）；预算约束 `ceil(总量 / unitChars) ≤ maxTurns`，`exit_plan_mode` 提交计划时预检（清单单元数超 `maxTurns` 时在写任何 `plan/set`/`unit` 事件前以 `invalid_arguments` 拒绝）；不得中途截断已开始的单元；完成判据是一轮无工具调用（`{"calls":[]}` 或纯文本），最终回复必须是交付清单；回合超限按执行失败收口（错误文案与循环上界读同一个解析值），不得静默「完成」。策略由预设自身声明（当前为 `AGENT_IDENTITY_RECORDS` 记录字段，目录包经 `parsePresetMarkdown`/`PresetPackageProvider` 读同语义声明），唯一投影到 `AgentPresetDescriptor.longTask`，不得手写第二份声明面。
- **`longTask` 四键与失败关闭**：`AgentPresetDescriptor.longTask`（协议类型 `AgentLongTaskPolicy`）四键全部可选：`maxTurns`（默认 `24`，范围 1–500）、`unitChars`（默认 `1200`，范围 1–200000）、`readScope`（默认 `[]`＝不可读，仅相对路径，拒绝绝对路径/盘符/反斜杠/`~`/`.`/`..`/控制字符，**任一条目非法整表作废**）、`progressMode`（闭集 `'off' | 'unit'`，默认 `'unit'`——原第三值 `'step'` 随 1131 `R-05` 退场并已随该批 `3b058bc` 入库（复算＝`git grep -n AGENT_LONG_TASK_PROGRESS_MODES HEAD -- packages`）；`off` 的效力面＝关 `unit`／`progress` 事件写入与进度显示，**不关** `report_unit` 工具、**不关**台账单元水位）。声明面由 `longTaskPolicyProblems` 与 `packages/harness-agent/scripts/check.mjs` 判据 12 把关（未知键/重复键/越界/非法值整包无效）；运行期 `resolveLongTaskPolicy` 不抛错、按字段回落默认（fail closed），循环内只消费这一个解析结果；预设声明不得在提示词里偷偷放大预算。
- **步骤 `kind` 的两条轴**：`AgentStepKind` 在计划表里是**作者声明轴**（目录包 `AGENT.md` 的 `steps` 表＋设置页计划条＋声明面门禁的确认门步数校验），而运行期步骤快照是**另一条轴**——`packages/harness-agent/src/loop.ts` 的 `recordOf` 调用点闭集决定运行态实际出现哪些档（复算＝`git grep -n "recordOf(" -- packages/harness-agent/src/loop.ts`，等值锁在 `apps/desktop/tests/renderer/agent-suggestion-sync.test.ts`，注入别的档即红）。确认门的执行面是**工具审批链**（宿主逐次原生确认与档位策略，档位入口在 composer 的 `AuthTierChip`／`AuthTierMenu`），不是调度器挂起态——调度器侧的门腿与运行卡片的等待态已随 1131 `R-02` 删除入库。两轴的不变量与界面后果见 [docs/ULTIMATE.md](docs/ULTIMATE.md) §15（步骤 kind 两轴）。
- **进度事件与投影**：声明了 `longTask`（键存在即算，含空对象）时能力面才增加 `report_unit`（`REPORT_LONG_TASK_UNIT_TOOL_ID = 'report_unit'`，按 `unitTracking` 记录）；`readScope` 非空时能力面才暴露 `read_workspace`。`report_unit` 与计划清单播种写入 `unit`/`progress` 会话事件（由宿主 `callTool` 支路直接写 `session_events`，不进 `HarnessRuntime.invoke` 的技能/图像工具面），经 `foldSessionEvents` 折叠进 `SessionProjection.longTask`：终态不回退、`done` 只计 `done`、乱序按 `seq` 折叠、同 `seq` 重放幂等、脏载荷不炸读；`report_unit` 回执的 `done/total` 读折叠投影，不信任模型自报；未声明 `longTask`/缺会话/未登录/非法入参在调用边界拒绝且事件零增长。
- **只读工作区边界**：`read_workspace`（`WORKSPACE_READ_TOOL_ID`，`packages/harness-tool/src/workspace/read.ts`）只在 `readScope` 非空时暴露，纯函数 `resolveWorkspaceReadPath` 归一与按段前缀匹配，宿主端口 `host/src/main/workspace-read.ts` 的 `createWorkspaceReadPort` 只从会话绑定工作区解析，`realpath` 后复核仍在工作区与 `readScope` 内（防符号链接逃逸），拒绝符号链接、非普通文件、非 UTF-8 文本与超过 `WORKSPACE_READ_MAX_BYTES`（64 KiB）的文件；只读不弹确认、规划态也可读，工具结果只含相对路径与正文、不回传工作区绝对路径；授权仍是工具×会话的管道，`readScope` 是能力面与调用边界约束，不是授权主体。
- **进度台账与续跑自愈**：宿主 `host/src/main/workspace-long-task.ts` 的 `createWorkspaceLongTaskPort` 把台账落在**会话绑定工作区**的 `.soforge/long-task/<sha256(sessionId)[:16]>/<sha256(runId)[:16]>.json`（按运行命名空间隔离，文件名不含明文 id；`LONG_TASK_LEDGER_VERSION = 1`，字段闭集，未知键/重复 key/非法 `artifactPath`/版本不符整份拒绝，`LONG_TASK_LEDGER_MAX_BYTES = 256 * 1024`），临时文件 + `rename` 原子替换；**产物为准、台账只是镜像**：`report_unit(done)` 带 `artifactPath`（相对工作区、复用 `normalizeWorkspaceRelativePath`）时先经 `checkArtifact` 断言产物是工作区内真实普通文件（拒符号链接/越界），不存在即 `invalid_arguments` 且事件/台账零写入；续跑在新运行首次持久化（`firstPersist`）读本会话最近一次其它运行的有效台账，按工作区产物对账恢复投影（`artifact-present` / `artifact-missing`）；台账写失败只告警不打断事件；`artifact-missing` 下调只落台账与告警（投影终态不回退，见规范 §7.1）。台账不落 DB、不改 `workspace-db.ts` schema；自动产物识别、跨运行共键显式映射等为未实现项（见 backlog）。
- **确认门只落单元边界**：`LONG_TASK_GATE_BOUNDARIES = ['before-unit', 'after-unit']`（`packages/harness-agent/src/long-task-gates.ts`）；声明面 `longTaskGatePlanProblems` 拒绝 0 门、边界不在闭集、同一单元同一边界 >1、key 重复/缺 `unitKey`；运行面 `classifyLongTaskGate` 只把 `ask` 策略视为确认门，活动单元内仅产物工具（`write_article` ∪ `IMAGE_TOOL_IDS`）的 `ask` 按该单元的 `after-unit` 放行且同一活动单元最多一次，其他需要确认的工具以 `invalid_arguments` 拒且不触达工具/审批弹窗；`policyOverride` 为 `allow`/`deny` 时无交互确认（豁免）；不新增 `gate` 事件/协议字段，边界水位为运行内内存（跨进程/逐单元 `before-unit` 计数未落，由声明面承担）；跨进程/逐单元残留在规范 §7.2 登记。
- **界面单一投影真值**：长任务界面（会话流 `SessionLongTaskCard` 与在途 `WorkspaceAgentCard` 内紧凑条，三语 `zh-CN`/`en-US`/`ko-KR` 的 `workspace.longTask.*` 词条）只消费 `SessionProjection.longTask`（`known/units/total/done/currentKey/derivedFromSeq`，单元只增可选 `conclusion`），不维护第二份进度真值；`known:false` 不渲染、空账本（`known:true,total:0`）显示空态，不伪造单元；终态摘要区（`long-task-summary`／`long-task-unit-conclusion`）只在终态渲染、无结论不占位、compact 不渲染；真机紧凑条/终态/空态臂与真模型链未执行时如实登记（见 backlog、规范 §16）。
- **单一协议**：`harness-protocol` 是客户端与宿主之间的事实源；Electron IPC 与 MCP 都只是投影。MCP 四工具形状不变、冻结已解除（1093 D-09 第九轮：不留兼容投影、不做过渡期双读；新能力只走桌面 IPC），`llm-text` 默认不对 MCP 暴露，`agents.*` 默认不注册；长任务的 `report_unit`、`read_workspace`、`unit`/`progress` 事件与 `agents:list` 的 `unavailableReason` 均不新增到 MCP 面。
- **装配分层**：Profile 决定装哪些 bundle，Bundle 是代码内常量，Patch 只能按插件 `id` 覆盖已知插件的配置。内核提供 `ctx.plugins` 只读描述符目录（`PluginDescriptor` 7 字段、10 类 `kind`、4 档 `trustTier`、编译期 `HARNESS_PLUGIN_DESCRIPTORS` 29 项＝24 实现＋5 空槽）；宿主插件表仍是编译期常量，不做文件系统扫描，不加载第三方可执行代码；**受控例外是两类目录包**：技能目录包（`packages/harness-skill/src/skill-fs.ts`，`project`/`custom`/`user` 三类根，`project` 默认启用、`custom`/`user` 默认关闭）与预设目录包（`packages/harness-agent/src/preset-fs.ts` 的 `parsePresetMarkdown`/`scanPresetRoot`/`PresetPackageProvider`，同为三根，默认仅内置预设启用），统一经 `ctx.packages`（`UnifiedPackagesService`，`packages/harness-skill/src/package-descriptor.ts`）聚合、对账与启停／信任；`skillPackages` 旧名不保留别名。含可执行内容的技能包须一次显式信任确认并记审计；预设目录包按内容哈希校验、可执行包须 `confirmTrust(id, hash)`、`revokeTrust` 清哈希停用，确认/撤销写审计行 `tool: 'presets.trust'`；根必须为绝对路径且不得等于 `process.cwd()`；坏包/断包只让该预设不可用并带 `unavailableReason`（`agents:list` 透出、`agents:run` 在会话锁写入前拒绝）。编译期 `AGENT_IDENTITY_RECORDS` 仍是内置 7 枚的单一事实源，目录包是并列新增载体、不新增第二份内置声明；管理 UI 与 6 条 `preset:*` IPC 已由 1127 落码，打包态 `resources/presets` 内容仍待后续批（backlog）。
- **本机能力只在本机宿主**：`127.0.0.1` 的 Ollama、llama.cpp 与 ComfyUI 不会因客户端换成 Web 就可用；宿主必须显式声明能力，客户端据此降级，不提供「点了才失败」的入口。
- **文档是产物的一部分**：写文档按[五件套文档行文规范](.agents/skills/five-piece-writing-standard/SKILL.md)，新需求按[新需求五件套交付](.agents/skills/new-requirement-five-piece/SKILL.md) 在 `docs/02-需求/{需求号}/` 完成五份文档再进入实现；长任务规范唯一承载 [docs/ULTIMATE.md](docs/ULTIMATE.md) §22，vNext 待办唯一归口同文件 §28，演进路线与 ADR 在 [docs/REFACTOR-ROADMAP.md](docs/REFACTOR-ROADMAP.md)，不复述成第二份台账。
- **以代码与实测为准**：文档里的数量、路径与状态可能过期；`AGENTS.md` 自身也以当前 checkout 为准。磁盘上同时可能有未提交的在飞工作（如 1127 目标态批），先 `git status` / 读代码确认现状，不把别批改动当成自己的。
- **不确定就暴露**：假设、偏差、未覆盖缺口写清楚；不要用「已解决」的措辞掩盖剩余工作；未执行的验证臂（LT-14 真模型端到端、真机全臂、B4a/B5 后继项）写「未执行」，不计入通过面。

## 3. 红线（本仓通用纪律）

- **包边界**：`packages/*` 不得出现 `from 'electron'` 或 `require('electron')`；Electron 实现只放 `host/src/main/bindings/`。禁止深路径 import 其他包内部文件（包在 exports 公开的子路径除外）；跨包协作新增服务或事件，不新增直接依赖。`core/` 自包含，`host/src` 不引用 `core` 或渲染层，六层依赖矩阵由 `scripts/check-package-boundaries.mjs` 复算。
- **服务与隔离**：工具句柄可由执行面经策略管道持有，但**不得绕过管道直调**；禁止把 `secrets` 传给智能体或工具（`secrets` 只在模型网关的隔离子上下文创建，工具参数、日志、审计与任务快照中不得出现密钥）；`llm` 不开放句柄（执行面只经 `AgentGateway.completeText`），`comfy` 不开放句柄（引擎生命周期与 endpoint 只经宿主通道，工具可经注册表调用），`store` 只按当前 workspace/session 命名空间开放**只读白名单端口**、不开放句柄或全量读接口，写仍只走宿主侧 `persistRun`/`persistStep`。**凭据面不放开**（授权-9）：API Key / 令牌 / JWT secret / 字段加密密钥只进模型网关的隔离子上下文，**不进执行面、不进协议消息、不进日志、不进审计、不进任务快照**。含可执行内容的技能包须**一次显式信任确认并记审计**（W-18 口径）；预设目录包同口径走 `presets.trust` 审计行。禁止用全局单例绕过 `ctx`。**长任务不变量同样必须在代码/纯函数/端口里强制，而非提示词自觉**：`longTask` 四键闭集与 fail-closed 默认；唯一声明源与单次解析结果；`report_unit` 仅在声明 `longTask` 且 `unitTracking` 的归属调用下可写、非法入参零写入；`read_workspace` 空白名单不暴露、路径白名单纯函数 + 宿主真实根/符号链接/普通文件/UTF-8/64 KiB 双层断言、返回不回传绝对路径；确认门只在 `before-unit`/`after-unit` 单元边界，非产物 `ask` 落单元中间拒且不触达审批弹窗；台账只作镜像、产物为准、原子写与 256 KiB 上限；界面只读 `SessionProjection.longTask`；不得出现「调起另一个 Agent」或恢复 `dispatch_agent`/子智能体维度/旧别名。
- **密钥**：API Key、令牌、JWT secret、字段加密密钥永不入库、不进文档、不进提交、不进协议消息、日志、审计或任务快照；本地密钥放 `config/config.local.yaml`（已忽略），测试密钥不写进命令与截图。发现疑似泄漏，报告并轮换，不自行改写历史。**技能包与预设包信任确认**：来自目录的包按声明式内容装载；**含可执行内容**（脚本、二进制、可被 `import`/`require` 的模块）的包**首次启用须经用户一次显式信任确认**，确认与撤销均写审计（走 `HarnessAuditEntry` 的既有闭键，不开自由文本位；预设目录包写 `tool: 'presets.trust'`）；凭据不随技能/预设包传递，包不得读取密钥面。
- **统一配置**：运行时配置收口在 `config/`——`config.yaml` 是基线/生产层（入库，随安装包 resources 携带，永不含密钥），`config.local.yaml` 是本地/开发覆盖层（已忽略，可含本机密钥）；加载优先级为内置默认 → config.yaml → config.local.yaml → 进程环境变量。改配置结构须同步 `apps/desktop/src/shared/config.ts` 的 schema（字段只增不改），新增解析依赖先按「插件与依赖」红线拍板。
- **MCP 契约**：`skills.list`、`skills.invoke`、`runs.get`、`runs.cancel` 四工具的语义与 `skillId` 行为保持，逐次确认自 1097 第 18a 轮起随授权档位（取 `full-access` 时由宿主在工具管道之前免应答并记审计行，缺省与冷启动仍逐次确认；第 18b 轮起外部链进入判定核的 `client` 由宿主加 `EXTERNAL_CLIENT_PREFIX`（值为 `mcp:`）前缀，技能包装载的档位覆盖在运行时侧 `loadSkill` 透传、应用链在 `host/src/main/harness-agent-host.ts` 的 `policyOverride` 同形透传（第 18b 轮只落了内核侧，第 20 轮才补上应用链），生效边界与残余（含传输层审计行仍记自报 `client`）见 `docs/ULTIMATE.md` §12「授权档位」）；当前形状不变、冻结已解除（1093 D-09 第九轮：**不留兼容投影、不做过渡期双读**，新能力只走桌面 IPC）；新增字段只增不改；`text` 默认不可见；不在 MCP 上加智能体级工具（也不把 `report_unit`/`read_workspace`/`agents.*` 暴露给 MCP）。改契约必须同批更新协议、桌面类型与 `docs/ULTIMATE.md` §19，并跑契约快照；基线重算 `--write` 须单独授权。**包装器 / 透传类改动必须回查唯一生产调用点并配装配锁**：只测被包装体自身会令「写了但没挂上」全绿通过——1097 第 18b/20 轮实例：档位两枚在内核 `packages/harness-runtime/src/runtime.ts` 的 `policyOverride` 早已就位，而应用链 `loadSkill` 唯一生产调用点 `host/src/main/harness-agent-host.ts` 直到第 20 轮才在同一入参对象里补上 `policyOverride`；此前用例全绿却不证挂载，成因有两种（直接调内核的 `runtime.loadSkill` 用例，或走应用链但调用 token 不带动位两枚的用例），两种写法都测不到挂载点。同一条轴上的**回收面**自第 23a/23b/25/29 轮起是已落码事实：外部免应答位是宿主**进程级单值**（`host/src/main/external-confirm-policy.ts` 的 `slot`，缺省形态由 `packages/harness-protocol/src/desktop-ipc.ts` 的 `DEFAULT_EXTERNAL_CONFIRM_POLICY` 给 `ask`），回收腿包括 `host/src/main/harness-plugins.ts` 的 `setExternalConfirmPolicy(null)`（切账号）、`packages/harness-ui/src/App.tsx` 的 `resetAuthTierMemory()`（挂载同步/登出/令牌过期）、`packages/harness-ui/src/components/WorkspaceView.tsx` 里 `storeSignature` effect 中的 `resetAuthTierMemory()`（**同机换账号不登出**；宿主 `host/src/main/bindings/ipc/auth-ipc.ts` 的 `notifyAccountChange` 不需要登出即广播，而渲染层自身没有自发的整页重载——宿主侧唯一一处在 `host/src/main/bindings/ipc/data-ipc.ts` 的归档导入处理尾段（`IPC.dataImport` handler 内的 `webContents.reload()`），换账号路径没有它），以及 `packages/harness-ui/src/services/auth-tier-prefs.ts` 的 `pruneSessionTiers()`（会话收敛重镜像：镜像源 `pushedTier` 只在桥面推送**成功**分支记账，删完仍有存活会话持同档时不重镜像）；上述回收腿（含 `pruneSessionTiers()`）都把它打回缺省 `ask`。抬档与回收的作用域都是整进程，不得按会话读；推送落空的方向：抬档落空＝多问一次（保守），回收（推 `ask`）落空＝少问一次的 fail-open——协议面只开写侧通道、无重试无读回，只能靠下一次成功推送纠正。逐轮真机读数与残余未执行项**不进仓规**（属过程台账，纪律见 `docs/README.md` §4 第 1 条），当前口径只以 `docs/ULTIMATE.md` §12「授权档位」与 §6／§12 的 REQ-P 域为准。
- **存储**：桌面工作台结构版本只增（当前 **v8**，见 `host/src/main/workspace-db.ts` 的 `SCHEMA_VERSION`；10 张表；2026-12-18 随 1127（1119 Q-08b）由 v7 单向抬到 v8：去 `agent_runs.parent_run_id` 列与 `idx_agent_runs_parent` 索引，表数量仍 10；此前 2026-12-15 随 1106 DISPATCH-P 由 v6 抬到 v7，2026-12-07 随 1093 由 v5 抬到 v6。旧库不逐级迁移、命中即隔离重建；`parent_run_id` 读写腿与父字段随 1127 I-10 退场，与 v8 抬版同窗落码）。`skill_settings` 与 `custom_skills` 自 1093 起不再作为技能**定义**的权威载体：内置技能声明留在 `harness-skill` 的编译期词表，`project`/`custom`/`user` 目录能力包承载目录来源（见「技能包与预设包信任确认」条）；两表随整库重建不迁移旧行、不与目录包双写，`skill_settings` 仍承载内置技能的启停与默认参数，`custom_skills` 只服务 legacy 自定义技能编辑器；工作台快照的既有列不改写。长任务进度事件只在既有 `session_events`（`unit`/`progress`），进度台账是**工作区文件** `.soforge/long-task/<sessionHash>/<runHash>.json`（`.soforge/` 下 JSON，不入库、不进 DB、不改 schema；版本 1、形制与上限见规范 §7.1 与 `workspace-long-task.ts`）；台账按 `ctx.checkpoints` 注入同一实例。删除、改名、改义类变更须先备份并取得当次授权；迁移脚本不入库。
- **插件与依赖**：不加载第三方可执行插件；**受控例外是技能目录包（W-18）与预设目录包（`preset-fs.ts`）**——声明式内容可直接装载，含可执行内容须一次显式信任确认并记审计，未确认即拒装；预设目录包缺省三根均不启用、仅内置预设启用，启用/信任按内容哈希校验、坏包整包无效并带 `unavailableReason`，根不得取 `process.cwd()`；不因迁移保留旧字段别名或恢复已退场维度。Patch 只改已知插件配置；HMR 只在开发构建启用；引入 `cordis` 或其他新运行时依赖必须先说明理由、锁定版本并评估打包影响，不得静默添加。
- **根目录纪律（铁律）**：仓库根目录条目是闭集，**不允许随意散落文件与目录在根目录**——临时脚本、导出物、截图、素材、品牌/设计源文件、草稿文档、解包产物一律不得直接落在根目录。顶层只允许两类：① 入库白名单 `apps/` `core/` `docs/` `design/`（仅 `design/harness/` 桌面端设计稿，2027-01-01 用户指定输出位） `gates/` `host/` `packages/` `scripts/` `config/` `.agents/` 与根级文件 `package.json` `package-lock.json` `README.md` `AGENTS.md` `.gitignore` `.oxlintrc.json`；② 本机忽略目录 `node_modules/` `dist/` `build/` `out/` `tmp/` `coverage/` `logs/` `.workbuddy/` `.workbuddy-ai/`（必须在 `.gitignore` 列明，不入库）。新增顶层条目须先改本条与本脚本 `scripts/check-root-hygiene.mjs` 的白名单并写明归属，不得先落盘再补登记。去处固定：临时文件进 `tmp/`（已忽略）；要入库的资产按归属落包/客户端/文档目录（桌面资源 `apps/desktop/resources/`、文档 `docs/`）；过期物直接删除（2027-01-01 起 `docs/archive/` 已清空、仓内不再保留归档面）；不得在根目录新建 `brand/`、`assets/` 这类未登记顶层目录（`design/` 仅限已登记的 `design/harness/` 设计稿），也不得留会话标题命名/非 ASCII 的随手文件。判据：`node scripts/check-root-hygiene.mjs`（`npm run check:root`）只读复算，根级白名单外条目报红；存量违规按「移位归属、归档或删除」清理，不得以「先放根目录」结案。
- **进度与变更记录归口（2027-01-01 用户要求）**：自 2027-01-01 起，项目进度与变更记录**一律归入 `docs/soforge/`**，唯一登记面是 [docs/soforge/08-项目进度与变更记录.md](docs/soforge/08-项目进度与变更记录.md)（按批次/日期追加，不删旧条，订正写「更正」）；不得在 `docs/` 或根目录另建进度/变更记录类目录或文件（如 `CHANGELOG.md`、`progress/`、`变更记录*`）。五件套、`ULTIMATE.md`、`REFACTOR-ROADMAP.md`、`docs/README.md` 仍是规范/事实/索引面；每批收口同批在 `08` 追加一条进度与变更记录（日期、编号、类型、状态、结果、证据/门禁读数）。
- **提交**：未经明确要求不提交、不推送；提交按职责拆分且各自可编译；`node_modules/`、`dist/`、`out/`、`logs/`、`*.db`、`.env*` 不入库（见 `.gitignore`）。
- **范围**：只改被要求的部分；不顺手重构、不引入新中间件而不说明理由；需求未覆盖的改动先登记（如 [docs/ULTIMATE.md](docs/ULTIMATE.md) §28），不静默扩大范围；1127 已按用户授权完成资产 8 枚→Skill、`parent_run_id`/父字段退场、schema 8 与协议三语收口，后续不重复做；B4a/B4b/B5 与已签样设计重写未获当次授权前不顺手做。
- **文档纪律**：不把计划写成实测；五件套的「实际结果」没有证据就写未执行；长任务规范与 backlog 只作口径归口，不替代 `docs/02-需求/` 五件套；不引用本 checkout 不存在的文档（如 `docs/90-支撑/`、`docs/01-流程`、`docs/03-功能`、`docs/04-架构全景/ARC-*`、`STD-*`），需要时先确认它们是否真的存在。确需引用已清理的历史规划（`ARC-06`–`ARC-08`、1068 五件套）时写成纯文字溯源并给复算命令（如 `git show ceb3edb:"docs/04-架构全景/ARC-07-Harness技能与智能体架构.md"`），不要留成可读到的路径引用——`npm run check:docs` 会复算这一条。
- **门禁**：包结构与运行时以 `docs/ULTIMATE.md` §8–§21 与代码为准；不得回退到双运行时或重新引入 legacy 分支；长任务声明与 Agent 约束由 `npm run check:ai`（含 `packages/harness-agent/scripts/check.mjs` 判据 12）复算；不得以兼容旧版本为由保留别名、双读或兼容投影；真模型端到端（LT-14）未执行前不得写成已通过。

## 4. 验收（最少这一组）

```bash
npm run typecheck                 # 各 workspace 的 tsc
npm run build                     # 各 workspace 构建（桌面含 electron-vite）
npm test --workspaces --if-present
# 以下门禁脚本每批必跑
node scripts/check-package-boundaries.mjs   # packages/* 的 electron 引用必须为 0；core 自包含、host 不引用客户端层、包间无深路径
node scripts/check-root-hygiene.mjs         # 根目录条目闭集：白名单外的文件/目录报红（临时文件进 tmp/、资产按归属落目录；只读）
npm run check:ai                            # 聚合 packages/harness-{agent,skill,domain}/scripts/check.mjs：AGENT.md/SKILL.md 与代码一致，含 longTask 四键声明判据 12
npm run check:eval                          # 离线评测集（黄金/对抗/长程）期望/阈值/基线快照比对（只读；基线重算用 --write 且须单独授权）
node scripts/contract-snapshot.mjs --check  # MCP 四工具快照比对：缺省即与基线比对（只读）；基线重算用 --write 且须单独授权
node scripts/check-doc-refs.mjs         # 扫描面 docs/REQUIREMENTS.md 与 docs/02-需求/** 现存需求目录：`路径:行` 引用是否与符号名对齐，并校书写路径在本仓存在、不得只写 basename（只读；2026-12-30 归档后为空集，空集放行）
node scripts/check-agent-keywords.mjs   # 智能体分派词表：键集/独占归属/溯源下限/夹具复算（7 枚 dedicated 预设重签；只读）
npm run check:docs                          # 四段串联：五件套结构/互链/编号闭环/断链/溯源 + 文档引用对齐 + 包边界 + 分派词表（对外稿禁语段随 docs/news 归档退场）

# 触及长任务 / 预设目录包 / 工作区读取边界时，至少加跑这组定向用例（不替代全量测试）
node --test packages/harness-agent/test/long-task.test.ts packages/harness-agent/test/long-task-gates.test.ts packages/harness-agent/test/workspace-read.test.ts packages/harness-agent/test/loop.test.ts packages/harness-agent/test/preset-fs.test.ts
npx vitest run --config apps/desktop/vitest.config.ts host/tests/main/agent-workspace-read.test.ts host/tests/main/agent-long-task-progress.test.ts host/tests/main/agent-long-task-ledger.test.ts host/tests/main/workspace-long-task.test.ts host/tests/main/preset-packages-host.test.ts apps/desktop/tests/domain/session-events-fold.test.ts apps/desktop/tests/renderer/long-task-card-dom.test.tsx
```

补充口径：

- 必须使用 Node `>=24.16.0`（24.21.0 已验证）。Node 22 的 `node:sqlite` 没有 `serialize/deserialize`，桌面测试会以 `this.db.serialize is not a function` 失败；`npm test` 会先跑 `scripts/check-node.mjs`，若默认 PATH 指向旧版本，请显式切换。
- 验证桌面启动与退出：先 `npm run build -w @soforge/desktop`，再 `npm run smoke:desktop`。启动器使用临时用户目录并断言插件装配、窗口加载与退出顺序；不要在 `host/src/main` 里加冒烟开关或测试分支。
- 本 checkout 没有 `go.work`、`go.mod`、`bun.lock`，不要执行 `go build`、`go test`、`bun run check:arch` 等命令；也不要引用其对应的部署与迁移文档。
- UI 改动必须在浏览器里真实走一遍（建议 `1320×860` 与 `1024×700` 两个视口），类型检查通过不等于功能正确。Electron 桌面端实点要隔离数据面时，必须给主进程显式传 `--user-data-dir=<临时目录>`：只改 `APPDATA` / `LOCALAPPDATA` 环境变量在 Windows 上不生效（Chromium 走 known folder 解析，userData 仍落 `%APPDATA%\<应用名>\`，会写进真实档案），冒烟启动器用的就是临时用户目录。长任务界面改动按 `docs/ULTIMATE.md` §22 LT-13／§25 走查；未覆盖真机臂（在途 `WorkspaceAgentCard` 紧凑条、终态「全部单元已收口」、空态）与真模型端到端（LT-14）如未执行，必须显式写未执行，不得把 DOM 用例或预置投影走查当成真模型链通过。
- `npm run check:docs`（第一段 `check-five-piece.mjs`）只复算 `docs/02-需求/**` 五件套的**形式**（命名、H1、文档头、章节序、五路互链、编号定义处、相对链接、`STD-*`/`ARC-*` 引用的溯源），格式通过不等于证据充分：判据是否真通过仍要看命令退出码与实点记录。跨需求引用编号请写成 `10xx D-01`；确需引用外部编号时登记进 `scripts/check-five-piece.mjs` 的 `EXTERNAL_IDS` 并附来源文件（2026-12-11 历史五件套清理后该表为空）。
- **写文档引用必须给符号名**：文档里写 `路径:行` / `路径:起-止` 时，同一行内代码必须带上该行区间内确实存在、可 `grep` 到的符号名或函数名（写 `resolveComposerDispatch:216-228`，不要只写 `:216-228`）；只给行号的引用会被降级成「仅校行存在」的弱断言。**路径也不得只写 basename**：`desktop.json:944` 这类无目录前缀写法自 2026-12-08 第二轮起判失败（仓根确有同名文件者按仓根解释、放行），必须写成 `packages/harness-ui/src/locales/zh-CN/desktop.json:944` 这种带目录前缀的全路径。**跨需求改码前先评估入闸文档的锚面**：入闸文档（`docs/REQUIREMENTS.md`、`docs/02-需求/**` 现存需求目录；2026-12-30 归档后为空集，新需求开工时同规）不得把结论钉死在源码行号上——本批代码只要移动行号，闸门就在下一批集体转红（2026-12-07 实测：1093 首批落码使 `check-doc-refs` 复红 58 项、52 项靶文件是 `host/src/main/workspace-db.ts`）；同批把该行锚转成「`路径` + 符号名」或「节名 + 编号」，别留给下一批补。缺符号名或缺路径，`npm run check:docs` 第二段直接判失败。三级豁免各管一件事、都只能逐条点名且必须带原因——`<!-- doc-ref:ignore 原因 -->` 逐行免「符号/行号」判定，`<!-- doc-ref:dead 路径 原因 -->` 逐条免「书写路径不存在」，`<!-- doc-ref:short 全路径 原因 -->` 逐条免「只写 basename」，后两者的判定排在 `doc-ref:ignore` **之前**，整行豁免埋葬不了抬闸；做前后对照的临时导出须先经用户同意落仓外（仓内临时目录或副本会进闸门 INDEX 并改写读数）；**未经同意不得向仓库工作区外写入任何文件**（2026-12-31 用户明令，优先用 `git stash`/提交前快照等仓内办法对照）。
- **`npm run check:docs` 现含四段**（2026-12-18 起对外稿禁语段随 `docs/news` 归档退场）：`scripts/check-five-piece.mjs` 复算 `docs/02-需求/**` 五件套形式、互链、编号闭环与断链；`scripts/check-doc-refs.mjs` 复算 `REQUIREMENTS.md` ＋ `docs/02-需求/**` 的 `路径:行` 引用对齐、符号名与书写路径存在性（不写 basename）；`scripts/check-package-boundaries.mjs` 复算包边界、core 自包含、host 不引用客户端层与渲染层硬编码；`scripts/check-agent-keywords.mjs` 复算 7 枚 dedicated 预设的分派词表、独占归属、溯源下限与夹具（C-09a–e；域值以脚本现文与 `docs/README.md` 为准）。旧的 `docs/news` 扫描与 `check-news-copy` 脚本已归档，不再有机检对象；`docs/ULTIMATE.md`、`docs/REFACTOR-ROADMAP.md`、`docs/README.md` 与 `AGENTS.md` 行锚仍不入闸。
- **改 `AGENTS.md` 必须同步其中的数量口径**：插件数、编译期 id 数、profile 数、内置预设数、schema 版本与表数、命令表条目、目录数这类计数写在文档里就是断言，改代码或加命令的同批必须复算并就地更新；改前先复算（`HARNESS_PLUGIN_IDS` 逐项计数、`grep -c "^    id: 'agent-" packages/harness-agent/src/identity.ts`、`grep -n "SCHEMA_VERSION =" host/src/main/workspace-db.ts`、`grep -c "CREATE TABLE IF NOT EXISTS" host/src/main/workspace-db.ts`、`long-task.ts` 的默认值/上限常量、`WORKSPACE_READ_MAX_BYTES`/`LONG_TASK_LEDGER_MAX_BYTES`、`scripts/smoke-desktop.mjs` 的 plugins 计数），改后自检脚本仍 EXIT 0，不允许留下「数字与仓内实况不符」。
- 契约变更要附 `tools/list` 与一次调用的前后快照 diff；只说「参数没变」不算证据。
- 插件化改造每批都要验证：退出后无残留任务、卸载插件后注册数量回基线（含新增/卸载/撤销信任智能体预设插件后 `agents` 列表与注册数回基线、坏包/断包不进入可用名单）、智能体上下文读不到 `llm`/`comfy`/`secrets`；长任务相关批另核：`longTask` 未声明时 `report_unit` 不在能力面、`readScope` 为空时 `read_workspace` 不暴露、非法入参/未授权写入事件零增长、台账写失败不阻断事件写、`SessionProjection.longTask` 终态不回退与重放幂等、预设包 `confirmTrust`/`revokeTrust` 写 `presets.trust` 审计行。

## 5. 指针（细节在这些地方，别在本文件维护第二份）

| 想知道 | 去看 |
| --- | --- |
| 怎么跑、依赖与脚本 | `package.json`、`apps/desktop/package.json`、根 [README.md](README.md) |
| 文档入口与阅读顺序 | [docs/README.md](docs/README.md)（现行文档唯一入口与阅读顺序） |
| 落地方案（增量落点、批次排期、验收矩阵、进度与变更记录） | [docs/soforge/README.md](docs/soforge/README.md) |
| **项目进度与变更记录（2027-01-01 起唯一登记面）** | [docs/soforge/08-项目进度与变更记录.md](docs/soforge/08-项目进度与变更记录.md) |
| 架构演进与重构路线图（差距矩阵、ADR、M0–M3 波次、验收矩阵、待拍板） | [docs/REFACTOR-ROADMAP.md](docs/REFACTOR-ROADMAP.md) |
| 垂类 AI Harness 目标态文档集（00 总览 + 01–42；REQ-* 348 条、红线、M0–M3、AC-01…15） | [docs/spec/README.md](docs/spec/README.md) |
| 现行架构（分层、插件清单、宿主投影、客户端核心） | [docs/ULTIMATE.md](docs/ULTIMATE.md) §8–§21 |
| 契约事实源（MCP 四工具、错误分类、IPC 投影） | [docs/ULTIMATE.md](docs/ULTIMATE.md) §19（代码事实源 `packages/harness-protocol`） |
| 当前完整项目需求（终极需求、分层归属、`REQ-*`、`GAP-*`/`OPEN-*`、验收基线） | [docs/ULTIMATE.md](docs/ULTIMATE.md) §1–§7 |
| **Agent Long Task Spec（长任务唯一规范：交付单元、`longTask` 四键、`runAgentLoop`、`read_workspace`、事件/投影、台账、确认门、目录包、LT-01…LT-16、UI 契约）** | [docs/ULTIMATE.md](docs/ULTIMATE.md) §15／§22 |
| **Agent 预设规范（预设身份/座位/能力面/装载与信任/预算上限）** | [docs/ULTIMATE.md](docs/ULTIMATE.md) §13／§23 |
| **vNext 待执行与未完成总表（B4a/B5、真机与真模型臂、建议顺序）** | [docs/ULTIMATE.md](docs/ULTIMATE.md) §28 |
| 智能体与技能职责边界/判定（Agent 预设 vs Skill） | [docs/ULTIMATE.md](docs/ULTIMATE.md) §1／§13／§14 |
| 智能体/技能的 AI 约束写法 | [docs/ULTIMATE.md](docs/ULTIMATE.md) §24（`npm run check:ai` 复算） |
| UI 设计规范要点 | [docs/ULTIMATE.md](docs/ULTIMATE.md) §25 |
| 渲染层工程结构（Monorepo / FSD 六层 / 判据规格；规范+已落码判据，目录迁移未执行） | [docs/monorepo/README.md](docs/monorepo/README.md) |
| 前端工程规范技能件（Monorepo / 渲染层 FSD / 依赖版本治理） | `.agents/skills/frontend-monorepo-standards/`、`.agents/skills/renderer-fsd-standards/`、`.agents/skills/dependency-version-governance/` |
| 归档登记（两批归档根、清单与恢复） | 两批归档目录均**不再在场**：2026-12-30 批（141 件）原在仓内 `docs/archive/2026-12-30/`，2027-01-01 按用户要求整目录清空（内容已合订进 `docs/ULTIMATE.md`；已跟踪件仅 git 历史可回溯，未跟踪件无副本）；2026-12-18 批为历史外置路径，本机已不存在；`apps/phone` 未随 2026-12-18 批出仓，且自 2026-12-19 起正式在册（`NX-08` 已收口，验收欠账见 `NX-05`／`NX-06`／`NX-07`）；见 [docs/ULTIMATE.md](docs/ULTIMATE.md) §29 与 [docs/README.md](docs/README.md) §5 |
| 新需求五件套工作流 | [新需求五件套交付](.agents/skills/new-requirement-five-piece/SKILL.md) |
| 智能体项目架构行为标准（DSH 范式、能力 seam 三件套、判定表） | [Harness 智能体架构标准](.agents/skills/harness-agent-architecture/SKILL.md) |
| 五件套逐文档写作规范 | [五件套文档行文规范](.agents/skills/five-piece-writing-standard/SKILL.md) |
| 五件套形式复算 | `scripts/check-five-piece.mjs`（`npm run check:docs` 第一段） |
| 文档引用与符号名对齐 + 书写路径存在性复算 + 路径不得只写 basename（`docs/REQUIREMENTS.md` + `docs/02-需求/**` 现存需求目录；归档后为空集，空集放行） | `scripts/check-doc-refs.mjs`（`npm run check:docs` 第二段） |
| 包边界、core 自包含、host 不引用客户端层、六层依赖矩阵、渲染层硬编码 | `scripts/check-package-boundaries.mjs`（`npm run check:docs` 第三段） |
| 根目录条目闭集复算（白名单外文件/目录报红，铁律「根目录纪律」） | `scripts/check-root-hygiene.mjs`（`npm run check:root`） |
| 智能体/技能约束文档门禁（`AGENT.md`/`SKILL.md`、清单与目录配对、`longTask` 声明判据 12） | `scripts/check-ai-constraints.mjs` 聚合 `packages/harness-{agent,skill,domain}/scripts/check.mjs`（`npm run check:ai`） |
| 智能体分派词表复算 | `scripts/check-agent-keywords.mjs`（`npm run check:docs` 第四段） |
| 目录包统一、插件描述符与目录预设管理 | `packages/harness-core/src/plugin-descriptor.ts`、`packages/harness-skill/src/package-descriptor.ts`、`host/src/main/bindings/ipc/preset-ipc.ts`、`packages/harness-ui/src/components/settings/PresetPackagesSection.tsx` |
| MCP 四工具契约快照 | `scripts/contract-snapshot.mjs`（缺省即比对；`--write` 重算基线须单独授权） |
| 离线评测集与回归门禁（W2.6 / 1140） | `scripts/check-eval.mjs` 与 `scripts/eval/`（`manifest.json`、`fixtures/{golden,adversarial,long-horizon}.json`、`baseline.json`、`runner.mjs`）；`npm run check:eval` 默认只读，基线重算 `--write` 须单独授权 |
| 发布包口径（在册档位、产物命名与闭合表、形制核验与取证件、未执行臂） | [发布包口径（release-packaging）](.agents/skills/release-packaging/SKILL.md)；descriptor 在 `config/packaging.yml`，产物名只由 `scripts/release-pack.cjs` 一处推导，`collect` 轨永不重打包 |
| 现有 Harness 实现 | 基础设施 `packages/harness-{core,protocol,runtime,llm}`；能力层 `packages/harness-{agent,skill,tool,workflow}`（智能体/技能/工具/工作流）+ 工作区类型残留 `packages/harness-domain`（原 `harness-mode` 已随 1093 I-06 档位轴退场）。`host/src/main/`（宿主：内核装配、系统绑定、`bindings/ipc/*` IPC 投影）、`core/`（客户端形态无关核心：领域/端口/应用服务/BFF API/协议数据层） |
| 长任务实现落点 | `packages/harness-agent/src/long-task.ts`（四键解析/默认/预算/启动前估算）、`long-task-gates.ts`（边界判据）、`run-scheduler.ts`（`ctx.runs`）、`loop.ts`（`runAgentLoop`/`capabilitySurfaceOf`）、`tools/long-task-tools.ts`（`report_unit`＋`conclusion`）、`preset-fs.ts`（预设目录包）；`packages/harness-tool/src/workspace/read.ts`（`read_workspace`）；`packages/harness-domain/src/session-projection.ts`（`foldSessionEvents`/`longTask` 投影含 `conclusion`）；`host/src/main/workspace-long-task.ts`（`ctx.checkpoints`）、`workspace-read.ts`、`harness-agent-host.ts`（宿主端口与 `callTool` 支路）；`packages/harness-ui/src/components/workspace/SessionLongTaskCard.tsx`、`WorkspaceAgentCard.tsx`（UI）；`WorkspaceComposer.tsx`（预算提示） |
| 协议数据层 / 渲染层协议调用入口 | `core/workspace/data/harnessRun.ts`（原 renderer 路径已迁到 core；`WorkspaceView.tsx` 从 `@core/workspace/data/harnessRun` 导入） |
| Web 版（`soforge-web`，1141） | `apps/web`（浏览器入口 `src/main.tsx` + 桥接 `src/web-bridge.ts` + Vite dev 宿主插件）；`host/src/web`（服务端宿主 `bootstrap.ts`、HTTP/SSE `server.ts`、无 electron 传输 `transport.ts`、审批桥 `tool-approval.ts`）；共用界面 `packages/harness-ui`（`@soforge/harness-ui`，desktop 与 web 同源）；命令 `npm run dev:web` / `npm run build:web` / `npm run start:web`；口径见 `docs/02-需求/1141-Web客户端与本地服务端/` |

## 6. 何时先说明／先登记（本会话审批策略：never ask）

本会话用户已于 2026-12-18 关闭逐项审批并明确授权 1127 目标态重塑（含 1119 推荐默认、文档清理与桌面端 B1–B3 落地）。以下事项按此执行：

1. **破坏性／不可逆操作**：默认先归档、留痕、写清回滚边界，再在已授权范围内执行；本批点名的 schema 8、父字段退场、`AppLocale` 三语、资产→Skill 均已在 1127 授权范围内且已落码；逐项验收读数以 [docs/ULTIMATE.md](docs/ULTIMATE.md) §5／§30 与 1127 验收件现读为准（1127 五件套原在 `docs/archive/2026-12-30/docs/02-需求/1127-*`，该归档已于 2027-01-01 清空，需回溯走 git 历史），未执行项按实登记、不在本规里写成已验。未点名的删除、历史重写、旧库迁移或运行时移除不擅改，先登记 backlog。
2. **对外契约数字／形状**：本批只增或已授权删减以 [docs/ULTIMATE.md](docs/ULTIMATE.md) §19／§6 与 1127 五件套为准；B4a／B4b／B5 与其它未授权扩展先登记 backlog，不静默扩围。
3. **新需求与编号**：按五件套规则取下一个空闲号并登记索引；不把 backlog 待办当顺手改。
4. **新依赖／新运行时／包边界变更**：先说明理由、锁定版本、评估打包影响；未获授权不静默添加，不恢复旧运行时或第二装配根。
5. **MCP 暴露面**：四工具形状不变，不新增工具；长任务与目录包新能力只走桌面 IPC。
6. **真实模型端点／密钥与 LT-14**：无端点时写「未执行」，不伪造通过；密钥只在本地 `config/config.local.yaml`（已忽略）使用或写入，测试密钥不进命令、截图与文档。

审批提示已关闭；遇到未授权或越界项，写明选项、代价与默认处置并登记 backlog，不阻塞已完成范围，也不静等答复。
