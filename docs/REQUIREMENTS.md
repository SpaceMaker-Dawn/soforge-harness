# SoForge Harness 项目需求

| 项 | 值 |
| --- | --- |
| 文档版本 | v6.4（2026-12-17 1114 第四轮落码批：**工作区章节写盘 + `agent-novelist` 末步声明 `write_article`（I-09／I-10）**——§10 第 11 条那句「第四包未落码」按实况翻正，同处点名两面残余（卡片回显写盘路径、取消态已写路径清单在渲染层无消费位）与命名层偏差；写盘确认粒度取 §8 `OPEN-12` 裁定的 `policy: 'ask'`，`OPEN-11`／`OPEN-12` 两条的落码腿同批补齐；形态轴豁免表述、`docs/CONTRACTS.md` 的确认面复用条与 `docs/README.md` 的 1114 行同批改）；v6.3（2026-12-17 1114 第二轮落码批：**会话轮次成为一等事实 + 宿主历史重建腿（I-04／I-05）**——§5.8 `REQ-H-01` 的载体面按现读补两枚轮次 kind 并把「(N 种)」这类枚数断言换成复算命令，§8 新增 `OPEN-13`（历史上限数值待冻结，落盘取 6 轮／8000 字符），§10 第 11 条的「第二包未落码」与「`OPEN-11`／`OPEN-12` 待拍板」两句按实况翻正；`docs/CONTRACTS.md` 的会话事件与投影形状、`docs/ARCHITECTURE.md` 与 `docs/news/03` 的网关成员枚数断言同批脱数）；v6.2（2026-12-16 1108 批：**出图尺寸指令决定链落码＋生图输入面收口**——§1 的 N4 行与 §5.6 `REQ-W-04` 由「未接线」翻为「部分接线」，新增 `REQ-W-06`（尺寸决定链）与 §5.12 `REQ-U-09`（生图输入面），§7 `GAP-02` 改写为部分接入、§8 `OPEN-04` 记「保持开放，桌面腿走的是第三条路」，`REQ-H-17` 的引用面按反向文本位退场就地加注；`packages/harness-domain/RESOLUTION.md` 状态同步翻 `partial`，门禁 `checkResolutionDoc` 与 `core/tests/resolution-doc.test.ts` 同批改校）；v6.1（2026-12-16 更名批：**「会话模式」概念更名「Agent 预设」**（说明性名词＝专项能力智能体）——§5.2 `REQ-G-14`、§5.12 `REQ-U-01`、§7 `GAP-03`／`GAP-09`／`GAP-10` 里指现盘的标识符与界面词按新形制翻正，完整改名词表与邻近概念界线见 §10 第 7 条；历史轮次的叙述原文（含 v6／v5 条目与本行以下各轮）按当时用词照录，不改名）；v6（2026-12-15 第四轮：**1107 三枚会话模式角色落码后的现态同步**——§1 现态表与 §5.1 的 `REQ-G-02`／`REQ-G-07`／`REQ-G-08`／`REQ-G-14` 由 12 员口径改为 15 员口径（尾三枚 `agent-video-blogger`／`agent-ad-creative`／`agent-novelist`），分派词表现态改为词条槽 **200**（一级 186 + 二级 14，严格可溯源独占 135 条），§9 基线段同轴读数一并翻转；本条 v5 里那句「分派词表现态为词条槽 182」自此为 **v5 时点读数**、不作现态；`AGENTS.md` 的计数面因需用户单独授权本轮未动，转入 `OPEN-10` ①；五件套见 [1107 需求清单](02-需求/1107-会话模式角色扩展/1107-会话模式角色扩展-需求清单.md)）；v5（2026-12-14 第三轮：**1098 落码后的现态同步**——`REQ-G-10`…`REQ-G-16` 状态词按实况核对、§7 `GAP-10` 的界面消费面按现读更正为**未接线**、新增 §8 `OPEN-09`（他文件指向 `harness-agent-host.ts` 的行锚 +113 漂移）与 `OPEN-10`（三处禁改面 prose 与实况不符）；分派词表现态为词条槽 182（一级 168 + 二级 14），读数与算式见 [DESIGN-AGENTS-SKILLS.md](DESIGN-AGENTS-SKILLS.md) §14.3／§14.4；v4 同日第二轮：四角色扩充已补 [1098 五件套](02-需求/1098-四角色预设与调度执行面/1098-四角色预设与调度执行面-需求清单.md)，`OPEN-05`…`OPEN-08` 四条按用户裁定收口，新增 §5.2 的 `REQ-G-16`（调度执行面）；v3 同日增「四角色扩充」需求面：§5.2 的 `REQ-G-10`…`REQ-G-15`、§7 的 `GAP-09`/`GAP-10`、§8 的 `OPEN-05`…`OPEN-08`，设计见 [DESIGN-AGENTS-SKILLS.md](DESIGN-AGENTS-SKILLS.md) §5.11–§5.17；v2 为 2026-12-11 全量重写，取代原「需求台账」形制） |
| 事实源 | 当前 checkout 的源码 + 可复算门禁脚本；不取自历史轮次台账 |
| 引用写法 | 一律「路径 + 符号名」，**不钉行号**——本文入闸，由 `scripts/check-doc-refs.mjs` 的 `LIVE_ROOT_DOCS` 复算 |
| 取证规矩 | 逐轮判定、命令输出与截图**不进仓**（`docs/README.md` §4 第 1 条）；每批只留一份验收报告与当批探针，落 `docs/test-evidence/`；本文的判据串只写测试件路径、符号名或提交号，不写台账轮次。历史过程件（1069–1097 五件套、逐轮 `变更说明-*`、`ARCHITECTURE-REVIEW-*` 评审、`docs/test-report.md` 与 `docs/test-evidence/` 的 1076/1088 取证件）已不在盘上：库内版本按提交回溯 `git log --oneline --stat -- docs/`，从未入库的工作树副本在仓外归档 `D:/code/_docs-archive-2026-12-14/` |
| 同批文档面 | [README.md](README.md)（索引）/ [ARCHITECTURE.md](ARCHITECTURE.md)（架构现状）/ [CONTRACTS.md](CONTRACTS.md)（契约事实源）/ [DESIGN.md](DESIGN.md)（UI 规范）/ [AI-CONSTRAINTS.md](AI-CONSTRAINTS.md)（约束文档规范）/ [DESIGN-AGENTS-SKILLS.md](DESIGN-AGENTS-SKILLS.md)（智能体与技能职责） |

状态词表（本文与后续需求文档共用，不得另造）：

| 状态 | 含义 |
| --- | --- |
| 已实现 | 代码在场且有门禁/测试固定 |
| 部分实现 | 主干在场，某个分支面（写侧、读回、真机、UI）缺失 |
| 未接线 | 定义在场但生产链路不消费它（自称 experimental 的面属此类） |
| 未实现 | 只有编号与意图，无代码 |
| 待拍板 | 存在互斥选择，需用户裁决后才能进入实现 |

---

## 1. 终极需求

**把 ComfyUI 交给智能体驾驭，并把这套驾驭能力做成一套执行体、多形态接入的 Harness 工程。**

一切需求、批次与红线都服务于这条。它拆成四段可验链路，缺任一段即未达成：

| 段 | 要求 | 当前落点 | 状态 |
| --- | --- | --- | --- |
| N1 | 用户意图进入智能体的**运行期自主循环**，计划是会话内一等数据而非代码常量 | `packages/harness-agent/src/loop.ts` 自主循环；`packages/harness-domain/src/session-projection.ts` 的 `foldSessionEvents` 投影 | 已实现 |
| N2 | 智能体的每一次工具调用都必须过 `policy → approval → guard → exec`，在**调用边界**而非步骤边界收口 | `packages/harness-runtime/src/tool-pipeline.ts` 的 `ToolExecutionPipeline`；策略解析在 `packages/harness-tool/src/tool-policy.ts` | 已实现 |
| N3 | 工具绑定 ComfyUI 工作流模板，经宿主通道驱动本机引擎出图 | `packages/harness-workflow/src/workflows.ts` 的 `TOOL_WORKFLOW_TEMPLATES` 与 `prepareWorkflow`；`comfy.*` 五枚原语在 `host/src/main/harness-plugins.ts` 注册 | 已实现 |
| N4 | 产出与会话过程可回看、可续跑、可审计，且不泄漏凭据 | `host/src/main/workspace-db.ts` 的 `session_events` 表；`persistRun` / `persistStep` 写侧；`audit-jsonl` 插件 | 已实现（出图尺寸阶梯自 1108 起部分接线，见 GAP-02） |

终极需求的四条评审问句：

1. 这一步是让智能体**更能自主驾驭** ComfyUI，还是只是多了一个界面按钮？
2. 能力是否落在正确的 seam（内核 / 能力包 / 宿主绑定 / 客户端），而不是塞进渲染层？
3. 约束是否由**判据**保证（脚本退出码 / 断言），而不是靠调用方自觉与按钮禁用？
4. 卸掉桌面形态后，这套执行体是否仍然成立？

## 2. 产品形态与边界

| 面 | 要求 |
| --- | --- |
| 形态 | 一套核心执行体 + 即插即用瘦客户端。已落地：桌面（Electron 45.4.1 + React 19）；待落地：Web / CLI / 移动 |
| 分层职责 | UI 交互层不影响工程执行判据——由 `scripts/check-package-boundaries.mjs` 复算（core 自包含、host 不引用客户端层、`packages/*` 零 electron 引用） |
| 本机能力 | `127.0.0.1` 的 Ollama / llama.cpp / ComfyUI 只在宿主可用；宿主显式声明能力，客户端据此降级，不提供「点了才失败」的入口 |
| 空目录 | `backend/` 与 `apps/mobile/` 当前为空占位，不代表任何已交付能力 |
| 发布面 | 本仓无待发布 npm 包（1104 起 UI 组件依赖公共包 `soforge-design`，仓内 `ui/react-ui` 已整包删除） |

## 3. 分层与归属（能力 seam）

| 层 | 归属 | 权威常量 / 入口 | 一句话职责 |
| --- | --- | --- | --- |
| 内核 | `packages/harness-core` | `HARNESS_PLUGIN_IDS`（37 枚，1098 增 4 枚与 1107 增 3 枚角色预设后复算）、`HARNESS_PROFILES`（3 个）、`PROFILE_BUNDLES`、`resolveAssembly` | 服务容器、生命周期、依赖与装配；不含产品能力 |
| 宿主装配 | `host/src/main/harness-bundles.ts` | `HARNESS_BUNDLES`（8 个 bundle） | 编译期插件成员表；启动时不再另传插件 id |
| 宿主绑定 | `host/src/main/bindings/ipc/` | 各 `*-ipc.ts` 的 `handle(IPC.*, …)` | 系统能力实现与协议投影（Electron IPC / MCP） |
| 形态无关核心 | `core/` | `domain/*`、`ports/*`、`application/*`、`workspace/data/*` | 领域、端口、应用服务与同步；未来客户端直接复用 |
| 协议 | `packages/harness-protocol` | `IPC`、`AGENT_RUN_MODES`、`EXTERNAL_CONFIRM_POLICIES`、`DEFAULT_EXTERNAL_CONFIRM_POLICY` | 客户端与宿主之间唯一事实源 |
| 能力包 | `packages/harness-agent` / `-skill` / `-tool` / `-workflow` / `-llm` / `-runtime` / `-domain` | 见 §4 与 §5 | 智能体、技能、工具、工作流、模型、执行管道、领域投影 |
| 桌面装配 | `apps/desktop` | `electron-vite` 主进程入口指向 `../../host/src/main/index.ts` | 只是桌面装配包：electron 构建 + renderer / preload / shared |
| 展示组件库 | 公共包 `soforge-design`（npm 依赖，非本仓 workspace） | 展示组件与语义令牌 | 不含工程判据；app 覆写只落自有样式表 |

## 4. 五层调用链真值

**模式 → 智能体 → 技能 → 工具 → ComfyUI 工作流** 是本仓唯一的调用链。任一层不得跳过相邻层被界面直接驱动。

| 层 | owner 包 | 权威真值 | 当前读数 |
| --- | --- | --- | --- |
| 模式 | `packages/harness-protocol` → `packages/harness-agent` → 渲染层 | `AGENT_RUN_MODES` / `AGENT_RUN_MODE_SPECS` / `COMPOSER_MODES` / `sessionShape` | 线上两值 `analyze` / `create`；渲染层内部值 `free` 只作直调链标记（不进契约、不发 `agents:run`、不可选不可默认）；`sessionShape` 取 `plan` / `free-create`（只有 `agent-artist` 是 `free-create`）；缺省档 `BUILTIN_DEFAULT_MODE = 'create'`。**无迁移旧数据的代价**：旧值留在 prefs 里读不出来时直接回落内置缺省，不改写盘上旧值。本条为 1099 终版裁定口径，落码批 1100a（现码尚未切换）。 |
| 智能体 | `packages/harness-agent` | `AGENT_PRESET_MANIFEST`（由 `identity.ts` 的 `AGENT_IDENTITY_RECORDS` 顺序派生） | 现读 15 条预设（1102 起记录序即清单序，1107 尾追加三员：`grep -c "^    id: 'agent-" packages/harness-agent/src/identity.ts`）；`AgentPreset` 形如 `{ descriptor, steps, suggestedCalls? }`；四枚新预设见 `REQ-G-10`，其调度执行面见 `REQ-G-16`（已落码，2026-12-14）；三枚新增用户面会话模式角色见 [1107](02-需求/1107-会话模式角色扩展/1107-会话模式角色扩展-需求清单.md) |
| 技能 | `packages/harness-skill` | `BUILTIN_SKILL_SPECS` + `SKILL_ROOT_NAMES` | 内置 3 条（`t2i` / `edit` / `archive`，`archive` 的 `agentCallable` 为假）；目录包三根 `project` / `custom` / `user` |
| 工具 | `packages/harness-tool` | `IMAGE_TOOL_IDS` + `SKILL_LOAD_TOOL_ID` + `PLAN_TOOL_IDS` | `image.t2i` `image.edit` `image.archive` `image.custom`（缺省策略 `archive` 为 `allow`，其余 `ask`）、`skill_load`、`enter_plan` `exit_plan_mode` |
| 工作流 | `packages/harness-workflow` | `TOOL_WORKFLOW_TEMPLATES` / `WorkflowTemplateId` / `prepareWorkflow` | 静态模板三枚 `t2i` `edit` `archive`；`image.custom` 显式映射为 `null`（无静态模板） |

引擎侧另有 5 枚 `comfy.*` 原语（`comfy.probe` / `comfy.upload` / `comfy.queue` / `comfy.history` / `comfy.stop`），由宿主插件 `tool-comfy-image` 注册进 Cordis `ctx.tools`；`image.*` 目录**不进**该注册表，两者通道不同（引擎生命周期与 endpoint 只经宿主通道）。

**档位轴已退役**：`PRODUCT_MODES`、`stepsByMode`、`AgentStepsByMode`、`MODE_AGENT_IDS`、`resolveRunTier` 只存在于退役断言清单里（`apps/desktop/tests/domain/tier-axis-retired.test.ts`），不得复活。档位差异表现为**可用能力面与入参不同**，不是步骤数不同。

## 5. 需求清单

### 5.1 装配与生命周期（REQ-A）

