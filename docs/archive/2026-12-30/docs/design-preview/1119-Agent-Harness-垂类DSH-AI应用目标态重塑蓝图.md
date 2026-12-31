# 1119 Agent Harness 垂类 DSH AI 应用目标态重塑蓝图

| 项 | 值 |
| --- | --- |
| 编号 | 1119 |
| 名称 | Agent Harness 垂类 DSH AI 应用目标态重塑蓝图 |
| 层 | L5 `docs/design-preview/`（裁定与设计层；不走五件套门禁，不新建 `docs/02-需求/` 目录） |
| 作者阶段 | Agent「需求分析」（Researcher） |
| 日期 | 2026-12-18 |
| 修订 | v3（2026-12-18）：第二轮修订（阻断 C-01：`skill-provider-extension` 空槽归 B4b、B4a 收窄为 4 枚空槽；建议 C-02…C-09 逐条采纳并同步全文；编号不重排）；v2（2026-12-18）：按独立评审批复全量修订（B-01…B-10、A-01／A-02、S1…S7；Q 编号不重排，Q-08 拆为 Q-08a／Q-08b，B4 拆为 B4a／B4b） |
| 状态 | **待用户拍板**（蓝图 v3；§5 的 Q 未答之前不落码）〔2026-12-19 前瞻注，只注不改正文：本行写的是 v3 立稿时的门槛状态；该蓝图的目标态射程后由 1127 批承接并落码入库——代码面 `25b572c`（subject 自陈「落地 AI-Harness 目标态 B1/B2/B3 桌面端代码面」）、文档面建档 `eddd900`（`docs/02-需求/1127-AI-Harness目标态重塑与桌面落地` 现 tracked=5），两枚各跑 `git merge-base --is-ancestor <该提交> origin/main` 取退出码均为 0，故「拍板前不落码」这道闸对 B1／B2／B3 已不构成阻塞；余下未答的 Q 仍以 §5 现读为准。本件末次提交为 `5565dc8`〕 |
| 效力 | **目标态蓝图，非现状描述**。与现行规范／代码冲突处，一律以现行代码与契约为准；本蓝图不直接覆盖 `docs/DESIGN-LONG-TASK-SPEC.md`、`docs/REQUIREMENTS.md`、`docs/CONTRACTS.md` 等现行规范，落地时按五件套另行取号（1119 之后的空闲号） |
| 事实基线 | 2026-12-18 工作树（含未提交在飞改动）现读：`git status --porcelain` 198 条（` M` 142＋` D` 6＋`D ` 6〔已暂存删除〕＋`??` 44）；`git diff HEAD --shortstat`＝154 files changed, 5015 insertions(+), 8913 deletions(-) |
| 计数约定 | 计数即断言：每个数字附复算命令或口径；「现读」一律指 2026-12-18 工作树（含未提交在飞改动） |
| 引用约定 | 源码引用一律「仓内相对路径＋符号名」，不写行号；路径均为仓内相对路径（格式名如 `SKILL.md`／`AGENT.md` 为目录包格式 token，不按路径判） |
| 关联 | `docs/DESIGN-LONG-TASK-SPEC.md` · `docs/VERSION-NEXT-BACKLOG.md` · `docs/REQUIREMENTS.md` · `docs/ARCHITECTURE.md` · `docs/02-需求/1117-子智能体维度退场与预设目录化/1117-子智能体维度退场与预设目录化-需求清单.md` · `docs/02-需求/1118-三语适配收敛/1118-三语适配收敛-需求清单.md` |

**怎么读**：想直接拍板 → §4 决策 ＋ §5 Q 表；想看目标态长什么样 → §2（2.1 内核 → 2.2 插件 → 2.3 能力域 → 2.4 长任务 → 2.5 边界）；想看现状与在飞归位 → §3；想看怎么开工 → §6（最小可用首发＝B0＋B1＋B2）。

## §0 一页纸结论

1. 内核的「原则」没破，破的是「目录数据」：37 枚插件 id、8 个 bundle、3 个 profile 都写在 `packages/harness-core/src/assembly.ts` 的裸常量里 → 目标态把装配输入升为可查询的**插件描述符目录**（D-01）。
2. 「一切皆插件」现在只到「可执行组件」一种：没有 `kind` 维度、没有统一描述符；目录包只有技能/预设两个受控例外且各写一套扫描与信任 → 目标态三档装载（内置 bundle → 受控声明式目录包 → 子进程隔离的可执行插件包；第三档后置到 B4b 且**需用户单独授权、默认保持不加载**），目录包统一到 `ctx.packages`，B1 同批把 `ctx.skillPackages` 改名并迁移全部消费者（不建别名）（D-02）。
3. 长任务脊柱的代码面已入库（台账、单元边界确认、白名单读、事件折叠、进度卡），缺的是把「函数＋常量」升格成两条服务：`ctx.runs`（调度/队列/预算）与 `ctx.checkpoints`（台账/续跑）；并补交付清单与逐单元结论、启动前预算估算（D-03／D-04／D-05）。执行协议只剩一条 `runAgentLoop`（长任务与计划态共用；`runFreeCreateChain` 那条固定链随 1131 `R-06` 删除并随 `3b058bc` 入库，复算＝`git grep -n runFreeCreateChain HEAD -- packages` 现读 0 命中），B2 接入 `ctx.runs`。
4. 在飞 198 条**不推倒，但全部并入重塑批次**（不再「各自原批收口」）：每行按「保留基线项／按新范式改写项／重签项／退出项」逐项归位（§3.3）。B0 只做收口提交（不改语义、不落未决 Q）→ B1 插件范式底座 → B2 长任务脊柱补全＋1117 未落面（含已获 1117 D-21 授权的 `AGENTS.md` 引言五枚计数句同批；§2 句在飞已改，B0 入库后仅复核）→ B3 红线授权批 → B4a／B4b → B5。
5. 红线变更与契约字段删减**不随批偷跑**，逐项单独授权（D-06）：B2 前置＝D-04 投影字段增量（Q-05）与 `parentRunId`／`parent_run_id`／`dispatchedByRunId` 读写腿退场（Q-08a）；B3 授权批＝`AppLocale` 窄化（Q-07）与 `SCHEMA_VERSION` 7→8 去列（Q-08b），`contract-snapshot --write` 仅当改 MCP 工具面或 `HARNESS_SKILL_DESCRIPTOR_FIELDS` 时才需要；1117 D-21 已授权的 `AGENTS.md` 引言五枚计数句随 B2 同批（§2 句在飞已改，B0 入库后仅复核）；第三方可执行插件（Q-03）需单独授权、默认不加载。

> **1126 现态注记（2026-12-18）**：用户已拍板 15/15——`agent-artist` 并链改走 `runAgentLoop`（`sessionShape: 'plan'`、`longTask: {}`），15 枚内置预设全部声明 `longTask` 并走自主循环；`free-create` 链与 UI 支路保留休眠、无在册预设命中（整面退役与协议枚举收窄待授权）。本文第 3 条「执行协议有两条」及后文「`free-create` 固定链不纳入 `runAgentLoop`」等两链叙述为 1119 撰写时点的目标态描述，现态以 1126 落码为准。

---

## §1 垂类 DSH AI 应用定位

### 1.1 一句话定位

SoForge Harness 是「垂类 Super Agent 的 AI Harness 软件」（垂类版本的 DSH AI 应用）：以 Cordis 内核＋「一切皆插件」为装配范式，所有预设 Agent 都支持 Agent Long Task Spec，把视觉内容创作工作台做成「可落地长任务」的桌面应用——用户给命题/文案，预设 Agent 拆计划、按交付单元产出文本与图像、在单元边界等确认、断点可续、全程可审计。Harness 是内核不是应用，应用形态由 profile／bundle／插件拼出来。

| 限定 | 含义 |
| --- | --- |
| 领域垂类 | 创作链路：小说 → 剧本 → 分镜 → 原画；以及角色/场景/怪物/武器/载具、电商/餐饮/家具视觉 |
| 引擎垂类 | 重能力后端＝ComfyUI 工作流引擎（`ctx.comfy`、`ctx.engine`）＋模型网关（`ctx.llm`、`ctx.models`） |
| 装配垂类 | DSH 的「一切能力皆插件」——但装载面受控：编译期信任根＋受控声明式目录包；第三方可执行插件默认保持不加载（仅用户单独授权后按 B4b 开，Q-03） |

### 1.2 边界（做什么 / 不做什么）

| 做（垂类内） | 不做（明确出界） | 现读锚点（路径＋符号） |
| --- | --- | --- |
| 图像生成/编辑/归档与自定义技能 | 通用办公、代码、浏览器/终端自动化 | `BUILTIN_SKILL_SPECS`（3 枚：`t2i`/`edit`/`archive`）；`IMAGE_TOOL_IDS`（4 枚：`image.t2i`/`image.edit`/`image.archive`/`image.custom`） |
| 预设 Agent 矩阵：7 枚专属（dedicated）角色预设＋目录包自定义预设 | 子智能体/多智能体编排维度（已退场：全仓生产面无 `dispatch_agent`；1117 已裁） | `AGENT_IDENTITY_RECORDS`（15＝8 asset＋7 dedicated）；`AGENT_PRESET_MANIFEST` |
| 长任务：计划→交付单元→确认门→台账→续跑→交付清单 | 无限自主循环（无预算、无人工门） | `longTask` 四键；`runAgentLoop`；`packages/harness-agent/src/long-task-gates.ts`；`host/src/main/workspace-long-task.ts` |
| 单一协议多形态（desktop 先行） | 第二套协议；渲染层直连密钥/直写库 | `transport-ipc`、`transport-mcp`（4 枚工具形状不变；冻结已解除，1093 D-09 第九轮）；`AGENTS.md` 红线 |
| 本机能力只在本机宿主 | 把 ComfyUI/模型密钥/DB 下沉到渲染层 | `host/src/main/harness-plugins.ts`、`host/src/main/harness-bindings.ts`、`host/src/main/bindings/ipc/*` |

### 1.3 「可落地长任务」的可核验定义

五条全可观测才叫「可落地」：

| 属性 | 可核验定义（用户可见的判据） | 现读锚点（符号） | 在飞状态 |
| --- | --- | --- | --- |
| 用户可见 | 计划、交付单元、进度（`done/total`＋当前单元）、终态在会话里可见；空/未知态不伪造 | `SessionProjection.longTask`（`known`/`units`/`total`/`done`/`currentKey`/`derivedFromSeq`）；`SessionLongTaskCard`；`longTaskPercentOf` | 比例已落；紧凑条/终态/空态真机臂未执行 |
| 可续跑 | 中断后续跑以工作区台账对账：产物在⇒记 done；台账 done 而产物失⇒记 pending | `host/src/main/workspace-long-task.ts`：`LONG_TASK_LEDGER_VERSION`（1）、`reconcileLongTaskLedger`、`createWorkspaceLongTaskPort`；原子替换、`LONG_TASK_LEDGER_MAX_BYTES`（256 KiB） | 已落（LT-11 用例绿）；跨运行共键映射未落 |
| 可核验 | 每个交付单元有闭集状态与产物路径；提交计划前预算预检、超限零写入 | `LONG_TASK_LEDGER_STATUSES`（5：pending/running/done/skipped/failed）；`report_unit`（`REPORT_LONG_TASK_UNIT_TOOL_ID`）；`longTaskBudgetProblem` | 已落；逐单元结论字段未落（NX-07） |
| 可审批 | 确认门只落单元边界（`before-unit`/`after-unit`）；工具调用一律走管线 `policy → approval → guard → exec → post-execute` | `LONG_TASK_GATE_BOUNDARIES`、`classifyLongTaskGate`、`longTaskGatePlanProblems`；`ToolExecutionPipeline` | 已落；跨进程计数与逐单元 `before-unit` 计数未落 |
| 可审计 | 会话事件可折叠复算；工具调用/确认留痕；台账可读回 | `SESSION_EVENT_KINDS`（14 枚）；`ctx.audit`；`.soforge/long-task/<hash(sessionId)>/<hash(runId)>.json` | 已落；telemetry/trace 未落（REQ-O） |

