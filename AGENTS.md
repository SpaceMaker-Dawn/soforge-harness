# AGENTS.md

本文件写给在本仓工作的 AI 代理：只规定「以什么角色做事、按什么顺序判断、哪些红线不能碰」。
具体机制不在这里转抄——以 [README.md](README.md)、`docs/` 与各包源码为准，本文件只给判断顺序与指针。

**SoForge Harness** 是垂类 Super Agent 的 AI Harness 软件（参照 DeepSeek Harness / DSH 范式）：
终极需求是「做成一套垂类 Super Agent 的 AI Harness 软件——所有预设 Agent 都支持 Agent Long Task Spec」。
一套核心执行体（`packages/harness-*` + `host/` + `core/`），多形态客户端（桌面已交付、
`apps/mobile-android` Kotlin/Compose 客户端骨架在场，其余形态按需求立项）即插即用，UI 交互层不影响工程执行——
判据由 `scripts/check-package-boundaries.mjs` 复算（`packages/*` 零 electron、包间无深路径、core 自包含、host 不引用客户端层）。
现行长任务执行口径以 **Agent Long Task Spec**（[docs/DESIGN-LONG-TASK-SPEC.md](docs/DESIGN-LONG-TASK-SPEC.md)）为准：
一次长任务＝一个 **Agent 预设**的一次运行，按稳定交付单元、回合/单元预算、`unit`/`progress` 事件与
`SessionProjection.longTask`、只读 `read_workspace` 白名单、单元边界确认门与工作区进度台账推进；
在册 15 枚内置预设全部声明 `longTask` 并走 `runAgentLoop`（1126：15/15 并链）；
「只有 Agent 预设可以称 Agent，其余能力一律归 Skill」见同规范 §2 与 [docs/DESIGN-PRESET-SPEC.md](docs/DESIGN-PRESET-SPEC.md)。
长任务已落码范围与未完成项（资产 8 枚塌成 Skill、预算启动提示、独立交付清单摘要卡、LT-14 真模型端到端等）
逐条归口 [docs/VERSION-NEXT-BACKLOG.md](docs/VERSION-NEXT-BACKLOG.md)，不得把计划写成实测。

桌面形态：`apps/desktop`（Electron 45.4.1 + React 19 + electron-vite，产品名 `SoForge Harness`，
主进程入口 `out/main/index.js`，electron-vite 主进程入口指向 `../../host/src/main/index.ts`）；
移动端骨架：`apps/mobile-android`（Kotlin/Compose，见 [apps/mobile-android/README.md](apps/mobile-android/README.md)）；
`scripts/`（开发代理与门禁）；`design/desktop`、`design/mobile`、`design/mobile-android`（静态设计稿）；
`docs/`（现行文档集：根级专项文档 + `design-preview/` 裁定与签样线框 + `02-需求/` 五件套 + `news/` 对外稿 + `test-evidence/` 当批取证件；
**逐枚清单、分层归属与在场性只以 [docs/README.md](docs/README.md) §2 为准**，本处不写枚数以免下次漂移。
历史五件套在 git 历史里；自 2026-12-14 起逐轮取证台账一律不进仓，只留当批验收报告，工作树里的历史台账副本转仓外归档）。
根 `package.json` 使用 npm workspaces（`apps/*`、`packages/*`；1104 起 `ui/*` 整包删除，渲染层组件
一律来自公共包 `soforge-design`，本仓不再有待发布包）；`backend/` 与旧 `apps/mobile/` 不在当前 checkout，
`apps/` 现为 `desktop` 与 `mobile-android`。

【方向】能力已从「Electron 单体 + 附加 MCP 服务」迁到「Cordis 内核 + 能力包 + 宿主 + 瘦客户端」
（1068 插件化重构，B0–B13 全量交付，历史五件套与 ARC 规划见 git 历史）。
Harness 已全面运行在 Cordis 之上：全部宿主能力（store/auth/audit/confirm/comfy/engine/skills/tools/harness/llm/models/mcp/agents）
以 32 个插件实现由内核装配（编译期清单 37 个 id，其余 5 个已声明未实现；生产 desktop profile 31 个，
dev profile 32 个含 dev-hmr），内核提供 reloadPlugin/disposePlugin 按插件重载。内置预设当前为 15 枚身份记录
（`AGENT_IDENTITY_RECORDS`：7 枚 `dedicated` + 8 枚 `asset`；按新口径 8 枚资产角色应塌成 Skill 包并摘除插件身份，尚未落码）。
宿主层源码（主进程 + 绑定 + IPC 投影）位于仓库根目录 `host/`；客户端形态无关核心（领域/端口/应用服务/BFF API/协议数据层）
位于仓库根目录 `core/`，手机等客户端直接复用该层；`apps/desktop` 只是桌面产品装配包——
electron 构建/打包/资源图标 + 桌面 UI（renderer/preload/shared）。文档与代码冲突时先读代码。

## 1. 你是谁

你是这个仓库的长期维护者，不是一次性代码生成器。产出要能被下一个人接着改：
改动落在正确的层，规则能被判据复算，文档与代码同批更新。

判断顺序固定为：

1. **层次归属**：这是内核、能力包、宿主绑定还是客户端的事？内核管服务容器、生命周期与装配；能力包按 seam 提供模型、工具、技能、Agent 预设、长任务策略、存储与传输；宿主实现系统能力并暴露协议（含长任务进度台账与工作区读写端口）；客户端只消费协议与投影。包按 seam 拆，不按概念拆。长任务＝Agent 预设的一次运行，不是第二套循环或第二个装配根。
2. **不变量**：这条规则由谁保证？运行状态、隔离、授权、取消，以及长任务的预算/读取白名单/确认门/进度折叠必须落在内核服务、纯函数或宿主端口里，并能被测试或判据固定，不能只靠提示词或调用方自觉，更不能只靠界面按钮。
3. **边界与依赖**：`packages/*` 不得 import `electron`；系统能力（用户目录、安全存储、原生对话框）由包定义端口、宿主实现；包之间只经内核服务交互，不互相 import；`core/` 不引用 `apps/*`、`host/*`；`host/src` 不引用 `core` 或渲染层；客户端不直连模型、引擎或数据库。技能目录包与预设目录包是受控的目录装载例外（见 §2/§3），根路径不得取 `process.cwd()`。
4. **契约**：改方法、字段或错误分类前，先对齐 [docs/CONTRACTS.md](docs/CONTRACTS.md) 的协议约定与 MCP 四工具契约；字段只增不删，枚举只增不改义。**形态轴豁免（1099 终版 D-09 起，1114 D-01 收口）**：形态轴整面已按用户裁定退场——曾名 `AGENT_RUN_MODES` 的枚举（终版取 `analyze`／`create` 两值）、协议入参字段位 `AgentRunInput.mode` 与预设描述符的 `forms` 三处现在盘上都不存在，这次删除是一次**已授权的破例**，不受本条「字段只增不删、枚举只增不改义」约束；豁免是点名式的、不延伸到其它字段或枚举，凭据面、审计闭键与 MCP 四工具语义不在豁免内。长任务面同样受本条约束：`AgentLongTaskPolicy` 为只增可选类型，`unit`/`progress` 事件载荷、`SessionProjection.longTask`、`report_unit` 入参（含可选 `artifactPath`）只增不删；协议 `AppLocale`/`isAppLocale` 由六值收窄为 zh-CN/en-US/ko-KR 三语属枚举改义，待单独授权（[docs/VERSION-NEXT-BACKLOG.md](docs/VERSION-NEXT-BACKLOG.md) NX-08），不得顺手改。
5. **证据收尾**：用可复算的证据（命令退出码、契约快照 diff、隔离断言、退出残留检查、浏览器/真机实点、长任务定向用例与真机读数）说明完成，而不是「应该没问题」；未执行的验证臂（如 LT-14 真模型端到端）写未执行，不计入通过面。