| 编号 | 需求 | 状态 | 落地位置 | 复算 |
| --- | --- | --- | --- | --- |
| REQ-A-01 | 宿主插件表是编译期常量，不做文件系统扫描，不加载第三方可执行代码 | 已实现 | `packages/harness-core/src/assembly.ts` 的 `HARNESS_PLUGIN_IDS` | 枚数 37；`node scripts/smoke-desktop.mjs` |
| REQ-A-02 | Profile 决定装哪些 bundle，Bundle 是代码内常量，Patch 只按插件 id 覆盖已知插件配置 | 已实现 | 同文件 `PROFILE_BUNDLES` | desktop 31 / dev 32（含 `dev-hmr`）/ mcp-only 13 |
| REQ-A-03 | 装配是纯函数：bundle 缺失记 `unknown_bundle`，重复记 `duplicate_plugin`，patch 指向未装配记 `unknown_patch_target` | 已实现 | `resolveAssembly` | `host/tests` 装配用例 |
| REQ-A-04 | 运行期按打包态选 profile：打包取 `desktop`，开发取 `dev` | 已实现 | `host/src/main/index.ts` 的 `app.isPackaged ? 'desktop' : 'dev'` | 冒烟读数 |
| REQ-A-05 | 能力以插件形式挂载，注册是副作用，走 `ctx.effect` / `ctx.on` 并在卸载时撤销 | 已实现 | `host/src/main/harness-plugins.ts` | 卸载后注册数回基线 |
| REQ-A-06 | 按插件重载与销毁（`reloadPlugin` / `disposePlugin`） | 已实现 | `packages/harness-core/src/kernel.ts` | 内核用例 |
| REQ-A-07 | 依赖未就绪保持 `PENDING`，提供方消失则依赖方自动卸载、恢复后重载 | 已实现 | 内核依赖图 | `core` / `host` 用例 |
| REQ-A-08 | 声明但未装配的策略类插件位（`policy-approval` / `policy-quota` / `policy-egress`）与 `tool-llm-text` / `skill-provider-extension` | 未实现 | 仅存在于 `HARNESS_PLUGIN_IDS`，不在任何 bundle | 见 GAP-01 |

### 5.2 智能体（REQ-G）

| 编号 | 需求 | 状态 | 落地位置 | 复算 |
| --- | --- | --- | --- | --- |
| REQ-G-01 | 智能体 = 运行期自主循环 + 可选人格/配置，差异表现为可用能力面与参数 | 已实现 | `packages/harness-agent/src/loop.ts` | `apps/desktop/tests/domain/agent-preset-manifest.test.ts` |
| REQ-G-02 | 15 个内置预设：角色 / 场景 / 怪物 / 武器 / 载具 / 电商 / 食品 / 家具 / 剧本统筹 / 分镜统筹 / 原画 / 网店运营 / 视频博主 / 广告创意 / 小说创作（现读实况；增员见 `REQ-G-10` 与 1107，均为尾序追加） | 已实现 | `packages/harness-agent/src/identity.ts` 的 `AGENT_IDENTITY_RECORDS`（顺序派生 `packages/harness-agent/src/presets/index.ts` 的 `AGENT_PRESET_MANIFEST`） | `node scripts/check-ai-constraints.mjs` |
| REQ-G-03 | 每份计划恰含 1 个确认门（`kind: 'gate'`），步骤为 `llm` / `skill` / `gate` / `persist` 四类 | 已实现 | `packages/harness-agent/src/preset.ts` 的 `AgentPlanStep` | `check-ai-constraints` 汇总行 |
| REQ-G-04 | `toolWhitelist`、`skillBindings`、`suggestedCalls` 全部由计划派生，不得手写第二份 | 已实现 | `toolWhitelistOf` / `suggestedCallsFromSteps` / `skillBindingsOf` | 同一批断言 |
| REQ-G-05 | 一轮无调用即判完成；步骤顺序与数量不由计划固定 | 已实现 | `packages/harness-agent/src/loop.ts` | 循环用例 |
| REQ-G-06 | 预设的 `toolWhitelist` 是**暴露面与审计**，不构成授权；授权一律来自运行期管道 | 已实现 | `capabilitySurfaceOf` + `packages/harness-runtime/src/tool-pipeline.ts` | 见 §6 红线表 |
| REQ-G-07 | 智能体分派词表与预设清单同源，每个 preset ≥3 条可溯源独占词，一级槽 ≥168 | 已实现 | `scripts/check-agent-keywords.mjs` | 该脚本 EXIT 0（现读 15 键 / 200 槽 / 一级 186 / 严格可溯源独占 135 条；1107 增员后复算，下限仍是 `TIER1_SLOT_FLOOR` 168） |
| REQ-G-08 | 15 份 `AGENT.md` 承载角色/职责/边界/计划/系统提示词并与代码逐项比对（现读实况；增员见 `REQ-G-15` 与 1107） | 已实现 | `packages/harness-agent/agents/*/AGENT.md` | `npm run check:ai` |
| REQ-G-09 | 预设目录化（磁盘上的 preset 包） | 未实现 | — | 仍是编译期清单 |
| REQ-G-10 | 新增 4 份内置预设（工程四角色：`agent-script`／`agent-storyboard`／`agent-artist`／`agent-retail-ops`），`AGENT_PRESET_MANIFEST` 8 → 12，桌面端可选 | 已实现 | `packages/harness-agent/src/identity.ts` 的 `AGENT_IDENTITY_RECORDS`（顺序派生 `packages/harness-agent/src/presets/index.ts` 的 `AGENT_PRESET_MANIFEST`）+ 四枚 `packages/harness-agent/src/presets/<short>.ts` 薄转发；设计见 `DESIGN-AGENTS-SKILLS.md` §5.11–§5.15 | `grep -c "^    id: 'agent-" packages/harness-agent/src/identity.ts`（现读 12，判据见 DESIGN §14.3 V-01）；「桌面端可选」的运行期终态见 V-17 冒烟 |
| REQ-G-11 | 预设新增「可调子智能体集」字段 `callablePresets`（协议侧 `readonly string[]`，包内按清单在册 id 校验；只增不删） | 已实现 | 挂载位已裁＝协议面 `packages/harness-protocol/src/index.ts` 的 `AgentPresetDescriptor`（用户裁定，见 OPEN-06）；设计见 DESIGN §5.16 与 `REQ-G-16` 的 [实施方案 I-01](02-需求/1098-四角色预设与调度执行面/1098-四角色预设与调度执行面-实施方案.md) | DESIGN §14.3 V-19（`npm run typecheck`）；字段名在册性 `grep -rc "callablePresets" packages/harness-protocol/src/index.ts`（现读 1）；1098 方案验收 AC-04 |
| REQ-G-12 | 可调集是**策略校验**不是提示词约定：编译期判据拒四类问题（id 不在册、含自身、角色 1／2 含 `agent-ecommerce`、角色 4 含视觉族五员任一枚） | 已实现 | `packages/harness-agent/scripts/check.mjs` 新增判据 + `packages/harness-agent/src/preset.ts` 的判定纯函数（设计见 DESIGN §5.16「判定归属」第 1 条） | DESIGN §14.3 V-11／V-12／V-13 的**反向证据**（注入必转红 + 撤注入回绿 + 恒真注入排除） |
| REQ-G-13 | 越集调起在**调用边界**被拒，拒因借既有错误码 `invalid_arguments`、不开新码，错误串点名角色与目标 | 已实现 | 执行面不再「另立需求」，已并入本批 `REQ-G-16`（用户裁定，见 OPEN-07）；发射点＝`host/src/main/harness-agent-host.ts` 的 `isDispatchToolId` 调度支（越集串 `${角色名}不可调度该智能体：{presetId}`，形制照同文件对 `agentCallable` 的 `AgentError`） | 拒止臂在场即复算面：`host/tests/main/harness-agent-dispatch.test.ts` 覆盖 1098 方案验收 AC-11…AC-14 的逐串断言，错误串全集见其实施方案 §4.2 |
| REQ-G-14 | 界面 15 条目的顺序：1098 的四枚角色预设（含角色 3 承载者 `agent-artist`）与 1107 的三枚预设角色（当时称「会话模式角色」，概念 2026-12-16 更名，见 §10 第 7 条）都追加在清单尾部、既有 8 员逐条直显、非预设项「自动」在首／工具位「直接生成（不归属智能体）」在尾不变（该工具位不是角色 3，也不是模式）——**［2026-12-16 行为修正批翻正］** 这两枚非预设行整体退场，现态＝下拉只列**启用中且可用的预设**、未显式设默认时座位取名单首枚，见本文 §10 第 8 条。**［2026-12-17 1114 Q-01 再翻正］** 该轮判据里的「可调集非空」一层已退场（原句写「下拉只列启用中且可调集非空的预设，8 枚资产子智能体只被预设调起、不再作座位」）：目录内 15 枚全部可落座，`apps/desktop/src/shared/agentPresets.ts` 的 `isRolePresetDescriptor` 只服务设置页分组，判据见本文 §10 第 8 条表内 S-1 与 `apps/desktop/tests/renderer/seat-forms.test.tsx`；「既有 8 员逐条直显 + 新预设尾部追加」的清单顺序判据不受影响 | 已实现 | `packages/harness-agent/src/identity.ts` 记录顺序派生 `packages/harness-agent/src/presets/index.ts` 的清单，清单顺序即界面顺序（渲染侧 `apps/desktop/src/renderer/src/workspace/agentRouting.ts` 与 `apps/desktop/src/shared/agents.ts` 的 `enabledAgentEntries` 保序）；已裁定＝尾部追加 + 工程名（用户裁定，见 OPEN-08），设计见 DESIGN §5.17 | DESIGN §14.3 V-10（前 8 项逐字不变 + 尾部 7 枚新 id 的有序 `toEqual`，`apps/desktop/tests/domain/agent-preset-manifest.test.ts` 的清单有序断言现读 15 项）；1098 方案验收 AC-15。**未实点面**：座位下拉的 15 条目读数属运行期观察（前端对接 FE-06／1107 D-10 未执行），实现批只给到 `npm run smoke:desktop` 的装配终态。**2026-12-16 改口**：该枚读数随两枚非预设行退场而消失——下拉行数＝启用中且可用的预设数（运行期值，不在本文钉数），座位面判据改由 `apps/desktop/tests/renderer/free-mode-gate.test.ts` 的退场锁（哨兵常量、徽章、工具位、`composer-routing` 与六语词条的缺席断言）与 `apps/desktop/tests/renderer/workspace-view-seat-dom.test.tsx` 的「名单首枚兜底」断言承担。 |
| REQ-G-15 | 四份新 `agents/<short>/AGENT.md` 与清单 1:1 配对；frontmatter 键沿用既有闭集，本批不新增键 | 已实现 | `packages/harness-agent/agents/{script,storyboard,artist,retail-ops}/AGENT.md`（形制见 `docs/AI-CONSTRAINTS.md`） | `npm run check:ai` + `ls packages/harness-agent/agents \| wc -l`（现读 12）；DESIGN §14.3 V-04／V-06 |
| REQ-G-16 | 新增**最小调度执行面**（智能体调起子智能体）：一枚调度工具进 `callTool` 词表、能力面按 `callablePresets` 非空条件暴露、调用上下文携带调用方预设身份、宿主按集合／深度／可用性在调用边界拒、子运行复用既有运行入口且**异步不等终态**——本条交付「可调起」，不交付「自动分派」 | 已实现 | 步骤全集见 [实施方案](02-需求/1098-四角色预设与调度执行面/1098-四角色预设与调度执行面-实施方案.md) 的 I-06…I-10（新增 `packages/harness-agent/src/tools/` 调度工具、`capabilitySurfaceOf`、`AgentToolCallToken`、`host/src/main/harness-agent-host.ts` 的 `callTool` 调度支）；措辞边界见[前端对接文档](02-需求/1098-四角色预设与调度执行面/1098-四角色预设与调度执行面-前端对接文档.md) §4 | 三臂反向证据缺一即判不合格：注入「`agent-retail-ops` 集合含视觉族任一枚」⇒ `node packages/harness-agent/scripts/check.mjs` 必红；撤注入必回 0 且该路径 `git status --porcelain` 为空；恒真注入排除（不在册 id 必红 + 在册合法新增成员必绿）——编译期三臂与其补臂为 1098 的 AC-05…AC-08，运行期拒止臂为 AC-11…AC-14 |

### 5.3 技能（REQ-S）

| 编号 | 需求 | 状态 | 落地位置 | 复算 |
| --- | --- | --- | --- | --- |
| REQ-S-01 | 技能是磁盘上的能力包（`SKILL.md` + frontmatter + 可选资源），模型可在任务中途自行加载 | 已实现 | `packages/harness-skill/src/skill-fs.ts` 的 `SKILL_ROOT_NAMES` / `scanSkillRoot` | 装载用例 |
| REQ-S-02 | 三类根：`project` 默认启用、`custom` / `user` 默认关闭 | 已实现 | `packages/harness-skill/src/skill-provider.ts` | `host/tests` |
| REQ-S-03 | 含可执行内容的技能包首次启用须一次显式信任确认并记审计；哈希变化即失效 | 已实现 | `SkillPackageProvider.confirmTrust` / `revokeTrust`，错误码 `SKILL_TRUST_REQUIRED` | IPC `skill:trust-confirm` / `skill:trust-revoke` |
| REQ-S-04 | frontmatter 为闭集（9 键）、正文上限 128 KiB | 已实现 | `SKILL_FRONTMATTER_KEYS` / `SKILL_BODY_MAX_BYTES` | `skill-fs` 用例 |
| REQ-S-05 | 内置技能声明留在编译期词表，`skill_settings` 只承载启停与默认参数，`custom_skills` 只服务 legacy 编辑器，不与目录包双写 | 已实现 | `packages/harness-skill/src/skill-specs.ts` | `node scripts/check-ai-constraints.mjs` |
| REQ-S-06 | `skill_load` 作为工具让模型自行加载技能包 | 已实现 | `packages/harness-tool/src/skills/skill-load.ts` 的 `SKILL_LOAD_TOOL_ID` | 装配用例 |

### 5.4 工具与执行管道（REQ-T）

| 编号 | 需求 | 状态 | 落地位置 | 复算 |
| --- | --- | --- | --- | --- |
| REQ-T-01 | 工具是可被模型直接调用的能力，带入参形状、策略与错误码 | 已实现 | `packages/harness-tool/src/tools.ts` 的 `IMAGE_TOOLS` / `manifestOf` | 契约快照 |
| REQ-T-02 | 策略闭集 `allow` / `ask` / `deny`，判定发生在**调用边界** | 已实现 | `packages/harness-tool/src/tool-policy.ts` 的 `resolveToolPolicy` | 管道用例 |
| REQ-T-03 | 封闭 `AgentGateway` 执行面：可直接持有工具句柄，但每次调用必须先过管道 | 已实现 | `packages/harness-runtime/src/tool-pipeline.ts` | 负探针：绕过管道即判红 |
| REQ-T-04 | 审批结果闭集 `allowed-once` / `allowed-session` / `rejected` / `cancelled` / `unavailable` | 已实现 | `ToolApprovalOutcome` | `host/tests/main/confirm-agent-approval.test.ts` |
| REQ-T-05 | `allowed-session` 只授予当前管道会话内存，账号切换即清空 | 已实现 | `ToolSessionGrants`，作用域键 `run.sessionId` 回退 `client:<id>` | 同上 |
| REQ-T-06 | 执行面不得持有 `secrets`；`llm` 不开放句柄（只经 `completeText`）；`comfy` 不开放句柄 | 已实现 | `ctx.isolate('llm')` / `ctx.isolate('comfy')` 的等价落地 | 隔离断言 |

### 5.5 授权与确认（REQ-P）