### 1.4 用户工作流与预设矩阵（现读）

| 工作流 | 现读承载（预设 id） | 关键能力 | 状态 |
| --- | --- | --- | --- |
| 小说→剧本→分镜→原画 | `agent-novelist`、`agent-script`、`agent-storyboard`（dedicated 3 枚） | `write_article`（`WORKSPACE_WRITE_TOOL_ID`，policy `ask`）、`skill_load`、计划工具（`enter_plan`/`exit_plan_mode`）、`report_unit` | 代码在飞（1114 第四轮章节落盘已落）；真机模型臂未执行 |
| 角色/场景/怪物/武器/载具原画 | 资产 5 枚（`character`/`scene`/`monster`/`weapon`/`vehicle`） | `t2i`/`edit`/`archive`；5 枚 `comfy.*` 原语（probe/upload/queue/history/stop） | 1117 已裁：塌成 Skill 包（NX-05，未落码） |
| 电商/餐饮/家具视觉 | 资产 3 枚（`ecommerce`/`food`/`furniture`） | 同上 | 同上 |
| 专属角色预设（dedicated 4 枚） | `agent-artist`、`agent-retail-ops`、`agent-video-blogger`、`agent-ad-creative` | 14 枚预设走 `runAgentLoop`，`agent-artist` 走 `packages/harness-agent/src/free-create-chain.ts`（1114 需求清单现读） | 保留 dedicated；真机臂未执行 |

---

## §2 范式基线与目标态架构

### 2.0 基线一句话

现状（2026-12-18 现读）：`packages/harness-core` 持装配算法（`resolveAssembly`、`HARNESS_PLUGIN_IDS` 37、`HARNESS_PROFILES` 3、`PROFILE_BUNDLES`）、Cordis 启动（`createHarnessKernel`）与 14 条 `ctx.*` 可选服务类型声明（四处 `declare module 'cordis'`：`packages/harness-core/src/services.ts`／`packages/harness-core/src/tools.ts`／`host/src/main/harness-bindings.ts`／`host/src/main/harness-plugins.ts`）；宿主 `host/src/main` 持 8 个 `HARNESS_BUNDLES` 与三张插件表的实现（`createInfrastructurePlugins`、`createHarnessPlugins`、`createAgentHostPlugins`）；协议栈为 `packages/harness-*` 9 个包＋`core/` 自洽端口；包边界由 `scripts/check-package-boundaries.mjs`（8 条规则）守。DSH 范式本身已在 `AGENTS.md`「思考模型」与 `.agents/skills/harness-agent-architecture/SKILL.md` 立为硬约定，本节不重述。

### 2.1 最小内核：只留五件事（容器、生命周期、依赖/装配、服务定位、事件）

| 职责 | 现状承载（路径＋符号） | 目标态 | 内核里的「杂质」与迁出建议 |
| --- | --- | --- | --- |
| 容器 | Cordis `Context`：`packages/harness-core/src/kernel.ts :: createHarnessKernel` | 不变 | — |
| 生命周期 | fiber 状态（PENDING/LOADING/ACTIVE/FAILED/DISPOSED/UNLOADING）＋串行 `reloadPlugin`/`disposePlugin`；`host/src/main/harness-kernel-host.ts :: createHarnessKernelHost`（idle/starting/running/degraded/failed/stopped） | 不变；向外只读投影 descriptor 状态（`pluginStates()` 已有） | — |
| 依赖/装配 | `packages/harness-core/src/assembly.ts :: resolveAssembly`、`PROFILE_BUNDLES`、`HARNESS_PLUGIN_IDS`；`host/src/main/harness-bundles.ts :: HARNESS_BUNDLES` | 装配输入从「裸 id 字面量表」升为 descriptor 目录（D-01） | **37 枚 id 字面量与领域语义写在 core 的 `HARNESS_PLUGIN_IDS`** → 目标态：id/kind 目录由插件清单提供，core 只留装配算法与 `AssemblyIssueCode`（`unknown_bundle`/`duplicate_plugin`/`unknown_patch_target`/`patch_id_mismatch`/`plugin_missing`/`plugin_failed`/`plugin_pending`） |
| 服务定位 | 四处 `declare module 'cordis'` 扩展 `Context`（现读 14 枚可选服务，`ctx.provide` 14 处）：`store`/`auth`/`audit`/`confirm`/`tools`/`skills`/`skillPackages`/`harness`/`llm`/`models`/`mcp`/`comfy`/`engine`/`agents` | 不变；接缝增删按 2.3／D-07 | `ctx.skillPackages` 与目标 `ctx.packages` 重复 → **B1 同批改名 `ctx.packages` 并迁移全部消费者/用例/投影，不建别名**（AGENTS.md 红线：不因迁移保留旧字段别名） |
| 事件 | Cordis `Events`（`auth/account-changed`）；会话事件表 `session_events`；工具管道事件（`appendToolObservation`） | 保持三层事件面（会话事件／管道 trace／内核总线） | — |

一句话：内核「原则」没破，**目录数据在 core 里**——37 枚 id、8 个 bundle、3 个 profile 都是常量；目标态把它们变成可查询的 descriptor catalog，编译期常量退为信任兜底。

### 2.2 Cordis「一切皆插件」目标态

**(a) 统一插件描述符（新契约，字段只增不改义，走五件套取号）**

| 字段 | 说明 | 现读最接近的已有物 |
| --- | --- | --- |
| `id` | 唯一标识；**沿用现 id 形制**（不改 37 枚现 id，避免「枚举改义」） | `HARNESS_PLUGIN_IDS` |
| `kind` | `service-provider｜tool｜skill-package｜agent-preset｜workflow-template｜model-adapter｜transport｜policy｜host-binding｜engine` | 现仅「可执行组件」一种，无 `kind` 轴 |
| `version` | semver | `SKILL_FRONTMATTER_KEYS`／`PRESET_FRONTMATTER_KEYS` 均含 `version` |
| `capabilities` | `provides`（服务名）＋`inject`（依赖服务） | `inject` 数组；14 处 `ctx.provide` |
| `configSchema` | 配置字段闭集；按 id 打补丁 | `resolveAssembly` 的 patch 与 `AssemblyIssueCode` |
| `trustTier` | `builtin｜trusted-directory｜signed-executable｜untrusted` | 目录包哈希信任：`skills.trust`／`presets.trust`（`trustedHash`） |
| `source` | `bundle:<name>`｜`dir:<root>:<path>`｜`package:<name>@<version>` | `PROFILE_BUNDLES`；`SKILL_ROOT_NAMES`／`PRESET_ROOT_NAMES`（均为 `project`/`custom`/`user`） |

**(b) 插件来源与装载顺序（三档，逐档放宽）**

| 档 | 来源 | 装载时机 | 信任 | 现状（现读） |
| --- | --- | --- | --- | --- |
| ① 内置 bundle | 编译期 `HARNESS_BUNDLES`＋`PROFILE_BUNDLES` | 进程启动；失败即 fail-closed（`createHarnessKernelHost` 的 `failed`/`degraded`） | 随代码，免逐包确认 | **已实现**（32/37，另 5 枚声明未实现） |
| ② 受控声明式目录包 | 三根目录：技能包 `SKILL.md`／扁平 `.md`、预设包 `AGENT.md`、（目标态）工作流模板与插件清单 | 启动对账＋变更侦听；坏包＝`unavailableReason`，不炸内核 | 哈希信任（`skills.trust`／`presets.trust`），内容变即失效 | **部分**：技能/预设装载器已在飞落码；缺统一 descriptor 与管理面（NX-04 残留） |
| ③ 可执行插件包（第三方） | 独立包；**子进程隔离**，经 stdio/JSON-RPC 提供声明能力 | 显式启用后按需拉起；崩溃不影响宿主 | 签名＋用户显式启用（`signed-executable`）；默认关闭 | **未实现**：`skill-provider-extension` 空槽；**B4b 才开，且需用户单独授权、默认保持不加载**（D-01 第三档，Q-03） |

不变量：装载序＝内置 → 目录包 → 可执行包；**同 id 不覆盖**；目录包与内置 id 撞名＝丢弃并记 `unavailableReason`（`PresetPackageProvider` 的 `reserved` 集已如此，见 `host/src/main/harness-agent-host.ts :: createAgentHostPlugins`）；目录包根必须绝对路径、禁 `process.cwd()`（`HarnessPluginDeps.skillRoots` 必填、`presetRoots` 同约束）。

**可执行插件安全契约（仅 B4b 且 Q-03 选 B 才开；默认保持不加载）**：

1. 签名信任根与轮换：信任根公钥随编译期内置；根轮换＝旧根签新根并留审计行；验签失败即拒装，不降级装载。
2. 能力声明→强制点映射：`capabilities.provides` 只能经白名单映射到允许的 `ctx.*` 服务，`inject` 只能声明允许的服务；插件发起的工具调用仍必须过 `ToolExecutionPipeline`（`policy → approval → guard → exec → post-execute`）与 `ctx.policy`／审批强制点，不得自带旁路。
3. 凭据零暴露：`secrets` 不进执行面、不进工具（`AGENTS.md` 既有红线）；插件子进程不得获得 API Key／令牌／DB 句柄，只能经宿主代理调用受限 `ctx` 服务。
4. 子进程资源与崩溃隔离：单插件内存／超时／调用配额上限；插件崩溃只把自身能力标 degraded、依赖者 PENDING，不波及宿主内核。
5. 安装与依赖审批：安装＝显式用户确认＋依赖清单审阅＋`ctx.audit` 审计行；未签名或未确认一律不加载。

**(c) 声明式 profile／bundle、信任/启停/对账/热重载/失败隔离**

| 主题 | 现状（现读锚点） | 目标态 |
| --- | --- | --- |
| profile／bundle | 编译期常量：`HARNESS_PROFILES`（3：`desktop`/`mcp-only`/`dev`）、`PROFILE_BUNDLES`（desktop 5／mcp-only 3／dev 6 个 bundle）、`HARNESS_BUNDLES`（8） | **保持编译期常量为唯一信任根**（不做用户可编辑 profile 文件）；`KernelHostStatus`（现 12 枚服务布尔，未投影 `models`／`skillPackages`）＋`pluginStates()` 扩为 descriptor 只读投影；服务布尔只增 `plugins`／`packages`／`runs` 三枚（其余新缝不强制投影；`models` 补否随 B1，`skillPackages` 随改名消失） |
| 信任 | 哈希信任：`skills.trust`／`presets.trust`；`trustedHash` 随内容变即失效；审计走 `ctx.audit` | 合一份 `PackageTrustStore`（键＝kind＋id＋hash）；审计动作不变 |
| 启停 | `PresetPackageProvider.setRootEnabled`／`setPackageEnabled`；技能同构（`SkillPackageProvider`） | 收敛为 descriptor 级 `enabled`，热生效 |
| 版本 | frontmatter `version`；哈希一变信任失效（已如此） | 写入 descriptor；同 id 高版本不自动替换，须重新信任 |
| 对账 | `reconcileSkillRoots`、`PresetPackageProvider.reconcileLog()` | 统一 `reconcileAll()`：启动逐包一行「可用／不可用原因」 |
| 热重载／dev profile | 目录包变更侦听（`packages/harness-skill/src/skill-watch.ts`）；`dev-hmr` 只在 `dev` bundle（`reloadPlugin`） | 不变：声明式包重扫＋`dev-hmr` 仅开发档；生产不装 |
| 失败隔离 | 内置失败：`createHarnessKernelHost` 在 failed/pending 时 fail-closed；目录包坏＝`unavailableReason` | 第三档：子进程崩溃⇒其能力标 degraded、依赖者 PENDING，不波及宿主（B4b） |

### 2.3 能力域目标态与 `ctx.*` 接缝