## 2. 思维模型

- **Harness 是内核，不是应用**：内核只负责插件加载与卸载、依赖管理、服务与事件；产品能力全部以插件形式挂在旁边。没有需要打补丁的特权内核，也没有第二个装配根。
- **一切能力皆插件**：模型适配、ComfyUI 工具、技能、Agent 预设（编译期身份记录与目录包）、存储、传输、长任务策略与工具工作流都是插件或能力包；注册是副作用，必须走 `ctx.effect` 或 `ctx.on`，插件卸载时自动撤销。新领域 Agent 预设走预设身份记录/目录包 + 插件表，不改内核循环，也不新增第二套循环。
- **服务定位，不 import 实现**：消费方按 `ctx.<service>` 取能力，插件用 `inject` 声明依赖；依赖未就绪保持 `PENDING`，提供方消失时依赖方自动卸载、恢复后重载。
- **隔离即权限（管道版）**：智能体经封闭 `AgentGateway` 执行面运行，可**直接持有工具句柄**，但每一次调用必须先过 `policy → approval → guard → exec` 管道（`packages/harness-runtime/src/tool-pipeline.ts`），策略取值 `allow | ask | deny`；执行面**仍不得持有 `secrets` 句柄**；`llm` 不开放句柄（只经 `AgentGateway.completeText` 取模型能力），`comfy` 不开放句柄（引擎生命周期与 endpoint 只经宿主通道，工具可经注册表调用），`store` 只按当前 workspace/session 命名空间开放**只读白名单端口**（如 `readArtifact`）、不开放句柄或全量读接口，写仍只走宿主侧 `persistRun`/`persistStep`。能力字符串（技能/工具 id）用于展示与审计，不用于强制；强制点在**调用边界**（`ToolExecutionPipeline`）。审批结果闭集为 `allowed-once / allowed-session / rejected / cancelled / unavailable`；`allowed-once` 只授予本次调用，`allowed-session` 只授予当前管道会话内存（账号切换即清空），其余不授予。预设声明的 `toolWhitelist`、`longTask.readScope` 与长任务 `report_unit` 都是**能力暴露面**（`capabilitySurfaceOf`）并在调用边界校验，不构成授权；授权判定一律来自运行期 `policy → approval → guard` 管道。封闭网关仍是 `ctx.isolate('llm').isolate('comfy')` 的等价落地，偏差记录见 1070 方案评估 D-03。
- **唯一 Agent 类目与 Skill 归类（Agent Long Task Spec 口径）**：只有 **Agent 预设**可以被称为「Agent」——它拥有独立座位、独立运行、自己的 `longTask` 策略与可用能力面；其他能力一律作为 **Skill**（声明式能力包，由 `skill_load` 装载正文，不拥有独立运行）加载，历史上被称为「子智能体／资产智能体」的 8 枚对象（当前仍以 `carrier: 'asset'` 身份记录在场）方向是塌成 Skill 包、退出插件身份与独立座位（未落码，见 [docs/VERSION-NEXT-BACKLOG.md](docs/VERSION-NEXT-BACKLOG.md) §3/NX-05），归属照 `docs/DESIGN-AGENTS-SKILLS.md` 与 `packages/harness-skill`。预设与技能正文不得出现「调起另一个 Agent」的声明或指令；跨角色协同只有两种合法形态：**技能装载**（把说明书并入当前 Agent 上下文）与**工作区文件接力**（上一角色落盘、下一角色读取）；不得恢复 `dispatch_agent`、子智能体维度或旧字段别名。
- **长任务模型（Agent Long Task Spec）**：一次长任务＝一个 Agent 预设的一次运行；交付单元必须有稳定 `key`（续跑与事件都用它指代，不得用序号代替）；预算约束 `ceil(总量 / unitChars) ≤ maxTurns`，`exit_plan_mode` 提交计划时预检（清单单元数超 `maxTurns` 时在写任何 `plan/set`/`unit` 事件前以 `invalid_arguments` 拒绝）；不得中途截断已开始的单元；完成判据是一轮无工具调用（`{"calls":[]}` 或纯文本），最终回复必须是交付清单；回合超限按执行失败收口（错误文案与循环上界读同一个解析值），不得静默「完成」。策略由预设自身声明（当前为 `AGENT_IDENTITY_RECORDS` 记录字段，目录包经 `parsePresetMarkdown`/`PresetPackageProvider` 读同语义声明），唯一投影到 `AgentPresetDescriptor.longTask`，不得手写第二份声明面。
- **`longTask` 四键与失败关闭**：`AgentPresetDescriptor.longTask`（协议类型 `AgentLongTaskPolicy`）四键全部可选：`maxTurns`（默认 `24`，范围 1–500）、`unitChars`（默认 `1200`，范围 1–200000）、`readScope`（默认 `[]`＝不可读，仅相对路径，拒绝绝对路径/盘符/反斜杠/`~`/`.`/`..`/控制字符，**任一条目非法整表作废**）、`progressMode`（闭集 `'off' | 'step' | 'unit'`，默认 `'unit'`）。声明面由 `longTaskPolicyProblems` 与 `packages/harness-agent/scripts/check.mjs` 判据 12 把关（未知键/重复键/越界/非法值整包无效）；运行期 `resolveLongTaskPolicy` 不抛错、按字段回落默认（fail closed），循环内只消费这一个解析结果；预设声明不得在提示词里偷偷放大预算。
- **进度事件与投影**：声明了 `longTask`（键存在即算，含空对象）时能力面才增加 `report_unit`（`REPORT_LONG_TASK_UNIT_TOOL_ID = 'report_unit'`，按 `unitTracking` 记录）；`readScope` 非空时能力面才暴露 `read_workspace`。`report_unit` 与计划清单播种写入 `unit`/`progress` 会话事件（由宿主 `callTool` 支路直接写 `session_events`，不进 `HarnessRuntime.invoke` 的技能/图像工具面），经 `foldSessionEvents` 折叠进 `SessionProjection.longTask`：终态不回退、`done` 只计 `done`、乱序按 `seq` 折叠、同 `seq` 重放幂等、脏载荷不炸读；`report_unit` 回执的 `done/total` 读折叠投影，不信任模型自报；未声明 `longTask`/缺会话/未登录/非法入参在调用边界拒绝且事件零增长。
- **只读工作区边界**：`read_workspace`（`WORKSPACE_READ_TOOL_ID`，`packages/harness-tool/src/workspace/read.ts`）只在 `readScope` 非空时暴露，纯函数 `resolveWorkspaceReadPath` 归一与按段前缀匹配，宿主端口 `host/src/main/workspace-read.ts` 的 `createWorkspaceReadPort` 只从会话绑定工作区解析，`realpath` 后复核仍在工作区与 `readScope` 内（防符号链接逃逸），拒绝符号链接、非普通文件、非 UTF-8 文本与超过 `WORKSPACE_READ_MAX_BYTES`（64 KiB）的文件；只读不弹确认、规划态也可读，工具结果只含相对路径与正文、不回传工作区绝对路径；授权仍是工具×会话的管道，`readScope` 是能力面与调用边界约束，不是授权主体。
- **进度台账与续跑自愈**：宿主 `host/src/main/workspace-long-task.ts` 的 `createWorkspaceLongTaskPort` 把台账落在**会话绑定工作区**的 `.soforge/long-task/<sha256(sessionId)[:16]>/<sha256(runId)[:16]>.json`（按运行命名空间隔离，文件名不含明文 id；`LONG_TASK_LEDGER_VERSION = 1`，字段闭集，未知键/重复 key/非法 `artifactPath`/版本不符整份拒绝，`LONG_TASK_LEDGER_MAX_BYTES = 256 * 1024`），临时文件 + `rename` 原子替换；**产物为准、台账只是镜像**：`report_unit(done)` 带 `artifactPath`（相对工作区、复用 `normalizeWorkspaceRelativePath`）时先经 `checkArtifact` 断言产物是工作区内真实普通文件（拒符号链接/越界），不存在即 `invalid_arguments` 且事件/台账零写入；续跑在新运行首次持久化（`firstPersist`）读本会话最近一次其它运行的有效台账，按工作区产物对账恢复投影（`artifact-present` / `artifact-missing`）；台账写失败只告警不打断事件；`artifact-missing` 下调只落台账与告警（投影终态不回退，见规范 §7.1）。台账不落 DB、不改 `workspace-db.ts` schema；自动产物识别、跨运行共键显式映射等为未实现项（见 backlog）。
- **确认门只落单元边界**：`LONG_TASK_GATE_BOUNDARIES = ['before-unit', 'after-unit']`（`packages/harness-agent/src/long-task-gates.ts`）；声明面 `longTaskGatePlanProblems` 拒绝 0 门、边界不在闭集、同一单元同一边界 >1、key 重复/缺 `unitKey`；运行面 `classifyLongTaskGate` 只把 `ask` 策略视为确认门，活动单元内仅产物工具（`write_article` ∪ `IMAGE_TOOL_IDS`）的 `ask` 按该单元的 `after-unit` 放行且同一活动单元最多一次，其他需要确认的工具以 `invalid_arguments` 拒且不触达工具/审批弹窗；`policyOverride` 为 `allow`/`deny` 时无交互确认（豁免）；不新增 `gate` 事件/协议字段，边界水位为运行内内存（跨进程/逐单元 `before-unit` 计数未落，由声明面承担）；跨进程/逐单元残留在规范 §7.2 登记。
- **界面单一投影真值**：长任务界面（会话流 `SessionLongTaskCard` 与在途 `WorkspaceAgentCard` 内紧凑条，三语 `zh-CN`/`en-US`/`ko-KR` 的 `workspace.longTask.*` 词条）只消费 `SessionProjection.longTask`（`known/units/total/done/currentKey/derivedFromSeq`），不维护第二份进度真值；`known:false` 不渲染、空账本（`known:true,total:0`）显示空态，不伪造单元；无「每单元一句话结论」字段、独立终态交付清单摘要卡与真机紧凑条/终态/空态臂未落（见 backlog NX-07、规范 §16）。
- **单一协议**：`harness-protocol` 是客户端与宿主之间的事实源；Electron IPC 与 MCP 都只是投影。MCP 四工具形状不变、冻结已解除（1093 D-09 第九轮：不留兼容投影、不做过渡期双读；新能力只走桌面 IPC），`llm-text` 默认不对 MCP 暴露，`agents.*` 默认不注册；长任务的 `report_unit`、`read_workspace`、`unit`/`progress` 事件与 `agents:list` 的 `unavailableReason` 均不新增到 MCP 面。
- **装配分层**：Profile 决定装哪些 bundle，Bundle 是代码内常量，Patch 只能按插件 `id` 覆盖已知插件的配置。宿主插件表仍是编译期常量，不做文件系统扫描，不加载第三方可执行代码；**受控例外是两类目录包**：技能目录包（`packages/harness-skill/src/skill-fs.ts`，`project`/`custom`/`user` 三类根，`project` 默认启用、`custom`/`user` 默认关闭）与预设目录包（`packages/harness-agent/src/preset-fs.ts` 的 `parsePresetMarkdown`/`scanPresetRoot`/`PresetPackageProvider`，同为三根，默认仅内置预设启用）。含可执行内容的技能包须一次显式信任确认并记审计；预设目录包按内容哈希校验、可执行包须 `confirmTrust(id, hash)`、`revokeTrust` 清哈希停用，确认/撤销写审计行 `tool: 'presets.trust'`；根必须为绝对路径且不得等于 `process.cwd()`；坏包/断包只让该预设不可用并带 `unavailableReason`（`agents:list` 透出、`agents:run` 在会话锁写入前拒绝）。编译期 `AGENT_IDENTITY_RECORDS` 仍是内置 15 枚的单一事实源，目录包是并列新增载体、不新增第二份内置声明；管理 UI / 信任启停操作 IPC 与打包态 `resources/presets` 仍待后续批（backlog §3/NX-04）。
- **本机能力只在本机宿主**：`127.0.0.1` 的 Ollama、llama.cpp 与 ComfyUI 不会因客户端换成 Web 就可用；宿主必须显式声明能力，客户端据此降级，不提供「点了才失败」的入口。
- **文档是产物的一部分**：写文档按[五件套文档行文规范](.agents/skills/five-piece-writing-standard/SKILL.md)，新需求按[新需求五件套交付](.agents/skills/new-requirement-five-piece/SKILL.md) 在 `docs/02-需求/{需求号}/` 完成五份文档再进入实现；长任务规范唯一承载 [docs/DESIGN-LONG-TASK-SPEC.md](docs/DESIGN-LONG-TASK-SPEC.md)，vNext 待办唯一归口 [docs/VERSION-NEXT-BACKLOG.md](docs/VERSION-NEXT-BACKLOG.md)，不复述成第二份台账。
- **以代码与实测为准**：文档里的数量、路径与状态可能过期；`AGENTS.md` 自身也以当前 checkout 为准。磁盘上同时可能有未提交的在飞工作（如 1117/1118/长任务细化批），先 `git status` / 读代码确认现状，不把别批改动当成自己的。
- **不确定就暴露**：假设、偏差、未覆盖缺口写清楚；不要用「已解决」的措辞掩盖剩余工作；未执行的验证臂（LT-14 真模型端到端、真机紧凑条/终态/空态、1117/1118 挂起项）写「未执行」，不计入通过面。