| 编号 | 需求 | 状态 | 落地位置 | 复算 |
| --- | --- | --- | --- | --- |
| REQ-P-01 | 三档授权：`ask-every-time` / `auto-approve` / `full-access`，渲染层为档位事实源 | 已实现 | `apps/desktop/src/renderer/src/workspace/authTiers.ts` 的 `AUTH_TIER_IDS` | `auth-tier-registry` 用例 |
| REQ-P-02 | 缺省档取 `auto-approve` 且 `policy: null`（不注入覆盖，与既上线行为逐字相同） | 已实现 | `BUILTIN_DEFAULT_TIER` | `auth-tier-run-payload` |
| REQ-P-03 | 只有 `ask-every-time`→`ask` 与 `full-access`→`allow` 产生 `policyOverride` | 已实现 | `authTierPolicyOverride` | 同上 |
| REQ-P-04 | 受管面闭集 `tool.approval` / `plan.gate` / `skill.trust`；`engine.start` / `engine.stop` / `net.agent` 明确**不受管**、任何档位都不得静默 | 已实现 | `AUTH_SURFACES` / `UNGOVERNED_SURFACES` | 注册表断言 |
| REQ-P-05 | 每档必须声明红线键（`AUTH_RED_LINE_KEYS` 的 R-01…R-07），空集视为假话 | 已实现 | `redLineKeys` 校验分支 | `auth-tier-registry` |
| REQ-P-06 | 档位按会话与工作区作用域记忆，并可落盘（命名空间 `soforge.authRunTier`，零迁移零新表零新通道） | 已实现 | `apps/desktop/src/renderer/src/services/auth-tier-prefs.ts` | `auth-tier-storage` / `auth-tier-host-mirror-reset` |
| REQ-P-07 | 回收腿齐备：挂载同步、登出、令牌过期、同机换账号，外加会话收敛裁剪 | 已实现 | `resetAuthTierMemory` / `pruneSessionTiers` / `pruneWorkspaceTierDefaults` | `auth-tier-scope-mirror-r36` |
| REQ-P-08 | 外部（MCP）链的免应答位是宿主**进程级单值**，缺省 `ask`，切账号打回缺省 | 已实现 | `host/src/main/external-confirm-policy.ts`；`host/src/main/harness-plugins.ts` 的 `withExternalConfirmPolicy` | `external-policy-account-reset.test.ts` |
| REQ-P-09 | 外部链进入判定核的 `client` 加 `mcp:` 前缀 | 已实现 | `EXTERNAL_CLIENT_PREFIX` / `withExternalClientTag` | `host/tests/main/harness-runtime.test.ts` |
| REQ-P-10 | 外部确认策略读写闭环：只读读回 `IPC.externalConfirmPolicyGet` 对账，启动／切账号时失配或失败只重推 `ask` 一次并记日志（旧桥缺读方法跳过），只读徽标呈现策略与失配态（1106 AUTH-1） | 已实现（2026-12-15 落码；独立验收 AC-05…AC-07 通过） | `host/src/main/bindings/ipc/app-ipc.ts` 的 `externalConfirmPolicyGet` handler；`apps/desktop/src/preload/index.ts` 与 `apps/desktop/src/renderer/src/services/desktop.ts` 的 `getExternalConfirmPolicy`；`apps/desktop/src/renderer/src/services/auth-tier-prefs.ts` 的 `pushExternalConfirmPolicy`；`apps/desktop/src/renderer/src/components/settings/ExternalConfirmPolicyBadge.tsx` | 1106 方案验收 AC-05…AC-07（独立验收通过，2026-12-15）；见 GAP-04 |
| REQ-P-11 | 抬档需一次行内确认（`confirmOnSelect`，载体是行内展开而非第二层模态） | 已实现 | `apps/desktop/src/renderer/src/components/settings/SettingsAuthTierSection.tsx` 的 `SettingsAuthTierSection`（无 props；自 1112 起挂载点在 `apps/desktop/src/renderer/src/components/settings/SettingsGeneralPanel.tsx`，原写作 `components/SettingsAgentsPanel.tsx` 为陈旧载体） | DOM 用例 `auth-tier-composer-dom.test.tsx` |
| REQ-P-12 | 档位芯片在输入区工具位**常驻**（含无会话标识的新会话草稿态）；草稿态选档落**内存草稿层**，只活在本进程、不落盘，会话在 `ensureActiveSession()` 诞生时由唯一转交点 `promoteDraftTierTo(session.id)` 转成该会话的会话档，回收复用四条既有复位腿 | 已实现（1113 落码，2026-12-16；端到端真机链路未执行，见 1113 方案验收 §4） | `apps/desktop/src/renderer/src/services/auth-tier-prefs.ts` 的 `readDraftTier`／`resolveDraftTier`／`writeDraftTier`／`promoteDraftTierTo` 与 `EffectiveTierSource` 的 `draft` 字面；`apps/desktop/src/renderer/src/components/workspace/AuthTierChip.tsx` 的 `useAuthTierMenu`（`scope`） | `auth-tier-composer-dom.test.tsx` 的 1113 草稿层 describe 与 V5-05 装配锁；复算 `grep -c 'authTierSessionId ? (' apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx` = 0 |

### 5.6 引擎与工作流（REQ-W）

| 编号 | 需求 | 状态 | 落地位置 | 复算 |
| --- | --- | --- | --- | --- |
| REQ-W-01 | ComfyUI 引擎生命周期与 endpoint 只经宿主通道，不进协议消息、不进日志 | 已实现 | `comfy-gateway` / `engine-comfyui` 插件与 `comfy:*`、`engine:*` 通道组 | `node scripts/contract-snapshot.mjs --check` |
| REQ-W-02 | 第五环取键由绑定表驱动，不做第二份 `if` 链 | 已实现 | `resolveWorkflowTemplate`（`packages/harness-workflow/src/workflows.ts`） | `packages/harness-workflow` 用例 |
| REQ-W-03 | `variantKey` 是技能身份，当前**不参与选表**；按变体分叉属后续入参化 | 部分实现 | `TOOL_WORKFLOW_TEMPLATES` 注释与 `prepareWorkflow` 入参 | 勿在 UI 宣称「按变体取模板」 |
| REQ-W-04 | 分辨率阶梯（1K/2K/4K/8K 按短边定级） | 部分接线（桌面出图链已接，其余面未接线） | `packages/harness-workflow/src/resolution.ts` 的 `RESOLUTION_TIERS` / `resolutionFor` / `imageSizeFor`（文档状态自 1108 起标 `partial`）；本轮无尺寸信号时仍走 1 MP 基准兜底 | `node scripts/check-ai-constraints.mjs` 的分辨率词表段（现校 `status: partial` ＋正文须逐面写「接线范围／未接线残余／1 MP 兜底」）＋ `core/tests/resolution-doc.test.ts` |
| REQ-W-05 | 出图产出落进会话（一条终态消息 + 产物只读端口） | 已实现 | `persistRun` / `persistStep`；只读白名单端口如 `readArtifact` | 会话用例 |
| REQ-W-06 | 出图尺寸由指令决定链给出，界面显示即生效值：整理链判定 > 消息指令规则表 > 设置页宽高 > 模板默认（1 MP 基准）；像素经既有 `skillConfig.width/height` 下发，不扩 `skills.invoke` 参数 | 已实现（1108 落码，2026-12-16；真机出图读数未执行） | `packages/harness-workflow/src/instruction-size.ts` 的 `parseInstructionSize` / `resolveSizePlan`；装配腿 `apps/desktop/src/renderer/src/workspace/promptDraft.ts` 的 `applyDraftSize` | `apps/desktop/tests/workspace/draft-size-chain.test.ts`（产物级：编译后空 Latent 宽高为数字字面值，三态＋表外比例负控各一枚）＋ `core/tests/instruction-size.test.ts` |

### 5.7 模型网关（REQ-L）

| 编号 | 需求 | 状态 | 落地位置 | 复算 |
| --- | --- | --- | --- | --- |
| REQ-L-01 | 凭据只进模型网关的隔离子上下文，不进执行面/协议/日志/审计/快照 | 已实现 | `llm-gateway` 插件与 `secrets` 端口 | 隔离断言 + 人工评审 |
| REQ-L-02 | 模型目录、手动添加与持久化；品牌图标与友好名称；接入方式（remote/local）随连接落库，未落库时按地址形状反推且不覆盖已落库值；可选池（`enabled`）只让启用行进会话区、会话选择只作用本会话并与连接同落 `models.bin`；「新会话」草稿态也列可选池，选的那一行只活在本进程内存、会话诞生时转成该会话的会话选择（随第一条消息带走，不改全局默认）；行名等于型号原串时展示层改按友好名（主行友好名＋副行原始 id），用户自己填过的行名照原样 | 已实现（草稿层与友好名行 2026-12-16 收口，1111 收口批） | `models:*` 通道组与 `packages/harness-llm` | 设置页模型面板 + `tests/renderer/model-pool-dom.test.tsx`（MP1…MP3 池与会话腿；MP4 草稿写侧只落内存；MP9/MP10 转交与被拒不阻断；MP11 友好名行；MP12 装配锁校转交点与发送链等待） |
| REQ-L-03 | `llm-text` 默认不对 MCP 暴露；`agents.*` 默认不注册到 MCP | 已实现 | `packages/harness-runtime/src/mcp.ts` | `node tools/…` 不适用；以契约快照 4 工具为准 |
| REQ-L-04 | 运行时配置收口 `config/`：内置默认 → `config.yaml` → `config.local.yaml` → 环境变量 | 已实现 | `apps/desktop/src/shared/config.ts` 的 schema | 字段只增不改 |
| REQ-L-05 | 模型设置面板收敛为单层卡：不再把某条连接当「全局默认」独立展示、也没有独立的连接检测按钮；远程连接填好接口地址与密钥后自动拉取远端型号列表，勾选后批量落库，手填型号并入同一批保存；拉取失败时明示原因并在候选区为空时用厂商预设的已知型号兜底（自定义端点不编 id）；页脚「本次添加」按真要落库那一集计数；抽屉遮罩从自定义标题栏下沿起算、不压右上角窗口控件，页脚计数串独占一行；密钥仍只单向进宿主 | 已实现（1111 落码，2026-12-16；同日补排版与失败可见性收口；真机两视口读数见当批方案验收） | `host/src/main/model-connection-service.ts` 的 `listRemote`、`apps/desktop/src/renderer/src/components/settings/SettingsModelPanel.tsx`、`apps/desktop/src/shared/model-presets.ts` 的 `knownModelsOfPreset` | `apps/desktop/tests/renderer/settings-model-panel-dom.test.tsx`（候选区自动拉取／批量入参／手填同批／限高滚动与 CSS 源码锁；P1…P5 校预设兜底候选、失败原因可见、本机方式页脚计数、遮罩栏高 token 与页脚换行） |

### 5.8 会话、计划与事件（REQ-H）

| 编号 | 需求 | 状态 | 落地位置 | 复算 |
| --- | --- | --- | --- | --- |
| REQ-H-01 | 计划、目标相位与任务清单是会话内一等数据（事件载体），可重放可续跑 | 已实现（1114 I-04 起同轴再加**轮次问答**：`turn/user`／`turn/assistant` 两枚 kind 是模型可见历史的唯一载体） | `host/src/main/workspace-db.ts` 的 `session_events` + `packages/harness-domain/src/session-projection.ts` 的 `SESSION_EVENT_KINDS`（枚数现读复算 `grep -A 14 "export const SESSION_EVENT_KINDS" packages/harness-domain/src/session-projection.ts \| grep -c "^  '"`，不在本文钉死） | `host/tests/main/agent-loop-session-events.test.ts`；轮次面另见 `apps/desktop/tests/domain/session-events-fold.test.ts` 与 `host/tests/main/session-turns.test.ts` |
| REQ-H-02 | 投影只折叠不落盘 | 已实现 | `foldSessionEvents`（`packages/harness-domain/src/session-projection.ts`） | domain 用例 |
| REQ-H-03 | 事件上界：单会话 2000 条、单载荷 64 KiB、单批 200 条 / 1 MiB，超限裁剪 `tool/call` `tool/result` 并记 `system/trim` | 已实现 | `SESSION_EVENT_BATCH_MAX` / `SESSION_EVENT_MAX_PER_SESSION` | `session-events-db.test.ts` |
| REQ-H-04 | 三条只读通道 `session:events` / `session:plan` / `session:todo` + 写侧 `session:plan-set` | 已实现 | `packages/harness-protocol/src/desktop-ipc.ts` 的 `IPC` | 同上 |
| REQ-H-05 | 会话锁定两轴（座位、形态）＋一项轮级直通标识（非锁）：**座位（模式／智能体）**在首条消息处定档（`seatLocked`），锁定后界面不再提供可写回控件；**形态**是记录属性，只在记录声明多枚形态（`forms.length > 1`）时才可切换；**直通标识**是轮级内存态，不进会话锁、不落 prefs | 已实现（1101′ 批 1101a 落码，2026-12-14） | `apps/desktop/src/renderer/src/components/WorkspaceView.tsx`（`seatLocked`）、`apps/desktop/src/renderer/src/workspace/passThrough.ts`（直通槽） | `apps/desktop/tests/renderer/seat-forms.test.tsx`、`pass-through.test.ts`、`pass-through-send.test.ts`（1101a）；形态属性与直通标识的其余判据见 `REQ-H-17` |
| REQ-H-06 | 角色 3 的 `free-create` 会话必须先确认建议再生成；引用后的编辑提交除外（引用即本轮已确认） | 已实现（角色 3 `free-create` 确认门链 1101a 落码，2026-12-14） | 唯一决策链（模式 → 智能体 → 技能 → 工具） | `apps/desktop/tests/renderer/minimal-mode-gate.test.ts`（1100a 改名后为 `free-mode-gate.test.ts`）的「1089 Q-06」节；角色 3 会话链判据见 1101a 的 `free-create-chain.test.ts`、`agent-suggestion-sync.test.ts`、`composer-command-routing.test.tsx` |
| REQ-H-17 | 角色 3（`agent-artist` 预设）的 `free-create` 会话链：恒定分析（LLM 出正向／反向／总结；模型未就绪时规则兜底并带「规则整理（未走模型）」徽章，不逐字回显原文）→ 建议卡 → 两条出路——A「开始生成」经 agent gate → t2i 技能步；B「引用」把两行形制「正向：…／反向：…」写入输入框并解析进既有 `prompt`／`negative` 两槽（不开第三文本位），置本轮直通标识、可手改，发送后直调 ComfyUI、不再二次 LLM／agent；不做卡内编辑；直通照记审计；AI 用量为 **0**（既有管道记账，不新增独立行；若用户要求独立用量行，另立写点）；可点名调度 7 员（`agent-character`／`agent-scene`／`agent-monster`／`agent-weapon`／`agent-vehicle`／`agent-food`／`agent-furniture`），`agent-ecommerce` 不进角色 3 | 已实现（1101a 落码，2026-12-14；AC-12 T6 真机全链路未执行） | `packages/harness-agent/src/free-create-chain.ts`、`packages/harness-agent/src/presets/artist.ts`（`agent-artist`）、`host/src/main/prompt-organize.ts`、`apps/desktop/src/renderer/src/components/workspace/WorkspacePromptDraftCard.tsx`、`apps/desktop/src/renderer/src/workspace/promptDraft.ts`、`apps/desktop/src/renderer/src/workspace/passThrough.ts`；调度经 `REQ-G-16` 的 `dispatch_agent`（`packages/harness-agent/src/tools/dispatch-tools.ts`） | 1101a 方案验收：1101′ 批 AC-01…AC-11、AC-13、AC-14 通过（2026-12-14 独立复验），AC-12 T6 真机全链路未执行；判据用例 `free-create-chain.test.ts`、`agent-suggestion-sync.test.ts`、`draft-quote.test.ts`、`pass-through.test.ts`、`pass-through-send.test.ts`、`seat-forms.test.tsx`、`catalog-state-dom.test.tsx`；`npm run check:ai` 与 `node scripts/check-agent-keywords.mjs` RC=0（夹具 12／一级 10／二级 2／误派 0／误回落 0）。**1108 I-06 后现读（2026-12-16）**：输入区的反向文本位随高级抽屉一起退场，故本条那句「解析进既有 `prompt`／`negative` 两槽（不开第三文本位）」在界面侧只剩一槽——「引用」仍把两行形制写入创作框，反向交 `armPassThrough` 的直通槽与 `GenerationRequest.negative` 字段（协议面与直通槽未动，复算见 `apps/desktop/tests/renderer/pass-through-send.test.ts`） |