| 能力域 | 现状接缝／符号（现读） | 目标态形态 | 接缝增删建议 | 批 |
| --- | --- | --- | --- | --- |
| 内核／装配 | `createHarnessKernel`、`resolveAssembly` | 保留；新增描述符目录 | **增 `ctx.plugins`** | B1 |
| Agent 预设 | `ctx.agents`（`AgentExecutor`）、`AGENT_PRESET_MANIFEST`、`PresetPackageProvider` | dedicated 7 枚留内置 bundle；目录预设为声明包；资产 8 枚→Skill 包（NX-05） | 预设包并入 `ctx.packages` | B1／B2 |
| Skill | `ctx.skills`（`HarnessSkillCatalog`）、`ctx.skillPackages`（`SkillPackageProvider`） | 目录包统一到 `ctx.packages`；`ctx.skills` 留作目录查询面 | `ctx.skillPackages` 改名 `ctx.packages`；B1 同批迁移消费者/用例/投影（**不建别名**） | B1 |
| 工具 | `ctx.tools`（`ToolRegistry`）、`ToolExecutionPipeline` | 工具注册＝插件副作用；工具 id 词表留在 `packages/harness-tool` | 不增 | — |
| 工作流模板 | `TOOL_WORKFLOW_TEMPLATES`（4 键：3 静态＋`image.custom`→`null`）、`resolveWorkflowTemplate`；`prepareWorkflow` 是唯一编译入口 | 升为 `workflow-template` 类插件（目录包可声明） | **增 `ctx.workflows`**（条件新增） | B4a |
| 模型网关／适配器 | `ctx.llm`、`ctx.models`；`packages/harness-llm/src/openai.ts` | 保留；模型协议升为 `model-adapter` 类插件 | **增 `ctx.modelAdapters`**（条件新增） | B4a |
| ComfyUI／引擎 | `ctx.comfy`（`HarnessComfyGateway`）、`ctx.engine`（`HarnessEngineService`）；5 枚 `comfy.*` 原语 | 保留（重能力只在本机宿主） | 不增 | — |
| 存储 | `ctx.store`（`WorkspaceStoreService`，只读两方法）；宿主 `WorkspaceDb`；`WorkspaceLongTaskPort` | 保留薄端口面 | 不增 | — |
| 传输 | `transport-ipc`、`transport-mcp`（`ctx.mcp`）；4 枚 MCP 工具形状不变（冻结已解除，1093 D-09 第九轮） | 单一协议不变；新形态走宿主适配，不开第二协议 | 不增 | — |
| 策略／审批／配额 | `ctx.confirm`；`policy-approval`／`policy-quota`／`policy-egress` 三枚空槽 | 空槽补齐为真插件，挂管线 policy/approval 段 | **增 `ctx.policy`** | B4a |
| 宿主绑定 | `host/src/main/bindings/ipc/*`（`docs/ARCHITECTURE.md` 现读 93 个 handler 注册点）、`host/src/main/harness-bindings.ts` | 编译期绑定表保留；只做投影瘦身 | 不增 | — |
| 运行／长任务 | `ctx.agents`（`AgentExecutor`，`AGENT_QUEUE_LIMIT`＝3 为每账号等待队列上限；`#hasOccupied` 每账号一活跃槽）＋宿主台账/读端口 | 升格 `ctx.runs`（调度/队列/取消/预算；同时适配 `plan` 的 `runAgentLoop` 与 `free-create` 的 `runFreeCreateChain` 两条链）与 `ctx.checkpoints`（台账/续跑） | **增 `ctx.runs`、`ctx.checkpoints`** | B2 |
| 观测 | `ctx.audit`（`audit-jsonl`，9 枚字段闭集 `HarnessAuditEntry`；其中可选 `presetId` 是 1127 C 档 2026-12-18 点名授权新增的包归因位）、会话事件 | 新增 telemetry（OTel/trace；REQ-O 未实现） | **增 `ctx.telemetry`** | B5 |

**接缝增删汇总（推荐默认 D-07）**：现读 14 条；确定新增 6 条（`ctx.plugins`／`ctx.packages`／`ctx.runs`／`ctx.checkpoints`／`ctx.policy`／`ctx.telemetry`）＋条件新增 2 条（`ctx.workflows`／`ctx.modelAdapters`，B4a 若开）；`ctx.skillPackages` 1 条并名（B1 同批改名并迁移调用面，不建别名，不净增）→ 最终 **19～21 条**。`KernelHostStatus.services` 现读只有 12 个布尔（未投影 `models`、`skillPackages`）；目标态只增 `plugins`／`packages`／`runs` 三枚布尔，其余新缝不强制投影（`models` 是否补布尔随 B1 决定）。除 `skillPackages` 外的 13 条保留不动。

### 2.4 长任务执行脊柱目标态

现状代码面已落在 `packages/harness-agent/src/long-task.ts`、`packages/harness-agent/src/long-task-gates.ts`、`packages/harness-agent/src/tools/long-task-tools.ts`、`packages/harness-agent/src/loop.ts`、`packages/harness-tool/src/workspace/read.ts`、`host/src/main/workspace-long-task.ts`、`host/src/main/workspace-read.ts`、`apps/desktop/src/renderer/src/components/workspace/SessionLongTaskCard.tsx`。下表是「脊柱目标态」与它的去向：

| 环节 | 现状锚点（现读） | 目标态 | 处置：`runAgentLoop` 扩展／升格服务／新插件 | 批 |
| --- | --- | --- | --- | --- |
| 任务／运行模型 | `agent_runs`（`WorkspaceDb`，SCHEMA 7）；会话事件 `plan/set`、`turn/user`、`turn/assistant` | 一次长任务＝一个预设运行（`runId`＋`sessionId`）；状态机＝执行器 run 状态＋`LongTaskLedgerRecord` | 留 `AgentExecutor` 内，不另立模型 | — |
| 计划与交付单元 | `enter_plan`／`exit_plan_mode`（`PLAN_TOOL_IDS`）；`report_unit`；`unit`/`progress` 折叠成 `SessionProjection.longTask` | 计划＝可核验的交付单元表（key／status／title／artifactPath 最小集） | `runAgentLoop` 扩展（`report_unit` 仍走工具管道） | B2 补「逐单元结论」 |
| 预算 | `longTask` 四键（`maxTurns` 24、`unitChars` 1200、`readScope` []、`progressMode` `unit`）；`longTaskBudgetProblem(estimatedTotalChars, policy)` 唯一调用点在 `host/src/main/harness-agent-host.ts` 的 `exit_plan_mode` 分支，入参 `parsedPlan.todos.length * policy.unitChars`；四键无单元数/总字符位 | **启动前估算＋提交前预检**两道：启动前以用户输入体量（输入字符数）作 `estimatedTotalChars` 送同一 `longTaskBudgetProblem` 公式，并展示策略上限（`maxTurns`×`unitChars`）；启动前估算**仅提示、不阻断启动**；可判定退化条件＝预设未声明 `longTask` ∨ 用户输入为空 ∨ 估算不可得 → 只展示策略上限＋保留 `exit_plan_mode` 提交前 fail-closed；**fail-closed 唯一强制点在 `exit_plan_mode` 提交前预检**（超限即拒）；**不加第五键** | 升格 `ctx.runs` 的预算策略读取（B2）；`ctx.policy` 统一查询为 B4a 迁移目标 | B2（`ctx.policy` 迁 B4a） |
| 台账／续跑 | `.soforge/long-task/<hash>/<hash>.json`（版本 1、256 KiB 上限、原子替换）；`reconcileLongTaskLedger`（产物即真值）；`createWorkspaceLongTaskPort` | 收为 `ctx.checkpoints`（`LongTaskCheckpointStore`）接口；「产物即真值」不变；跨进程续跑从台账读回 | 升格 `ctx.checkpoints` 插件；`WorkspaceLongTaskPort` 是它在本机工作区的实现 | B2 |
| 确认门／审批 | `LONG_TASK_GATE_BOUNDARIES`、`longTaskGatePlanProblems`、`classifyLongTaskGate`；`ToolExecutionPipeline`；`ToolApprovalOutcome`（allowed-once/allowed-session/rejected/cancelled/unavailable）；`externalConfirmPolicy`（MCP 逐次） | 确认门只落单元边界；审批闭集不变；补跨进程与逐单元 `before-unit` 计数 | `runAgentLoop` 扩展＋`ctx.confirm` 保留 | B2 |
| 交付清单与逐单元结论 | **未落码**（`docs/VERSION-NEXT-BACKLOG.md` §2、NX-07）：无摘要卡、无 `conclusion` 字段 | 终态交付清单摘要卡：逐单元「结论（done/failed/skipped＋一句理由）＋产物路径」；折叠进 `SessionProjection.longTask` | 新契约字段＝**需用户单独授权**（D-04） | B2 |
| 进度投影与 UI | `foldSessionEvents` → `SessionProjection.longTask`；`SessionLongTaskCard`（`longTaskPercentOf`，compact）；`docs/DESIGN-LONG-TASK-SPEC.md` §16.3 两视口读数 | 「界面单一投影真值」不变；补紧凑条/终态/空态真机臂 | 不增服务 | B2／B5 |
| 队列／并发／取消 | `AgentExecutor`：`AGENT_QUEUE_LIMIT`＝3 为**每账号可排队运行上限（不含正在执行的那个）**；`#queuedCount(userId)` 按账号计等待队列；`#hasOccupied(userId)` 限每账号同一时刻一个 running／awaiting-confirmation 活跃槽；`cancelOwner`；`isActive`/`isLive` | 升格 `ctx.runs`：**队列粒度＝账号**（默认沿用现语义：每账号等待队列上限与活跃槽上限均为闭集可配，默认 1 个活跃槽）；会话内 FIFO；取消与账号切换级联；迁移对照用例逐条对照旧行为（D-03／Q-04） | 升格 `ctx.runs` | B2 |
| free-create 固定链 | `packages/harness-agent/src/executor.ts` 按 `sessionShape === 'free-create'` 分流 `runFreeCreateChain`；`packages/harness-agent/src/free-create-chain.ts` 注释明确不进入 `runAgentLoop` | 作为 `ctx.runs` 可调度的固定链适配体，不改其固定步骤表；不纳入 `runAgentLoop` | 固定链插件／`ctx.runs` 适配体／保留边界 | B1 立边界／B2 接 `ctx.runs` |
| 观测／审计 | `ctx.audit`（`audit-jsonl`）；`SESSION_EVENT_KINDS` 14 枚；`appendToolObservation` 落 `tool/call`/`tool/result`/`skill/load` | 保留审计与事件；trace 导出后补 | 增 `ctx.telemetry` | B5 |
| 真模型 E2E | **未执行**（LT-14；本机无模型端点） | 端到端验收位（`docs/DESIGN-LONG-TASK-SPEC.md` §14 LT-14）必须在 B5 前跑一次并留档 | 测件 | B5 |

口径：目标态是把脊柱上的「服务化」收拢到两条新缝（`ctx.runs`、`ctx.checkpoints`），**不重写** `runAgentLoop` 主干——但 `runAgentLoop` 只是 `plan`／长任务这条链的唯一执行协议；`packages/harness-agent/src/executor.ts` 按 `sessionShape === 'free-create'` 另分流 `runFreeCreateChain`（`packages/harness-agent/src/free-create-chain.ts` 注释：不进入 `runAgentLoop`），两条链在 B2 一并接入 `ctx.runs`。

### 2.5 宿主 ↔ 协议 ↔ 客户端边界与不变量

| 层 | 现状（路径） | 目标态边界 | 不变量判据（可跑） |
| --- | --- | --- | --- |
| 形态层 | `apps/desktop`（Electron；UI 三语 zh-CN/en-US/ko-KR）；`apps/phone` | 形态可换，协议不换 | `node scripts/check-package-boundaries.mjs`（8 条规则） |
| 宿主 | `host/src/main/harness-kernel-host.ts`（启动 fail-closed）、`host/src/main/harness-plugins.ts`、`host/src/main/harness-bindings.ts`、`host/src/main/bindings/ipc/*` | 本机能力（ComfyUI、模型密钥、DB、原生确认）只在宿主 | `npm run check:ai`；`AGENTS.md` 密钥红线 |
| 协议栈 | `packages/harness-protocol`（`AppLocale` 6 值）＋`packages/harness-*`（9 包） | 单一协议：`transport-ipc`→桌面，`transport-mcp`→外部（4 枚工具形状不变；冻结已解除，1093 D-09 第九轮） | `node scripts/contract-snapshot.mjs --check` |
| 内核 | `packages/harness-core` | 只依赖 Cordis 与服务定义，不 import 实现包 | 包边界脚本＋六层依赖矩阵（domain 2／tool 3／skill 4／workflow 5／agent 6／runtime 7） |
| 内核端口 | `core/`（在飞 `core/ports/translator.ts`） | 自洽端口，不引宿主 | 同上 |