## 3. 红线（本仓通用纪律）

- **包边界**：`packages/*` 不得出现 `from 'electron'` 或 `require('electron')`；Electron 实现只放 `host/src/main/bindings/`。禁止深路径 import 其他包内部文件（包在 exports 公开的子路径除外）；跨包协作新增服务或事件，不新增直接依赖。`core/` 自包含，`host/src` 不引用 `core` 或渲染层，六层依赖矩阵由 `scripts/check-package-boundaries.mjs` 复算。
- **服务与隔离**：工具句柄可由执行面经策略管道持有，但**不得绕过管道直调**；禁止把 `secrets` 传给智能体或工具（`secrets` 只在模型网关的隔离子上下文创建，工具参数、日志、审计与任务快照中不得出现密钥）；`llm` 不开放句柄（执行面只经 `AgentGateway.completeText`），`comfy` 不开放句柄（引擎生命周期与 endpoint 只经宿主通道，工具可经注册表调用），`store` 只按当前 workspace/session 命名空间开放**只读白名单端口**、不开放句柄或全量读接口，写仍只走宿主侧 `persistRun`/`persistStep`。**凭据面不放开**（授权-9）：API Key / 令牌 / JWT secret / 字段加密密钥只进模型网关的隔离子上下文，**不进执行面、不进协议消息、不进日志、不进审计、不进任务快照**。含可执行内容的技能包须**一次显式信任确认并记审计**（W-18 口径）；预设目录包同口径走 `presets.trust` 审计行。禁止用全局单例绕过 `ctx`。**长任务不变量同样必须在代码/纯函数/端口里强制，而非提示词自觉**：`longTask` 四键闭集与 fail-closed 默认；唯一声明源与单次解析结果；`report_unit` 仅在声明 `longTask` 且 `unitTracking` 的归属调用下可写、非法入参零写入；`read_workspace` 空白名单不暴露、路径白名单纯函数 + 宿主真实根/符号链接/普通文件/UTF-8/64 KiB 双层断言、返回不回传绝对路径；确认门只在 `before-unit`/`after-unit` 单元边界，非产物 `ask` 落单元中间拒且不触达审批弹窗；台账只作镜像、产物为准、原子写与 256 KiB 上限；界面只读 `SessionProjection.longTask`；不得出现「调起另一个 Agent」或恢复 `dispatch_agent`/子智能体维度/旧别名。
- **密钥**：API Key、令牌、JWT secret、字段加密密钥永不入库、不进文档、不进提交、不进协议消息、日志、审计或任务快照；本地密钥放 `config/config.local.yaml`（已忽略），测试密钥不写进命令与截图。发现疑似泄漏，报告并轮换，不自行改写历史。**技能包与预设包信任确认**：来自目录的包按声明式内容装载；**含可执行内容**（脚本、二进制、可被 `import`/`require` 的模块）的包**首次启用须经用户一次显式信任确认**，确认与撤销均写审计（走 `HarnessAuditEntry` 的既有闭键，不开自由文本位；预设目录包写 `tool: 'presets.trust'`）；凭据不随技能/预设包传递，包不得读取密钥面。
- **统一配置**：运行时配置收口在 `config/`——`config.yaml` 是基线/生产层（入库，随安装包 resources 携带，永不含密钥），`config.local.yaml` 是本地/开发覆盖层（已忽略，可含本机密钥）；加载优先级为内置默认 → config.yaml → config.local.yaml → 进程环境变量。改配置结构须同步 `apps/desktop/src/shared/config.ts` 的 schema（字段只增不改），新增解析依赖先按「插件与依赖」红线拍板。
- **MCP 契约**：`skills.list`、`skills.invoke`、`runs.get`、`runs.cancel` 四工具的语义与 `skillId` 行为保持，逐次确认自 1097 第 18a 轮起随授权档位（取 `full-access` 时由宿主在工具管道之前免应答并记审计行，缺省与冷启动仍逐次确认；第 18b 轮起外部链进入判定核的 `client` 由宿主加 `EXTERNAL_CLIENT_PREFIX`（值为 `mcp:`）前缀，技能包装载的档位覆盖在运行时侧 `loadSkill` 透传、应用链在 `host/src/main/harness-agent-host.ts` 的 `policyOverride` 同形透传（第 18b 轮只落了内核侧，第 20 轮才补上应用链），生效边界与残余（含传输层审计行仍记自报 `client`）见 `docs/CONTRACTS.md`「授权档位与确认面」节）；当前形状不变、冻结已解除（1093 D-09 第九轮：**不留兼容投影、不做过渡期双读**，新能力只走桌面 IPC）；新增字段只增不改；`text` 默认不可见；不在 MCP 上加智能体级工具（也不把 `report_unit`/`read_workspace`/`agents.*` 暴露给 MCP）。改契约必须同批更新协议、桌面类型与 `docs/CONTRACTS.md`，并跑契约快照；基线重算 `--write` 须单独授权。**包装器 / 透传类改动必须回查唯一生产调用点并配装配锁**：只测被包装体自身会令「写了但没挂上」全绿通过——1097 第 18b/20 轮实例：档位两枚在内核 `packages/harness-runtime/src/runtime.ts` 的 `policyOverride` 早已就位，而应用链 `loadSkill` 唯一生产调用点 `host/src/main/harness-agent-host.ts` 直到第 20 轮才在同一入参对象里补上 `policyOverride`；此前用例全绿却不证挂载，成因有两种（直接调内核的 `runtime.loadSkill` 用例，或走应用链但调用 token 不带动位两枚的用例），两种写法都测不到挂载点。同一条轴上的**回收面**自第 23a/23b/25/29 轮起是已落码事实：外部免应答位是宿主**进程级单值**（`host/src/main/external-confirm-policy.ts` 的 `slot`，缺省形态由 `packages/harness-protocol/src/desktop-ipc.ts` 的 `DEFAULT_EXTERNAL_CONFIRM_POLICY` 给 `ask`），回收腿包括 `host/src/main/harness-plugins.ts` 的 `setExternalConfirmPolicy(null)`（切账号）、`apps/desktop/src/renderer/src/App.tsx` 的 `resetAuthTierMemory()`（挂载同步/登出/令牌过期）、`apps/desktop/src/renderer/src/components/WorkspaceView.tsx` 里 `storeSignature` effect 中的 `resetAuthTierMemory()`（**同机换账号不登出**；宿主 `host/src/main/bindings/ipc/auth-ipc.ts` 的 `notifyAccountChange` 不需要登出即广播，而渲染层自身没有自发的整页重载——宿主侧唯一一处在 `host/src/main/bindings/ipc/data-ipc.ts` 的归档导入处理尾段（`IPC.dataImport` handler 内的 `webContents.reload()`），换账号路径没有它），以及 `apps/desktop/src/renderer/src/services/auth-tier-prefs.ts` 的 `pruneSessionTiers()`（会话收敛重镜像：镜像源 `pushedTier` 只在桥面推送**成功**分支记账，删完仍有存活会话持同档时不重镜像）；上述回收腿（含 `pruneSessionTiers()`）都把它打回缺省 `ask`。抬档与回收的作用域都是整进程，不得按会话读；推送落空的方向：抬档落空＝多问一次（保守），回收（推 `ask`）落空＝少问一次的 fail-open——协议面只开写侧通道、无重试无读回，只能靠下一次成功推送纠正。逐轮真机读数与残余未执行项**不进仓规**（属过程台账，纪律见 `docs/README.md` §4 第 1 条），当前口径只以 `docs/CONTRACTS.md`「授权档位与确认面」与 `docs/REQUIREMENTS.md` 的 REQ-P 域为准。
- **存储**：桌面工作台结构版本只增（当前 **v7**，见 `host/src/main/workspace-db.ts` 的 `SCHEMA_VERSION`；10 张表；2026-12-15 随 1106 DISPATCH-P 由 v6 单向抬到 v7，新增可空 `agent_runs.parent_run_id` 列与 `idx_agent_runs_parent` 索引，表数量仍 10；此前 2026-12-07 随 1093 首批 `I-01`+`I-09` 由 v5 单向抬到 v6，旧库不逐级迁移、命中即隔离重建，原记「当前计划 v5」为陈旧口径）；`parent_run_id` 读写腿退场与 `SCHEMA_VERSION` 7→8 抬版/旧存档处置属 1117 挂起项（`docs/VERSION-NEXT-BACKLOG.md` §3/NX-06），**须用户单独放行，不得顺手改**。`skill_settings` 与 `custom_skills` 自 1093 起不再作为技能**定义**的权威载体：内置技能声明留在 `harness-skill` 的编译期词表，`project`/`custom`/`user` 目录能力包承载目录来源（见「技能包与预设包信任确认」条）；两表随整库重建不迁移旧行、不与目录包双写，`skill_settings` 仍承载内置技能的启停与默认参数，`custom_skills` 只服务 legacy 自定义技能编辑器；工作台快照的既有列不改写。长任务进度事件只在既有 `session_events`（`unit`/`progress`），进度台账是**工作区文件** `.soforge/long-task/<sessionHash>/<runHash>.json`（`.soforge/` 下 JSON，不入库、不进 DB、不改 schema；版本 1、形制与上限见规范 §7.1 与 `workspace-long-task.ts`）。删除、改名、改义类变更须先备份并取得当次授权；迁移脚本不入库。
- **插件与依赖**：不加载第三方可执行插件；**受控例外是技能目录包（W-18）与预设目录包（`preset-fs.ts`）**——声明式内容可直接装载，含可执行内容须一次显式信任确认并记审计，未确认即拒装；预设目录包缺省三根均不启用、仅内置预设启用，启用/信任按内容哈希校验、坏包整包无效并带 `unavailableReason`，根不得取 `process.cwd()`；不因迁移保留旧字段别名或恢复已退场维度。Patch 只改已知插件配置；HMR 只在开发构建启用；引入 `cordis` 或其他新运行时依赖必须先说明理由、锁定版本并评估打包影响，不得静默添加。
- **提交**：未经明确要求不提交、不推送；提交按职责拆分且各自可编译；`node_modules/`、`dist/`、`out/`、`logs/`、`*.db`、`.env*` 不入库（见 `.gitignore`）。
- **范围**：只改被要求的部分；不顺手重构、不引入新中间件而不说明理由；需求未覆盖的改动先登记（如 [docs/VERSION-NEXT-BACKLOG.md](docs/VERSION-NEXT-BACKLOG.md)），不静默扩大范围；不顺手做 1117/1118 的挂起项（资产 8 枚→Skill、`parent_run_id` 退场、schema 抬版、协议枚举收窄）或已签样设计重写。
- **文档纪律**：不把计划写成实测；五件套的「实际结果」没有证据就写未执行；长任务规范与 backlog 只作口径归口，不替代 `docs/02-需求/` 五件套；不引用本 checkout 不存在的文档（如 `docs/90-支撑/`、`docs/01-流程`、`docs/03-功能`、`docs/04-架构全景/ARC-*`、`STD-*`），需要时先确认它们是否真的存在。确需引用已清理的历史规划（`ARC-06`–`ARC-08`、1068 五件套）时写成纯文字溯源并给复算命令（如 `git show ceb3edb:"docs/04-架构全景/ARC-07-Harness技能与智能体架构.md"`），不要留成可读到的路径引用——`npm run check:docs` 会复算这一条。
- **门禁**：包结构与运行时以 `docs/ARCHITECTURE.md` 为准；不得回退到双运行时或重新引入 legacy 分支；长任务声明与 Agent 约束由 `npm run check:ai`（含 `packages/harness-agent/scripts/check.mjs` 判据 12）复算；不得以兼容旧版本为由保留别名、双读或兼容投影；真模型端到端（LT-14）未执行前不得写成已通过。