### 5.9 存储、加密与重建（REQ-D）

| 编号 | 需求 | 状态 | 落地位置 | 复算 |
| --- | --- | --- | --- | --- |
| REQ-D-01 | 工作台结构版本单向只增，当前 7（2026-12-15 随 1106 DISPATCH-P 由 v6 单向抬到 v7，新增可空 `agent_runs.parent_run_id` 列与 `idx_agent_runs_parent` 索引，表数量仍 10）；旧库不逐级迁移，命中即隔离重建 | 已实现（2026-12-15 抬版落码；独立验收 AC-02 通过） | `host/src/main/workspace-db.ts` 的 `SCHEMA_VERSION`；抬版前整库副本与 SHA-256 见 `docs/test-evidence/1106-pre-bump/` | `node scripts/check-doc-refs.mjs`（本文不钉行号）；1106 方案验收 AC-02（独立验收通过） |
| REQ-D-02 | 10 张表：`workspaces` `sessions` `sync_state` `skill_settings` `custom_skills` `assets` `agent_settings` `agent_runs` `agent_steps` `session_events` | 已实现 | 同文件的建表段与 `LIVE_TABLES` 形状检查 | 存储用例 |
| REQ-D-03 | 存档整体加密，密钥由 `WorkspaceKeyProtector` 封护并覆盖 `-wal` / `-shm` sidecar | 已实现 | `isSealedBlob` / `sealedByteLength` / `WorkspaceUnsealableError` | 吸回/降级读用例 |
| REQ-D-04 | 版本不符 / 损坏 / 不可解 → 告知后隔离重建，隔离件名事前定名且可被同一把未轮换 key 解回 | 已实现 | `rebuildArchive` / `quarantineStore` / `quarantineBase` | `workspace-db` 用例 |
| REQ-D-05 | 不可解分支不得静默移件；`unsealable` 是第四种结局 | 已实现 | `WorkspaceUnsealableError` 的 `header` / `auth` 分类 | 探针用例 |
| REQ-D-06 | 只读探针在临时副本上做，不回写存档 | 已实现 | `inspectArchiveCopy` | WAL 相关用例 |
| REQ-D-07 | 删除、改名、改义类变更须先备份并取得当次授权；迁移脚本不入库 | 已实现（纪律） | `AGENTS.md` §3 红线 | 人工 + 评审 |

### 5.10 同步（REQ-Y）

| 编号 | 需求 | 状态 | 落地位置 | 复算 |
| --- | --- | --- | --- | --- |
| REQ-Y-01 | 整篇采纳语义（同步一次覆盖一篇），冲突本地优先 | 已实现 | `core/workspace/data/workspaceSync.ts` 的 `createWorkspaceSync` / `WorkspaceSyncCursor` | `core/tests` |
| REQ-Y-02 | 生成中跳过（`WorkspaceSyncSkipReason = 'generating'`） | 已实现 | 同文件 | 同上 |
| REQ-Y-03 | 游标列 `sync_state` / `last_synced_at` / `sync_remote_revision` | 已实现 | `host/src/main/workspace-db.ts` | 存储用例 |

### 5.11 协议与传输（REQ-K）

| 编号 | 需求 | 状态 | 落地位置 | 复算 |
| --- | --- | --- | --- | --- |
| REQ-K-01 | 单一协议：`harness-protocol` 是事实源，Electron IPC 与 MCP 都只是投影 | 已实现 | `packages/harness-protocol/src/index.ts` 与 `desktop-ipc.ts` | 契约快照 |
| REQ-K-02 | MCP 恰好四工具：`skills.list` / `skills.invoke` / `runs.get` / `runs.cancel`，形状不变；`skills.list` 返回体 11 字段冻结 | 已实现 | `packages/harness-runtime/src/mcp.ts` | `node scripts/contract-snapshot.mjs --check` |
| REQ-K-03 | 新能力只走桌面 IPC，不留兼容投影、不做过渡期双读 | 已实现（纪律） | `AGENTS.md` §「单一协议」；`docs/CONTRACTS.md` | 快照零 diff |
| REQ-K-04 | 桌面 IPC 通道按域分组（`app:` `window:` `auth:` `comfy:` `engine:` `harness:` `llm:` `models:` `agents:` `tool:` `workspace:` `session:` `asset:` `data:` `skill:` `plugins:` `confirm:` 等） | 已实现 | `packages/harness-protocol/src/desktop-ipc.ts` 的 `IPC` | 复算：`grep -oE "'[a-z][a-zA-Z]*(:[a-zA-Z0-9-]+)+'" packages/harness-protocol/src/desktop-ipc.ts \| sort -u \| wc -l`（现读 102 枚通道字面量、宿主侧 `handle`/`on` 注册点 82 处，均为 2026-12-16 手工读数，较 1111 落码前的 101/81 各 +1；复算注册面：`grep -rhoE "\b(handle\|on)\(IPC\.[A-Za-z0-9_]+" host/src/main/bindings/ipc/*.ts \| wc -l`） |
| REQ-K-05 | 字段只增不删、枚举只增不改义；改契约同批更新协议、桌面类型与 `docs/CONTRACTS.md` | 已实现（纪律） | `docs/CONTRACTS.md` | 快照 + 评审 |
| REQ-K-06 | `harness:*` 通道是 MCP 四工具的镜像投影，不引入第五种语义 | 已实现 | `desktop-ipc.ts` 与 `host/src/main/bindings/ipc/` | 快照 |

### 5.12 客户端界面（REQ-U）

| 编号 | 需求 | 状态 | 落地位置 | 复算 |
| --- | --- | --- | --- | --- |
| REQ-U-01 | 设置左侧导航按五层链路补条目：智能体 / 技能 / 工具 / 工作流模板四条在场 | 部分实现 | `apps/desktop/src/renderer/src/components/SettingsScreen.tsx` 的导航分组 | 模式层只读页已落（1105，2026-12-15；`SettingsScreen.tsx` 的 `agent-presets` 项与 `SettingsAgentPresetsPanel.tsx`，**2026-12-16 更名批**：该页原称「会话模式」，现称「Agent 预设」）；可管理／自定义模式未做（见 GAP-03／GAP-05） |
| REQ-U-02 | 授权档位以设置内区块形态存在，无作用域时禁用 | 已实现 | `SettingsAuthTierSection`（自 1112 起由「通用」页 `SettingsGeneralPanel` 挂载，此前挂在智能体面板内；段内控件与 `hasTierScope()` 置灰门逐字未变） | DOM 用例 `auth-tier-composer-dom.test.tsx`，含 1112 的源码装配锁 |
| REQ-U-03 | 工具页默认参数只读回显；`image.archive` / `image.custom` 标注不在单段取键域 | 部分实现 | `SettingsToolsPanel.tsx`（路由骨架 + 来源徽标） | 真机复点未做 |
| REQ-U-04 | `comfy.*` 原语不在渲染层枚举（按「显式未接入」渲染） | 已实现（有意为之） | `docs/CONTRACTS.md` 与设置页取数面 | 原语计数断言 |
| REQ-U-05 | 会话输入区：band 化两枚下拉（会话前）+ 会话区顶部只读徽标（会话后），输入框内不留芯片 | 已实现 | `apps/desktop/src/renderer/src/components/WorkspaceView.tsx` | DOM 判据 |
| REQ-U-06 | 界面零硬编码色值，只取语义令牌；三主题与设计稿逐面对齐 | 已实现（纪律） | `runtime/services/theme-definitions.ts` 的令牌钉回表与 `docs/DESIGN.md` | 人工实点 + `design-preview` |
| REQ-U-07 | 六语词条（含档位与模式族）与 UI 同批改 | 已实现 | `apps/desktop/src/renderer/src/locales/` | 词条断言用例 |
| REQ-U-08 | UI 改动必须真机两视口（1320×860 与 1024×700）走一遍 | 未落判据（纪律） | `AGENTS.md` §4 补充口径 | 见 §9 未执行面 |
| REQ-U-09 | 生图输入面收口：「高级」按钮与抽屉整体退场（八段参数无手填位）、张数上浮为输入区唯一生成参数控件、反向提示词不再手填、命中的提示词预设片段在建议卡可见 | 已实现（1108 落码，2026-12-16；两视口真机读数未执行） | `apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx`（张数步进 `ctl-count`）、`apps/desktop/src/renderer/src/components/workspace/WorkspacePromptDraftCard.tsx`（预设片段块）、`apps/desktop/src/renderer/src/components/settings/SettingsSkillsPanel.tsx`（内置负向输入位退场）；抽屉文件 `ComposerAdvancedDrawer.tsx` 已删除 | `apps/desktop/tests/renderer/t2i-surface-retirement.test.ts`（退场锁＋负控）＋ `apps/desktop/tests/renderer/draft-preset-visibility-dom.test.tsx`（命中／停用／无命中三态）＋ `apps/desktop/tests/renderer/free-mode-gate.test.ts` 的窄屏节（入口不存在与 `.ctl-count` 有规则） |
| REQ-U-10 | 桌面骨架存续不变量：顶部 header 与右上角三枚窗口控件在①渲染层任一组件抛错 ②header 自身抛错 ③未捕获异常／Promise 拒绝 ④渲染进程崩溃 ⑤渲染进程无响应 ⑥首屏加载失败 ⑦挂载前模块级副作用失败 七类故障下均在场的可点；关闭一定关得掉（后备页态由宿主直判退出，不经托盘询问与隐藏到托盘）；控件调用失败必有可见回执（不得静默成 `ok:true`）；故障不得改写 `.app-window` 三段骨架的类名、顺序与栏高视觉 | **未落码**（1115 五件套已建于 2026-12-17，按本文 §10 第 2 条走完阶段门后进代码；本行是当前态而非交付态） | 拟落点＝渲染层的分区边界（`apps/desktop/src/renderer/src/layouts/AppLayout.tsx` 的 header／body 两处 + `main.tsx` 根边界）、宿主恢复决策（`host/src/main/renderer-recovery.ts` 新增，接在 `host/src/main/index.ts` 的建窗处）、关闭收紧（`host/src/main/tray-policy.ts` 的 `resolveCloseAction` 增可选入参）、控件失败抛错（`host/src/main/bindings/ipc/window-ipc.ts` 的 `registerWindowIpc`）、静态后备页（`apps/desktop/src/renderer/crash.html` 新增并经 `apps/desktop/electron.vite.config.ts` 的 renderer 多入口出包） | 判据单在 1115 [方案验收](02-需求/1115-桌面骨架存续与崩溃兜底/1115-桌面骨架存续与崩溃兜底-方案验收.md) 的 AC-01…AC-16，**本批全部未执行**（含决定成色的两条真机臂：杀渲染进程落后备页、后备页上桥可用）；形式面复算 `node scripts/check-five-piece.mjs` |

### 5.13 可观测与审计（REQ-O）

| 编号 | 需求 | 状态 | 落地位置 | 复算 |
| --- | --- | --- | --- | --- |
| REQ-O-01 | 审计以 JSONL 落盘，插件形态可卸载 | 已实现 | `audit-jsonl` 插件 | 冒烟退出残留检查 |
| REQ-O-02 | 工具调用留痕含档位、判定与原因码（`policyReason`） | 已实现 | `ToolCallRecord` / `ToolPipelineEvent` | 管道用例 |
| REQ-O-03 | 外部技能的免应答与回收都留痕（含自报 `client`） | 已实现 | `withExternalClientTag(withExternalConfirmPolicy(…))` 组合点 | `harness-runtime.test.ts` |
| REQ-O-04 | 调用链/拓扑看板与 OTel 埋点 | 未实现 | — | 属新需求，需先出 `docs/02-需求/` 五件套 |

## 6. 红线与不变量 → 判据映射

| 红线 | 由谁保证 | 复算命令 |
| --- | --- | --- |
| `packages/*` 零 electron 引用、无未公开深路径 import | `scripts/check-package-boundaries.mjs` | `node scripts/check-package-boundaries.mjs` |
| 执行面不得绕过管道直调工具；不得持有 `secrets` | 装配 + 隔离断言 | `npm test`（`host/tests` 隔离用例） |
| 凭据面不放开：密钥不进执行面/协议/日志/审计/快照 | `secrets` 仅在模型网关隔离子上下文 | 人工评审 + 隔离断言 |
| MCP 四工具语义与 `skills.list` 字段集不变 | 契约快照 | `node scripts/contract-snapshot.mjs --check`（`--write` 需单独授权） |
| 智能体/技能约束文档与代码一致 | `scripts/check-ai-constraints.mjs` | `npm run check:ai` |
| 分派词表键集 == 预设清单、独占归属、18 句夹具零误派 | `scripts/check-agent-keywords.mjs` | `node scripts/check-agent-keywords.mjs` |
| 文档引用与代码对齐、路径不写 basename、弱断言占比 ≤45% | `scripts/check-doc-refs.mjs` | `node scripts/check-doc-refs.mjs` |
| 新需求五件套形式（恰好 5 份、章节序、五路互链、编号闭环） | `scripts/check-five-piece.mjs` | `node scripts/check-five-piece.mjs` |
| 文档不引用本 checkout 不存在的规范/规划编号 | 同上（STD/ARC/ADR 溯源规则） | `npm run check:docs` |
| 桌面骨架存续（`REQ-U-10`，**1115 未落码**）：header 与三枚窗口控件在七类故障下在场可点；关窗不被静默吞成成功；故障不改写 `.app-window` 三段骨架 | 拟由渲染层三层错误边界 + 宿主恢复状态机（`host/src/main/renderer-recovery.ts`）+ 静态后备页保证；**当前盘上无任何一层在场**——无根边界、无崩溃事件处置 | 拟按 1115 [方案验收](02-需求/1115-桌面骨架存续与崩溃兜底/1115-桌面骨架存续与崩溃兜底-方案验收.md) 的 AC-01…AC-16 逐条取证（本批全部未执行，其中 AC-05／AC-07 为真机臂）；形式面现在可复算 `node scripts/check-five-piece.mjs` |

## 7. 缺口清单（GAP）