不变量：① 一切能力经服务定位（不跨包 import 实现）；② 唯一协议（不开第二套契约）；③ 界面单一投影真值（渲染层只消费投影，不直读 DB）；④ 本机能力只在本机宿主；⑤ 模型可见⟺已记录；⑥ 强制点在调用边界（`ToolExecutionPipeline`）。

---

## §3 现状事实与差距（含在飞归并）

### 3.1 现读计数（2026-12-18 工作树，含未提交在飞改动）

| 项 | 现读值 | 复算（编号见下方命令块） |
| --- | --- | --- |
| 未提交条目 | 198（` M` 142／` D` 6／`D ` 6／`??` 44；新增本蓝图文件后为 199，v2／v3 修订仅改本文件，仍为 199，见 AC-01） | C1 |
| 相对 HEAD 的 diff | 154 files changed, 5015 insertions(+), 8913 deletions(-) | C1 |
| `HARNESS_PLUGIN_IDS` | 37 | C2 |
| 已实现／声明未实现插件 | 32／5（`skill-provider-extension`、`tool-llm-text`、`policy-approval`、`policy-quota`、`policy-egress`） | C2 |
| `HARNESS_BUNDLES` | 8（desktop-core、comfy、llm、agents、transport-desktop、transport-mcp、mcp-core、dev-tools） | C2 |
| `HARNESS_PROFILES`／`PROFILE_BUNDLES` | 3 个 profile；desktop 5／mcp-only 3／dev 6 个 bundle | C2 |
| profile 展开枚数 | desktop 31、dev 32、mcp-only 13 | C2（口径：按 `PROFILE_BUNDLES` 展开各 bundle 成员并集去重——desktop＝desktop-core 9＋comfy 3＋llm 1＋agents 16＋transport-desktop 2＝31；dev＝desktop＋dev-hmr 1＝32；mcp-only＝mcp-core 9＋comfy 3＋transport-mcp 1＝13） |
| `agents` bundle | 16（`agent-runtime`＋15 枚 `agent-*`） | C2 |
| `AGENT_IDENTITY_RECORDS` | 15 ＝ 8 asset＋7 dedicated | C3 |
| 内置技能 `BUILTIN_SKILL_SPECS` | 3（`t2i`/`edit`/`archive`） | C3 |
| 图像工具 id `IMAGE_TOOL_IDS` | 4（`image.t2i`/`image.edit`/`image.archive`/`image.custom`） | C3 |
| 其它工具 id | 6：`skill_load`、`write_article`、`read_workspace`、`report_unit`、`enter_plan`、`exit_plan_mode` | C3 |
| `TOOL_WORKFLOW_TEMPLATES` | 4 键（3 静态＋`image.custom`→`null`） | C3 |
| `comfy.*` 原语 | 5（probe/upload/queue/history/stop） | C3 |
| `SESSION_EVENT_KINDS` | 14 | C4 |
| `SCHEMA_VERSION`／表数 | 7／10 | C4 |
| `AppLocale`／UI locale 目录 | 6 值（zh-CN/zh-TW/en-US/ja-JP/ko-KR/de-DE）／3 目录（zh-CN/en-US/ko-KR）；每语 `apps/desktop/src/renderer/src/locales/<locale>/desktop.json` 972 叶、`apps/desktop/src/renderer/src/locales/<locale>/workspace.json` 393 叶 | C4 |
| `ctx.*` 可选服务 | 14（`ctx.provide` 14 处：`host/src/main/harness-plugins.ts` 9、`host/src/main/harness-bindings.ts` 4、`host/src/main/harness-agent-host.ts` 1） | C4 |
| MCP 工具 | 4（`skills.list`/`skills.invoke`/`runs.get`/`runs.cancel`） | C4 |
| 长任务台账常量 | `LONG_TASK_LEDGER_VERSION` 1；上限 256 KiB；状态 5 枚 | C4 |
| `docs` 下 md 篇数 | 114（写入本蓝图后 115；索引未更新＝有意残留） | C4 |
| 长任务验收矩阵 | 17 行（LT-01…LT-16，含 LT-12b） | C4 |

```bash
# C1 在飞面
git status --porcelain | wc -l                 # 199（实跑，含本蓝图 ??；基线 198，见下一行与 AC-01）
git status --porcelain | grep -v '^?? docs/design-preview/1119-' | wc -l   # 198（基线，不含本蓝图 ??）
git diff HEAD --shortstat                      # 154 files changed, 5015 insertions(+), 8913 deletions(-)

# C2 插件表 / bundle / profile
node -e "const fs=require('fs');const a=fs.readFileSync('packages/harness-core/src/assembly.ts','utf8').match(/HARNESS_PLUGIN_IDS\s*=\s*\[([\s\S]*?)\]/)[1].match(/'[^']+'/g).map(x=>x.slice(1,-1));const h=fs.readFileSync('host/src/main/harness-bundles.ts','utf8');const inn=a.filter(i=>h.includes(String.fromCharCode(39)+i+String.fromCharCode(39)));console.log(a.length,inn.length,a.length-inn.length)"   # 37 32 5
grep -c "plugins: entries(" host/src/main/harness-bundles.ts          # 8

# C3 预设 / 技能 / 工具
grep -c "^    id: 'agent-" packages/harness-agent/src/identity.ts       # 15
grep -c "carrier: 'asset'," packages/harness-agent/src/identity.ts     # 8
grep -c "carrier: 'dedicated'," packages/harness-agent/src/identity.ts # 7
grep -c "^    skillId: '" packages/harness-skill/src/skill-specs.ts    # 3
grep -c "'image\." packages/harness-tool/src/tool-ids.ts               # 4

# C4 事件 / 存储 / 语言 / 服务 / MCP / 文档
node -e "const s=require('fs').readFileSync('packages/harness-domain/src/session-projection.ts','utf8');console.log(s.match(/SESSION_EVENT_KINDS[^=]*=\s*\[([\s\S]*?)\]/)[1].match(/'[^']+'/g).length)"   # 14
grep -n "export const SCHEMA_VERSION" host/src/main/workspace-db.ts    # = 7
grep -c "CREATE TABLE IF NOT EXISTS" host/src/main/workspace-db.ts    # 10
grep -n "export const APP_LOCALES" packages/harness-protocol/src/desktop-ipc.ts   # 6 值
ls apps/desktop/src/renderer/src/locales                              # en-US ko-KR zh-CN
grep -c "ctx.provide(" host/src/main/harness-plugins.ts host/src/main/harness-bindings.ts host/src/main/harness-agent-host.ts   # 9 / 4 / 1
grep -c "^      name: '" packages/harness-runtime/src/mcp.ts          # 4
find docs -name '*.md' | wc -l                                        # 114（本蓝图写入前）
```

### 3.2 差距表（G-xx）

| 编号 | 差距 | 现状（现读） | 影响 | 归口批次 |
| --- | --- | --- | --- | --- |
| G-01 | 无统一插件描述符 | 插件＝「可执行组件」一种；无 `kind`/`version`/`trustTier` 等描述符字段 | 「一切皆插件」停在文档；能力域只能改 core 表 | B1 |
| G-02 | 装配目录在 core 硬编码 | `HARNESS_PLUGIN_IDS` 37 枚裸字面量＋`PROFILE_BUNDLES` 写在 `packages/harness-core/src/assembly.ts` | 新增能力＝改内核发版；不可查询 | B1 |
| G-03 | 目录包两套并行 | `packages/harness-skill/src/skill-fs.ts`（`SKILL_FRONTMATTER_KEYS` 9 键）与 `packages/harness-agent/src/preset-fs.ts`（`PRESET_FRONTMATTER_KEYS` 11 键）各一套扫描/信任/对账；`skills.trust` vs `presets.trust` | 同类能力两份代码；信任面割裂 | B1 |
| G-04 | 4 枚声明空槽未实现（策略／配额／文本工具） | `tool-llm-text`、`policy-approval`、`policy-quota`、`policy-egress` | 策略/配额/文本工具缺位（`skill-provider-extension` 空槽归 B4b，见 G-07） | B4a |
| G-05 | 资产 8 枚仍占插件/座位身份 | `agent-character`…`agent-furniture` 仍在 `HARNESS_PLUGIN_IDS`、`HARNESS_BUNDLES.agents`；1117 D-22 已裁摘除、未落码 | 37→29、`agent-*` 16→8、desktop 31→23、并集 32→24、`agents:list` 15→7 未兑现 | B2 |
| G-06 | 预设目录化残余 | 装载器＋`unavailableReason` IPC 已在飞；管理 UI/信任操作 IPC、打包态 `resources/presets` 未落 | 用户不能在界面信任/启停目录预设 | B2 |
| G-07 | 无第三方可执行插件通路与进程隔离 | 无；`skill-provider-extension` 空槽 | 插件生态上限＝内置＋目录包 | B4b |
| G-08 | 交付清单/逐单元结论未落码 | `SessionLongTaskCard` 终态仅「全部单元已收口」＋标题/状态；无 `conclusion`（NX-07） | 长任务「交付」不可逐单元复核 | B2 |
| G-09 | 预算只有提交前预检 | `longTaskBudgetProblem(estimatedTotalChars, policy)` 唯一调用点在 `host/src/main/harness-agent-host.ts` 的 `exit_plan_mode` 分支（入参 `parsedPlan.todos.length * policy.unitChars`）；四键无单元数/总字符位，启动前无估算/提示位（NX-03 残留） | 用户在开跑前看不到预算越界 | B2 |
| G-10 | 续跑仅工作区台账文件 | `host/src/main/workspace-long-task.ts`；自动产物识别、投影层下调语义、跨进程/逐单元 `before-unit` 计数未落（NX-01／NX-02 残留） | 续跑语义只在台账层闭环 | B2 |
| G-11 | 队列/并发是执行器常量 | `AGENT_QUEUE_LIMIT`＝3 是**每账号可排队运行上限（不含正在执行的那个）**（`packages/harness-agent/src/executor.ts` 注释）；`#queuedCount(userId)` 按账号计等待队列；`#hasOccupied(userId)` 限每账号同一时刻一个 running／awaiting-confirmation 活跃槽；无策略查询面 | 并发不可配、不可观测 | B2 |
| G-12 | `AppLocale` 六值 vs UI 三语 | `APP_LOCALES` 6 值；UI 目录 3；`apps/desktop/tests/domain/locale-surface-retired.test.ts` 锁缺口（NX-08） | 协议面残留旧语种（枚举窄化需授权） | B3 |
| G-13 | `parent_run_id` 列/索引与抬版挂起 | `SCHEMA_VERSION` 7 含 `agent_runs.parent_run_id`＋`idx_agent_runs_parent`；1117 D-23 维持挂起（NX-06） | 存储面留退场残余 | B3 |
| G-14 | 无 telemetry/trace | 只有 `ctx.audit` 与会话事件；REQ-O-01…04 未实现 | 跨运行观测靠日志 | B5 |
| G-15 | 真模型 E2E 与真机臂未执行 | LT-14、LT-12b、1115/1118 真机臂均未执行 | 「可落地」只剩代码面，无实测读数 | B5 |
| G-16 | 工作流/模型适配器静态 | `TOOL_WORKFLOW_TEMPLATES` 是闭表；模型协议只有 `packages/harness-llm/src/openai.ts`（NX-10） | 换后端要改预设/代码 | B4a |