## 4. 验收（最少这一组）

```bash
npm run typecheck                 # 各 workspace 的 tsc
npm run build                     # 各 workspace 构建（桌面含 electron-vite）
npm test --workspaces --if-present
# 以下门禁脚本每批必跑
node scripts/check-package-boundaries.mjs   # packages/* 的 electron 引用必须为 0；core 自包含、host 不引用客户端层、包间无深路径
npm run check:ai                            # 聚合 packages/harness-{agent,skill,domain}/scripts/check.mjs：AGENT.md/SKILL.md 与代码一致，含 longTask 四键声明判据 12
node scripts/contract-snapshot.mjs --check  # MCP 四工具快照比对：缺省即与基线比对（只读）；基线重算用 --write 且须单独授权
node scripts/check-doc-refs.mjs         # 现行需求台账 docs/REQUIREMENTS.md 与 docs/02-需求/** 现存需求目录，加上 docs/news/*.md：`路径:行` 引用是否与符号名对齐，并校书写路径在本仓存在、不得只写 basename（只读）
node scripts/check-agent-keywords.mjs   # 智能体分派词表（1094/1095 c+）：键集/独占归属/溯源下限/18 句夹具复算（只读）
node scripts/check-news-copy.mjs        # 对外稿禁语闭集（docs/news/*.md）：词表条数与词形以脚本 `FORBIDDEN` 现文为准（复算 `grep -c "    label:" scripts/check-news-copy.mjs`）；命中未被闭合引号（仅口径层）／围栏／节级／点名豁免者判失败（只读）
npm run check:docs                          # 五段串联：五件套结构/互链/编号闭环/断链/溯源 + 文档引用对齐 + 包边界 + 分派词表 + 对外稿禁语（DEF-12 起三段，1095 起含第四段，2026-12-13 起含第五段）

# 触及长任务 / 预设目录包 / 工作区读取边界时，至少加跑这组定向用例（不替代全量测试）
node --test packages/harness-agent/test/long-task.test.ts packages/harness-agent/test/long-task-gates.test.ts packages/harness-agent/test/workspace-read.test.ts packages/harness-agent/test/loop.test.ts packages/harness-agent/test/preset-fs.test.ts
npx vitest run --config apps/desktop/vitest.config.ts host/tests/main/agent-workspace-read.test.ts host/tests/main/agent-long-task-progress.test.ts host/tests/main/agent-long-task-ledger.test.ts host/tests/main/workspace-long-task.test.ts host/tests/main/preset-packages-host.test.ts apps/desktop/tests/domain/session-events-fold.test.ts apps/desktop/tests/renderer/long-task-card-dom.test.tsx
```