| 编号 | 缺口 | 影响 | 建议处置 |
| --- | --- | --- | --- |
| GAP-01 | `HARNESS_PLUGIN_IDS` 有 37 枚（1098 增 4 枚角色预设、1107 增 3 枚会话模式角色后复算；枚数复算命令见本文 §8 `OPEN-10` ①），但 5 枚不在任何 bundle 且无实现：`policy-approval`、`policy-quota`、`policy-egress`、`tool-llm-text`、`skill-provider-extension` | 声明面与装配面不一致，读者易误以为策略面已存在 | 要么补实现，要么从编译期清单删除并同步本文计数；不要长期留空位 |
| GAP-02 | 分辨率阶梯 `RESOLUTION_TIERS` 已定义未接入生成链路 → **1108 I-03 部分接入（2026-12-16）**：桌面文生图／参考图编辑在本轮有尺寸信号时按 `imageSizeFor()` 换算像素并经既有 `skillConfig.width/height` 下发；无信号、归档三段与自定义技能仍走 1 MP 基准 | 已接的面「显示即生效」，未接的面档位语义仍只在文档里；`skills.invoke` 入参面没有阶梯，外部客户端拿不到档位 | 残余＝契约入参化（`OPEN-04` 的 D 那条路），需先对齐 `docs/CONTRACTS.md` 入参面并重算 MCP 快照（基线重算须单独授权）；`packages/harness-domain/RESOLUTION.md` 自本批起标 `partial` 并逐面写接线范围与未接线残余 |
| GAP-03 | 五层链路里「模式」层没有设置页（原 1091 计划的模式管理未落码，`SettingsModesPanel` 零命中，六语无 `productModes` 段） | 用户无法查看/管理模式的说明与自定义模式占位 | 属新需求，走 `docs/02-需求/` 五件套再排批。**1105 部分收口（2026-12-15）**：设置中心只读页已落（现名「Agent 预设」页，2026-12-16 更名批；`apps/desktop/src/renderer/src/components/settings/SettingsAgentPresetsPanel.tsx`；`apps/desktop/src/shared/agentPresets.ts` 按 `callablePresets` 非空分「专项能力智能体」／「资产子智能体」，目录派生、不写死条数；该概念原称「会话模式」，映射见 §10 第 7 条）；可管理／自定义模式（GAP-05）仍未做。**1107 后现读**：该页专项能力分组由 4 枚增至 7 枚、资产子智能体分组仍 8 枚，分组判据代码未改（复算 `grep -c "callableOverride: \[" packages/harness-agent/src/identity.ts` 得 7、`grep -c "callableOverride: null," packages/harness-agent/src/identity.ts` 得 8）；本条仍不算全量收口 |
| GAP-04 | ~~外部确认策略推送只有写侧通道，无重试、无读回~~ 1106 AUTH-1 已落码：新增只读读回 `IPC.externalConfirmPolicyGet`，`resetAuthTierMemory` 对账失配／抛错／`ok:false`／非法值只重推 `ask` 一次并记日志，只读徽标四态呈现策略与失配 | ~~回收（推 `ask`）落空 = 少问一次的 fail-open~~ 已由读回对账堵住（旧桥缺读方法时跳过对账，属兼容路径） | 已落码并通过独立验收（2026-12-15，1106 AUTH-1；AC-05…AC-07 通过，读数见 1106 方案验收） |
| GAP-05 | 自定义模式（用户新增模式）未实现，模式表是编译期常量 | 模式轴不可扩展 | 与 GAP-03 同批裁决。**1105 部分收口（2026-12-15）**：运行期身份校验／装配纯函数已落（`packages/harness-agent/src/identity-runtime.ts` 的 `validateRuntimeIdentity`／`extendIdentityRecords`，fail-closed）；持久化落点、IPC、目录化加载与用户编辑未落（OPEN-03 与持久化落点未拍板） |
| GAP-06 | `app:startup-notice` 通道宿主已实现但渲染层零消费方 | 死通道，占协议面 | 补消费或删除；保留需在 `docs/CONTRACTS.md` 说明用途 |
| GAP-07 | 真实 LLM + ComfyUI 出图、两视口人工实点未在本批复现 | 「代码全绿」不等于「出图正确」 | 发布前按 §9 的未执行面补做 |
| GAP-08 | 移动 / Web / CLI 形态未落地（`apps/mobile/` 与 `backend/` 为空） | §2 的多形态承诺未兑现 | 排期决策，不静默扩面 |
| GAP-09 | 「智能体调起智能体」的执行面已落（1098 I-06…I-10）：`capabilitySurfaceOf` 除 `skill_load` + 两枚规划工具 + 白名单内 `image.*` 外，**仅当** `callablePresets` 非空时并入 `dispatch_agent`；`AgentRegistry.list()` 仍只做聚合与去重、不递归——深度上限由宿主调度支判，不靠注册表递归 | 四角色的「可点名调起」在运行期生效（三层拒止：能力面→循环预检→调用边界）；界面侧已由 1105 只读预设页（现名「Agent 预设」，原「会话模式」）与 1106 AUTH-3 设置智能体页只读段展示可调集，编辑入口仍无（前端对接 FE-06），故对外说「角色 1 会自动分派 5 员」仍是虚标（**2026-12-16 追加**：本批又撤掉渲染层的关键词自动分派腿，界面侧连「看起来会自动分派」的提示条与来源徽章也不在场，见 §10 第 8 条；本条的「可点名调起」三层拒止判据不变，`resolveAgentRouting` 只剩算法与闸门镜像、无生产消费方） | 已并入本批：执行面立为 `REQ-G-16`（用户裁定，见 OPEN-07），字段/判据/执行面同批交付，见 [需求清单](02-需求/1098-四角色预设与调度执行面/1098-四角色预设与调度执行面-需求清单.md) 的 R-06…R-10；**收口实况（1098 实现批）**：I-01…I-10 均已落码，本条不再按「缺执行面」计。残余两条已知限制的现态：① 父子关系持久化已于 2026-12-15 由 1106 DISPATCH-P 落码（`SCHEMA_VERSION` 6→7，`agent_runs.parent_run_id` 列与 `idx_agent_runs_parent` 索引，快照与记录摘要带可选 `parentRunId`，`listAgentRunsByParent` 可按父查子；审计行仍只带子运行 id，`HarnessAuditEntry` 八字段闭集不变；2026-12-15 独立验收 AC-02／AC-03 通过），② `cancelRun` 仍只作用被取消的那枚运行、**不级联子运行**（`cancelOwner`／`dispose` 走全量遍历，切账号与退出仍会停掉子运行），级联取消留 C-TERM WP-CANCEL。词根复算式：`grep -rniE "dispatch\|spawn\|subagent\|recurs" packages/harness-agent/src`（现读已非 0，命中落在 `src/tools/dispatch-tools.ts` 与四处调用面） |
| GAP-10 | 描述符的「可调子智能体」位已落（`callablePresets`，REQ-G-11），越集拒因已在调用边界发射、但**仍不占新码**：`HarnessErrorCode` 里最接近的 `capability_denied` 全仓无发射点（1098 实现批复算：除协议枚举自身的 3 处声明外 0 命中） | 界面消费面（只读半边已落，2026-12-15 现态）：1105 会话模式只读页（`apps/desktop/src/renderer/src/components/settings/SettingsSessionModesPanel.tsx` 与 `apps/desktop/src/shared/sessionModes.ts`）与 1106 AUTH-3 设置智能体页只读段（`apps/desktop/src/renderer/src/components/settings/SettingsAgentsPanel.tsx` 的 `callableSummaryOf` 与 `settings-agents-callable`，六语四键）均已消费 `callablePresets`，已知 id 显名称与 id、未知 id 原样显示、空集与缺省显式「无」；编辑入口与座位下拉（`apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx` 的 `seatSelectOptions`）仍不展示「它能调谁」，下拉能选到新四员是注册表驱动的结果，与本字段无关。越集拒因借 `invalid_arguments`（1098 REQ-G-13／REQ-G-16 裁定即如此，未新增错误码） | **拆批实况**：字段与判据（REQ-G-11／REQ-G-12）与执行面（REQ-G-16）均已交付；字段只增不删；**只读展示面已落**（2026-12-15，1106 AUTH-3：`SettingsAgentsPanel.tsx` 只读段，六语四键；连同 1105 会话模式只读页；2026-12-15 独立验收 AC-09 通过），**编辑入口未落**，随 OPEN-03／C-MODE 另批；`docs/CONTRACTS.md` 已同步新增协议字段与读回通道。**同步面更正（现读）**：`apps/desktop/src/shared/ipc.ts` 只有一行 `export * from '@soforge/harness-protocol'`、文件内不含任何智能体类型名，故协议字段新增后该文件无需改动，真正要同步的是 `docs/CONTRACTS.md` 的「能力工具与技能绑定」一节 |

## 8. 待拍板（OPEN）