### 3.3 在飞改动归并表（198 条，全部并入重塑批次）

| 在飞批（入口文档） | 保留基线项（代表路径／符号） | 按新范式改写项（冲突接口／目录格式／事件投影 → 改写落点） | 重签项（计数／判据） | 退出项 | 并入批次 |
| --- | --- | --- | --- | --- | --- |
| **1117 子智能体维度退场与预设目录化**（5 件 ` M` 回填） | `AGENT_PRESET_MANIFEST`、`PresetPackageProvider`、`carrier`、`packages/harness-agent/agents`、`scripts/check-agent-keywords.mjs`；预设目录包 `AGENT.md` 三根格式（1117 既定） | ① 目录格式：`AGENT.md`（`PRESET_FRONTMATTER_KEYS` 11 键）→ B1 `PackageDescriptor` 脊柱与 `ctx.packages`（kind=agent-preset）；`presets.trust` → B1 `PackageTrustStore`；② 接口：8 枚资产插件身份从 `HARNESS_PLUGIN_IDS`／`HARNESS_BUNDLES.agents` 摘除 → B2；`listAgentRunsByParent`／`parent_run_id`／`parentRunId`（快照、`host/src/main/bindings/ipc/agent-ipc.ts`、`packages/harness-protocol/src/desktop-ipc.ts` 载荷键、`packages/harness-protocol/src/index.ts` 的 `AgentRunSnapshot.parentRunId`；生产点 `packages/harness-agent/src/executor.ts`、`packages/harness-agent/src/preset.ts`、`packages/harness-agent/src/loop.ts`、`packages/harness-agent/src/free-create-chain.ts`、`host/src/main/harness-agent-host.ts`）／`dispatchedByRunId` 读写腿退场 → B2（Q-08a 授权后）；`SCHEMA_VERSION` 7→8＋去 `agent_runs.parent_run_id` 列与 `idx_agent_runs_parent` → B3（Q-08b）；③ 事件投影：`agent/step` 快照去 `parentRunId` 透传 → B2；④ `AGENTS.md` 引言五枚计数句（D-21 已授权）→ **B2 同批**；§2 句在飞已改（B0 入库后仅复核） | 37→29、`agent-*` 16→8、`agents` 16→8、并集 32→24、desktop 31→23、`agents:list` 15→7、一级槽 186→42（下限 168 重定）、签字候选 60→0、夹具 18→4、冒烟 active 32→24（源自 1117 需求清单 §3.6 的推导，落码批须重跑）；`AGENTS.md` 五枚计数：实现 32→24／编译期 id 37→29／声明未实现 5→5／desktop 31→23／dev 32→24；I-26 镜像物理面（`packages/harness-agent/agents` 8 枚目录、`packages/harness-agent/src/presets` 8 个薄转发、`packages/harness-agent/src/presets/data` 3 枚资产子目、`packages/harness-agent/src/identity.ts` 8 条资产记录）与 I-28 逐件用例等式同批重签 | 8 枚资产插件身份（`agent-character`…`agent-furniture`）与 `carrier: 'asset'` 身份记录（转 Skill 包后退出预设/插件维度）；`listAgentRunsByParent` 与 `parent_run_id` 读写腿（Q-08a 后） | B1（目录包）＋B2（摘除与落码）＋B3（SCHEMA） |
| **1118 三语适配收敛**（整目录 `??`；六语 JSON 删除） | `apps/desktop/src/renderer/src/locales/{zh-CN,en-US,ko-KR}`、`apps/desktop/tests/domain/locale-surface-retired.test.ts` | 协议 `AppLocale`／`APP_LOCALES` 6→3 → B3（Q-07 授权后）；`apps/desktop/tests/domain/locale-surface-retired.test.ts` 退场锁翻正 → B3 同批；无目录格式/事件投影冲突 | UI locale 3；每语 `apps/desktop/src/renderer/src/locales/<locale>/desktop.json` 972 叶＋`apps/desktop/src/renderer/src/locales/<locale>/workspace.json` 393 叶；`APP_LOCALES` 6→3（B3） | zh-TW／ja-JP／de-DE 三个协议语种值（B3） | B3 |
| **长任务细化批**（`docs/DESIGN-LONG-TASK-SPEC.md`、`docs/VERSION-NEXT-BACKLOG.md` 两件 `??`） | `packages/harness-agent/src/long-task.ts`、`packages/harness-agent/src/long-task-gates.ts`、`packages/harness-agent/src/tools/long-task-tools.ts`、`host/src/main/workspace-long-task.ts`、`host/src/main/workspace-read.ts`、`packages/harness-tool/src/workspace/read.ts`、`apps/desktop/src/renderer/src/components/workspace/SessionLongTaskCard.tsx` | ① 目录格式：台账 `.soforge/long-task/<hash>/<hash>.json`（版本 1）→ B2 收 `ctx.checkpoints`（格式不变，`createWorkspaceLongTaskPort` 为其工作区实现）；② 事件投影：`report_unit`／`unit`／`progress` 载荷 → 只增可选 `conclusion`（D-04，B2，Q-05 授权后），`SessionProjection.longTask` 折叠不变；③ 预算入口：`longTaskBudgetProblem` → B2 启动前估算走 `ctx.runs`（B4a 迁 `ctx.policy`）；④ 执行协议：`runAgentLoop` 只覆盖 `plan`／长任务；⑤ `docs/DESIGN-LONG-TASK-SPEC.md` §15 的 B0–B4 路线 → 本文 §6 批次取代（本蓝图不覆盖现行规范，冲突以现行代码/契约为准） | LT-01…LT-16（LT-12b／LT-14 未执行）；矩阵 17 行不动；`report_unit` 扩字段需授权（NX-07） | 无（台账版本 1 保留） | B2（基线）＋B5（真机臂） |
| **1115 桌面骨架存续与崩溃兜底**（4 件 ` M`） | `host/src/main/renderer-recovery.ts`（`decideRecoveryAction`、`UNRESPONSIVE_GRACE_MS`＝12_000 待签）、`SkeletonBoundary`、`apps/desktop/src/renderer/crash.html` | 无目录格式/事件投影冲突（恢复动作留宿主绑定，不新增 `ctx.*` 缝）；`UNRESPONSIVE_GRACE_MS` 取值 → B0 子步骤（Q-13）；真机臂 → B5 | `UNRESPONSIVE_GRACE_MS` 取值（Q-13） | 无 | B0 收口＋B5 |
| **1114 预设 Agent 对话链与章节落盘** | `WORKSPACE_WRITE_TOOL_ID`（`write_article`，policy `ask`）、`turn/user`/`turn/assistant`、`packages/harness-agent/src/free-create-chain.ts`、`write_article` 卡片 Markdown | ① 执行协议：`packages/harness-agent/src/free-create-chain.ts` 固定链 → B2 作为 `ctx.runs` 可调度固定链适配体（不改其固定步骤表，不进入 `runAgentLoop`）；② 事件投影：`turn/user`／`turn/assistant` 保留（`SessionProjection` 单一真值）；未落的「卡片回显路径／取消态列已写路径」→ B2 投影只增（如需协议字段变更另走授权）；③ 审批：`write_article` 的 policy `ask` → B4a 迁 `ctx.policy` 审批点（B2 保持现管道） | 真机模型臂未执行；`SESSION_EVENT_KINDS` 14 不变 | 无 | B2＋B5 |
| **1116 结算步截断标记**（`docs/CONTRACTS.md`「结算步 `output` 的截断标记（1116）」段） | 结算步 `output` 截断标记（`broken`／`incomplete`）；`packages/harness-agent/src/loop.ts` 的 `BROKEN_BLOCK_RECOVERIES`；`packages/harness-llm/src/openai.ts` 的 `truncatedByLength` | 无目录格式/事件投影冲突（`agent/step` 快照走桌面 IPC，MCP 零改动）；改写落点＝B2 把 `BROKEN_BLOCK_RECOVERIES` 纳入 `ctx.runs` 的可查常量表（只增，不改值） | 复算 `node --test packages/harness-agent/test/loop.test.ts` 与 `node --test packages/harness-llm/test/llm.test.ts`；无新增计数 | 无 | B2 |
| **1107 会话模式角色扩展** | 3 枚新增角色预设（`agent-video-blogger`／`agent-ad-creative`／`agent-novelist`，`AGENT_PRESET_MANIFEST` 尾序同集） | ① 预设 id 保留（不改 37 枚现 id 形制）；② 描述符 → B1 `ctx.packages`（kind=agent-preset）；③ `sessionShape: 'free-create'` 分流 → B2 `ctx.runs` 固定链适配；④ 非目标边界（不做运行期自定义模式）与新范式一致，保留 | `agents` bundle 16→8、`agents:list` 15→7 在 B2 重签 | 无 | B1＋B2 |
| **1108 生图高级面板** | 生图高级面板（抽屉 8 段、`apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx` 高级按钮与请求组装、三语词条） | 抽屉「工作流参数（仅自定义技能）」→ B4a `ctx.workflows` 的 `workflow-template` 声明面（若开）；工具调用走 `ToolExecutionPipeline` 不变；无目录格式/事件投影冲突 | 每语词条叶随 1118 复算；在线 ComfyUI 出图像素比对未执行（B5） | 无 | B4a＋B5 |
| **1109 设置面子智能体归位** | 设置页「子智能体」归位 UI 件 | 与 1117 同轴：子智能体维度退场后入口改指 Skill 包管理（B1 `ctx.packages`）；文案「子智能体」随 1117 词表闸重签（B2）；无目录格式/事件投影冲突 | 词表闸门重签（B2）；六语词条退场（B2） | 设置面「子智能体」入口称谓（随 1117 退场） | B1＋B2 |
| **1111 模型连接面板收敛与远端型号选取** | 设置页模型连接面板；`userData/models.bin` 存储、`maxConnections`＝20（协议无 `models[]` 位） | 模型协议 → B4a `ctx.modelAdapters`（`model-adapter` 类插件）；若「远端型号选取」需协议 `models[]` 位 → 契约只增、另走五件套与授权；密钥面守「凭据不进执行面」（`AGENTS.md` 红线）不变 | 无；真机走查未执行（B5） | 无 | B4a＋B5 |
| **1112 智能体管理页默认值面收敛** | 智能体管理页默认值面收敛（默认授权档位归位「通用」等） | 管理页数据源 → B1 `ctx.packages` descriptor 列表（预设/技能合一面）；默认值面读写 → B4a 迁 `ctx.policy`（B1 不动）；无目录格式/事件投影冲突 | 无 | 无 | B1＋B4a |
| **1113 档位芯片常驻与草稿档转交** | 档位芯片常驻与草稿档转交（三档语义、芯片只选三档） | 授权档位与审批 → B4a 迁 `ctx.policy` 审批段；`externalConfirmPolicy` 进程级单值语义保留；无目录格式/事件投影冲突 | 无；真机视觉走查未执行（B5） | 无 | B4a＋B5 |
| **文档面与其它**（`AGENTS.md`、`docs/README.md`、`docs/REQUIREMENTS.md`、`docs/CONTRACTS.md`、`docs/DESIGN-PRESET-SPEC.md`、`design/mobile/README.md` 等；另有工具本地目录 `.qoder/`） | 现行文档文本与索引；`.qoder/` 不属任何批 | 本蓝图不回写现行文档；`docs/README.md` 索引与计数（114→115）、`docs/REQUIREMENTS.md` §10 追加、`docs/CONTRACTS.md` 现态句 → B0 收口批；`AGENTS.md` 引言五枚计数句 → B2（1117 D-21 已授权；§2 句在飞已改，B0 入库后仅复核）；红线句 → B3（Q-10：必改存储行 v7→v8／表数／去 `parent_run_id`／`idx_agent_runs_parent` 抬版史） | `npm run check:docs`；`node scripts/check-doc-refs.mjs` | 无 | B0＋B2＋B3 |