补充口径：

- 必须使用 Node `>=24.16.0`（24.21.0 已验证）。Node 22 的 `node:sqlite` 没有 `serialize/deserialize`，桌面测试会以 `this.db.serialize is not a function` 失败；`npm test` 会先跑 `scripts/check-node.mjs`，若默认 PATH 指向旧版本，请显式切换。
- 验证桌面启动与退出：先 `npm run build -w @soforge/desktop`，再 `npm run smoke:desktop`。启动器使用临时用户目录并断言插件装配、窗口加载与退出顺序；不要在 `host/src/main` 里加冒烟开关或测试分支。
- 本 checkout 没有 `go.work`、`go.mod`、`bun.lock`，不要执行 `go build`、`go test`、`bun run check:arch` 等命令；也不要引用其对应的部署与迁移文档。
- UI 改动必须在浏览器里真实走一遍（建议 `1320×860` 与 `1024×700` 两个视口），类型检查通过不等于功能正确。Electron 桌面端实点要隔离数据面时，必须给主进程显式传 `--user-data-dir=<临时目录>`：只改 `APPDATA` / `LOCALAPPDATA` 环境变量在 Windows 上不生效（Chromium 走 known folder 解析，userData 仍落 `%APPDATA%\<应用名>\`，会写进真实档案），冒烟启动器用的就是临时用户目录。长任务界面改动按 `docs/DESIGN-LONG-TASK-SPEC.md` §16 走查；未覆盖真机臂（在途 `WorkspaceAgentCard` 紧凑条、终态「全部单元已收口」、空态）与真模型端到端（LT-14）如未执行，必须显式写未执行，不得把 DOM 用例或预置投影走查当成真模型链通过。
- `npm run check:docs`（第一段 `check-five-piece.mjs`）只复算 `docs/02-需求/**` 五件套的**形式**（命名、H1、文档头、章节序、五路互链、编号定义处、相对链接、`STD-*`/`ARC-*` 引用的溯源），格式通过不等于证据充分：判据是否真通过仍要看命令退出码与实点记录。跨需求引用编号请写成 `10xx D-01`；确需引用外部编号时登记进 `scripts/check-five-piece.mjs` 的 `EXTERNAL_IDS` 并附来源文件（2026-12-11 历史五件套清理后该表为空）。
- **写文档引用必须给符号名**：文档里写 `路径:行` / `路径:起-止` 时，同一行内代码必须带上该行区间内确实存在、可 `grep` 到的符号名或函数名（写 `resolveComposerDispatch:216-228`，不要只写 `:216-228`）；只给行号的引用会被降级成「仅校行存在」的弱断言。**路径也不得只写 basename**：`desktop.json:944` 这类无目录前缀写法自 2026-12-08 第二轮起判失败（仓根确有同名文件者按仓根解释、放行），必须写成 `apps/desktop/src/renderer/src/locales/zh-CN/desktop.json:944` 这种带目录前缀的全路径。**跨需求改码前先评估入闸文档的锚面**：入闸文档（`docs/REQUIREMENTS.md`、`docs/02-需求/**` 现存需求目录，以及 2026-12-13 起入闸的 `docs/news/*.md`）不得把结论钉死在源码行号上——本批代码只要移动行号，闸门就在下一批集体转红（2026-12-07 实测：1093 首批落码使 `check-doc-refs` 复红 58 项、52 项靶文件是 `host/src/main/workspace-db.ts`）；同批把该行锚转成「`路径` + 符号名」或「节名 + 编号」，别留给下一批补。缺符号名或缺路径，`npm run check:docs` 第二段直接判失败。三级豁免各管一件事、都只能逐条点名且必须带原因——`<!-- doc-ref:ignore 原因 -->` 逐行免「符号/行号」判定，`<!-- doc-ref:dead 路径 原因 -->` 逐条免「书写路径不存在」，`<!-- doc-ref:short 全路径 原因 -->` 逐条免「只写 basename」，后两者的判定排在 `doc-ref:ignore` **之前**，整行豁免埋葬不了抬闸；做前后对照请把导出放到仓外（仓内临时目录或副本会进闸门 INDEX 并改写读数）。
- **`npm run check:docs` 现含五段**：`scripts/check-five-piece.mjs` 复算五件套**形式**；`scripts/check-doc-refs.mjs` 复算**文档引用与代码是否对齐**（逐条校 `路径:行` 区间内是否出现引用旁标注的符号名、并校书写路径在本仓存在，不符即失败）；`scripts/check-package-boundaries.mjs` 复算**包边界与渲染层硬编码**（DEF-12 起串进来，因为只改文档/界面的批次最常漏跑它）；`scripts/check-agent-keywords.mjs` 复算**智能体分派词表**（1094/1095 c+：C-09a 键集 == `AGENT_PRESET_MANIFEST`、C-09b 每词属单一 preset 独占集或显式进 `AGENT_ROUTING_SHARED_WEAK_WORDS`、C-09c 每 preset ≥3 条可溯源独占词 + 帧 10 签字的 60 条补齐逐条成立 + 一级槽 ≥168（下限取脚本 `TIER1_SLOT_FLOOR` 现值；实测槽数由该脚本的 C-09c 汇总行自报，不在本文钉死）、C-09d 18 句夹具误派/误回落 = 0）——词表读渲染层源码、语料出处读 `packages/harness-agent`，纯静态解析、不 import 被测实现、零新依赖；`scripts/check-news-copy.mjs` 复算**对外稿禁语闭集**（词表是脚本里的 `FORBIDDEN` 现文（条数与词形复算：`grep -c "    label:" scripts/check-news-copy.mjs`）；`key` 是「为何禁」的出处关键词，不是匹配模式，口径出处由脚本在 `docs/news/10-变现作战地图.md` 小节里逐字复算；命中即打印「文件:行 + 规则名 + 命中词形 + 该行片段」，四类豁免形制照样打印、其余判失败非 0 退出：**闭合**引号（只认同行内成对引号）／三反引号围栏／节级 `<!-- news-copy:section-ignore 原因 -->`／同行点名 `<!-- news-copy:ignore 原因 -->`，缺原因即判失败；引用形制豁免按文件名分层，可直发面 `20-`/`21-`/`30-` 不享受引用豁免，口径层 `01-`/`02-`/`10-`/`40-`/`README` 保留；**没有总闸、没有目录白名单、没有 `--force`**，汇总行给命中／判失败／引用豁免／围栏豁免／节级豁免／点名豁免六个数，前面另打印口径提示：`MANUAL_FORMS` 的人工条目不机检，仍属发布前人工抽查项；取数别只 `| tail -1`，统一用 `node scripts/check-news-copy.mjs 2>&1 | grep 禁语闭集`；闸门面覆盖 `docs/REQUIREMENTS.md` 与 `docs/02-需求/**` 现存需求目录、以及 `docs/news/` 目录内平铺的全部 Markdown（`docs/news` 只取平铺 md 不递归，按「路径 + 符号名」不写行号，入闸当轮贡献 0 条行锚判定引用）；`docs/ARCHITECTURE.md`、`docs/CONTRACTS.md`、`docs/README.md` 与 `AGENTS.md` 的行锚仍不入闸）。每条机制以脚本现文与 `docs/README.md` §3 为准。
- **改 `AGENTS.md` 必须同步其中的数量口径**：插件数、编译期 id 数、profile 数、内置预设数、schema 版本与表数、命令表条目、目录数这类计数写在文档里就是断言，改代码或加命令的同批必须复算并就地更新；改前先复算（`HARNESS_PLUGIN_IDS` 逐项计数、`grep -c "^    id: 'agent-" packages/harness-agent/src/identity.ts`、`grep -n "SCHEMA_VERSION =" host/src/main/workspace-db.ts`、`grep -c "CREATE TABLE IF NOT EXISTS" host/src/main/workspace-db.ts`、`long-task.ts` 的默认值/上限常量、`WORKSPACE_READ_MAX_BYTES`/`LONG_TASK_LEDGER_MAX_BYTES`、`scripts/smoke-desktop.mjs` 的 plugins 计数），改后自检脚本仍 EXIT 0，不允许留下「数字与仓内实况不符」。
- 契约变更要附 `tools/list` 与一次调用的前后快照 diff；只说「参数没变」不算证据。
- 插件化改造每批都要验证：退出后无残留任务、卸载插件后注册数量回基线（含新增/卸载/撤销信任智能体预设插件后 `agents` 列表与注册数回基线、坏包/断包不进入可用名单）、智能体上下文读不到 `llm`/`comfy`/`secrets`；长任务相关批另核：`longTask` 未声明时 `report_unit` 不在能力面、`readScope` 为空时 `read_workspace` 不暴露、非法入参/未授权写入事件零增长、台账写失败不阻断事件写、`SessionProjection.longTask` 终态不回退与重放幂等、预设包 `confirmTrust`/`revokeTrust` 写 `presets.trust` 审计行。

## 5. 指针（细节在这些地方，别在本文件维护第二份）

| 想知道 | 去看 |
| --- | --- |
| 怎么跑、依赖与脚本 | `package.json`、`apps/desktop/package.json`、根 [README.md](README.md) |
| 文档入口与阅读顺序 | [docs/README.md](docs/README.md)（§2 是现行文档逐枚清单与分层唯一承载） |
| 现行架构（分层、插件清单、宿主投影、客户端核心） | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| 契约事实源（MCP 四工具、错误分类、IPC 投影） | [docs/CONTRACTS.md](docs/CONTRACTS.md) |
| 当前完整项目需求（终极需求、分层归属、`REQ-*`、`GAP-*`/`OPEN-*`、验收基线） | [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) |
| **Agent Long Task Spec（长任务唯一规范：交付单元、`longTask` 四键、`runAgentLoop`、`read_workspace`、事件/投影、台账、确认门、目录包、LT-01…LT-16、UI 契约）** | [docs/DESIGN-LONG-TASK-SPEC.md](docs/DESIGN-LONG-TASK-SPEC.md) |
| **Agent 预设规范（预设身份/座位/能力面/装载与信任/预算上限）** | [docs/DESIGN-PRESET-SPEC.md](docs/DESIGN-PRESET-SPEC.md) |
| **vNext 待执行与未完成总表（NX-01…NX-10、1117/1118 剩余面、建议顺序）** | [docs/VERSION-NEXT-BACKLOG.md](docs/VERSION-NEXT-BACKLOG.md) |
| 智能体与技能职责边界/判定（Agent 预设 vs Skill、历史口径） | [docs/DESIGN-AGENTS-SKILLS.md](docs/DESIGN-AGENTS-SKILLS.md) |
| 智能体/技能的 AI 约束写法 | [docs/AI-CONSTRAINTS.md](docs/AI-CONSTRAINTS.md)（`npm run check:ai` 复算） |
| UI 设计规范要点 | [docs/DESIGN.md](docs/DESIGN.md) |
| 桌面与移动设计稿 | `design/desktop/DESIGN.md`、`design/desktop/index.html`、`design/mobile`、`design/mobile-android` |
| 移动端客户端骨架 | [apps/mobile-android/README.md](apps/mobile-android/README.md) |
| 新需求五件套工作流 | [新需求五件套交付](.agents/skills/new-requirement-five-piece/SKILL.md) |
| 智能体项目架构行为标准（DSH 范式、能力 seam 三件套、判定表） | [Harness 智能体架构标准](.agents/skills/harness-agent-architecture/SKILL.md) |
| 五件套逐文档写作规范 | [五件套文档行文规范](.agents/skills/five-piece-writing-standard/SKILL.md) |
| 五件套形式复算 | `scripts/check-five-piece.mjs`（`npm run check:docs` 第一段） |
| 文档引用与符号名对齐 + 书写路径存在性复算 + 路径不得只写 basename（`docs/REQUIREMENTS.md` + `docs/02-需求/**` 现存需求目录 + `docs/news/*.md`） | `scripts/check-doc-refs.mjs`（`npm run check:docs` 第二段） |
| 包边界、core 自包含、host 不引用客户端层、六层依赖矩阵、渲染层硬编码 | `scripts/check-package-boundaries.mjs`（`npm run check:docs` 第三段） |
| 智能体/技能约束文档门禁（`AGENT.md`/`SKILL.md`、清单与目录配对、`longTask` 声明判据 12） | `scripts/check-ai-constraints.mjs` 聚合 `packages/harness-{agent,skill,domain}/scripts/check.mjs`（`npm run check:ai`） |
| 智能体分派词表复算 | `scripts/check-agent-keywords.mjs`（`npm run check:docs` 第四段） |
| 对外稿禁语闭集复算（词表是脚本里的 `FORBIDDEN` 现文，条数与词形复算 `grep -c "    label:" scripts/check-news-copy.mjs`；四类豁免：闭合引号仅限口径层、三反引号围栏、节级标记、同行点名；缺原因的标记判失败；人工条目清单见脚本 `MANUAL_FORMS`，不机检） | `scripts/check-news-copy.mjs`（`npm run check:docs` 第五段，单跑 `npm run check:news-copy`） |
| MCP 四工具契约快照 | `scripts/contract-snapshot.mjs`（缺省即比对；`--write` 重算基线须单独授权） |
| 现有 Harness 实现 | 基础设施 `packages/harness-{core,protocol,runtime,llm}`；能力层 `packages/harness-{agent,skill,tool,workflow}`（智能体/技能/工具/工作流）+ 工作区类型残留 `packages/harness-domain`（原 `harness-mode` 已随 1093 I-06 档位轴退场）。`host/src/main/`（宿主：内核装配、系统绑定、`bindings/ipc/*` IPC 投影）、`core/`（客户端形态无关核心：领域/端口/应用服务/BFF API/协议数据层） |
| 长任务实现落点 | `packages/harness-agent/src/long-task.ts`（四键解析/默认/预算）、`long-task-gates.ts`（边界判据）、`loop.ts`（`runAgentLoop`/`capabilitySurfaceOf`）、`tools/long-task-tools.ts`（`report_unit`）、`preset-fs.ts`（预设目录包）；`packages/harness-tool/src/workspace/read.ts`（`read_workspace`）；`packages/harness-domain/src/session-projection.ts`（`foldSessionEvents`/`longTask` 投影）；`host/src/main/workspace-long-task.ts`、`workspace-read.ts`、`harness-agent-host.ts`（宿主端口与 `callTool` 支路）；`apps/desktop/src/renderer/src/components/workspace/SessionLongTaskCard.tsx`、`WorkspaceAgentCard.tsx`（UI） |
| 协议数据层 / 渲染层协议调用入口 | `core/workspace/data/harnessRun.ts`（原 renderer 路径已迁到 core；`WorkspaceView.tsx` 从 `@core/workspace/data/harnessRun` 导入） |

## 6. 何时停下来问

以下情况不要自行拍板：

1. 破坏性或不可逆操作：删除数据、重写历史、移除旧运行时或回退开关、旧库迁移/结构抬版（如 `SCHEMA_VERSION` 7→8 与 `parent_run_id` 退场）、批量摘除预设插件身份（如资产 8 枚→Skill 的装配清单变更）。
2. 要冻结对外契约的数字或形状：分页、超时、限额、字段、错误码；长任务面的 `longTask` 四键闭集/默认值与上限、`unit`/`progress` 载荷、`SessionProjection.longTask`、`report_unit` 入参（含 `artifactPath`）、`readScope` 路径规则、`unavailableReason`，以及协议枚举收窄（`AppLocale`/`isAppLocale` 六值→三语须单独授权）。
3. 需求范围与既有决策冲突，或需要新增需求编号；包括把 [docs/VERSION-NEXT-BACKLOG.md](docs/VERSION-NEXT-BACKLOG.md) 的待办（1117 资产 8 枚→Skill、1118 协议枚举收窄、自动产物识别、独立交付清单摘要卡、工具/工作流扩展等）当本批顺手改。
4. 引入新依赖、新运行时（如 `cordis`）或改变包边界与协议；包括新增第二个循环/装配根、恢复已退场的「子智能体／资产智能体」维度或旧字段别名、改变技能/预设目录包信任与装载契约。
5. 触碰 MCP 暴露面：新增工具、开放文本技能、暴露智能体（含把 `report_unit`/`read_workspace`/`agents.*` 暴露给 MCP）。
6. 真实模型端点/密钥与真模型端到端验收（LT-14）：本机无真实模型端点时不得把真模型链路写成已通过；使用或写入真实端点与密钥只在被授权的位置（本地 `config/config.local.yaml` 已忽略）操作，测试密钥不进命令、截图与文档。

先把选项、代价与默认值摆出来，再等答复。