| 编号 | 议题 | 备选项 |
| --- | --- | --- |
| OPEN-01 | GAP-01 的 5 枚空位：补实现 vs 删除 | A 删除并复算计数；B 补最小实现并入 bundle |
| OPEN-02 | 策略面（quota / egress / 独立 approval 插件）是否进入下一迭代 | A 只做调用边界三态；B 补配额；C 补出网管控 |
| OPEN-03 | 预设目录化（REQ-G-09）与技能包信任面是否合并交付 | A 分两批；B 合一批 |
| OPEN-04 | 出图尺寸阶梯（GAP-02）接线批次 | A 接 `prepareWorkflow`；B 等入参化一并做。**已裁定（用户 2026-12-15）：取 B**；RES-1 不排期，GAP-02 仍开放。**1108 的处置（2026-12-16）**：桌面腿按 1108 方案评估 D-03 的第三条路落地——渲染层算好像素经**既有** `skillConfig.width/height` 下发，既不是 A（没动 `prepareWorkflow` 的入参面）也不是 B（没做契约入参化），故本条**保持开放**、B 那条路仍是未来批次；用户原话「尺寸由 AI 自适应决定／由用户指令去决定」由 1108 的指令决定链兑现（见 `REQ-W-06`） |
| OPEN-05 | 四角色扩充（REQ-G-10…REQ-G-16）的文档落点：是否必须补 `docs/02-需求/{需求号}/` 五件套 | **已裁定（2026-12-14 第二轮）**：守 `AGENTS.md`，本批补五件套。需求号取实测下一可用号 **1098**（三路复算：`git log --oneline` 里最大 `1xxx` 为 1097；`scripts/check-five-piece.mjs` 的 `EXTERNAL_IDS` 现读空数组；docs 内 1098／1099 的命中经复核是当时台账 `docs/test-report.md`（2026-12-14 已移出仓外归档，见本文档头「取证规矩」行）里的源码行号、非需求号占用），目录 `docs/02-需求/1098-四角色预设与调度执行面/` 五份已落。原存档：**A** 只记两份入闸文档（上一批即按此写了 DESIGN §5.11–§5.17）、**B** 建目录并自占号（本轮用户授权取号，不再视为违反 §6.3）、**C** 永久只记根文档（与三处规则长期冲突，未采纳）。**残留代价**：`docs/README.md` 的需求索引未更新（本批禁改该文件，已登记在 1098 需求清单 §7 第 2 条）——**已于 2026-12-14 的文档链路批收口**：索引按层重写，该目录在 `docs/README.md` §2 的逐文档表里占一行（五件同批点名，仅链向需求清单，受第 1 段「五件套链接重复度 ≤2」约束） |
| OPEN-06 | `callablePresets` 的挂载位（附属项：角色 3 是否开第三个文本位＝`docs/news/01` §7 第 3 条定案） | **已裁定（用户）**：挂协议面——`packages/harness-protocol/src/index.ts` 的 `AgentPresetDescriptor`，落为 REQ-G-11 与 1098 需求清单的 R-04。**要点名核对的一处描述出入**：本轮指令称「裁定与 DESIGN §5.16 的推荐相反」，实测不成立——§5.16 挂载位表的首选行即 `AgentPresetDescriptor`（推荐），裁定与推荐同向，故本节不代改该节现文。**裁定带来的变更**在代价侧：进协议面 ⇒ 须按 `AGENTS.md` §1「字段只增」同步 `docs/CONTRACTS.md` 的「能力工具与技能绑定」一节；`apps/desktop/src/shared/ipc.ts` 经实测是整表 re-export、不需要改（更正记在 GAP-10；DESIGN §5.16 推荐行里同样写了该文件，属过时表述，本批禁改该文件，由实现批就地加更正指针）。附属项**已裁定（2026-12-14，D-03 关闭）**：本版不开第三文本位（要改 `AgentRunPayloadField` 与 `ComposerPayloadField` 两处闭集，属协议扩字段）；角色 3「引用」两段只写回既有 `prompt`／`negative` 两槽，1094 的「缺口 A（载荷字段轴）」留作独立未来缺口。**现态加注（2026-12-17，1114 D-01）**：被点名的 `AgentRunPayloadField` 与 `ComposerPayloadField` 两枚闭集类型已随形态轴删除（`packages/harness-agent/src/run-modes.ts` 与 `apps/desktop/src/renderer/src/workspace/composerModes.ts` 两件不再存在），载荷文本位现为 `packages/harness-protocol/src/index.ts` 里 `AgentRunInput` 的 `instruction` 与 `chapterText` 两枚，「开第三文本位」仍然是协议扩字段，本条裁定结论不变 |
| OPEN-07 | 调度执行面（REQ-G-13 的前置）是否与本批同做 | **已裁定（用户，推翻本条上一轮的推荐 A）**：同做，立为 REQ-G-16，REQ-G-13 随之从「随执行面需求落地」改挂到本批判据。**实测带来的形制更正**（不是改现有分支，而是从零新增一条链路）：`capabilitySurfaceOf` 组不出智能体维度的工具位；`AgentToolCallToken` 不含调用方预设身份；`AgentPolicy.assertCanRun` 入参只有 `(userId, preset)`；`AgentRegistry` 只做聚合去重、不递归；且 `packages/harness-agent` 内 `dispatch`／`spawn`／`subagent`／`recurs` 四类词根现读 0 命中。范围据此刻在四处：调度工具声明、能力面条件暴露、调用上下文扩展、宿主调用边界拒止支（子运行复用既有运行入口，不新开第二调用路径）。推荐 A 的代价随裁定作废，代之以一条新约束：同账号串行且队列满即抛 `run_limit`，故调度取**异步调起**、父运行不在同一轮内等子运行终态（见[方案评估](02-需求/1098-四角色预设与调度执行面/1098-四角色预设与调度执行面-方案评估.md)的 D-01） |
| OPEN-08 | 界面 12 条目顺序（＝1098 裁定时点的目录读数；1107 尾追加三员后同判据作用于现读 15 条目），与 `descriptor.name` 是否采用对外营销身份（属产品门面 + 对外话术耦合项） | **已裁定（用户）**：取上一轮的推荐 A——四枚尾部追加（清单第 9–12 位）、既有 8 员逐条直显、「自动」首位／工具位「直接生成（不归属智能体）」末位不变（该工具位不是角色 3）**［2026-12-16 行为修正批部分撤销：这两枚非预设行整体退场、下拉只列启用中的预设，四枚尾部追加／既有 8 员直显／营销身份名只留 `docs/news/**` 三句仍是现态；本条按裁定记录照录，现态口径见 §10 第 8 条］**；`descriptor.name` 用工程名（`剧本统筹智能体`／`分镜统筹智能体`／`原画智能体`／`网店运营智能体`），角色 3 承载者＝`agent-artist` 预设，营销身份名（如角色 3 的「资深原画师」）只留在 `docs/news/**`，六语零新键。已被接受的代价：对外主打与界面标题不完全一致。**B／C 未采纳**——C 若采纳需六语（`apps/desktop/src/renderer/src/locales` 下 `de-DE`／`en-US`／`ja-JP`／`ko-KR`／`zh-CN`／`zh-TW`）与 `docs/news/**` 同批改口径，且 `descriptor.name` 是 `AgentPresetDescriptor` 直出字段、改动即对外契约面；本批落码判据因此含「六语零新键」一条（`git status --porcelain -- apps/desktop/src/renderer/src/locales` 输出为空，见 1098 的 AC-16） |
| OPEN-09 | `AGENTS.md` 与 `docs/CONTRACTS.md` 里指向 `host/src/main/harness-agent-host.ts` 的**行号锚**在本工作树已整体漂移，而这两份文件都不在文档同步棒的改动面 | **锥定关系（现读 occurrence 计数）**：`AGENTS.md` 一处指第 215 行 + 两处指第 219 行（同一句里出现两次），`docs/CONTRACTS.md` 的 R2 一节一处指第 219 行 + 一处指第 245 行 —— 复算 `grep -oE "harness-agent-host\\.ts:[0-9]+" AGENTS.md docs/CONTRACTS.md \| sort \| uniq -c` 得 3 + 2 处。**成因**：四角色批在同文件的规划支与 `skill_load` 支之间插入调度支及其注释，该文件由 452 行增至 583 行（复算：`git show HEAD:host/src/main/harness-agent-host.ts` 与盘上文件各数一次行）。**实测映射（三锚漂移量一致＝+113，按整行逐字比对求得、非推算）**：第 215 行现为第 328 行、第 219 行现为第 332 行、第 245 行现为第 358 行。**闸门不覆盖**：`scripts/check-doc-refs.mjs` 只扫白名单（`docs/REQUIREMENTS.md` 与 `docs/02-需求/**` 与 `docs/news/*.md`），`AGENTS.md` 与 `docs/CONTRACTS.md` 不在其中，故这两份文件里的行号锚改错也不转红。**本批若提交，这些行锚必须同批改**，否则留下的就是撒谎的锚。**备选项**：**A（推荐）** 把这五处出现改成文档现行形制「路径 + 符号名」——第 215 行写「`callTool` 的 `skill_load` 支内 `runtime.loadSkill` 调用点」、第 219 行写「同支的 `policyOverride` 透传 spread」、第 245 行写「调用支 `invokeRuntime` 的 `policyOverride` 透传 spread」，此后不再随插入漂移；**B** 按上面映射把行号改成 328／332／358（下次插入还会再漂）；**C** 不动、接受已知漂移并在两份文件里各加一句「行锚属易变面」。**A／B 都要改 `AGENTS.md`，属需用户授权的动作**（该文件自身规定改它必须同步数量口径、改前先复算），本棒只登记不改 |
| OPEN-10 | 本批落码后有**三处禁改面的 prose 与实况不符**，需各自所有者或用户授权才能改 | ① `AGENTS.md` 首段的插件数量口径：**已于 2026-12-14 按用户授权修订为 29 个实现 / 34 个编译期 id / 桌面 profile 28 个、dev profile 29 个（含 dev-hmr）**（实测 `HARNESS_PLUGIN_IDS` **34** 枚，`docs/ARCHITECTURE.md` 同口径）；原「25 个插件实现…编译期清单 30 个 id…生产 desktop profile 24 个，dev profile 25 个含 dev-hmr」的旧文已不复存在，本条 ① 收口。**2026-12-15 再开**：1107 尾追加三员后同轴实测为 **32 个实现 / 37 个编译期 id / 桌面 profile 31 个、dev profile 32 个（含 `dev-hmr`）**（复算编译期 id 枚数：`node -e "const s=require('fs').readFileSync('packages/harness-core/src/assembly.ts','utf8');console.log(s.match(/HARNESS_PLUGIN_IDS\s*=\s*\[([\s\S]*?)\]/)[1].match(/'[^']+'/g).length)"`；实现数＝该枚数减 `assembly.ts` 里声明未实装的 5 枚空位（见 `GAP-01` 与 `docs/ARCHITECTURE.md` 的逐枚清单））；`docs/ARCHITECTURE.md` 已随文档收口批改成该组数，`AGENTS.md` 首段因该文件需用户单独授权**本轮未动**、仍停 29／34／28／29——本条 ① 自本日起重新待授权，复算 `grep -n "个插件实现" AGENTS.md`。② 四份 `.ts` 头注仍写「调起路径本批未落码／尚未落码」：`packages/harness-agent/src/orchestration-preset-kit.ts`、`packages/harness-agent/src/presets/artist.ts`、`packages/harness-agent/src/presets/script.ts`、`packages/harness-agent/src/presets/storyboard.ts`（复算 `grep -rn "本批未落码\|尚未落码" packages/harness-agent/src`）——I-06…I-10 已落码，这四句现在时描述的是已被删掉的现状，属**注释即断言**的失效面，归代码所有者随下一次该文件改动一并翻转（本棒禁改 `.ts`）。③ `docs/test-report.md` 仍含 2026-12-11 的「词条槽 158／`toBe(158)`」类读数——那是**闸外的历史取证面**，按维护约定就地加注作废、不抹历史读数，也不随本批重写。**2026-12-14 更新**：该件已随文档链路批移出仓外归档（库内版本另可按提交回溯），本条 ③ 的处置对象不再在场；现行词表槽读数只以 [DESIGN-AGENTS-SKILLS.md](DESIGN-AGENTS-SKILLS.md) §14.3／§14.4 为准；剩两处待授权／待翻转：① 的 `AGENTS.md` 计数面因 1107 再开（见本条 ① 的 2026-12-15 再开段），② 的四份 `.ts` 头注仍待代码所有者翻转。**2026-12-15 文档收口批复核：本条三处均已转绿**——① `AGENTS.md` 首段已按用户授权翻转为「32 个插件实现／编译期清单 37 个 id／desktop 31／dev 32」（复算 `grep -n "个插件实现" AGENTS.md`），与实测 `HARNESS_PLUGIN_IDS` **37** 枚、`HARNESS_BUNDLES.agents` **16** 枚吻合；② 四份 `.ts` 头注的「本批未落码／尚未落码」现读 0 命中（复算 `grep -rn "本批未落码\\|尚未落码" packages/harness-agent/src`）；③ 的取证件已移仓。**本条待授权面曾于 2026-12-15 归零，2026-12-17 第四轮再开一枚 ④（待用户授权，本棒未动）**：`AGENTS.md` §4 验收块的代码围栏里那条命令后跟的 shell 注释原文是「不带 --check 会覆写基线」（该行整句在围栏内、原文不含代码标记，故此处引用按原文不加反引号）——括注与脚本现文相反：`scripts/contract-snapshot.mjs` 里 `mode` 由 `process.argv.includes('--write')` 决定，**缺省即比对**，覆写基线必须显式带 `--write`（该件头注与「默认比对（B13）」那条注释同口径，复算 `grep -n "includes('--write')" scripts/contract-snapshot.mjs` 现读 1 处）。照原句执行不会损坏基线（少写一个 `--check` 仍是比对），但它把安全默认读成危险默认，属红线第 4 条与门禁段的口径面，改 `AGENTS.md` 需用户授权，故登记不代改（复算 `grep -n "MCP 四工具快照比对" AGENTS.md` 现读 1 处，该处即 §4 验收块那行）。仍开放的是同表 `OPEN-09` 的行锚漂移（`AGENTS.md` 与 `docs/CONTRACTS.md` 指向 `host/src/main/harness-agent-host.ts` 的行号锚现读 3＋2 处）。 |
| OPEN-11 | 1114 R-02「所有预设都能对话」是否等于把座位名单从「可调集非空」放开到目录内全部预设（推翻本文 §10 第 8 条表内 S-1 的「预设＝声明了非空可调集」判据） | **已裁定（用户 2026-12-17，取 A）**：座位下拉放开到目录内全部 15 枚预设，连带 `apps/desktop/src/shared/agents.ts` 的 `selectableAgentEntries`、分组用例与 `node scripts/check-agent-keywords.mjs` 的溯源下限同批改判；落码腿＝1114 的 I-03 放开面，原「阻塞 I-03 与 FE-01」解除。选项 B（只放开文本应答能力、名单不动）作废。**2026-12-17 已落码**：`apps/desktop/src/shared/agents.ts` 的 `selectableAgentEntries` 摘掉可调集那一层（只剩启停 ∧ `available`），读数面见本文 §10 第 8 条表内 S-1 与 §10 第 8 条末段的复算；放开后的真机下拉条目走查**未执行**，暂由 `apps/desktop/tests/renderer/seat-forms.test.tsx` 与 `apps/desktop/tests/renderer/agent-palette.test.ts` 承接 |
| OPEN-12 | 1114 R-11 多章写盘的确认粒度：每枚文件一次确认，还是一次授予覆盖本轮多章 | **已裁定（用户 2026-12-17，取 A）**：逐枚文件一次确认，沿用既有 `allowed-once` 语义、审批闭集零扩面；选项 B（本轮一次授予覆盖多枚，需动 `packages/harness-runtime/src/tool-pipeline.ts` 的授予粒度）作废。授权三档语义本身在两档下都不改。**阻塞 1114 的 I-09** 解除，落码腿见 1114 实施方案的 I-09／I-10。**2026-12-17 第四轮已落码**：`packages/harness-tool/src/workspace/article-write.ts` 的 `WORKSPACE_WRITE_TOOL` 取 `policy: 'ask'`，一次调用只写一枚文件、`allowed-once` 语义与审批闭集零扩面，选项 B 未实现也不会被界面误授予；真机逐章应答臂未执行（见 1114 方案验收 §3 未执行项） |
| OPEN-13 | 1114 Q-02：会话历史前缀的两个上限是否冻结为产品口径——保留最近几轮、整段前缀多少字符 | **待答复（不阻塞落码）**：落码取保守默认 **6 轮／8000 字符**，写在 `config/config.yaml` 的 `agent.historyRounds`／`agent.historyMaxChars`，装载处按 `packages/harness-domain/src/session-history.ts` 的 `agentHistoryLimitsReject` 校验（下界＝`rounds × AGENT_HISTORY_MIN_CHARS_PER_ROUND ≤ maxChars`），越界整段回落默认并留一条 `[turns] 历史上限不合法` 告警。数值未冻结前**不写进 `docs/CONTRACTS.md` 的冻结数值表**，用户可在本机 `config/config.local.yaml` 覆盖；改默认值的代价面（每轮请求体积、长会话首 token 延迟）本轮未测，故不据经验值擅改 |

## 9. 验收基线

最少这一组，全部 EXIT 0 才算一批收口：

```bash
npm run typecheck
npm run build
npm test --workspaces --if-present
node scripts/check-package-boundaries.mjs
node scripts/check-ai-constraints.mjs
node scripts/contract-snapshot.mjs --check
node scripts/check-doc-refs.mjs
node scripts/check-agent-keywords.mjs
npm run check:docs
node scripts/smoke-desktop.mjs        # 先 npm run build -w @soforge/desktop
```

四角色批（`REQ-G-10`…`REQ-G-16`）的验收条款分两处：字段与清单面在 `DESIGN-AGENTS-SKILLS.md` §14.2（只写文档的本批）与 §14.3
（落码批 V-01…V-19），执行面（`REQ-G-16`）在 1098 的 [方案验收](02-需求/1098-四角色预设与调度执行面/1098-四角色预设与调度执行面-方案验收.md)（AC-01…AC-18），
每条都是命令或断言；V-11…V-13 与 AC-05…AC-08 是 P-1 硬禁的**反向证据**臂（注入必转红 + 撤注入回绿
+ 恒真注入排除 + 合法新增必绿补臂），缺任一臂即视为未验。

环境要求：Node `>=24.16.0`（`npm test` 会先跑 `scripts/check-node.mjs`）。桌面实点需隔离数据面时显式传 `--user-data-dir=<临时目录>`，只改 `APPDATA` / `LOCALAPPDATA` 在 Windows 上不生效。

本批（2026-12-11，纯文档与门禁扫描面改动）读数：

| 命令 | 结果 |
| --- | --- |
| `node scripts/check-ai-constraints.mjs` | EXIT 0（其时 8 份 `AGENT.md` / 3 内置技能 / 3 个包内检查入口 / 分辨率词表；1098 R-01 起现读 12 份、1107 起现读 15 份，退场前的读数不随增员改写） |
| `node scripts/contract-snapshot.mjs --check` | EXIT 0（4 工具，`skills.list` 11 字段） |
| `node scripts/check-package-boundaries.mjs` | EXIT 0 |
| `node scripts/check-agent-keywords.mjs` | EXIT 0（键集 8、词条槽 158、一级 144、夹具 18 句零误派） |
| `npm run typecheck` | EXIT 0（全 workspace） |
| `npm test --workspaces --if-present` | EXIT 0，两批汇总 118 文件 / 1078 例 + 9 文件 / 73 例 |
| `npm run build` | EXIT 0（桌面含 electron-vite） |
| `node scripts/smoke-desktop.mjs` | EXIT 0，装配 `active = 25` 且 `issues` 为空（未打包 ⇒ dev profile，含 `dev-hmr`） |

> 上表按 2026-12-11 那一批的现场读数原样保留（含「键集 8、词条槽 158」「active = 25」），**不随增员回改**；
> 四角色批后的同轴现态读数见 [DESIGN-AGENTS-SKILLS.md](DESIGN-AGENTS-SKILLS.md) §14.3 的基线段与 §14.4 的复跑表
> （现读：manifest 15、`HARNESS_PLUGIN_IDS` 37、`HARNESS_BUNDLES.agents` 16、`agents/` 目录 15、描述符分派投影键 15（1102 起渲染层无本地词表）、
> 词条槽 200＝一级 186 + 二级 14，`TIER1_SLOT_FLOOR` 仍是 1102 抬定的 168（现词表有余量）。1107 增员前的同轴读数是 manifest 12／编译期 id 34／bundles 13／目录 12／投影键 12／槽 182——那组数属 1098–1102 时点，复算以
> [DESIGN-AGENTS-SKILLS.md](DESIGN-AGENTS-SKILLS.md) §14.3 与 `node scripts/check-agent-keywords.mjs` 的汇总行为准）。

未执行面（不得写成已通过）：真实 LLM + ComfyUI 出图、两视口人工实点、整库重建与回滚演练、发布链路核对；
四角色批的现态是——1098 [方案验收](02-需求/1098-四角色预设与调度执行面/1098-四角色预设与调度执行面-方案验收.md)
的「实际／证据／状态」三列由验收棒自报，**本文不背书**；本棒对该文件两次现读之间它被改写（13:06:47 读得 98 行、判据映射表 18 行均有读数；13:09:19 复扫得 73 行、其 §3 分层结果仍把静态判据／编译／单测／运行冒烟四层写成「待执行」），故本文不引它的行数与状态词作本批终态。
文档同步棒自己只复算了 DESIGN §14.4 列出的那几行（V-01…V-07、V-15、V-16 替代口径、V-18、V-19），
V-11…V-14 一类需要往源码注红的反向证据臂**本棒未跑**（本棒禁改 `.ts`）。同一文件内部自相矛盾：文档头「状态」字段与其
§5 第 1 条都写「验收计划／待实现批执行后填写」，而 §2 判据映射表已填读数——属该棒的面，本棒只登记不代改。座位下拉的条目运行期读数仍未取（1098 时点为 12 条目，1107 后现读 15 条目；1107 D-10 明确真机两视口走查**未执行**）（该句为 2026-12-15 时点，保留；**2026-12-16 终态轮翻正**＝1107 的座位下拉条目运行期读数已由独立验收棒在真机两档（1320×860 与 1280×720）取到，逐条见 `02-需求/1107-会话模式角色扩展/1107-会话模式角色扩展-方案验收.md` §5.1 行 T-04，该批判 PASS 并已随提交 `1358647`／`7412695` 入库；仍欠的是原拟两档视口 1280×800／1440×900 与「会话模式」页分组显示 7／8 的读数）；**2026-12-15 现态**：渲染层只在设置面只读消费 `callablePresets`（1105 会话模式页与 1106 AUTH-3 设置智能体页只读段），座位下拉仍不展示（见 §7 的 `GAP-10`）。