**需用户确认的保留项**：本节不设「各自原批收口」例外——上表在飞项全部并入新批次（B0 收口提交、B1／B2／B4a 改写、B3 红线、B5 真机）；确需按旧形制保留的项须由用户点名确认后在此单列，未获确认即按新范式改写。`.qoder/` 是工具本地目录，不属于任何批；B0 提交时须排除或按 `.gitignore` 约定处置，**不擅自改** `.gitignore`。

---

## §4 关键设计决策（D-xx）

### D-01 插件装载与信任模型

| 选项 | 内容 | 取舍 |
| --- | --- | --- |
| A | 维持现状：编译期插件表＋两类目录包例外 | 最安全、零新面；但「一切皆插件」停在文档，新增能力域只能改内核表并重发版 |
| **B（推荐）** | 统一 `PluginDescriptor` 目录：内置 bundle 为信任根；声明式目录包统一到 `ctx.packages`；可执行第三方插件单列第三档（子进程隔离、签名＋显式启用、默认关闭，**需用户单独授权**，B4b 才开；安全契约见 §2.2） | 把「一切皆插件」落成可查询描述符；风险可控；代价＝新契约（走五件套取号）与目录扫描面扩大 |
| C | 进程内加载任意第三方插件（本地插件目录） | 最快；与「隔离即权限」「本机能力只在本机宿主」红线冲突，不推荐 |

- **推荐默认**：B（第三档后置 B4b，且需用户单独授权，默认保持不加载）。
- **影响面**：`packages/harness-core/src/assembly.ts`（`resolveAssembly`、`AssemblyIssueCode`）、`host/src/main/harness-bundles.ts`、`host/src/main/harness-plugins.ts`、`host/src/main/harness-kernel-host.ts`（`KernelHostStatus`、`pluginStates`）、新 `PluginDescriptor` 契约。
- **授权**：否（只增不改；**不改 37 枚现 id 形制**）。若改 id 形制＝枚举改义 → **需用户单独授权**；**第三档（可执行插件包）需用户单独授权，默认保持不加载**（Q-03）。

### D-02 预设包 / 技能包格式统一

| 选项 | 内容 | 取舍 |
| --- | --- | --- |
| A | 两套并存（`packages/harness-skill/src/skill-fs.ts` 与 `packages/harness-agent/src/preset-fs.ts` 各一套） | 零迁移；两套扫描/信任/对账长期分叉（G-03） |
| **B（推荐）** | 共用一条 `PackageDescriptor` 脊柱（`kind`/`id`/`name`/`description`/`version`/哈希/`enabled`）＋各自 frontmatter 扩展键；盘上目录结构与三根不变；信任状态合一份 `PackageTrustStore`；`ctx.packages` 统一对账 | 盘格式零破坏，迁移最小；代价＝抽象一层 |
| C | 统一单一 manifest 文件（`soforge.package.json`）重写两套 loader 与盘格式 | 最干净；破坏 1117／1093 已立格式与文档，成本最高 |

- **推荐默认**：B。
- **影响面**：`packages/harness-skill/src/skill-fs.ts`、`packages/harness-skill/src/skill-provider.ts`、`packages/harness-agent/src/preset-fs.ts`、新 `ctx.packages`。
- **授权**：否（只增；若删改 `SKILL_FRONTMATTER_KEYS`／`PRESET_FRONTMATTER_KEYS` 现有键 → **需用户单独授权**）。

### D-03 长任务调度模型

| 选项 | 内容 | 取舍 |
| --- | --- | --- |
| A | 维持 `AgentExecutor` 内建（`AGENT_QUEUE_LIMIT`＝3＝每账号等待队列上限、每账号 1 个活跃槽） | 零改动；并发不可配、无策略查询面（G-11） |
| **B（推荐）** | 升格 `ctx.runs`（RunScheduler）：**队列粒度＝账号**（默认沿用现语义：每账号等待队列上限与活跃槽上限均为闭集可配）；会话内 FIFO；取消与账号切换级联（`cancelOwner` 语义保留）；`AgentExecutor` 退为「执行单 run」的执行体 | 策略可查、可观测、可测；代价＝多一条服务缝 |
| C | 独立持久化任务队列/作业系统 | 单机桌面过重，超出垂类需求 |

- **推荐默认**：B（B2 落地）。
- **队列定义（B2 需求清单必写）**：队列粒度（**账号**，非会话——会话内 FIFO）；活跃槽闭集＝{running, awaiting-confirmation}（每账号默认 1，闭集可配）；等待队列上限（默认 3，闭集可配）；取消与账号切换级联；迁移对照用例（旧 `AGENT_QUEUE_LIMIT`／`#queuedCount`／`#hasOccupied` 行为逐条对照）；并发闭集可配接口＝`ctx.runs` 的 limits 查询，默认值沿用现常量。
- **影响面**：`packages/harness-agent/src/executor.ts`（`AGENT_QUEUE_LIMIT`、`#queuedCount`、`#hasOccupied`、`cancelOwner`）、`host/src/main/harness-agent-host.ts`（`createAgentHostPlugins` 的 `ctx.provide('agents')`）、`declare module 'cordis'`、`KernelHostStatus.services`。
- **授权**：否（新增只增；`KernelHostStatus.services` 加布尔允许只增）。

### D-04 交付清单 / 逐单元结论契约

| 选项 | 内容 | 取舍 |
| --- | --- | --- |
| A | 不加字段：交付清单只从现有 `unit`/`progress` 折叠 | 零契约变更；无逐单元结论（NX-07 悬空） |
| **B（推荐）** | `report_unit` payload 只增可选 `conclusion`（一句话结论）；`SessionProjection.longTask` 只增可选字段（结论/摘要）；UI 出独立摘要卡 | 贴合现有事件脊柱；代价＝触协议/投影契约面，须授权并同步三语 |
| C | 新增单独「交付清单」工具与事件（如 `report_delivery`） | 工具面与状态双份，重复 |

- **推荐默认**：B（**留 B2**，为 B2 前置放行项）。
- **影响面**：`packages/harness-agent/src/tools/long-task-tools.ts`、`packages/harness-domain/src/session-projection.ts`（`SessionLongTaskProjection`）、`packages/harness-protocol` 的投影类型、`apps/desktop/src/renderer/src/components/workspace/SessionLongTaskCard.tsx`。
- **授权**：**需用户单独授权**（`report_unit` 载荷与会话事件/投影字段属协议契约面；MCP 四工具形状不变、冻结已解除，1093 D-09 第九轮，不涉 MCP；`contract-snapshot --write` 仅当改 MCP 工具面或 `HARNESS_SKILL_DESCRIPTOR_FIELDS` 时才需）。

### D-05 预算与审批门

| 选项 | 内容 | 取舍 |
| --- | --- | --- |
| A | 维持现状：`longTask` 四键＋`exit_plan_mode` 预检＋确认门边界判据 | 零新面；NX-03 残留仍在（G-09） |
| **B（推荐）** | 补「启动前估算＋提交前预检」两道，**不加第五键**：提交前沿用 `longTaskBudgetProblem(estimatedTotalChars, policy)`（`host/src/main/harness-agent-host.ts` 的 `exit_plan_mode` 分支，入参 `parsedPlan.todos.length * policy.unitChars`，非空即拒＝**唯一 fail-closed 强制点**）；启动前输入来源＝**用户输入体量**（输入字符数作 `estimatedTotalChars` 送同一公式）并展示策略上限（`maxTurns`×`unitChars`），**启动前估算仅提示、不阻断启动**；退化条件（可判定）＝预设未声明 `longTask` ∨ 用户输入为空 ∨ 估算不可得 → 只展示策略上限＋保留 `exit_plan_mode` 提交前 fail-closed；确认门保持单元边界，补跨进程与逐单元 `before-unit` 计数；预算策略读取在 `ctx.runs` 上落（B2），统一查询 B4a 迁 `ctx.policy` | 不扩声明面；把可调值从硬编码收进策略服务 |
| C | 预算做成用户可编辑的运行时设置（不经预设声明） | 破坏「预设声明契约」单一事实源 |

- **推荐默认**：B。
- **启动前输入与公式**：`estimatedTotalChars := 用户输入字符数`（本轮为设计，未落码；四键无单元数/总字符位，**不为此加键**）→ `longTaskBudgetProblem(estimatedTotalChars, policy)` 返回非空即**提示越界（仅提示，不阻断启动）**；展示的策略上限＝`policy.maxTurns × policy.unitChars`；**退化臂触发条件（可判定）**＝预设未声明 `longTask` ∨ 用户输入为空（trim 后长度 0）∨ 估算不可得（`policy` 读取失败）→ 只展示策略上限＋保留 `exit_plan_mode` 提交前 fail-closed；**唯一 fail-closed 强制点在 `exit_plan_mode` 提交前预检**。
- **单测判据**：`longTaskBudgetProblem` 等值通过／超出拒绝；启动前估算臂（输入体量→估算→越界提示）与退化臂（未声明 `longTask`／空输入／估算不可得 → 仅展示上限）各一条；`exit_plan_mode` 预检不回归。
- **影响面**：`packages/harness-agent/src/long-task.ts`（`longTaskBudgetProblem`／`resolveLongTaskPolicy`）、`packages/harness-agent/src/long-task-gates.ts`、`packages/harness-agent/src/loop.ts`、`host/src/main/workspace-long-task.ts`、`host/src/main/harness-agent-host.ts`。
- **授权**：否（不加 `longTask` 新键；若加新键 → **需用户单独授权**）。

### D-06 契约红线变更与授权点

| 选项 | 内容 | 取舍 |
| --- | --- | --- |
| **A（推荐）** | B0 只增不改；B1 新增服务面并对内部服务做一次改名迁移（不改协议契约与红线，无需单独授权）；**1117 D-21 已授权的 `AGENTS.md` 引言五枚计数句随 B2 同批改（§2 句在飞已改，B0 入库后仅复核）**；其余新增红线／契约删减项分两处单独授权——B2 前置（D-04 投影字段增量、`parentRunId` 读写腿退场）与 B3 授权批（`AppLocale` 窄化、`SCHEMA_VERSION` 7→8 去列）；第三方可执行插件单列 B4b 授权 | 风险集中、可审计；已获授权的 1117 项不重复等授权；红线项各就各位 |
| B | 所有红线项一律随用随批 | 每次都要单独授权，边界散 |
| C | 全部挂起不碰 | 安全但 `AppLocale`/`SCHEMA`/`parent_run_id` 残余长期挂 |

**授权点清单（逐项标明「需用户单独授权」）**：

- **B2 前置（开工前单独授权）**：① `report_unit` 载荷与 `SessionProjection.longTask` 投影字段增量（D-04／Q-05，取 D-04 B 时）；② 协议/IPC 的 `parentRunId` 载荷键与生产点（`host/src/main/bindings/ipc/agent-ipc.ts`、`packages/harness-protocol/src/desktop-ipc.ts`、`packages/harness-protocol/src/index.ts` 的 `AgentRunSnapshot.parentRunId`；生产点 `packages/harness-agent/src/executor.ts`、`packages/harness-agent/src/preset.ts` 的 `AgentRunRecord.snapshot.parentRunId`／`dispatchedByRunId`、`packages/harness-agent/src/loop.ts`、`packages/harness-agent/src/free-create-chain.ts`、`host/src/main/harness-agent-host.ts` 的 `snapshot.parentRunId` 透传）、`dispatchedByRunId`、`listAgentRunsByParent`／`parent_run_id` 读写腿退场（NX-06 前半，Q-08a，**不改 `SCHEMA_VERSION`**）。
- **B3 授权批（一次授权）**：③ `AppLocale`／`APP_LOCALES` 6→3（枚举窄化，NX-08，Q-07）；④ `SCHEMA_VERSION` 7→8＋去 `agent_runs.parent_run_id` 列与 `idx_agent_runs_parent`（存储抬版/删列，NX-06 后半，Q-08b，1117 D-23）；⑤ 超出 1117 D-21 射程的 `AGENTS.md` 新红线句（Q-10）：**B3 必改句**＝存储行（`SCHEMA_VERSION` v7→v8、表数、去 `parent_run_id`／`idx_agent_runs_parent` 抬版史）；候选句＝§2／§3 插件与目录包红线句（视 B1／B4a 是否改动再定）；⑥ `node scripts/contract-snapshot.mjs --write`——**仅当**改 MCP 工具面或 `packages/harness-protocol/src/index.ts` 的 `HARNESS_SKILL_DESCRIPTOR_FIELDS` 时才需要，否则只跑 `--check`（Q-10）。
- **B4b**：⑦ 第三方可执行插件包与 `skill-provider-extension` 空槽落地（D-01 第三档／Q-03，默认保持不加载）。
- **随批／其它**：1117 D-21 已授权的 `AGENTS.md` 引言五枚计数句随 B2 同批改（无需再次授权；§2 句在飞已改，B0 入库后仅复核）；任何新增 npm 依赖（如 OTel）单独授权。未授权即挂起。

- **推荐默认**：A。
- **影响面**：`AGENTS.md`、`docs/CONTRACTS.md`、`docs/REQUIREMENTS.md`、`host/src/main/workspace-db.ts`、`host/src/main/harness-agent-host.ts`、`host/src/main/bindings/ipc/agent-ipc.ts`、`packages/harness-protocol/src/desktop-ipc.ts`、`packages/harness-protocol/src/index.ts`、`packages/harness-agent/src/executor.ts`、`packages/harness-agent/src/preset.ts`、`packages/harness-agent/src/loop.ts`、`packages/harness-agent/src/free-create-chain.ts`、`scripts/contract-snapshot.mjs`、`scripts/check-agent-keywords.mjs`。
- **授权**：**本决策整体需用户单独授权**（它管的就是红线）。

### D-07 `ctx.*` 服务接缝增删

| 选项 | 内容 | 取舍 |
| --- | --- | --- |
| A | 维持 14 条不变，新能力挂 `ctx.agents`／`ctx.harness` | 零新缝；`AgentExecutor` 继续膨胀 |
| **B（推荐）** | 按批增量：B1 加 `ctx.plugins`＋`ctx.packages`（同批 `ctx.skillPackages` 改名 `ctx.packages` 并迁移全部消费者/用例/投影，**不建别名**）；B2 加 `ctx.runs`＋`ctx.checkpoints`；B4a 加 `ctx.policy`（＋可选 `ctx.workflows`／`ctx.modelAdapters`）；B5 加 `ctx.telemetry` | 每批可独立验收；改名一次完成，无兼容别名 |
| C | 现在一次加齐 6 条 | 一步到位但一次改面过大 |

- **推荐默认**：B。
- **接缝总数口径**：现读 14 条（`ctx.skillPackages` 1 条改名并名、不净增）；确定新增 6 条＋条件新增 2 条（`ctx.workflows`／`ctx.modelAdapters`）→ 最终 **19～21 条**。`KernelHostStatus.services` 现读 12 个布尔（未投影 `models`、`skillPackages`）；目标态只增 `plugins`／`packages`／`runs` 三枚布尔，其余新缝不强制投影（`models` 补否随 B1）。
- **影响面**：四处 `declare module 'cordis'`（`packages/harness-core/src/services.ts`／`packages/harness-core/src/tools.ts`／`host/src/main/harness-bindings.ts`／`host/src/main/harness-plugins.ts`）、`host/src/main/harness-kernel-host.ts :: KernelHostStatus.services`（12 布尔只增）。
- **授权**：否。

### D-08 多形态边界（desktop → CLI／Web／mobile）

| 选项 | 内容 | 取舍 |
| --- | --- | --- |
| A | 只看 desktop（现状） | 聚焦；GAP-08（Web/CLI/mobile 未落地）保持 |
| **B（推荐）** | 协议不动、宿主先通用化：`transport-ipc` 的 Electron 依赖剥成可替换宿主适配；Web／CLI 作为第二形态 B5 之后评估；`apps/phone` 维持同协议客户端 | 只立边界与不变量，不排形态批次；未来可复用 |
| C | 现在开 Web／CLI 形态批 | 分散本轮主轴 |

- **推荐默认**：B（**纯边界声明**，不排首版批次；唯一潜在施工项＝`transport-ipc` 的 Electron 依赖剥离为可替换宿主适配，不排首版，最早 B5 后独立评估，若做另走五件套）。
- **影响面**：`host/src/main/bindings/ipc/*`、`apps/desktop`（`transport-ipc` 宿主适配）、`apps/phone`；`packages/harness-protocol` 不改。
- **授权**：否。

---

## §5 待拍板 Q-xx

| 编号 | 问题 | 选项 | 推荐默认 | 阻塞批次 | 影响面 |
| --- | --- | --- | --- | --- | --- |
| Q-01 | 插件装载与信任模型选哪档（D-01）？ | A 现状／B 统一描述符＋三档（第三档 B4b 且需单独授权、默认不加载）／C 进程内开放 | B | B1 | `packages/harness-core/src/assembly.ts`、`host/src/main/harness-bundles.ts`、`host/src/main/harness-kernel-host.ts`、新描述符契约 |
| Q-02 | 目录包（技能＋预设）是否统一到 `ctx.packages` 与一份信任库（D-02）？ | A 两套并存／B 共用脊柱＋各自扩展键（盘格式不变）／C 单一 manifest 重写 | B | B1 | `packages/harness-skill/src/skill-fs.ts`、`packages/harness-agent/src/preset-fs.ts`、`packages/harness-skill/src/skill-provider.ts` |
| Q-03 | 是否允许第三方可执行插件包、何时（D-01 第三档）？ | A 永不允许／B 允许：子进程隔离＋签名＋显式启用，B4b 才开／C 进程内加载 | B（默认保持不加载，直到用户单独授权） | B4b | `skill-provider-extension` 空槽、新隔离宿主、§2.2 安全契约（**需单独授权**） |
| Q-04 | 长任务调度是否升格 `ctx.runs`（D-03）？ | A 留 `AgentExecutor`（每账号队列上限 3、每账号 1 活跃槽）／B 升格（队列粒度＝账号、活跃槽闭集、队列上限闭集可配、会话内 FIFO、取消与账号切换级联、迁移对照用例）／C 独立持久队列 | B | B2 | `packages/harness-agent/src/executor.ts`、`host/src/main/harness-agent-host.ts`、`KernelHostStatus` |
| Q-05 | 逐单元结论与交付清单摘要怎么落（D-04）？ | A 不加字段／B `report_unit` 只增可选 `conclusion`＋投影只增字段＋摘要卡／C 新工具 | B | B2 | `packages/harness-agent/src/tools/long-task-tools.ts`、`packages/harness-domain/src/session-projection.ts`、`apps/desktop/src/renderer/src/components/workspace/SessionLongTaskCard.tsx`（**需单独授权**，B2 前置放行） |
| Q-06 | 预算面是否补启动前估算与界面提示（D-05）？ | A 不加／B 输入体量估算（输入字符数→`longTaskBudgetProblem` 同一公式，仅提示不阻断启动；退化条件＝未声明 `longTask`／空输入／估算不可得）＋展示策略上限（`maxTurns`×`unitChars`）＋提示／C 仅展示策略上限＋只保留提交前 fail-closed | B | B2 | `packages/harness-agent/src/long-task.ts`、`host/src/main/harness-agent-host.ts`（`exit_plan_mode` 预检）、UI |
| Q-07 | `AppLocale` 是否收窄为三值（NX-08）？ | A 收窄／B 保持六值不改 | A（放 B3 授权批） | B3 | `packages/harness-protocol/src/desktop-ipc.ts`、`apps/desktop/tests/domain/locale-surface-retired.test.ts`（**需单独授权**） |
| Q-08a | 协议/IPC 的 `parentRunId` 载荷键与 `dispatchedByRunId`、`listAgentRunsByParent`／`parent_run_id` 读写腿是否退场（NX-06 前半，不改 `SCHEMA_VERSION`）？ | A 退场／B 保留 | A | B2 | `host/src/main/workspace-db.ts`、`host/src/main/harness-agent-host.ts`、`host/src/main/bindings/ipc/agent-ipc.ts`、`packages/harness-protocol/src/desktop-ipc.ts`、`packages/harness-protocol/src/index.ts`（`AgentRunSnapshot.parentRunId`）、`packages/harness-agent/src/executor.ts`、`packages/harness-agent/src/preset.ts`、`packages/harness-agent/src/loop.ts`、`packages/harness-agent/src/free-create-chain.ts`（**需单独授权**：已入库契约字段删减） |
| Q-08b | `SCHEMA_VERSION` 7→8 与去 `agent_runs.parent_run_id` 列/`idx_agent_runs_parent` 何时放行（NX-06 后半，1117 D-23）？ | A 1117 验收后单独批（B3）／B 随 1117 落码批（B2）一并抬版去列（覆盖 1117 D-23 挂起） | A | B3 | `host/src/main/workspace-db.ts`、`agent_runs`、`idx_agent_runs_parent`（**需单独授权**） |
| Q-09 | 资产→Skill 是否确认按 1117 既定形制执行（1117 D-22／NX-05）？ | A 按 1117 既定形制执行（`packages/harness-skill/skills/<角色>/SKILL.md` 建 `kind: skill` 包、无 `tool` 键、字段常量留 `packages/harness-agent/src/identity.ts`）／B 另定形制（选 B 即覆盖 1117 D-22 既定裁定，须用户重新裁定并改 1117 文档） | A | B2 | `packages/harness-agent/agents`、`packages/harness-skill/skills`、`scripts/check-agent-keywords.mjs` |
| Q-10 | `contract-snapshot --write`（仅当改 MCP 工具面或 `HARNESS_SKILL_DESCRIPTOR_FIELDS`）与超出 1117 D-21 射程的 `AGENTS.md` 新红线句（B3 必改＝存储行 v7→v8／表数／去 `parent_run_id`／`idx_agent_runs_parent` 抬版史；候选＝§2／§3 插件与目录包红线句，视 B1／B4a 是否改动再定）是否随 B3 授权批放行？ | A 是（同批授权）／B 逐项单独批 | A | B3 | `AGENTS.md`、`packages/harness-protocol/src/index.ts`、`scripts/contract-snapshot.mjs`（**需单独授权**） |
| Q-11 | 真模型 E2E（LT-14）的端点与密钥谁提供（NX-09）？ | A 用户提供桌面模型连接后跑／B 先用本地 mock 端点替代并记「非真机」 | A | B5 | `docs/DESIGN-LONG-TASK-SPEC.md` §14、B5 门禁 |
| Q-12 | Web／CLI／移动多形态是否进本轮路线（D-08）？ | A 不进，只立边界／B 进 B5 | A | B5 | `apps/desktop`、`apps/phone`、`host/src/main/bindings/ipc/*`、`transport-ipc` |
| Q-13 | 1115 在飞 `UNRESPONSIVE_GRACE_MS`（12_000，即 12 秒）取值是否签？ | A 签 12 秒／B 改值（作为 B0 子步骤先改 `host/src/main/renderer-recovery.ts` 再收口） | A | B0 | `host/src/main/renderer-recovery.ts` |

**用户未答之前不落码**：上表任何 Q 关联的批次不得开工；已答项以用户答复为准回填本表，并在对应五件套取号后才开工。Q-03／Q-05／Q-07／Q-08a／Q-08b／Q-10 触及红线或需单独授权，即使答复「是」也须按 `AGENTS.md` §6 的单独授权口径逐项放行。

---

## §6 分批落地路线

批次是「重塑」的落地序，不等于五件套需求号；每批开工前按五件套取号（1119 之后的空闲号），且须等 B0 在飞收口完成。**最小可用首发＝B0＋B1＋B2**；B3 是红线授权批；B4a／B4b／B5 为后续可选（B4b 仅 Q-03 选 B 且单独授权才开）。在飞项并入哪批以 §3.3「并入批次」列为准。