## 10. 文档维护约定

1. 本文只写**当前态**：某需求上线即改本文对应行，不留「计划中」的旧断言；确需保留历史判断，写成日期注并给复算命令。
2. 新需求一律先在 `docs/02-需求/{需求号}/` 出五件套（见 `.agents/skills/new-requirement-five-piece/SKILL.md` 与 `.agents/skills/five-piece-writing-standard/SKILL.md`），收口后把结论回填本文，需求目录本身按批次清理进 git 历史。
3. 过程性内容（逐轮取证、批次判定、命令输出、截图）不进本文，也不回仓；需要说明结论时给可复算命令。
4. 本文引用源码一律「路径 + 符号名」，禁止 `路径:行`；改码导致行号位移不得让本文转红。
5. 计数写在本文里就是断言：改动 `HARNESS_PLUGIN_IDS`、`AGENT_PRESET_MANIFEST`、`BUILTIN_SKILL_SPECS`、`SCHEMA_VERSION`、表数、档位数的同批必须复算并就地更新本文与 `AGENTS.md`。
6. 行为约束与架构标准见 [../AGENTS.md](../AGENTS.md) 与 `.agents/skills/harness-agent-architecture/SKILL.md`（以 DSH 智能体工程架构为对照基准）。
7. **术语映射（2026-12-16 更名批）**：产品的「会话模式」概念统一更名「**Agent 预设**」，说明性名词＝「**专项能力智能体**」。本条是现态面的改名词表；历史需求目录与已入库轮次的原文按旧词照录（`docs/02-需求/1105-会话模式落地`、`docs/02-需求/1107-会话模式角色扩展` 不改名）。

   | 面 | 旧形制 | 现形制 |
   | --- | --- | --- |
   | 界面词（六语） | 会话模式／會話模式／Session modes／セッションモード／세션 모드／Sitzungsmodi | Agent 预设／Agent 預設／Agent presets／Agent プリセット／Agent 프리셋／Agent-Presets |
   | 设置导航 `id` | `session-modes` | `agent-presets` |
   | 页头词条段 | `settings.nav.sessionModes`／`settings.sessionModes.*` | `settings.nav.agentPresets`／`settings.agentPresets.*` |
   | 分组键与值 | `groups.sessionMode`（zh 值「会话模式（角色）」） | `groups.rolePreset`（zh 值「专项能力智能体」） |
   | 设置页组件 | `SettingsSessionModesPanel.tsx` | `apps/desktop/src/renderer/src/components/settings/SettingsAgentPresetsPanel.tsx` 的 `SettingsAgentPresetsPanel` |
   | 分层纯函数模块 | `apps/desktop/src/shared/sessionModes.ts` 的 `sessionModeGroupsOf`／`isSessionModeDescriptor` | `apps/desktop/src/shared/agentPresets.ts` 的 `agentPresetGroupsOf`／`isRolePresetDescriptor`（判据不变：`callablePresets` 非空） |
   | 测试 id | `session-modes-*`／`session-mode-row-<id>` | `agent-presets-*`／`agent-preset-row-<id>` |
   | 定向套件文件 | `apps/desktop/tests/domain/session-modes-groups.test.ts`／`apps/desktop/tests/renderer/settings-session-modes-dom.test.tsx` | `apps/desktop/tests/domain/agent-presets-groups.test.ts`／`apps/desktop/tests/renderer/settings-agent-presets-dom.test.tsx` |

   三个邻近概念**不随更名改动**：会话态（`apps/desktop/src/renderer/src/workspace/composerModes.ts` 的 `AgentFormMode`，六语 `settings.agents.defaultMode*` 与 `apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx` 的 `composer.addMenu.modeGroup`）、会话链（`sessionShape`，词条 `settings.agentPresets.metaSessionShape`）、模型层的会话选择（`apps/desktop/src/renderer/src/services/models.ts` 的 `selectSessionModel` 与 `host/src/main/model-connection-store.ts` 的 `sessionModels` 字段）。协议与持久化面零改动：描述符本就是 `AgentPresetDescriptor`／`presetId`，默认座位仍存 `defaultSeat`（`apps/desktop/src/renderer/src/services/agent-context-prefs.ts` 的 `DEFAULT_SEAT_FIELD`），`SCHEMA_VERSION` 未抬、无迁移。跨包注释面（`packages/harness-agent`、`packages/harness-protocol` 与 `docs/CONTRACTS.md`）按裁定不在本批改名范围。
   复算（2026-12-16 现读）：`grep -rn "sessionModes\|session-modes" apps/desktop/src apps/desktop/tests` 只命中 `apps/desktop/tests/renderer/settings-modes-retired.test.tsx` 的「上一代名已退场」锁四行，`apps/desktop/src` 面 0 命中；`grep -rn "会话模式" apps/desktop/src` 的 6 行命中全是注释里的「原称」溯源句与 `SettingsScreen.tsx` 导航项 `keywords` 的搜索同义词（搜「会话模式」仍能命中该项，属有意保留）。
   **现态更正（2026-12-17，1114 D-01 形态轴整面退场）**：上面这句「三个邻近概念不随更名改动」的**会话态那一支已不再成立**——`apps/desktop/src/renderer/src/workspace/composerModes.ts` 与 `apps/desktop/src/renderer/src/workspace/composerMode.ts` 两件随该轴删除（复算 `git status --porcelain apps/desktop/src/renderer/src/workspace/` 现读两枚 ` D`），其 `AgentFormMode`／`COMPOSER_MODES`／`defaultableComposerModes` 与六语 `settings.agents.defaultMode*` 十二枚、`composer.addMenu.modeGroup` 一并退场（复算 `grep -rn "modeGroup" apps/desktop/src` 现读 0 命中；该目录只剩承载归属轴的 `apps/desktop/src/renderer/src/workspace/composerOwnership.ts` 的 `FREE_COMPOSER_OWNERSHIP`）。另两支现文仍为真、未被连带删除：会话链＝`packages/harness-protocol/src/index.ts` 的 `AgentPresetSessionShape`（值域 `'plan' | 'free-create'`）配词条 `settings.agentPresets.metaSessionShape`；模型层会话选择＝`apps/desktop/src/renderer/src/services/models.ts` 的 `selectSessionModel` 与 `host/src/main/model-connection-store.ts` 的 `sessionModels`。逐枚删除面与其代价见 [1114 方案验收](02-需求/1114-预设Agent对话链与章节落盘/1114-预设Agent对话链与章节落盘-方案验收.md) §4 改判 4。
   残余面（2026-12-16 现读登记，**本批不改**）：① `docs/ARCHITECTURE.drawio` 的 5 处标签仍写「会话模式」（复算 `grep -c "会话模式" docs/ARCHITECTURE.drawio` 现读 5），未随更名改的理由＝该框图无渲染核证手段（1107 终态验收已登记「`docs/ARCHITECTURE.drawio` 的渲染视觉未核」），固定宽度框改长词有溢出风险，且这五处是「用户面模式／角色」的概念叙述而非任何页面标识符；② 邻近轴的六语词形分叉未闭合——「会话态」轴 zh 写「会话态」、en 写 `Default session mode`（`settings.agents.defaultModeLabel`，与刚让位的旧概念词形撞车）、ja／ko／de 写 セッション状態／세션 상태／Sitzungsstatus；「默认座位」一族 `settings.agents.defaultSeat*` 在更名批只翻了 zh-CN／zh-TW 两面（「Agent 预设／Agent 預設」），en／ja／ko／de 当时现文仍是 session role 族词（`Default session role…`／`既定のセッション役割`／`기본 세션 역할`／`Standard-Sitzungsrolle`），属 1107 §6 第 3 条登记的同一枚分叉换形、**未闭合**，统一与否另批裁定。**该分叉已于同日 B-4.2 闭合（2026-12-16，用户裁定＝「四语全翻 Agent 预设族」且「形态轴 `defaultMode*` 保持不动」）**：en／ja／ko／de 各四串（`defaultSeatTitle`／`-Label`／`-Note`／`-Stale`，共 16 串）翻成 `Default Agent preset…`／`既定の Agent プリセット`／`기본 Agent 프리셋`／`Standard-Agent-Preset`，其余五串（Reset／Effective／SourceWorkspace／SourceBuiltin／Builtin）不含轴名故不动；`settings.profile.role`（账号角色）与会话态轴不在射程。判据＝`apps/desktop/tests/renderer/settings-agents-callable-dom.test.tsx` 新增用例「六语座位轴词形与本语「Agent 预设」页名同族，形态轴不串入」——词形从本语 `settings.agentPresets.title` 小写去尾 `s` 派生，要求落在 `defaultSeatLabel` 内且不落在 `defaultModeLabel` 内，六语 6/6 成立；注入红证＝把 en 的 label＋stale 一并翻回 session role ⇒ `Tests 1 failed | 11 passed`（只有该枚红，1107 的 stale 同轴锁因两串同时翻而仍绿），还原后 `en-US/desktop.json` md5 与注前 `78fcecf2…` 逐字节全等。同批另在 `docs/02-需求/1107-会话模式角色扩展/1107-会话模式角色扩展-前端对接文档.md` 的默认座位词条行就地加注，1107 该件里「其余四语写 session role 族词」的现态句按 B-4.2 后的盘面翻正。

8. **座位面收敛（2026-12-16 行为修正批）**：输入区的智能体下拉只列**预设**，其余条目与派生界面整体退场。用户诉求原话＝「这里预期希望只出现预设智能体，其他都不需要了」＋「之前的子智能体，现在的 skill 技能，只作为预设 Agent 调用」。本条是现态口径的唯一落点，`REQ-G-14`／`GAP-09`／`OPEN-08` 的日期注都指回这里。

   | # | 裁定（逐项取推荐档） | 落点 |
   | --- | --- | --- |
   | S-1 | 下拉只列**启用中且可用**的预设行；**［2026-12-17 1114 Q-01 翻正］** 原「『预设』这层取设置页同一判据＝声明了非空可调集（`isRolePresetDescriptor` ⇔ `callablePresets` 非空），8 枚资产子智能体不再作座位」已按裁定退场——目录内 15 枚全部可落座，`isRolePresetDescriptor` 只剩设置页 `agentPresetGroupsOf` 的分组一处用途（S-5 的那句原话由「只作为预设 Agent 调用」改读为「默认可被预设调起，但不因此失去座位」） | `apps/desktop/src/shared/agents.ts` 的 `selectableAgentEntries`（`enabledAgentEntries` ∧ `available`）是唯一名单源，同时喂 composer 下拉、视图夹取与设置页默认位选项（**1112 改面**：设置侧的消费点不再是「智能体管理」页的下拉，而是 `apps/desktop/src/renderer/src/components/settings/SettingsAgentPresetsPanel.tsx` 的卡网格；卡网格仍只渲染专项能力组，与座位取值域自本批起**分叉**） |
   | S-2 | `自动（按需求）` 与 `直接生成（不归属智能体）` 两枚非预设腿整体退场：删 `AGENT_SEAT_AUTO`／`AGENT_SEAT_GENERATE` 两枚哨兵、六语 `composer.routing` 整组、来源徽章三枚与工具位下拉 | `free` 直调链本身仍在位（`apps/desktop/src/renderer/src/workspace/composerModes.ts` 里 `runsAgent: false` 那一行，由自定义技能／归档导入／附件参考图轮消费），只是**不再由座位选**——推翻 1094／1095 的座位归属轴口径，就地加注 |
   | S-3 | 没设默认预设时的初始座位＝名单首枚（名单已按 S-1 只剩预设，故「首枚」是内置清单里第一枚**预设**，不是第一枚智能体） | `apps/desktop/src/renderer/src/workspace/agentRouting.ts` 的 `AgentSeatState`（`preset \| loading \| unavailable`）与 `resolveAgentSeat` 的 `stored ?? (locked ? null : selectableIds[0] ?? null)` |
   | S-4 | 文档档位＝行为修正批：改码＋测试＋门禁，不新建需求号，只在入闸文档就地翻正并加日期注 | 本条与 `REQ-G-14`／`OPEN-08` 的注；`docs/02-需求/` 下 1098／1100a／1101a／1102／1107／1108 各批的原文按当时态照录；`docs/design-preview/1094-会话输入区交互重构-设计预览.html` 与 `docs/design-preview/1101-四身份交互与会话链-设计预览.html` 两张已签样线框里的「自动」／「直接生成」条目同属当时态，本批不重画签样 |
   | S-5 | 技能轴改挂预设：子智能体／技能只作为预设 Agent 的调用面（`callablePresets` → `dispatch_agent`），座位不再暴露技能位；直调腿保留但不由座位选 | `apps/desktop/src/renderer/src/components/WorkspaceView.tsx` 的 `clampSkillSlot` 与两处重置承担越界自愈 |
   | S-6 | 工具位下拉退场，本轮工具面由**附件**给出：挂参考图即把该轮换成正向编辑轮并显式说明一行 | `apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx` 的 `roundEdit`（附件非空且非自定义／非归档 ⇒ `mode: roundEdit ? 'edit' : mode`）与词条 `composer.agentSeat.directRound`；`FREE_SKILL_IDS` 闭集仍是 `t2i`／`edit` |

   三件**残余**（本批不静默）：① 关键词分派算法仍在位但**已无生产消费方**——`apps/desktop/src/renderer/src/workspace/agentRouting.ts` 的 `resolveAgentRouting` 只被 `apps/desktop/tests/renderer/agentRouting.test.ts` 与 `scripts/check-agent-keywords.mjs` 的规则镜像读到，故该闸门的 C-09a…C-09e 复算的是「若恢复自动分派即应成立」的词表面，不再描述界面上生效的行为，`docs/news/02-子智能体身份与调度矩阵.md` §4.1 的「现状的自动分派刻意是同步字符串匹配」句自本批改口（该句已就地加注）；② `apps/desktop/tests/**` 不在任何 tsconfig 的 include 面内，`npm run typecheck` 看不见夹具里的死属性（本批从 10 份用例里剥掉的 `onModeChange: vi.fn()` 即属此类），该面靠脚本剥离＋逐件 md5/EOL 现读核，不声称闸门覆盖；③ `workspace.draft.direct` 一类草稿死键在本批开始前 HEAD 就已无消费方，属存量面，本批只登记不顺手清。

   复算（2026-12-16 现读，座位数那半句已被 1114 Q-01 翻正、见下）：`grep -rn "AGENT_SEAT_AUTO\|AGENT_SEAT_GENERATE" apps/desktop/src` 只剩 `WorkspaceView.tsx` 里一句过去式溯源注释；`grep -rn "composer-seat-badge\|composer-tool-select" apps/desktop/src` 与六语 `workspace.json` 的 `composer.routing` 组均 0 命中；`grep -rn "toolTitle" apps/desktop/src/renderer/src/locales` 0 命中（`agents.free.toolTitle`「出图工具」随工具位下拉六语同删，`agents.free` 只剩 `organize`）；`grep -n "roundEdit" apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx` 命中附件判定与提交两处。分组的复算口径：内置清单 15 枚里可调集非空者 7 枚（`grep -c "callableOverride: \[" packages/harness-agent/src/identity.ts`＝7、`grep -c "callableOverride: null,"` 同文件＝8），当时两枚骨架 kit 都把 `available` 硬编码为 `true`，故座位数＝分组前的 7。**［2026-12-17 1114 Q-01 翻正］** 座位取值域已放开到 15 枚：`grep -c "id: 'agent-" packages/harness-agent/src/identity.ts`＝15 即下拉行数的目录上限（启停记录只作减法），7／8 两组之差现在只解释设置页卡网格与「谁可被调起」；该行原记「真机下拉读数也是这 7 行」是 2026-12-16 的真机读数、照录不回写，放开后的真机条目走查**未执行**，判据暂由 `apps/desktop/tests/renderer/seat-forms.test.tsx` 的「真实目录逐枚进座位下拉」例（按内置清单现读枚数、断言行数等长且资产行逐枚在场）与 `apps/desktop/tests/renderer/agent-palette.test.ts` 的「1114 Q-01」组承接。