| 批次 | 范围 | 依赖 | 出口门禁（可复算／可跑） | 需单独授权 | 风险 |
| --- | --- | --- | --- | --- | --- |
| **B0 在飞收口批**（无新功能） | 把 198 条在飞面的「保留基线项」按 §3.3 收口：提交在飞批（1117／1118／1115／1114／1116／长任务细化／1107／1108／1109／1111／1112／1113）；补 `docs/README.md` 索引与计数（114→115）、`docs/REQUIREMENTS.md` §10 追加、`docs/CONTRACTS.md` 现态句；**不做新范式改写、不落未决 Q** | 用户明示提交（默认不推）；Q-13 已答（签 12 秒随 B0；改值则作为 B0 子步骤先改 `host/src/main/renderer-recovery.ts` 再收口） | `npm run typecheck`；`npm test --workspaces --if-present`；`node scripts/check-package-boundaries.mjs`；`npm run check:ai`；`node scripts/contract-snapshot.mjs --check`；`npm run check:docs`；`node scripts/smoke-desktop.mjs` | 提交／推送需用户明示 | 脏面跨多批，收口错序会打红判据；`.qoder/` 须排除 |
| **B1 插件范式底座** | D-01 第一、二档＋D-02＋D-07 的 `ctx.plugins`／`ctx.packages`；**同批完成 `ctx.skillPackages`→`ctx.packages` 改名与全部消费者/用例/投影迁移（不建别名）**；`ctx.packages` 承接 1117／1118／1109／1112 的目录包与管理面基线；盘格式不变；不摘插件身份 | B0；Q-01、Q-02 | 既有套件全绿；新增描述符单测、「坏目录包不炸内核」用例、`ctx.plugins` 投影用例；改名完成判据＝`skillPackages` 生产面／测试面 0 残留（全仓检索） | **服务改名＋调用面迁移**（不改协议契约、不涉红线，无需单独授权） | 契约面扩张；两套 frontmatter 键集若被改义会打红检查；改名漏改消费者会打红类型/用例 |
| **B2 长任务脊柱补全＋1117 落码收口** | D-03 `ctx.runs`／`ctx.checkpoints`（含 `free-create` 链接入 `ctx.runs`）；D-04 逐单元结论（Q-05 授权后）；D-05 预算启动前估算＋提交前预检；NX-05 资产→Skill；**1117 未落面同批**：插件身份摘除（37→29）、I-26 镜像物理面、I-28 逐件用例等式重签、`AGENTS.md` 引言五枚计数句（1117 D-21 已授权；§2 句在飞已改，B0 入库后仅复核）、词表闸重签、六语词条退场、`parent_run_id` 读写腿退场（Q-08a 授权后）；NX-07 摘要卡；自动产物识别／投影下调语义；1116／1107／1114 的改写项 | B1；Q-04、Q-05、Q-06、Q-09、Q-08a | LT-11…LT-16 已落部分不回归；摘要卡 DOM 用例；`node scripts/check-agent-keywords.mjs` 重签后通过；`node scripts/smoke-desktop.mjs`；**五枚计数复算**（37→29、`agent-*` 16→8、`agents` 16→8、并集 32→24、desktop 31→23、`agents:list` 15→7、冒烟 active 32→24、一级槽 186→42、签字候选 60→0、夹具 18→4，逐条实测＝§3.3 行 1 推导；`AGENTS.md` 五枚计数复算：实现 32→24／编译期 id 37→29／声明未实现 5→5／desktop 31→23／dev 32→24）；I-26 镜像物理面与 I-28 用例等式同批重签；预算预检单测（等值通过／超出拒绝＋启动前估算臂或上限展示退化臂）；`node scripts/contract-snapshot.mjs --check` | **Q-05／D-04 需用户单独授权**（B2 前置放行）；**Q-08a 需用户单独授权**；1117 D-21 已授权的 `AGENTS.md` 引言五枚计数句随批（无需再次授权；§2 句在飞已改，B0 入库后仅复核） | 摘除插件身份连带冒烟硬断（32→24）、词表闸门与按 id 写死的用例等式（1117 R-31…R-34）；`parentRunId` 退场触已入库契约字段删减 |
| **B3 红线批** | D-06 的 B3 授权批：`AppLocale` 6→3（NX-08）；`SCHEMA_VERSION` 7→8＋去 `agent_runs.parent_run_id` 列与 `idx_agent_runs_parent`（NX-06 后半）；超出 1117 D-21 射程的 `AGENTS.md` 新红线句（B3 必改：存储行 v7→v8／表数／去 `parent_run_id`／`idx_agent_runs_parent` 抬版史；候选：§2／§3 插件与目录包红线句，视 B1／B4a 而定）；`contract-snapshot --write`（**仅当**改 MCP 工具面或 `HARNESS_SKILL_DESCRIPTOR_FIELDS`）；`docs/CONTRACTS.md`／`docs/REQUIREMENTS.md` 现态句 | B2；Q-07 选 A、Q-08b 选 A、Q-10 选 A | `node scripts/contract-snapshot.mjs --check`（`--write` 仅在触发条件成立时跑一次再 `--check`）；`npm run check:docs`；`npm test --workspaces --if-present`；`node scripts/smoke-desktop.mjs`；`npm run check:ai` | **全部项均需用户单独授权**（B2 前置的 Q-05／Q-08a 不重复计入本批） | 枚举窄化／去列不可逆；旧库命中即隔离重建（现约定） |
| **B4a 空槽补齐与策略服务**（不绑死于 Q-03） | **4 枚空槽**落地（`tool-llm-text`／`policy-approval`／`policy-quota`／`policy-egress`，`skill-provider-extension` 归 B4b）；`ctx.policy`；可选的 `ctx.workflows`／`ctx.modelAdapters`；1108／1111／1112／1113／1114 的改写落点（`workflow-template`、`ctx.modelAdapters`、默认值面、审批段） | B1（＋B3 若涉红线）；Q-01 已答即可，**不依赖 Q-03**（`skill-provider-extension` 空槽不在本批） | **4 枚空槽插件状态 ACTIVE**（`skill-provider-extension` 归 B4b，Q-03 未授权前保持未实现）；策略查询用例（`ctx.policy`）；`node scripts/check-package-boundaries.mjs`；`npm run check:ai`；条件服务若开则补描述符用例 | 否（只增；若引入新依赖另需授权） | 策略面与管线强制点需一致（不得绕过 `ToolExecutionPipeline`） |
| **B4b 第三方可执行插件包**（仅 Q-03 选 B 才开） | D-01 第三档：子进程隔离宿主；`skill-provider-extension` 空槽落地（Q-03 未授权前保持未实现）；§2.2 可执行插件安全契约五条（签名信任根与轮换、能力声明→`ctx` 服务/`ctx.policy`/审批强制点映射、凭据零暴露、子进程资源与崩溃隔离、安装与依赖审批） | B1、B4a；Q-03 选 B 且单独授权 | 隔离宿主单测（崩溃不波及内核）；签名／轮换用例；凭据零暴露用例；安装审批用例；`node scripts/check-package-boundaries.mjs` | **需用户单独授权**（进程模型变更、可能新增依赖） | 第三档是信任面最大扩张；Q-03 未答或答 A 则本批不开，默认保持不加载 |
| **B5 观测、真机与多形态评估** | `ctx.telemetry`（REQ-O，OTel/trace）；LT-14 真模型 E2E；LT-12b 与 1115／1118 真机臂；1107／1108／1109／1111／1112／1113 未执行走查臂；多形态（Q-12；D-08 仅边界声明、非首版施工项） | B2；Q-11、Q-12 | LT-14 有档；telemetry 用例；真机走查读数；`npm run check:docs` | 新增依赖需授权；真机端点由用户提供 | 真机依赖外部模型；不纳入首版则边界声明停在文档 |

---

## §7 风险、未执行项与验收清单

### 7.1 未核验／未执行面（诚实点名）

| 面 | 状态 | 依据 |
| --- | --- | --- |
| LT-14 真模型端到端 | **未执行**（本机无模型端点、无密钥） | `docs/DESIGN-LONG-TASK-SPEC.md` §14；NX-09 |
| LT-12b 紧凑条／终态／空态真机臂 | 未执行（两视口几何与进度读数已取） | `docs/DESIGN-LONG-TASK-SPEC.md` §16.3 |
| 1115／1118 真机臂、`apps/phone` 注释 | 未执行 | `docs/VERSION-NEXT-BACKLOG.md` §4／§5 |
| 1115 `UNRESPONSIVE_GRACE_MS`（12 秒） | 待签 | `host/src/main/renderer-recovery.ts`；Q-13 |
| 1117 未落码面（资产→Skill、插件身份摘除等） | 在飞未落 | §3.3 行 1 |
| `contract-snapshot` 基线重算 | 未执行（仅当改 MCP 工具面或 `HARNESS_SKILL_DESCRIPTOR_FIELDS` 时才需 `--write`，且须显式授权；否则只跑 `--check`） | `scripts/contract-snapshot.mjs`；S2 口径 |
| 本蓝图自身的运行验证 | **未执行任何构建／测试／门禁命令**（仅只读复算：`git status`、`node -e` 计数、`grep`；另只新增并编辑本文件） | 本文档不改任何既有文件 |

### 7.2 风险表

| 编号 | 风险 | 触发 | 缓释 |
| --- | --- | --- | --- |
| R-01 | 在飞 198 条跨多批，收口错序打红判据 | B0 提交 | 按 §3.3 逐批核对；每批重跑自身判据 |
| R-02 | 计数漂移（37／16／15／114 等写死） | B1–B3 | 每条断言附复算命令；落码批重取读数 |
| R-03 | 摘除 8 枚插件身份连带三处硬断（冒烟 32→24、词表闸门、按 id 等式） | B2 | 1117 R-31…R-34 同批重签，留「改前→改后」对照 |
| R-04 | 红线变更或契约字段删减未授权先动 | B2 前置／B3 | §5 未答不落码；逐项授权 |
| R-05 | 第三方可执行插件信任扩张 | B4b | 默认关闭、签名＋显式启用、子进程隔离、§2.2 安全契约；Q-03 未答即不开 |
| R-06 | 续跑仍以单工作区台账为界，跨工作区不可续 | 长任务 | 目标态收 `ctx.checkpoints`，界仍为工作区（默认） |
| R-07 | 真机模型臂长期未执行，「可落地」只剩代码面 | B5 | LT-14 列为 B5 硬门禁；不把计划写成实测 |

### 7.3 本蓝图自身验收清单

（AC-01…AC-03 为本轮已复算项；AC-04…AC-08 为结构自检项，待独立复评，不与已核实读数混读。）

- **AC-01**（已复核；复算：`git status --porcelain | wc -l` → 199，且 `git status --porcelain | grep '^?? docs/design-preview/'` 仅 1 行）唯一新增文件为 `docs/design-preview/1119-Agent-Harness-垂类DSH-AI应用目标态重塑蓝图.md`；相对 198 条基线只多这一行 `??`。
- **AC-02**（已复核；复算：全文反引号内 token 按语义解析为仓内相对路径后逐条 `test -e`；格式 token `SKILL.md`／`AGENT.md`／`soforge.package.json`／`.md` 不按路径判）文中所有源码路径在盘上存在；裸 basename 0 命中。
- **AC-03**（已复核；复算：重跑 §3.1 的 C1–C4 命令，输出与表内逐条一致）§3.1 每条数字与复算命令输出一致。
- **AC-04**（待复核；独立复评）§4 每个 D（D-01…D-08）都有 A/B/C、推荐默认、影响面、授权标记；触红线或需单独授权者标「需用户单独授权」。
- **AC-05**（待复核；独立复评）§5 表含「用户未答之前不落码」声明，每条 Q（Q-01…Q-13，含 Q-08a／Q-08b）有阻塞批次。
- **AC-06**（待复核；独立复评）§6 每批（B0、B1、B2、B3、B4a、B4b、B5）有范围、依赖、出口门禁、授权、风险；标明最小可用首发（B0＋B1＋B2）。
- **AC-07**（待复核；独立复评）未执行／未核验面在 §7.1 显式点名，不把计划写成实测。
- **AC-08**（待复核；独立复评）本蓝图不覆盖现行规范；冲突处理写明「以现行代码／契约为准」。