9. **默认值面归属（2026-12-16 1112 批，代码与文档已入库）**：设置中心「智能体管理」页不再承载任何默认值写入口——「本工作区默认会话态」小节**撤销**（用户口径＝它源自对「会话态」轴的理解偏差，不是搬家，判据随 R-01 作废）、「本工作区默认 Agent 预设」只留「Agent 预设」页的卡上「设为默认」与页头「恢复内置默认」（重复入口退场）、「默认授权档位」段整段**移挂**到「通用」页（`apps/desktop/src/renderer/src/components/settings/SettingsAuthTierSection.tsx` 无 props、组件本体一字未改，只换挂载方）。数据面零迁移：`ws.<id>` 的 `defaultMode`／`defaultSeat` 两字段形状与 `soforge.authRunTier` 未动，已存值继续按链解析。五件套见 [1112 需求清单](02-需求/1112-智能体管理页默认值面收敛/1112-智能体管理页默认值面收敛-需求清单.md)。

   三条**后果与残余**（本批不静默）：① `settings.agents.default*` 22 枚里 **21 枚孤儿**（`defaultMode*` 全 12 枚 ＋ `defaultSeat*` 除 `defaultSeatReset` 外的 9 枚）× 六语＝126 串失去界面消费点，按 1112 方案评估 D-04 登记保留、删除另批；② `apps/desktop/src/renderer/src/services/agent-context-prefs.ts` 的 `writeWorkspaceDefaultMode` 自此**零生产调用点**，`apps/desktop/src/renderer/src/workspace/composerModes.ts` 的 `defaultableComposerModes` 与 `apps/desktop/src/renderer/src/workspace/composerMode.ts` 的 `hasWorkspaceDefaultMode` 只剩表内自检与门面再导出（读侧链按 R-04 保留，不删写侧函数＝1112 D-05）；③ 曾设过工作区默认会话态的用户，其值**仍生效但界面不再显示、也不提供撤销位**，是否给「通用」页加只读明示位待用户单独拍板（1112 方案评估 §6 第 2 条）。

   复算（2026-12-16 现读）：`grep -n "settings-default-mode\|settings-default-seat\|SettingsAuthTierSection\|defaultableComposerModes" apps/desktop/src/renderer/src/components/settings/SettingsAgentsPanel.tsx` 0 命中、该件 410 → 143 行（`wc -l`）；`grep -n "<SettingsAuthTierSection" apps/desktop/src/renderer/src/components/settings/SettingsGeneralPanel.tsx` 命中挂载一处；逐键孤儿复算＝在 `apps/desktop/src`、`host/src`、`core`、`packages` 的 `.ts?(x)` 全文（366 文件）里查 `settings.agents.<key>`，存活仅 `defaultSeatReset` 一枚（消费点＝「Agent 预设」页撤侧）。判据面＝`apps/desktop/tests/renderer/auth-tier-composer-dom.test.tsx` 的源码装配锁（挂载同屏形制下 testid 命中不分辨页面，故不用 DOM 命中判归属）＋ `apps/desktop/tests/renderer/settings-agents-callable-dom.test.tsx` 与 `apps/desktop/tests/renderer/composer-mode-inject-dom.test.tsx` 的退场锁；旧判据件 `apps/desktop/tests/renderer/settings-default-mode-dom.test.tsx` 已删（`docs/` 内仍有 14 处指向它的历史轮次引用，按当时态照录）。

   **现态更正（2026-12-17，1114 D-01 形态轴整面退场）**：本条登记的「12 枚 `defaultMode*` 孤儿按 D-04 保留、删除另批」已在 1114 兑现，上面三段里以 2026-12-16 盘面写的计数与判据件因此部分过期——① 六语 `settings.agents.defaultMode*` 12 枚已随形态芯片菜单行删除（复算＝逐语 `settings.agents` 里 `default*` 键数由 22 枚降至 **10 枚**，十枚全属 `defaultSeat*` 族；唯一界面消费点仍是 `apps/desktop/src/renderer/src/components/settings/SettingsAgentPresetsPanel.tsx` 的 `settings.agents.defaultSeatReset`，其余九枚仍是只有六语词形锁读到的孤儿）；② 残余 ② 的那半枚写侧链**已无定义**——`writeWorkspaceDefaultMode`／`readWorkspaceDefaultMode`／`resolveEffectiveMode`／`hasWorkspaceDefaultMode`／`defaultableComposerModes` 在 `apps/desktop/src` 面只剩注释与退场锁里的字面，`apps/desktop/src/renderer/src/services/agent-context-prefs.ts` 的工作区行形状收窄为 `{ defaultSeat: string }`，盘上历史 `defaultMode` 键不改写、零消费；③ 残余 ③ 那条「曾设过默认会话态的用户值仍生效但界面不显示」的口径连带作废——链已删，该值只剩死数据，「是否在通用页加只读明示位」不再有待拍板对象；④ 复算段里点名仍在的判据件 `apps/desktop/tests/renderer/composer-mode-inject-dom.test.tsx`／`composer-mode-menu-dom.test.tsx`／`composer-mode.test.ts` 三件已在 1114 删除，退场判据迁到 `apps/desktop/tests/renderer/free-mode-gate.test.ts` 的死标识符与死键锁。逐枚清单与四处断言删除的取舍见 1114 方案验收 §4 改判 4（该件链接在本节第 11 条，不重复登记）。

10. **输入区档位入口常驻与草稿层（2026-12-16 1113 批，代码随 `789e763` 入库、五件套同批补）**：草稿态（无会话标识）不再是「三档入口整枚缺席」——`WorkspaceComposer.tsx` 撤掉 `{authTierSessionId ? (` 那道自 1097 落码批 `640c9b4` 起一字未改的渲染闸，芯片常驻工具位（真机取证定性为既有设计、非回归：草稿态 `[data-testid="auth-tier-chip"]` 全文档 0 命中且 `.composer-tools` 的 `scrollWidth == clientWidth`，排除裁切）。落点取用户拍板的**随会话带走**：生效链由四层增至五层（`draft` > `session` > `workspace` > `builtin` > `registry`），`draft` 只活在本进程内存、不产生任何 `soforge.authRunTier` 盘上行；转交点在 `WorkspaceView.tsx` 的 `ensureActiveSession()` 内、`setActiveSessionId(session.id)` 之后紧接一枚 `promoteDraftTierTo(session.id)`，转交后按既有会话档语义落 `session.<id>` 行；回收复用四条既有复位腿，不新增腿。D-03 刻意**不**把草稿层插进 `resolveEffectiveTier`：设置页、两枚 prune、`syncAuthTierMirror` 三类默认层消费方共约 15 处既有断言的解析结果一字不变（本批回归面＝`auth-tier-storage`／`auth-tier-scope-mirror-r36`／`auth-tier-host-mirror-reset` 三件未改判据即通过）。

   两条**后果与残余**（本批不静默）：① `docs/REQUIREMENTS.md` 的 `REQ-U-05` 那句「输入框内不留芯片」是 1076b 时点用词，现态输入框工具位常驻的是**档位芯片**（1097 起有会话时、1113 起无条件）与规划开关，该行的原判据射程不含档位芯片——按当时态照录、本条作现态对照，不改写 `REQ-U-05` 现文；② 两条未拍板口径登记在 1113 方案评估 §6＝Q-01 未被消费的草稿档跨会话粘滞（切到已有会话不清草稿层）、Q-02 工作区指针移动时镜像腿不读草稿层（界面显示草稿档而外部链回默认档，方向 fail-closed）。另端到端真机链路（草稿档 → 该轮外部技能应答）**未执行**＝登录门与临时档案无工作区绑定，现只由服务层转交例 + V5-05 装配锁证明「这一步在位」。

   复算（2026-12-16 现读）：`grep -c 'authTierSessionId ? (' apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx` = 0；`grep -c 'promoteDraftTierTo(session.id)' apps/desktop/src/renderer/src/components/WorkspaceView.tsx` = 1；`grep -n 'let draftTier' apps/desktop/src/renderer/src/services/auth-tier-prefs.ts` 命中草稿层一处；六语 `authTier.menu` 键数 26（复算＝Node 逐语 `Object.keys` 取 `authTier` 段）。判据面＝`apps/desktop/tests/renderer/auth-tier-composer-dom.test.tsx`（36 例，含 1113 新增 describe 5 例）+ `apps/desktop/tests/renderer/composer-plan-toggle.test.tsx` 的工具条索引锁（「+ → 芯片 → 规划开关」）+ `apps/desktop/tests/renderer/auth-tier-storage.test.ts` 的键数与术语族锁；`node scripts/contract-snapshot.mjs --check` 零 diff＝本批零协议扩面。

11. **预设 Agent 对话链与章节落盘（2026-12-16 1114 批立项，五件套已入库；2026-12-17 部分落码待收口）**：用户原话「所有的预设智能体，都必须具备基础的AI对话能力……会话态不再有创作模式和分析模式，这些都是之前的理解误差做出来的东西」立为需求 [1114](02-需求/1114-预设Agent对话链与章节落盘/1114-预设Agent对话链与章节落盘-需求清单.md)，四包并号施工（形态轴全退场／多轮上下文／对话呈现与流式／章节写盘）。2026-12-17 现读：第一包与第三包已落码（协议／执行器／渲染层／六语四面退场 + 流式与推理两道分离 + 正文气泡与思考区 + 共享 `MarkdownLite`）；**第二包（轮次会话事件与宿主历史重建）亦已落码**——`packages/harness-domain/src/session-projection.ts` 的轮次支、`host/src/main/session-turns.ts` 的写读两腿、`packages/harness-agent/src/executor.ts` 的历史入参，上限走统一配置 `config/config.yaml` 的 `agent:` 段，用例臂有当批读数、**真机两轮问答臂仍记未执行**（本机无应答模型端点）；第四包（工作区章节写盘与 `agent-novelist` 改造）**亦已于 2026-12-17 第四轮落码**——纯校验件 `packages/harness-tool/src/workspace/article-write.ts`、宿主端口 `host/src/main/workspace-article.ts` 的 `stage`／`commit` 两段、`packages/harness-runtime/src/runtime.ts` 的 `writeWorkspaceArticle` 管道入口，与 `packages/harness-agent/src/identity.ts` 里 `agent-novelist` 末步新增的 `tools: [WORKSPACE_WRITE_TOOL_ID]` 声明；确认粒度取 §8 `OPEN-12` 的裁定（`policy: 'ask'`＝每枚文件一次），落点形制为 `outputs/articles/<章题>.md` 且**无 `<作品名>` 层**（该命名层偏差登记在 1114 实施方案 §7，需要作品名须先裁定「作品名从哪来」）。**残余一面按现态点名**：写盘相对路径只进工具结果文本，渲染层没有消费步骤 `content` 的呈现位，故「卡片回显路径」与「取消态列出已写路径」两半未落码（见 1114 方案验收 §4 残余 9）。逐条读数与未执行面见 [1114 方案验收](02-需求/1114-预设Agent对话链与章节落盘/1114-预设Agent对话链与章节落盘-方案验收.md) §2／§3；`OPEN-11`／`OPEN-12` 均已裁定（见 §8 同两条）。

   三条**现读事实**决定本批形状：① 「对话能力」缺的是呈现腿而不是执行腿——模型每轮文本已写进步骤快照的 `output`（`packages/harness-agent/src/loop.ts` 的 `completionOutputOf`），但 `apps/desktop/src/renderer/src/workspace/agentCard.ts` 的 `stepDocsOf` 只映射到 `callIndex`、把 `output` 整块丢弃；② 更硬的阻塞是**一次运行看不见上一次运行**（`runAgentLoop` 的消息每次从两条起步，`AgentRunInput` 无历史字段），故「追问后接住」在现盘结构下不成立，本批把轮次补成 `session_events` 的一等事实再按 `sessionId` 重建历史；③ 形态轴退场**不需要抬 `SCHEMA_VERSION`**——`host/src/main/workspace-db.ts` 的 `agent_runs` 建表段无 `mode` 列，形态只活在 `input_json` blob 里。

   同日第二轮追加确认「所有预设是否都流式、正文是否有美观的 Markdown 排版」，两条现读答案都是**否**：④ 流式射程是 0／15——`packages/harness-llm/src/openai.ts` 从不发 `stream: true`，且执行面分两条链（`packages/harness-agent/src/executor.ts` 按 `preset.descriptor.sessionShape === 'free-create'` 分流，14 枚走 `runAgentLoop`、只有 `agent-artist` 走 `packages/harness-agent/src/free-create-chain.ts`），只给循环链加增量回调会让一枚静默不流式而既有全链路用例仍绿；⑤ 排版面现仓只有一处——`apps/desktop/src/renderer/src/components/workspace/SessionPlanCard.tsx` 的 `PlanMarkdown`（四种行级形制、头注自陈「不引入渲染库」），`soforge-design@0.3.0` 的组件导出不含 Markdown 件，故正文的 `#`／`**`／代码围栏会原样裸露。据此立 R-13／R-14，决策 D-12（把 `PlanMarkdown` 抽成共享件加宽九类形制、**零新增运行时依赖**）与 D-13（两条链各配一组用例与真机逐枚读数）。

   本批的契约面越红线第 4 条「字段只增不删」，已按 `AGENTS.md` 第 6 节向用户取到显式授权（全退场：协议＋执行器＋渲染层＋六语＋连带用例面），并要求同批改写红线第 4 条那句形态轴例外表述与 `docs/CONTRACTS.md` 形态轴节。**原记「待拍板阻塞」两条已于 2026-12-17 均由用户裁定**＝§8 的 `OPEN-11`（座位放开，取「放开到目录内全部 15 枚」）与 `OPEN-12`（多章写盘确认粒度，取「逐枚文件一次确认」），故 I-03 的放开面与 I-09 的确认粒度都不再阻塞；仍未拍板的是本文 §8 `OPEN-13`（历史轮数与字符上限的冻结数值，当前落盘取保守默认 6 轮／8000 字符）；判据面 AC-01…AC-22 的分层读数见同目录方案验收，其中**依赖真机模型应答的每一臂仍记「未执行」**。


## 11. 关联文档

| 文档 | 内容 |
| --- | --- |
| [ARCHITECTURE.md](ARCHITECTURE.md) | 现行架构：分层、插件清单、宿主投影、数据与引擎、门禁 |
| [CONTRACTS.md](CONTRACTS.md) | 契约事实源：MCP 四工具、错误分类、方法与事件、IPC 投影、隔离与安全 |
| [DESIGN.md](DESIGN.md) | UI 设计规范要点：三主题、语义令牌、组件宿主、视口验收基线 |
| [AI-CONSTRAINTS.md](AI-CONSTRAINTS.md) | `AGENT.md` / `SKILL.md` 的位置、frontmatter、固定章节与门禁 |
| [DESIGN-AGENTS-SKILLS.md](DESIGN-AGENTS-SKILLS.md) | 智能体与技能职责设计、横切关注点归属与缺口清单 |
| [README.md](README.md) | 文档索引与阅读顺序 |
