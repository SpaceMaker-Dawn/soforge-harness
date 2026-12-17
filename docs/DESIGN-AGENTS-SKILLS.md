# 智能体与技能职责设计

> 本文件定义 SoForge Harness 中「智能体（agent）」与「技能（skill）」的职责边界、判定规则与缺口清单。
> 与代码冲突时以代码为准，并同批修正本文件；字段与契约的事实源仍是
> [CONTRACTS.md](CONTRACTS.md) 与 `packages/harness-protocol`。
> 架构层面的三轮评审（`ARCHITECTURE-REVIEW-2026-12-02` / `-12-03` / `-12-06`，下称「评审」）已清理出仓，
> 按 `git log --oneline -- 'docs/ARCHITECTURE-REVIEW-*'` 回溯；本文引用的 `R-` / `A-` 编号是其发现清单，
> 结论已并入本文与 [REQUIREMENTS.md](REQUIREMENTS.md)。
> **术语提示（2026-12-16 更名批）**：本文沿用的「会话模式／会话模式角色」是 1098／1105／1107 各批的当时用词，
> 该概念现称「**Agent 预设**」（说明性名词＝专项能力智能体），设置中心对应页为
> `apps/desktop/src/renderer/src/components/settings/SettingsAgentPresetsPanel.tsx`（原 `SettingsSessionModesPanel.tsx`）；
> 完整改名词表与不随更名的邻近概念（会话态／会话链／模型层会话选择）见 [REQUIREMENTS.md](REQUIREMENTS.md) §10 第 7 条。
> **形态轴退场提示（2026-12-17，1114 D-01）**：本文与历史批次里以「现状」口吻写的**形态／载荷判定面已随形态轴整面退场**——
> `packages/harness-agent/src/run-modes.ts`（`AGENT_RUN_MODES`／`AGENT_RUN_MODE_SPECS`／`AgentRunPayloadField`）与
> 渲染层 `apps/desktop/src/renderer/src/workspace/composerModes.ts`／`composerMode.ts`（`COMPOSER_MODES`／`InternalComposerMode`／
> `ComposerPayloadField`／`requiresPayload`）四件均已删除，六语 `settings.agents.defaultMode*` 与输入框形态芯片同批退场。
> 现行唯一判定源＝预设描述符的 `payloadRequired`（`packages/harness-agent/src/identity.ts` 声明、
> `packages/harness-agent/src/executor.ts` 的 `validateInput`，空载荷统一拒因是 `PAYLOAD_REQUIRED_ERROR`），
> 载荷文本位只剩 `AgentRunInput` 的 `instruction`（会话写入位）与 `chapterText`（历史位）。
> 下文仍写 `requiresPayload` 两口径不一致的段落属**当时态描述**，按 1114 改判照录不重写；
> 逐枚清单见 [REQUIREMENTS.md](REQUIREMENTS.md) §10 第 9 条的现态更正与 1114 方案验收 §4 改判 4。
> 本文的历史轮次叙述按当时用词照录，不做批量改名。

## 1. 目的与效力

本仓的「谁负责什么」散落在注释、五件套与 AGENTS.md 的判据里，缺一份可被人和新代理同时读懂的职责表。
本文补的就是这一层，具体回答四个问题：

1. 一个智能体能做什么、不能做什么，十五个内置智能体各自负责到哪一步（2026-12-14 前为八个，1107 前为十二个）；
2. 一个技能负责哪一段，`t2i`/`edit`/`archive`/自定义技能与 `comfy.*` 工具的分界；
3. 权限、确认、重试、取消、持久化、审计这些横切职责落在谁身上；
4. 新增智能体/技能/工具时按什么规则决定落到哪一层。

本文是**职责定义**，不是需求文档；不引入新能力，也不改变任何线上契约。

**2026-12-14 起的一条例外（只指本节新增面，不改动上文那句效力）**：§5.11–§5.17 与 §12 的
`G-09`／`G-10`、§13.4、§14.2／§14.3 的「四角色批」条款，写入时是**未落码的设计预案**，来源是
`docs/news/01-产品定位与四角色职责.md` §4 的四张角色表与
`docs/news/02-子智能体身份与调度矩阵.md` §2 的调度矩阵（两份都是**口径层对外稿**，编号写在本文时一律带文档名，
如「`docs/news/01` §7 的 D-01」，避免与本文 §4 的工程角色编号混轴）。预案只描述形状、判定与改动面，
不声明任何现状。

> **该例外的后半句已作废（2026-12-14 本批落码后现态同步）**：原文接着写「§5.1 的总表仍只列**现状的 8 个**内置智能体，
> `AGENT_PRESET_MANIFEST` 现值也仍是 8 条」——旧口径保留在此，但不再成立。现读
> `grep -c "^    id: 'agent-" packages/harness-agent/src/identity.ts` = **15**（1102 起记录序即清单序，`presets/index.ts` 不再含字面条目；该命令在 1098 落码后取到 12、1107 尾追加三枚会话模式角色后取到 15），§5.1 总表已按 §13.1 第 7 条补四行。
> §13.4 与 §14 自此读作**施工工单与验收计划的历史文本**（其中「现读 8／现读 30」一类是写入当时的读数，
> 不随增员回改，复算命令原样给出）；本文对**现状**的陈述以 §3／§5／§12 的现态行为准。
> 需求条目、状态与待拍板以 [REQUIREMENTS.md](REQUIREMENTS.md) §5.2 的 `REQ-G-10`…`REQ-G-16` 与 §8 的
> `OPEN-05`…`OPEN-10` 为准。

## 2. 术语消歧：三个「skill」与两个「agent」

同一份仓库里，「agent」和「skill」各有两种含义，混用会直接导致改错层：

| 术语 | 指什么 | 落位 | 变更门槛 |
| --- | --- | --- | --- |
| 产品智能体（agent preset） | 运行期自主循环 + 能力面/配置声明，如 `agent-ecommerce` | `packages/harness-agent`（`presets/` + `agents/<short>/AGENT.md`）+ `host/src/main/harness-agent-host.ts` | 新增插件 id、更新本文件与 bundle |
| 仓库 AI 代理（AGENTS.md 的「你」） | 在本仓写代码的 AI 的协作约定 | `AGENTS.md`、`.agents/skills/` | 维护者评审 |
| 产品技能（skill） | 单次生成能力：`t2i`/`edit`/`archive`/`custom-*` | `packages/harness-skill`（声明词表）+ `packages/harness-runtime/src/skills.ts`（目录/执行） | 契约影响，需快照 |
| 仓库 AI 技能（`.agents/skills/*`） | 给 AI 代理的流程规范，如五件套工作流 | `.agents/skills/` | 需与当前 checkout 一致（见评审 R-10） |
| 工具（tool） | 可被模型直接调用的能力单元：`image.*` 四个能力工具（`comfy.*` 是宿主侧原语） | `packages/harness-tool`（目录）+ `harness-runtime`（管道） | 不进 MCP，需评审 |
| 产品语境的「四个资深角色」 | `docs/news/01-产品定位与四角色职责.md` §4 的对外身份（剧本统筹·分析 / 剧本统筹·创作 / 原画师 / 网店运营师），各落成**一枚内置预设** | `packages/harness-agent/src/presets/` 与同目录 `index.ts` 的 `AGENT_PRESET_MANIFEST`（形状见本文 §5.11–§5.17） | 旧口径「**未落码**；落码前先对齐…」已随本批作废——现读四枚 id 在清单尾部第 9–12 位，需求侧状态见 `docs/REQUIREMENTS.md` 的 `REQ-G-10`…`REQ-G-16` |

「角色」一词在本文有**两轴**，不得互指：本文 §4 的「七个角色」＝**工程职责分工**（注册表 / 执行器 / 策略 /
网关 / 预设 / 骨架 / 传输），上表末行的「四个资深角色」＝**产品对外身份 → 预设**。二者关系只有一句：
后者是前者「预设」那一行的**具体实例扩充**。引用时必须带轴名（写「§4 的策略角色」或「`docs/news/01` 的角色 4」，
不要裸写「角色 4」——本文 §4 没有编号为 4 的角色，裸写会被读成第 4 行）。

**本文以下「智能体」只指产品智能体，「技能」只指产品技能**；仓库 AI 技能（`.agents/skills/`）是写给维护者代理的流程规范，不参与本文的职责划分。

## 3. 职责分层总表

| 层 | 负责 | 不负责 | 落位 | 失效表现 |
| --- | --- | --- | --- | --- |
| 内核 | 插件生命周期、服务容器、依赖注入、装配计算 | 业务语义、权限、内容 | `packages/harness-core` | 插件 `PENDING` / `degraded` |
| 协议 | 方法、事件、DTO、错误码、校验器；桌面 IPC 投影类型（2026-12-03 起不再承载能力/工作区词表） | 传输实现、能力词表 | `packages/harness-protocol` | 契约漂移、双份定义 |
| 领域 | 生成请求 → ComfyUI 工作流映射、模板、比例、采样默认；能力工具 id 与内置技能声明词表 | 鉴权、IO、编排 | `packages/harness-workflow`（编译/模板/比例/采样默认）、`packages/harness-tool`（工具 id）、`packages/harness-skill`（技能声明）；`harness-domain` 保留工作区类型、提示词预设与会话锁等剩余词表 | 出图错、参数错 |
| 工具 | 模型可直接调用的能力单元：能力标识、名称与描述、入参 schema、策略与可用性 | 工作流编译、确认裁决、限额、审计、编排 | `packages/harness-tool/src/tools.ts` 与 `tool-ids.ts`；执行在 `packages/harness-runtime/src/tool-pipeline.ts` | 能力缺失、绑定错位、`TOOL_UNKNOWN` |
| 运行时 | 技能目录、调用计划、确认、限额、提交与轮询、产物、取消 | 智能体编排、UI | `packages/harness-runtime` | 运行卡住、取消不掉 |
| 智能体 | 预设契约、注册表、执行器、六套骨架工厂 | 生成实现、宿主系统能力 | `packages/harness-agent`（内置 15 份预设，2026-12-14 前为 8 份、1107 前为 12 份；四角色批的 4 枚见 §5.11–§5.14，三枚会话模式角色见 1107 五件套） | 步骤越界、队列阻塞 |
| 宿主 | 系统能力实现、内核装配、IPC/MCP 投影、持久化 | 编排、提示词 | `host/src/main` | 启动失败、通道缺失 |
| 客户端核心 | 领域、端口、应用服务、BFF、协议数据层 | 直接调模型/引擎/库 | `core/` | 多端语义漂移 |
| 客户端形态 | 交互、词条、视觉、降级 | 业务规则 | `apps/desktop` | 无桥/未登录白屏 |

一句话记法：**内核装插件，运行时跑技能，智能体编步骤，宿主给能力，客户端只消费协议。**

## 4. 智能体域的七个角色

| 角色 | 类/文件 | 负责 | 明确不负责 | 失效模式 |
| --- | --- | --- | --- | --- |
| 注册表 | `AgentRegistry` | 聚合预设来源、按 id 去重、解析描述符 | 权限、执行、持久化 | 重名时静默保留先注册者 |
| 执行器 | `AgentExecutor` | 状态机、队列与并发槽、重试/超时、轮次驱动、步骤事件、运行审计 | 生成内容、持有宿主句柄、判许可 | 见评审 R-01/R-07 |
| 策略 | `AgentPolicy` | 运行前校验工作台许可与智能体启停 | 生成、持久化 | 配额/策略钩子悬空（G-03） |
| 网关 | `AgentGateway` | 把 9 类能力收敛为受控方法：当前用户、文本补全、技能调用、读产物、写运行、写步骤、可选步骤回调 `onStep`、审计、受控工具调用 `callTool` | 业务判断、提示词改写（仅做技能参数剥离） | 方法膨胀成「第二个内核」 |
| 预设 | `AgentPreset` | 编译期声明：输入形态、字段词表、步骤、技能、比例、门文案 | 运行时分支、宿主调用 | 路径写错 → 运行期空提示词 |
| 骨架 | `createVisualPreset` / `createCommercePreset` / `createMenuPreset` / `createFurniturePreset` | 一组预设共用的控制流、JSON 契约、重试/超时默认值 | 具体内容词表（由 spec 注入） | 四份重复常量（评审 R-05） |
| 传输 | `agent-ipc.ts`、`mcp.ts` | IPC 投影 9 个通道；MCP **不注册** `agents.*` | 业务逻辑 | 新增通道漏 preload/服务层 |

### 4.1 执行器的职责边界（最容易写歪的一层）

**它负责**：把「计划」解释成状态迁移；保证同一账号同一时刻只有一个执行槽；把取消、超时、重试这些
**与内容无关的可靠性语义**做对；驱动 `runAgentLoop` 自主循环（能力面在循环入口由 `capabilitySurfaceOf` 限定）。

**它不负责**：判断某个提示词好不好、决定用哪个技能、决定生成几张图、决定比例是否合规——
这些由预设能力面/词表限定，运行期由模型在能力面内决定。执行器里出现按 `presetId` 分支的步骤逻辑仍是分层错误；
但**按 preset 声明能力面与提示词**是正确形状（1093 `I-04`：智能体 = 运行期循环 + preset，
preset = 一组能力面与配置的声明）。

**它不能拿到**：`ctx.llm`、`ctx.comfy`、`ctx.store`、`ctx.secrets`。这是本仓最硬的一条红线，
靠 `AgentStepContext` 类型与网关闭包双重保证，新增能力时不得以「方便」为由把句柄透传进步骤上下文。

## 5. 内置智能体职责矩阵

### 5.1 总表

| presetId | 面向场景 | 输入书写面 | 建议调用序列 | 用到的技能 | 技能职责 | 图片数 | 默认比例 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `agent-character` | 角色概念设定 | `analyze`（章节）/ `create`（从零） | 6 步 | `t2i` + `edit` | 主视觉 + 细节 | 1–2 | 3:4 |
| `agent-scene` | 场景概念设定 | `analyze`（章节）/ `create`（从零） | 6 步 | `t2i` + `edit` | 主视觉 + 细节 | 1–2 | 16:9 |
| `agent-monster` | 怪物/生物设定 | `analyze`（章节）/ `create`（从零） | 6 步 | `t2i` + `edit` | 主视觉 + 细节 | 1–2 | 3:4 |
| `agent-weapon` | 武器/道具设定 | `analyze`（章节）/ `create`（从零） | 6 步 | `t2i` + `edit` | 主视觉 + 细节 | 1–2 | 4:3 |
| `agent-vehicle` | 载具/机甲设定 | `analyze`（章节）/ `create`（从零） | 6 步 | `t2i` + `edit` | 主视觉 + 细节 | 1–2 | 16:9 |
| `agent-ecommerce` | 商品详情页配图 | `analyze`（商品资料）/ `create`（需求） | 6 步 | `t2i`×2 + `edit` | 主视觉 + 场景 + 卖点 | 1–3 | 1:1 / 3:4 / 1:1（运行期白名单） |
| `agent-food` | 点餐系统配图 | `analyze`（菜单文本）/ `create`（需求） | 6 步 | `t2i`×2 + `edit` | 主视觉 + 细节 + 场景 | 1–3 | 1:1 / 1:1 / 16:9 |
| `agent-furniture` | 家具商品配图 | `analyze`（家具资料）/ `create`（需求） | 7 步 | `t2i`×3 + `edit` | 主视觉 + 场景 + 细节 + 变体 | 2–4 | 1:1 / 4:3 / 1:1 / 1:1 |
| `agent-script` | 剧本拆解与分集要点（编排型，不出图） | `analyze`（章节） | 4 步（拆解／确认／结论／归档） | 无（不声明技能步） | 只给画面与调度建议，交被点名的子智能体出图 | 0 | — |
| `agent-storyboard` | 分镜与拍摄提示（编排型，不出图） | `create`（从零） | 4 步（拆解／确认／结论／归档） | 无（不声明技能步） | 同上 | 0 | — |
| `agent-artist` | 单张成图（原画：改写提示词 → 出图 → 按需改一版） | `create`（需求） | 5 步（含两枚技能步） | `t2i` + `edit` | 一张成图 + 一段成图说明 | 1–2 | 3:4 |
| `agent-retail-ops` | 商品类目归属与转化拆解（编排型，不出图） | `analyze`（商品资料） | 4 步（归类／确认／结论／归档） | 无（不声明技能步） | 出图归 `agent-food`／`agent-furniture`／`agent-ecommerce` | 0 | — |
| `agent-video-blogger` | 短视频起号路线与长线选题（编排型，不出图；1107） | `analyze`（账号现状与热点素材） | 4 步（起号诊断／起号路线确认／长线选题方案／运行归档） | 无（不声明技能步） | 封面与画面口径写成点名建议，成图交被点名的八员资产子智能体 | 0 | — |
| `agent-ad-creative` | 广告创意概念与脚本口径（编排型，不出图；1107） | `create`（广告创作指令，空值即拦） | 4 步（创意概念／创意确认／广告脚本与画面口径／运行归档） | 无（不声明技能步） | 主视觉口径交商业配图三员（族别禁集硬禁视觉族） | 0 | — |
| `agent-novelist` | 故事骨架与开篇样章（编排型，不出图；1107） | `create`（开书指令，空值即拦） | 4 步（故事骨架／骨架确认／开篇样章与设定要点／运行归档） | 无（不声明技能步） | 设定要点交视觉族五员接手；ecommerce 族别禁集硬禁 | 0 | — |

> 末四行是 2026-12-14 四角色批补的（§13.1 第 7 条与 §13.4 表 F 第 7 行要求「落码同批增四行」）；再末三行是 1107 的三枚会话模式角色，按同一形制补（复算 `grep -n "^    id: 'agent-" packages/harness-agent/src/identity.ts` 的末三行）。四行的步数、
> 派生面与形态都由代码现读锁定：编排型三员的 `skillScope` 是空集（`packages/harness-agent/src/orchestration-preset-kit.ts`
> 不排技能步，`host/tests/main/harness-agent-catalog.test.ts` 的 `PLAN_LENGTH` 与同文件断言分别给 4／4／4 与 5），1107 三员同为编排型 4 步、`PLAN_LENGTH` 各 4（同文件的集锁含新三枚），
> 「输入书写面」取 `packages/harness-agent/src/run-modes.ts` 声明表下各预设首步实际消费的载荷位（与
> `packages/harness-agent/src/tools/dispatch-tools.ts` 的 `dispatchRunInputOf` 现算同轴：15 员中 11 枚 `analyze`、
> 4 枚 `create`＝`agent-storyboard`／`agent-artist`／`agent-ad-creative`／`agent-novelist`；复算 `packages/harness-agent/test/dispatch-tools.test.ts` 的 `EXPECTED_MODE` 集锁，该件注释自陈「现读分布是 11／4（1107 增 1 analyze + 2 create）」）。
> **［2026-12-17 现态更正，1114 D-01］** 上面两句的载体换了：`packages/harness-agent/src/run-modes.ts` 声明表已删除，
> 「输入书写面」现只由 `dispatchRunInputOf` 按**目标预设首步是否引用 `input.chapterText`** 现算（引用则落 `chapterText`，否则落 `instruction`），
> 该函数不再随载荷带形态值；用例侧的 `EXPECTED_MODE` 集锁换成 `EXPECTED_PAYLOAD_FIELD`（同文件同名常量），
> 11／4 的**载荷位**分布数值不变，但它是载荷位分布而不是形态分布。

共同点（前八员逐条相同，末七员除括注外相同）：

- 技能作用域固定为 `['t2i','edit']`，不含 `archive` 与 `custom-*`；**括注**：编排型六员（`agent-script`／`agent-storyboard`／`agent-retail-ops` 与 1107 的 `agent-video-blogger`／`agent-ad-creative`／`agent-novelist`）不排技能步，派生作用域是空集（`agent-artist` 仍是 `['t2i','edit']`）；
- 不含直接工具调用步骤；描述符 `toolWhitelist` 由 `toolWhitelistOf(steps)` 从建议调用序列派生
  （前八员与 `agent-artist` 都是 `image.t2i` + `image.edit`，编排型六员为空集，均构成本次运行的能力面），**不构成授权**，
  实际权限由运行期 `policy → approval → guard → exec` 管道裁决（1093 I-02/I-04/I-06）；
- 输入**书写面**只有 `analyze` / `create` 两种，`analyze` 必须提供文本（电商/食品/家具是「资料」而不是「章节」）；
  `extract` 已按 1099 D-09／D-18 从协议与注册表删除（不设别名、不做归一）；档位轴的极简档已退役（1093 I-06），
  渲染层原内部值 `minimal` 按 1099 D-18 只改名为 `free` 直调链标记（不进协议、不发 `agents:run`，见 §5.14），不复活极简档；
- 「建议调用序列」是 6/7 步的提示词建议（末七员为 4/5 步），**不是固定执行步数**：运行期由自主循环按模型决策推进，
  条件、可选、跳过与重试使实际调用次数可变（Z-05/Z-18；上限 `MAX_LOOP_TURNS = 24`）；
- 运行产出统一为 `{ images, structured, input }`，`structured` 优先取某一步的 `info` 子对象；
- 失败语义只有三档：必做步骤失败 → 运行 `failed`；可选步骤失败 → 运行 `partial`；条件不满足 → 步骤 `skipped`；
- 每个技能步骤都声明 `responsibility`，并在描述符 `skillBindings` 里汇总为「技能 → 工具 → 职责」。

### 5.2 角色智能体（`agent-character`）

- **目标**：从小说章节或创作指令产出一份角色设定 + 一张角色主图，需要时补一张局部细节图。
- **计划**：`extract`（llm 步骤 key，仅 analyze 形态命中）→ `create`（llm，JSON）→ `confirm`（gate）→
  `generate`（`t2i`，3:4）→ `detail`（`edit`，参考主图，无 `detailPrompt` 时跳过）→ `archive`。
- **产出**：`info{name,type,appearance,clothing,weapons,abilities,background,worldview}` +
  `mainPrompt`/`detailPrompt`/`negativePrompt`。
- **明确不做**：三视图、解构图、武器独立设定图（这三项是工作台 `archive` 技能的职责，见 §7.3）；
  不做角色一致性跨运行保持（没有角色库）；不做真人肖像。

### 5.3 场景智能体（`agent-scene`）

- **目标**：场景概念设定与主图；比例 16:9，适配环境概念图的横向构图。
- **字段**：`name/type/environment/features/background/worldview/designNotes`。
- **明确不做**：不做多机位场景组图；不做平面图/白模；不负责把场景拆成可建模的图层。

### 5.4 怪物智能体（`agent-monster`）

- **目标**：生物/怪物设定与主图；比例 3:4。
- **字段**：`name/type/appearance/features/abilities/background/worldview`。
- **明确不做**：不做动作分解与战斗分镜；不做数值/技能平衡（那是策划文档的事）。

### 5.5 武器智能体（`agent-weapon`）

- **目标**：武器/道具设定与主图；比例 4:3，四分之三视角为主。
- **字段**：`name/type/appearance/features/abilities/background/designNotes`。
- **明确不做**：不做手持状态与角色合影；不做拆解爆炸图（细节图只做局部强化）。

### 5.6 载具智能体（`agent-vehicle`）

- **目标**：载具/机甲设定与主图；比例 16:9。
- **字段**：`name/type/appearance/features/abilities/background/designNotes`。
- **明确不做**：不做内饰与人机交互界面；不做工程三视图；不做运动模糊的动态镜头（除非提示词显式要求）。

### 5.7 电商智能体（`agent-ecommerce`）

- **目标**：按平台规范与类目范式出「商品详情页无字底图」：主图 + 场景图 + 卖点图。
- **计划**：`analyze`（llm，识别平台/类目/比例，JSON）→ `confirm`（gate，文案取 `steps.analyze.summary`）→
  `hero`（`t2i`，必做）→ `scene`（`t2i`，可选）→ `feature`（`edit`，参考主图，可选）→ `archive`。
- **组合来源**：12 个一级类目范式 × 10 个平台档案，编译期词表；比例经 `ratioFrom` 在**白名单内**运行期解析，
  越界回退静态比例。LLM 只做识别与填充，不决定步骤。
- **产出定位**：三张都是**无字底图**；价格、促销、角标、logo 由设计后期添加，画面只预留文案位。
- **明确不做**：不写字、不排版详情页、不做白底像素级校验（RGB 纯度与主体占比需后期）；
  不做视频与主图视频封面；不做 SKU 变体批量（一次运行一个商品）。

### 5.8 食品智能体（`agent-food`）

- **目标**：点餐系统配图：菜品主图 + 质感特写 + 套餐场景。
- **计划**：`analyze` → `confirm` → `hero`（`t2i`，必做）→ `texture`（`edit`，参考主图，可选）→
  `combo`（`t2i`，可选）→ `archive`。
- **分类模型**：正交矩阵——形态 14（器皿/视角/质感事件/禁忌）× 风味 11（只注入点缀与色调）×
  点餐渠道 5（三图比例/底色/构图/文案位），另挂器皿/食材/烹饪/口味/上桌温度/份型六个属性轴。
- **硬约束**：提示词只能出现菜品卡声明的食材，未声明配料一律不画（过敏原与图文不符）。
- **明确不做**：不做营养计算与过敏原判定（只按声明执行「不画」）；不做菜单排版与价格；不做后厨流程。

### 5.9 家具智能体（`agent-furniture`）

- **目标**：家具商品配图：白底主图 + 空间场景 + 材质细节 + 成套系列。
- **计划**：`analyze` → `confirm` → `hero`（`t2i`，必做）→ `scene`（`t2i`，**必做**）→
  `detail`（`edit`，参考主图，可选）→ `set`（`t2i`，可选）→ `archive`。
- **分类模型**：形态 14（结构聚类：拍法 + 结构核对项）× 空间 11（硬装/光位/尺度参照）×
  风格 12 × 材质 14 × 发布渠道 6，另挂尺寸/组合度/安装形态/人群/色系/五金六个属性轴。
- **硬约束**：结构清单是白名单（腿数/门数/抽屉数/格数/扶手/五金不得增删）；尺度锚（门高 2.1m、
  层高 2.8m、坐高 42cm）；材质不得替换（布艺不画皮革、白橡不画胡桃）。
- **失败语义**：场景图失败即整跑失败（没有场景的商品图不可用）；细节与成套失败按 `partial`。
- **明确不做**：不做尺寸标注与价签；不做 3D 模型与爆炸图；不做结构改造（只能按声明结构画）。

### 5.10 与「工作台技能」的边界

`archive`（角色档案：主视觉 + 三视图 + 解构图）**不属于任何智能体**，它只在工作台直连链路可用。
1079 已把角色档案从智能体作用域移除，保留为工作台的历史生成模式；两条边界不要混：
智能体做「设定 + 主图 + 可选细节」，工作台 `archive` 做「三阶段角色档案」。

### 5.11 四角色预设总则与命名（拟新增；2026-12-14 已落码为 12 枚、1107 后现读 15 枚，本节文本是落码前的设计预案）

**效力**：本节起全部是**设计预案**——旧口径「落码前 `AGENT_PRESET_MANIFEST` 仍是 8 条，界面座位名单仍是 8 条 preset 行，
§5.1 总表不变的判据就是这条」在 2026-12-14 本批落码后不再成立：同一条 `grep -c "^    id: 'agent-" packages/harness-agent/src/identity.ts`
现读 **15**（1102 起清单由记录派生、`presets/index.ts` 不再含字面条目；本批落码时为 12，1107 尾追加三员后为 15），§5.1 总表已按 §13.1 第 7 条补四行、1107 再补三行，界面名单随注册表驱动同为 15 条 preset 行（节名保留「拟新增／拟预设」
是历史形制，不作为现状声明）。本节其余条款自此读作**已落码设计的原始预案**，与实况的偏差登记在 §1 例外段与本节各表的加注。

**四条共同前提**（逐条给判定出处，不在本文重立规矩）：

1. **一角色一枚预设**，不新建包：按 §13.1 第 1 条，预设落 `packages/harness-agent/src/presets/`，
   同批写 `packages/harness-agent/agents/{short}/AGENT.md`——`packages/harness-agent/scripts/check.mjs`
   第二部分把 `AGENT_PRESET_MANIFEST` 的 `pluginId` 去 `agent-` 前缀后与 `agents/` 目录**强制一一配对**
   （缺目录报「清单条目缺少对应文档目录」，多目录报「目录不在 AGENT_PRESET_MANIFEST 中」）。
2. **描述符派生面不手写**：`skillScope`／`toolWhitelist`／`skillBindings`／`plan` 由骨架工厂从 `steps`
   派生（`packages/harness-agent/src/preset.ts` 的 `composePreset` 与 `toolWhitelistOf`／`suggestedCallsFromSteps`，
   需求条目 `docs/REQUIREMENTS.md` 的 REQ-G-04），四份新预设同样只声明 `steps`。
3. **无技能步是合法的**（这一条决定角色 1／2／4 的可行性，实测自判据本身）：
   `packages/harness-agent/scripts/check.mjs` 的判据 1 只要求 `steps` 非空且键唯一；判据 3／4／5／6 是
   **等式比对**，两侧同为空集即通过；判据 7 只遍历 `kind === 'skill'` 的步；判据 8 要求恰含 1 枚
   `kind: 'gate'`。`AgentStepKind` 闭集为 `'skill' | 'gate' | 'persist' | 'llm'`
   （`packages/harness-protocol/src/index.ts`），故「llm + gate + persist」的计划形制在闸门下成立。
   **代价**：无技能步 ⇒ `toolWhitelist` 为空 ⇒ `capabilitySurfaceOf` 只回
   `SKILL_LOAD_TOOL` 与 `PLAN_TOOLS` 三枚常驻工具（`packages/harness-agent/src/loop.ts`），
   该角色运行期**拿不到任何出图工具**——这不是缺陷，正是「声明面」与「执行面」的分界（见本节末与 `G-09`）。
4. **编排归智能体层**：§3 总表把「编排」同时列为领域、工具、运行时、宿主四行的**不负责**项，
   §13.2 第 4 条又写「技能不做编排」。所以「角色调子智能体」这件事只能由 `harness-agent` 的循环发起、
   宿主边界只做拒，**不得**为省事把调度下沉成 `harness-runtime` 的能力、也不得在渲染层编排。

**命名与拟 presetId（含理由）**：

| 对外身份（`docs/news/01` §4） | 拟 pluginId／presetId | `agents/{short}/` 短名 | 拟 `descriptor.name` | 命名理由 |
| --- | --- | --- | --- | --- |
| 资深爆火剧本统筹（分析） | `agent-script` | `script` | 剧本统筹智能体 | 短名取**职能名词**：现有 8 枚全是「`agent-` + 出图对象名词」（角色／场景／怪物／武器／载具／电商／食品／家具），新四枚交付的是决策与编排、不是单一产物，词形正交可避免与既有路由独占词撞名 |
| 资深爆火剧本统筹（创作） | `agent-storyboard` | `storyboard` | 分镜统筹智能体 | **不把形态写进身份**：角色 1／2 共用对外身份、按协议形态分叉，若写成 `agent-*-analyze`／`-create` 等于在 presetId 里立第二份形态事实源，而 1095 A1 已把「按预设的形态白名单」（`descriptor.inputModes`）判为退场物（`packages/harness-agent/scripts/check.mjs` 判据 9 是负探针） |
| 资深原画师 | `agent-artist` | `artist` | 原画智能体 | 沿用「X智能体」词形（与现状 8 枚同族）；本角色是四枚里唯一**有技能步**的，出图对象＝「一张能直接用的成图」 |
| 资深爆火网店运营师 | `agent-retail-ops` | `retail-ops` | 网店运营智能体 | **不用 `commerce` 词根**：该词根已被 `packages/harness-agent/src/commerce-preset-kit.ts` 的 `createCommercePreset` 与 `agent-ecommerce` 占用；`docs/news/02` §1 已裁定两身份不重叠（运营师判转化、详情页负责人翻成画面规范），近似命名会让目录、路由键与 `AGENT.md` 语料互相污染 |

拟 `descriptor.name` 四字面与现状 8 枚（`角色智能体`／`场景智能体`／`怪物智能体`／`武器智能体`／
`载具智能体`／`电商智能体`／`食品智能体`／`家具智能体`）两两不同字，复算：
`grep -rn "name: '" packages/harness-agent/src/presets/*.ts`（现读 8 行）。
**但 `descriptor.name` 会直显在界面座位下拉**（`apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx`
的 `seatSelectOptions` 取 `agent.name`），而对外身份是「资深爆火网店运营师」这类营销语——两者取哪一套属对外话术，
登记为 `docs/REQUIREMENTS.md` §8 的 OPEN-08（需用户裁定）。

**四枚共同的 descriptor 字段缺省**（逐字段口径，`packages/harness-protocol/src/index.ts` 的
`AgentPresetDescriptor`）：`version` 取 `'1.0.0'`（六套骨架工厂现值同字，1098 前为四套）；`available: true`；
`icon` **不赋值**（现状 15 枚恒未赋值，1098 前为 8 枚、1107 前为 12 枚；`apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx` 的注释自陈 preset 行不显图标，该注释已随 1107 同步为「15 条」）、
`description` 写「这个智能体负责到哪一步」，不写营销承诺；`capabilities` 是展示与审计字符串
（§6 禁止项 3 已定「不得用它做授权判断」；实测也无执行侧消费者：`grep -rn "capabilities" packages/harness-agent/src host/src/main apps/desktop/src/shared`
现读 8 行命中＝六套骨架工厂的声明行 + 宿主 `notifications.ts` 的 `capabilities()` 方法（由 `host/src/main/bindings/ipc/app-ipc.ts` 调用，属**系统通知能力**另一轴），无任何按 `descriptor.capabilities` 分支的代码）——
角色 3 取 `['skills.invoke', 'llm.complete']`（有技能步，与现状同字），
角色 1／2／4 取 `['llm.complete']`（无技能步却声明 `skills.invoke` 会让展示面与能力面打架）；
`inputHints` 按 §5.16 的形态各自给 `analyzeLabel`／`analyzePlaceholder`／`analyzeEmptyError` 或
`createLabel`／`instructionPlaceholder`（中文常量随预设走，**不做六语词条**，依据是 `AgentInputHints`
的注释自陈与 `packages/harness-agent/src/run-modes.ts` 的 `emptyPayloadError` 先例）。

### 5.12 角色 1 · 剧本统筹（分析）拟预设（`agent-script`）

- **目标**（转写 `docs/news/01` §4.1）：吃小说章节／已有剧本／竞品片段，产出**爆款剧本向拆解 + 设定基线**
  与**候选清单**（角色／场景／怪物／武器／载具），候选清单是角色 2 的输入契约。
- **`steps` 要点**（4 步，恰 1 门，满足 §13.1 第 4 条与判据 8）：`analyze`（llm，`expect: 'json'`，
  条件 `when: 'input.chapterText'`）→ `confirm`（gate，门文案写「确认拆解结论与候选清单后再出图」）→
  `report`（llm，产「判定分档：可用／需改／不可用 ＋ 改动代价」）→ `archive`（persist）。
- **产品槽位**（写进 `AGENT.md` 的行为要求，不是执行器分支）：钩子与转折点定位、人物关系与登场序列、
  可拍摄性风险点、世界观与美术基调结论、下一集悬念位；设定结论必须落到与现状
  `packages/harness-agent/src/presets/character.ts` 的 `CHARACTER_FIELDS` 同字段的八字面，使角色 2 能直接接手。
- **默认形态与载荷字段**：`analyze` → 载荷位 `chapterText`，`requiresPayload: true`，
  空值文案沿用 `AGENT_RUN_MODE_SPECS` 现字面（复算：`grep -n "emptyPayloadError" packages/harness-agent/src/run-modes.ts`）。
  **［2026-12-17 现态更正，覆盖 §5.12–§5.15 四枚「默认形态与载荷字段」条目］** 上面这条与其复算命令都已失效——
  `packages/harness-agent/src/run-modes.ts` 与逐形态的 `emptyPayloadError` 文案随 1114 D-01 删除，`requiresPayload`
  这枚字段名也不再存在；「该预设是否需要输入」现由描述符的 `payloadRequired` 单源表达
  （`packages/harness-agent/src/identity.ts` 现读 4 枚预设声明，同文件另有一枚描述符投影透传），判定与拒因落在
  `packages/harness-agent/src/executor.ts` 的 `payloadTextOf`／`validateInput`／`PAYLOAD_REQUIRED_ERROR`，
  载荷文本位取 `instruction` 与 `chapterText` 的合并读数。「客户端拦、服务端不拦」的两口径分叉因此消失，
  `docs/news/01` §7 的 D-04 随之自动闭合（见该条现态注），本节按当时态照录、不回写。
- **可调集**：见 §5.16 的转写表（默认 5 员有序、food／furniture 显式、ecommerce 硬禁）。
- **与现状的差额**：本角色的「调度」在本批只到**声明 + 判据 + 界面可见**，执行面缺位（§5.16 末与 `G-09`）；
  降级口径「模型／引擎未就绪 → 纯文字拆解报告」反而天然成立（本角色不需要出图工具）。

### 5.13 角色 2 · 剧本统筹（创作）拟预设（`agent-storyboard`）

- **目标**（转写 `docs/news/01` §4.2）：**设定集 + 分镜组图**；每镜一段可用提示词与一句「为什么这么拍」。
- **`steps` 要点**（4 步）：`brief`（llm，指令信息不足时先补三要素：世界观时代／主角视觉锚／目标平台与画幅）→
  `confirm`（gate）→ `board`（llm，按镜产出提示词数组）→ `archive`（persist）。
- **首镜规则**＝调度顺序的操作化：**scene 先于 character**（`docs/news/01` §4.2 已按 `docs/news/02` §2 改定，
  本文照转，不另立口径）。该规则在声明面落在提示词与 `AGENT.md`，落到调度序列要等执行面在场（见 `G-09`）。
- **默认形态与载荷字段**：`create` → 载荷位 `instruction`。
  **现状口径不一致已登记**：服务端 `AGENT_RUN_MODE_SPECS` 的 `create` 记 `requiresPayload: false`，
  客户端 `apps/desktop/src/renderer/src/workspace/composerModes.ts` 的 `COMPOSER_MODES` 的 `create` 行记
  `requiresPayload: true`（两处的字段名都在，复算：
  `grep -n "requiresPayload" packages/harness-agent/src/run-modes.ts apps/desktop/src/renderer/src/workspace/composerModes.ts`）。
  收紧与否是 `docs/news/01` §7 的 D-04（范围已扩到角色 2 与角色 3），本文只登记为待拍板、不代它定。
- **可调集**：见 §5.16（默认 5 员，scene 优先 1；ecommerce 硬禁）。

### 5.14 角色 3 · 原画师拟预设（`agent-artist`）

- **目标**（转写 `docs/news/01` §4.3）：单张／一组**高质量成图** ＋ 一段专业说明；**不产出设定集**。
- **角色③承载与 `free-create` 会话链**（1099 D-12／D-13）：角色③由 `agent-artist` 预设承载（对外身份名「资深原画师」、界面工程名「原画智能体」）；
  其会话形态是 `free-create` 会话链——用户提需求（`create`／`instruction`）→ 恒定分析（正向／反向／总结）→ 确认门（建议卡）→ `t2i` →
  可选 `edit` → `archive`，引用后走直调链（语义以 1099 D-13…D-17 为准）。下文 `steps` 要点是 1098 落码时的计划步描述，会话链重做归 1101′。
- **不复活极简档／档位轴；`free` 只是直调链标记**（这是已定案，不是本文建议）：`minimal` 内部值按 1099 D-18 只改名为 `free`，
  `apps/desktop/src/renderer/src/workspace/composerModes.ts` 的 `COMPOSER_MODES` 中 `free` 行 `selectable: false`／`defaultable: false`／
  `runsAgent: false`，**只是渲染层直调链标记**（不进协议、不发 `agents:run`、不落库），不复活极简档，也不作为对外档位；
  把它做成对外档位仍会撞 `apps/desktop/tests/domain/tier-axis-retired.test.ts` 的退役锁（依据 `docs/news/01` §4.3 的「输入形态」格）。
  座位表末位「直接生成（不归属智能体）」走这条直调链，只是工具位，不是第五个座位、不是模式，也不叫自由模式；**自由模式只指角色③的会话形态**（1099 D-21）。
  **［2026-12-16 行为修正批］** 该末位行与「自动（按需求）」一并从座位下拉删除，`free` 直调链改由附件／自定义技能／归档导入进入（现态口径见 `docs/REQUIREMENTS.md` §10 第 8 条），本句作为当时态描述照录。
  **［2026-12-17 现态更正，1114 D-10］** 上面这条 `COMPOSER_MODES` 的 `free` 行已随注册表删除：直调标记换了承载——
  `apps/desktop/src/renderer/src/workspace/composerOwnership.ts` 的 `ComposerOwnership`（值域 `'agent' | 'free'`）与
  `isDirectDispatchOwnership`／`FREE_COMPOSER_OWNERSHIP`，语义不变（仍不进协议、不发 `agents:run`、不落库），
  判据落在 `apps/desktop/tests/renderer/composer-ownership.test.ts`；本条前半句的「档位轴不复活」结论不受影响，
  `apps/desktop/tests/domain/tier-axis-retired.test.ts` 的退役锁仍在位。
- **`steps` 要点**（5 步，含技能步）：`refine`（llm，糙词先给一版专业改写并说明改了什么）→
  `confirm`（gate）→ `generate`（skill `t2i`）→ `revise`（skill `edit`，`optional: true` ＋ `when: 'steps.refine.revisePrompt'`，
  遵守 §13.1 第 4 条「可选与条件两处一致」）→ `archive`（persist）。
  派生结果：`skillScope` = `['t2i','edit']`、`toolWhitelist` = `['image.t2i','image.edit']`，与 §5.1「共同点」同形。
- **默认形态与载荷字段**：`create` → `instruction`（同角色 2 的 D-04 差额）。
  **待拍板**：要不要开第三个文本位（一次挂多张参考图 + 一段要求）＝`docs/news/01` §7 的 D-03——
  现状载荷文本位闭集为 `chapterText`／`instruction`（`packages/harness-agent/src/run-modes.ts` 的
  `AgentRunPayloadField`，与 `composerModes.ts` 的 `ComposerPayloadField` 同集），扩字段属协议变更，
  登记为 `docs/REQUIREMENTS.md` §8 的 OPEN-06 附属项，选项与代价见该条。
  **［2026-12-17 加注］** 两枚类型名已随 1114 D-01 删除（见本文头注），「文本位仍是 `chapterText`／`instruction` 两枚」这一结论现仍为真。
- **可调集**：见 §5.16——**7 员、全部显式（○）、默认单路**；ecommerce 不进（`docs/news/01` §6.1 与 §7 的 D-01 定案）。
- **术语硬约束**：对外说明触顶失败时写「没在有限回合内收敛」，不得露出内部术语——上限是
  `packages/harness-agent/src/loop.ts` 的 `MAX_LOOP_TURNS`，**回合 ≠ 计划步骤**（`docs/news/02` §3 共同前提）。

### 5.15 角色 4 · 网店运营师拟预设（`agent-retail-ops`）

- **目标**（转写 `docs/news/01` §4.4）：**按换位主力定型的成图组 + 一段运营结论**。
- **`steps` 要点**（4 步，无技能步）：`triage`（llm，先问**平台与类目**；类目同时决定由哪一员主力交付）→
  `confirm`（gate）→ `spec`（llm，产「详情页图规范 + 文案留白位清单」）→ `archive`（persist）。
  **诚实标注**：「成图组」本体由商业配图族三员交付，依赖调度执行面（`G-09`）；执行面缺位期间，
  本角色只交付**类目换位判定 + 三件套无字底图的图规范 + 运营结论**，对外不得称已能出成套商品图。
- **默认形态与载荷字段**：`analyze` → `chapterText`（商品资料文本；现状协议形态只有 `analyze`／`create`，
  「资料」与「章节」共用同一文本位，口径同 §5.1「共同点」的第三条）。
- **类目换位的现状依据**：`packages/harness-agent/src/presets/data/ecommerce/taxonomy.ts` 的
  `ECOMMERCE_CATEGORIES` 与同目录 `platforms.ts` 的 `ECOMMERCE_PLATFORMS` 是**两张互不引用的独立表、运行期合成**，
  故对外不得写成「N 类目 × M 平台」的笛卡尔积口径（复算命令见 `docs/news/01` §9）。
- **可调集**：见 §5.16——商业配图族三员**同级、按类目自动换位**（`docs/news/02` §2 的 D-05 定案）；
  视觉族五员**硬禁**（`docs/news/01` §6.2 的 P-1 定案），且必须是**判据**级硬禁，不是提示词措辞。
- **明确不做**（转写 `docs/news/01` §4.4）：不写字、不排版详情页、不做白底像素级校验、不做视频与主图视频封面、
  不做 SKU 变体批量；本次设定额外不做定价建议、投放出价、资质与广告法合规判定。
  这些与现状 `agent-ecommerce` 的边界（§5.7）一致，本文不重复定义、也不改它。

### 5.16 可调子智能体集：字段形状、判定归属与错误串（写入时未落码；2026-12-14 已落码，错误码未新增、拒因仍借 `invalid_arguments`）

**字段名**：拟 `callablePresets`。取这个词而不取 `subAgents`／`allowedAgents`：仓内「agent」已两义
（§2 术语表），`subagent` 词根在 `apps`／`packages`／`host`／`core` 的现文里**零命中**（复算见 §5.17 末），
新开第三义成本高；`callable` 词根已被技能侧的 `agentCallable`
（`packages/harness-skill/src/skill-specs.ts` 的 `BUILTIN_SKILL_SPECS`）占用且语义正好同族——
「**声明可调用性 ≠ 授权**」这条口径（§6 禁止项 4）可直接复用，不必再解释一遍。

**挂载位（推荐默认 + 反向代价，登记为 OPEN-06 需裁定）**：

| 候选 | 支持证据 | 代价 |
| --- | --- | --- |
| **`AgentPresetDescriptor`（推荐）** | 客户端只看得到描述符（`packages/harness-protocol/src/index.ts` 的 `AgentListResult` 直出 `AgentPresetDescriptor[]`）；管理页与斜杠面板要**不跑起来就能显示「这个角色能调谁」**，只有 descriptor 面做得到；且 descriptor 的 `skillScope`／`toolWhitelist`／`plan` 本就是包内 `steps` 的投影，由骨架工厂一次写入，不构成「第二份事实源」 | 进协议面 ⇒ 按 `AGENTS.md` §1「字段只增不删」同步 `docs/CONTRACTS.md` 与 `apps/desktop/src/shared/ipc.ts` 的透传类型；声明点必须在 kit 工厂的 spec 入参，禁止在预设文件里手写第二份 |
| 只挂 `AgentPreset`（包内） | 零协议变更；与 `packages/harness-agent/src/run-modes.ts` 的注释同调——「表放在包内而非协议：属执行语义，不是客户端可见契约」 | 界面要展示就得另开一条读侧通道或把字段塞进 `capabilities` 字符串（后者违反 §6 禁止项 3，直接排除） |

**类型**：**协议侧 `readonly string[]`，包内按 `AgentPluginId` 校验**。依据既有折衷：
`packages/harness-agent/src/presets/index.ts` 的 `AgentPresetManifestEntry.pluginId` 物理类型就是 `string`，
「表键与 `descriptor.presetId` 同值」这条等式由 `npm run check:ai` 断言而非类型强制——协议层若枚举化，
就得在 `packages/harness-protocol` 里再维护一份智能体名册，违反「单一事实源」与本仓的包边界方向。

**判定归属（谁拒）**：三层各司其职，**判定真源是一份纯函数**（拟放 `packages/harness-agent/src/preset.ts`，
与 `toolWhitelistOf` 同区），三处都调它：

1. **编译期**（本批必做）：`packages/harness-agent/scripts/check.mjs` 新增判据——集合内每个 id 必须在
   `AGENT_PRESET_MANIFEST` 内、不得含自身、角色 4 的集合不得出现视觉族五员任一枚、
   角色 1／2 的集合不得含 `agent-ecommerce`。**这是 `docs/news/01` §6.2 的 P-1 硬禁唯一的强制点**（提示词写「不要调」不算禁）。
2. **运行期调用边界**（执行面在场后）：调度入口落在智能体层的循环里，越集即拒，形制照抄现状最近的先例——
   `host/src/main/harness-agent-host.ts` 的 `callTool` 对 `agentCallable` 的处理
   （现状字面：抛 `AgentError`，码 `invalid_arguments`，消息是模板串「技能不可被智能体调用：${skillId}」）。
   复用 `packages/harness-protocol/src/index.ts` 的 `HarnessErrorCode` 闭集里的 `invalid_arguments`，
   **不开新错误码**（开新码要同批改契约与快照）。
3. **起跑前策略**（不做）：`AgentPolicy.assertCanRun` 拿不到「本次要调谁」——它的签名只有
   `(userId, preset)`（`packages/harness-agent/src/preset.ts`），现状实现只做许可与账号启停两件事
   （`host/src/main/harness-agent-host.ts` 的 `assertCanRun`）。把可调校塞进去等于给整跑加隐式前置条件，
   拒因也无处落文案。本节把这一层**明确排除**在执行器策略位之外（不是「以后再加」，是判定形状不匹配）。

**错误串形制**（照 `emptyPayloadError` 的三条特征：预设／包内中文常量、随声明同处、缺省有兜底）：

- 越集调用：`「{角色名}不可调度该智能体：{presetId}」`——与被仿先例同形（技能串是
  `技能不可被智能体调用：{skillId}`），点名的两枚都是可 `grep` 的标识符，便于用户回报后被复算。
- 空集却请求调度（执行面在场后的降级面）：`「本角色不提供子智能体调度，请改用工作台直调」`。
- 六语词条：**默认零新增**。依据是三条同调先例——`AgentInputHints` 的注释自陈「预设自带的中文常量，
  因此这里不做六语词条」、`AGENT_RUN_MODE_SPECS` 的 `emptyPayloadError` 是包内中文字面、
  宿主 `callTool` 的拒因是硬编码中文。只有当界面要**内联展示**「可调度：X／Y／Z」这类**标签**时，
  才需要在 `apps/desktop/src/renderer/src/locales/{六语}/desktop.json` 的 `settings.agents` 段加键
  （现段内已有 `defaultMode*` 一族），那是 UI 批的事，与字段本身解耦。
  **［2026-12-17 加注，1114 D-01］** 三条同调先例的第二条换了载体——`AGENT_RUN_MODE_SPECS` 的 `emptyPayloadError`
  随形态轴删除，包内中文字面拒因现为 `packages/harness-agent/src/executor.ts` 的 `PAYLOAD_REQUIRED_ERROR`，
  「预设自带中文常量 ⇒ 默认零新增词条」这条结论不变；末句「现段内已有 `defaultMode*` 一族」已失效（十二枚已删），
  `settings.agents` 段的十二枚 `defaultMode*` 已删；1114 新增的应答呈现族词条落在顶层 `agents.card` 段（`thinkingTitle`／`answerIncomplete`），不在本段。

**调度集转写**（逐格抄 `docs/news/02` §2 的矩阵，不增不减不改优先级；●＝默认，○＝显式点名，—＝硬禁）：

| 拟 presetId | 默认集（有序） | 显式点名集 | 不得出现在集合内 | 依据 |
| --- | --- | --- | --- | --- |
| `agent-script` | `agent-character` → `agent-scene` → `agent-monster` → `agent-weapon` → `agent-vehicle` | `agent-food`、`agent-furniture`（且只作参考资源） | `agent-ecommerce` | `docs/news/01` §4.1 与 `docs/news/02` §2 角色 1 列 |
| `agent-storyboard` | `agent-scene` → `agent-character` → `agent-monster` → `agent-weapon` → `agent-vehicle` | `agent-food`、`agent-furniture`（且只作参考资源） | `agent-ecommerce` | `docs/news/01` §4.2（2026-12-13 按 §2 改定 scene 优先 1）与 `docs/news/02` §2 角色 2 列 |
| `agent-artist` | —（默认不批量调度，能力面覆盖 7 员、全部处于「可按需点名」） | `agent-character`、`agent-scene`、`agent-monster`、`agent-weapon`、`agent-vehicle`、`agent-food`、`agent-furniture` | `agent-ecommerce` | `docs/news/02` §2 第三条形变边界；`docs/news/01` §6.1 与 §7 的 D-01（ecommerce 不进角色 3，2026-12-12 收严定案） |
| `agent-retail-ops` | `agent-food`／`agent-furniture`／`agent-ecommerce` **三员同级**，由商品类目自动换位（食品→food，家具→furniture，其余→ecommerce）；**换位不是优先级** | —（三员都不要求用户点名，类目识别失败时先问「归属三选一」，不得默认回落 ecommerce） | `agent-character`、`agent-scene`、`agent-monster`、`agent-weapon`、`agent-vehicle`（硬禁，不因用户措辞放开） | `docs/news/02` §2 角色 4 列五格全标「—（硬禁）」；`docs/news/01` §6.2 的 P-1 与 D-05 定案 |

**转写中刻意保留的两处"不可译"**（不静默抹平）：

1. 矩阵里的「● 优先 n」是**建议调度顺序**，而字段是集合——集合无次序。取舍：`callablePresets` 存**成员集**，
   顺序另放建议位（沿用 `suggestedCalls` 的定位：只进提示词、不构成控制流），两件事不混在一个字段里，
   否则违反 §5.1「共同点」里「建议调用序列不是固定执行步数」那条。
2. 角色 3 在矩阵里对 7 员全是 ○（无默认集），字段值却是 7 个成员——「可调用」与「默认调用」是两轴。
   故字段名必须读作「**可**调用」（callable），不能读作「默认调度（default）」，
   界面展示时要分开两栏，别把 7 员渲染成「会自动调用 7 次」。

**本设计的射程与现状事实**：现状**没有让一个智能体调起另一个智能体的执行面**——`capabilitySurfaceOf` 暴露的工具集只有
`SKILL_LOAD_TOOL` 与 `PLAN_TOOLS`（`enter_plan`／`exit_plan_mode`，见
`packages/harness-agent/src/tools/plan-tools.ts`）加白名单内的 `image.*`，`BUILTIN_SKILL_SPECS` 只有
`t2i`／`edit`／`archive` 三枚且 `archive` 的 `agentCallable` 为 `false`；`AgentRegistry.list()`
（`packages/harness-agent/src/registry.ts`）只做「聚合预设来源 + 按 `presetId` 去重」，
既不递归、也不向循环暴露「调起另一枚预设」的入口。这条现状作为缺口登记在 §12 的 `G-09`。
⇒ **本设计的射程**：本文 §5.11–§5.17 与 `docs/REQUIREMENTS.md` 的 `REQ-G-10`…`REQ-G-15`、§13.4 的改动面清单、
§14 的验收条款，合起来是「可调子智能体集」这一面的完整设计——**字段 + 编译期判据 + 判定归属 + 测试 + 界面顺序**
是一个不可拆的交付单元（拆开即把「策略校验」做成纯声明，与用户已拍定的第 2 条不符）。
调度**执行面**（调度工具、循环接线、子运行的会话锁与终态因果）按 `AGENTS.md` §6 第 5 条与 §1「契约」
两条红线另立需求面，与本文的字段设计是两件事，本文把两件事的边界写明而不是混成一格。

### 5.17 界面 15 条目顺序与编排面复算

**唯一裁定（推荐）**：四枚新预设**追加在清单尾部**（`agent-script`、`agent-storyboard`、`agent-artist`、
`agent-retail-ops` 依次排在 `agent-furniture` 之后），现有 8 员**仍逐条直显**、不折叠、不分组（旧口径「现有 8 员」＝写入时基线；本批落码后同一条直显规则覆盖 12 员，现读记录第 9–12 条即这四枚、顺序与本句一致（复算：`grep -n "^    id: 'agent-" packages/harness-agent/src/identity.ts` 的末七行——末四枚属 1098、末三枚属 1107）。
**1107 按同一裁定延伸**：`agent-video-blogger`、`agent-ad-creative`、`agent-novelist` 依次排在 `agent-retail-ops` 之后，仍逐条直显、不折叠、不分组——本节不新增第二份座位名单，也不为分层改渲染层判据（前端对接面见 [1107 前端对接文档](02-需求/1107-会话模式角色扩展/1107-会话模式角色扩展-前端对接文档.md) §3 的 FE-02／FE-06）。
非预设的两项位置不变：「自动」在首、末位工具位「直接生成（不归属智能体）」在尾（该工具位走 `free` 直调链，不是第五个座位、不是模式，也不叫自由模式；1099 D-21）。
**［2026-12-16 行为修正批翻正］** 这一句已失效：两枚非预设行整体退场，座位下拉只列**启用中且可用**的预设（单一名单源＝`apps/desktop/src/shared/agents.ts` 的 `selectableAgentEntries`；「预设」这层取设置页同一分组判据 `apps/desktop/src/shared/agentPresets.ts` 的 `isRolePresetDescriptor`＝可调集非空，其余只被预设调起的资产子智能体不再作座位），未显式设默认时座位取该名单首枚；路由提示条、来源徽章与工具位下拉同批撤除，现态口径见 `docs/REQUIREMENTS.md` §10 第 8 条。
**［2026-12-17 1114 Q-01 再翻正］** 上一句里的「预设这层筛除」按用户裁定退场：座位下拉列**启用中且可用**的全部 15 枚预设，资产组同样可落座、同样能对话；`isRolePresetDescriptor` 现只作用设置页 `agentPresetGroupsOf` 的卡网格分组（该页仍只渲染专项能力组），不再作座位判据。复算：`apps/desktop/tests/renderer/agent-palette.test.ts` 的「1114 Q-01」组与 `apps/desktop/tests/renderer/seat-forms.test.tsx` 的「真实目录逐枚进座位下拉」例——后者从内置清单现读枚数、断言下拉行数与名单等长且资产行逐枚在场。

依据（三条都是现读事实，不是偏好）：

1. **顺序即清单顺序**：`packages/harness-agent/src/identity.ts` 的 `AGENT_IDENTITY_RECORDS` 记录序派生清单（`packages/harness-agent/src/presets/index.ts` 头注释写明「顺序即界面顺序」），
   界面侧 `enabledAgentEntries`（`apps/desktop/src/shared/agents.ts`）只过滤不排序，
   `apps/desktop/tests/renderer/agent-palette.test.ts` 用「保持目录顺序」这条断言把它钉住；
   `apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx` 的 `seatSelectOptions` 是 `soforge-design` 的 `SoSelect` 下拉、把名单全量展开成 options，
   故当时 12 条不存在"放不下"的物理约束，也不需要新增溢出菜单（1107 后目录现读 15 条；条目增高后的下拉可视高度与滚动属**真机走查未执行**面——1107 D-10 未取该读数，不作已验证声明）。**2026-12-16 终态轮翻正**：1107 的座位下拉已由独立验收棒在真机两档（1320×860 与 1280×720）取到条目高度、两行截断与 `title` 等值读数、且无横向溢出（逐条见 `02-需求/1107-会话模式角色扩展/1107-会话模式角色扩展-方案验收.md` §5.1 行 T-04），**上面那句「未执行」只覆盖 2026-12-15 那代树**；本行点名的「可视高度与滚动」那一枚该轮只取到菜单矩形与条目几何（含窄栏下的底部余量），未取滚动容器高度与内容高度的对照，故不作已验证声明。
2. **改动面最小**：尾部追加时，`apps/desktop/tests/domain/agent-preset-manifest.test.ts` 与
   `host/tests/main/harness-agent-catalog.test.ts` 的**有序 `toEqual` 数组**只需在末尾添四项、前 8 项不动（1107 同判据再添三项、前 12 项不动，现读 15 项）；
   置顶会把 8 项的既有断言全数改写（且 `check-agent-keywords.mjs` 的 C-09a 键集比对要重排）。
3. **不与「自动」分派抢位**：座位默认是 `AGENT_SEAT_AUTO`（按 `agentRouting.ts` 的词表分派），
   编排角色在声明阶段还没有调度执行面（`G-09`；该前提属写入时点，1098 I-06…I-10 已落执行面，见 §12 的 `G-09` 行），置顶会给用户「已能自动编排」的错觉——这是对外承诺面，不是审美面。

**这一条仍标「需用户裁定」**：`docs/news/01`／`02` 把四角色作为对外主打，排序属**产品门面 + 对外话术**耦合项。
裁定的影响面写清（便于反悔时代价可见）：改排序只动 manifest 数组序 + 两处有序断言 + 词表键序注释，
不动插件 id、不动协议、不动数据库；若改判「四角色置顶」，则上表依据 2 的断言改写量从 4 项变 8 项。

**编排面零命中的复算命令**（本文与 `docs/REQUIREMENTS.md` 引用「无编排面」这条判断时的唯一口径，
**该口径只在落码前成立**；现读不再为 0——同命令现取 206 行命中，分布 apps 35／packages 157／host 14／core 0）：

```bash
grep -rniE 'subagent|sub_agent|callablePreset|allowedPreset|orchestrat' apps packages host core --include=*.ts --include=*.tsx --include=*.mjs --include=*.json --include=*.md
# 期望：0 命中。注意别把词根扩到 callable —— 那会命中既有的 agentCallable（技能侧），本命令刻意不含它
```

> 本命令只在**落码前**取 0 命中作基线。REQ-G-11 落地后它会命中本设计新增的 `callablePresets` 字面——
> 那是字段声明，不是编排执行面；届时的判据改为「命中的只有 `callablePresets` 与其判据调用点，
> 且无任何调度工具／子运行入口」（口径见 §12 `G-09` 的能力面清单复算）。
> **2026-12-15 更正**：那句「届时」已到，且替代判据同样不成立——现读命中集合里除 `callablePresets` 外还有
> `packages/harness-agent/src/tools/dispatch-tools.ts` 的 `AGENT_DISPATCH_TOOL_ID`／`DISPATCH_TOOL_IDS` 与宿主 `host/src/main/harness-agent-host.ts` 的调度支。
> 本命令自此不再作「无编排面」的证据；现态口径改读 §12 的 `G-09`（执行面已落，残余是取消不级联／子终态不回传／无自动分派三面；2026-12-16 追加：座位侧的关键词自动分派腿同批退场，见 `docs/REQUIREMENTS.md` §10 第 8 条）。


## 6. 智能体的通用职责与禁止项

**必须做**：

1. 只在 preset 里声明建议调用序列与能力面；新增内容一律通过新骨架或新预设，不改执行器/循环。
2. 技能可达性由预设能力面决定（`toolWhitelist` → `capabilitySurfaceOf`），`skillScope` 仅随描述符展示；
   建议调用序列编译期声明，但执行由运行期自主循环按模型决策推进，不得按索引假定实际步数（1093 Z-05/Z-18）。
3. LLM 步骤声明输出形态（`expect: 'json'`）与超时/重试；提示词模板只引用 `input.*` 与 `steps.*`。
4. 可选步骤标 `optional: true`，并在 `plan` 摘要里同步标 `optional`（两个事实要一致，单测已锁）。
5. 失败留痕：运行终态写 `outputs`，步骤写 `error`，审计写 `settled`。

**禁止**：

1. 在预设里 `import` 宿主能力或 electron（包边界判据会拦住第一类，第二类靠评审）。
2. 把业务规则（平台合规、结构清单、食材白名单）写进执行器——它们属于预设词表与提示词。
3. 用 `capabilities` 做授权判断——它是展示与审计字符串（见 G-02）。
4. 把描述符 `toolWhitelist` 当权限闸——它由建议调用序列派生并构成能力面（`capabilitySurfaceOf`），不构成授权；实际放行在运行期 `policy` 管道（G-01/1093 I-02）。
5. 假设运行态跨重启存在（G-04）。

## 7. 技能域的五个角色

| 角色 | 类/文件 | 负责 | 不负责 |
| --- | --- | --- | --- |
| 目录 | `HarnessSkillCatalog` | 聚合来源、登录 + 许可鉴权、把 `skillId` 路由到来源 | 解释参数、执行生成 |
| 来源 | `BuiltinSkillSource` / `CustomSkillSource` | 描述符、参数校验、默认值合并、参考图解码、生成计划 | 提交、轮询、取消 |
| 运行时 | `HarnessRuntime` | 逐次确认、并发限额（2）、按 `toolId` 分派能力、提交 ComfyUI、轮询历史、产物、取消、审计 | 理解技能语义（不知道 `t2i` 与 `edit` 的差别） |
| 能力工具 | `IMAGE_TOOLS`（`packages/harness-tool/src/tools.ts`；id 词表在 `packages/harness-tool/src/tool-ids.ts`、技能声明在 `packages/harness-skill`） | 能力标识、名称、描述；声明能力边界与绑定关系 | 工作流编译（唯一入口是 `harness-workflow` 的 `prepareWorkflow`）、鉴权、确认、限额、审计、编排 |
| 传输工具 | `ToolRegistry` + `tool-comfy-image` | 原语：`comfy.probe/upload/queue/history/stop` | 鉴权、确认、审计（只给受信调用方） |
| 工作流域 | `packages/harness-workflow` | 生成请求 → workflow 纯函数映射、模板、比例 | 鉴权、IO、状态 |

### 7.1 能力工具（2026-12-02 落地）

| 工具 id | 能力 | 参考图 | 绑定技能 | 产出 |
| --- | --- | --- | --- | --- |
| `image.t2i` | 文生图工作流（提示词 → 采样 → 出图） | 否（拒绝） | `t2i` | 1–4 张图 |
| `image.edit` | 参考图编辑工作流（1–4 张参考图 → 重绘） | 是（1–4 张） | `edit` | 1–4 张图 |
| `image.archive` | 三阶段档案工作流（主视觉 / 三视图 / 解构图） | 否 | `archive` | 3 张图（9:16） |
| `image.custom` | 自定义工作流（参数由自定义技能声明） | 可选单图 | `custom-*` | 由 `params.batch_size` 决定（1–4） |

三条规则：

1. **工具不做治理**：确认、限额、审计、运行快照都在技能与 runtime。工具是模型可直接调用的能力，
   但唯一入口是 `ToolExecutionPipeline`；绕过 `policy → approval → guard → exec` 管道直接执行才是违规。
   工具不注册进 MCP、不暴露 IPC（新能力只走桌面 IPC，D-09 第九轮）。
2. **工具不拥有能力知识**（2026-12-03 定案 1087 I-05，1093 I-02 扩为可调用能力）：工具声明
   入参 schema、`policy` 与 `available`，**不编译工作流**；「请求 → ComfyUI 工作流」的唯一编译入口是
   `harness-workflow` 的 `prepareWorkflow`，由 runtime 管道在 guard 段按 `plan.toolId` 调用。
   技能→工具映射单源为 `harness-skill` 的 `skillToolId`；`HarnessSkillCatalog.prepare`
   （`packages/harness-runtime/src/skills.ts`）允许多来源同键多对一，描述符与计划必须指向同一工具，
   未登记工具以 `TOOL_UNKNOWN` 拒绝（1093 I-03；`packages/harness-skill/src/skills.ts` 不存在）。
   见评审第二轮 A-01（`ARCHITECTURE-REVIEW-2026-12-03.md`，已清理，`git log --oneline -- 'docs/ARCHITECTURE-REVIEW-2026-12-03.md'`）。
3. **技能与工具是多对一，不是一一对应**：技能是治理面（谁可以调、要什么参数、怎么确认、限额与审计），
   工具是能力面（入参 schema、策略、可用性）；多个技能可共享 `image.t2i`/`image.edit`。
   实际执行 = 管道 guard 段工作流编译 + runtime 提交 ComfyUI。新增一种基础能力 = 扩展领域工作流 +
   新增一个工具注册项 + 绑定它的技能，而不是在 runtime 里加 `if` 分支。

## 8. 技能职责矩阵

| 技能 | 绑定工具 | 类别 | 必填 | 可选参数 | 明确拒绝 | 产出 | 不负责 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `t2i` 文生图 | `image.t2i` | 内置 | `prompt` | `negativePrompt`、`count` 1–4、`ratio`、`seed`、`steps`、`cfg`、`skillConfig` | 任何参考图（`reference`/`references`） | 1–4 张图 | 提示词扩写、参考图改造、多阶段 |
| `edit` 参考图编辑 | `image.edit` | 内置 | `prompt` + 1–4 张图（PNG/JPEG/WebP，≤50MB，mime 与内容校验） | `negativePrompt`、`count` 1–4、`ratio`、`seed`、`steps`、`cfg` | 无参考图；`reference` 与 `references` 同时传 | 1–4 张图 | 文生图、拼贴、模板换背景 |
| `archive` 角色档案 | `image.archive` | 内置 | `prompt` | `negativePrompt`、`seed`、`steps`、`cfg`、`stagePrompts`、`stageSampling` | `ratio`、`count ≠ 3`、参考图 | 3 张：主视觉/三视图/解构图（固定 9:16） | 被智能体调用（不在任何 `skillScope` 内） |
| `custom-*` 自定义 | `image.custom` | 自定义 | `prompt` + 按 `params` 声明 | 单张参考图（仅当声明了 `imageInputId`）、`params`（封闭字段） | `count`/`ratio`/`seed`/`steps`/`cfg`、多参考图、未声明参数 | 按 `params`（`batch_size` 1–4） | 覆盖内置参数、写内置工作流 |
| `comfy.*` | —（原语） | 传输工具 | 见各方法 | — | — | 原语结果（引用/历史/停止结果） | 鉴权、确认、审计、额度 |

补充规则：

1. **技能不做编排**：任何「先识别再出图」的多步逻辑都属于智能体；技能只接受已定稿的 `prompt`。
2. **智能体只用 `t2i`/`edit`**：这是当前预设能力面（`toolWhitelist`）的取值，不是执行器硬编码——能力面经
   `capabilitySurfaceOf` 暴露，换作用域是预设的事。若未来要放开 `custom-*`，先回答「自定义技能的参数如何映射到步骤」。
3. **技能启停是账号级的**：`skill_settings` 的 `enabled=false` 会让 `skills.list` 与 `invoke` 都拒绝；
   智能体运行前不检查技能启停，会在步骤执行时报 `skill_disabled`（按不可重试失败）。
4. **比例白名单属于预设**：`ratioOptions` 由预设声明，执行器只做「在表内则采用，否则回退」，
   不内置第二份比例表。

## 9. 跨域关注点责任表

● 负责　○ 参与　— 无关

| 关注点 | 内核 | 宿主 | 运行时 | 执行器 | 预设 | 客户端 |
| --- | --- | --- | --- | --- | --- | --- |
| 登录态 | — | ● `auth-store` / `auth-bridge` | ○ 调用前校验 | ○ `currentUser` | — | ○ 展示 |
| 工作台许可 | — | ● `workbench-license` | ○ `requireAccess` | ● 运行前 `assertCanRun` | — | ○ 降级提示 |
| 智能体启停 | — | ● 读 `agent_settings` | — | ● 策略校验 | — | ○ 设置页 |
| 智能体配额 | — | — | — | ○ 预留（`policy-quota` 未实现） | — | — |
| 技能启停 | — | ○ 存储 | ● 目录过滤 + 调用拒绝 | — | — | ○ 设置页 |
| 逐次确认 | — | ● 原生弹窗（非 desktop） | ● 发起确认 | ○ 计划确认门 | ○ 门文案 | ○ UI 内确认 |
| 重试 / 退避 | — | — | — | ● 步骤级 | ● 声明次数 | ○ 展示 |
| 单步超时 | — | — | ○ 运行级 30min | ● 步骤级 | ● 声明时长 | — |
| 取消 | — | ● IPC 请求信号 | ● ComfyUI stop | ● 运行/队列/门 | — | ● 按钮 |
| 运行持久化 | — | ● SQLite（只写 + 列表读） | — | ○ 触发写 | — | ○ 历史展示 |
| 步骤事件 | — | ● 广播 | — | ● 发射 | — | ○ 渲染 |
| 审计 | — | ● JSONL | ● 技能调用 | ● 智能体动作 | — | — |
| 错误码 | ● 定义（协议） | ○ 映射宿主异常 | ○ 抛 `HarnessToolError` | ○ 归一为 `AgentError` | — | ○ 展示 |
| 密钥 | — | ● safeStorage / 配置 | — | — | — | — |
| 六语词条 | — | ● 原生文案 | — | — | ● 预设中文文案 | ● 界面文案 |
| 比例白名单 | — | — | ● 校验 `ratio` 合法 | ● `ratioFrom` 解析 | ● 声明选项 | — |
| 技能 → 工具绑定 | — | — | ● 按 `toolId` 分派 | ○ 触发调用 | ● `skillBindings` | — |
| 工具白名单 | — | — | — | ● 能力面构造与调用边界过滤 | ● 声明 | — |
| 子智能体可调集（**2026-12-14 已落码**） | — | — | — | ○ 执行面在场后已在调用边界拒（宿主 `callTool` 的调度支，见 `G-09`） | ● 声明 `callablePresets` | ○ 设置页展示 |

读法：一行里出现两个 ● 就是「双职责」，必须写清楚谁是最终裁决者。当前有两处需要明确：
**确认**（运行时发起 vs 预设门文案 vs 客户端按钮，见 G-07）与**错误码**（协议定义 vs 三层映射，见评审 R-02）。

## 10. 三条调用链与权限矩阵

| 链路 | 入口 | `client` | 确认 | 并发/限额 | 可见技能 |
| --- | --- | --- | --- | --- | --- |
| 工作台直连 | `skill-ipc` → `ctx.harness.invoke` | `desktop` | 豁免原生弹窗（UI 内已确认） | 技能层 2 并发 | 全部已启用技能（含 `archive`、`custom-*`） |
| 智能体 | `agents:run` → 执行器 → 网关 → `ctx.harness` | `agent` | 计划确认门 + 原生确认（见 G-07） | 每账号 1 执行 + 3 排队；技能层 2 并发 | 能力面内（`toolWhitelist` 派生；当前 `image.t2i`/`image.edit`） |
| MCP | `transport-mcp` → 四工具 | `mcp` | 每次原生确认 | 技能层 2 并发 | `skills.list` 返回的已启用技能 |

三条链路共用同一套技能目录、同一套审计、同一套 ComfyUI 网关——这是「协议单源」的收益；
代价是**任何一条链路的限额或确认策略变更都会影响另外两条**，改之前必须同时看这张表。

## 11. 新增能力的判定规则

### 11.1 判定顺序

```
产出是一次生成（图片/文件）？
├─ 是 → 单步、参数封闭 → 技能（内置 or custom）；需要系统能力 → 工具 + 宿主端口
└─ 否 → 需要多步、需要 LLM 在步骤间产出内容？
        ├─ 是 → 智能体预设（新预设 or 复用现有骨架）
        └─ 否 → 纯计算/映射 → 领域纯函数（harness-workflow）
需要被多个预设复用？
├─ 是 → 抽骨架（kit），放 harness-agent
└─ 否 → 留在预设包
需要暴露给第三方客户端？
├─ 是 → 走既有 MCP 四工具（形状不变，冻结已解除）；本批不扩 MCP，新增工具须单独授权
└─ 否 → 桌面 IPC 投影
```

### 11.2 反例（写在这里是为了避免再犯）

| 反例 | 错在哪 | 正确落位 |
| --- | --- | --- |
| 把「三视图 + 解构图」做成智能体步骤 | 智能体做的是设定与主图，三阶段档案是工作台技能 | 工作台 `archive` |
| 把「亚马逊白底占比 85%」写进执行器 | 业务规则进了控制流 | 平台档案词表 + 提示词 |
| 为「食品智能体」新增一个 `food.*` 工具 | 工具是原语，出图只有 `comfy.*` | 复用 `t2i`/`edit` |
| 让预设静态代码按识别结果切分支 | 预设不是分支程序；可达技能由能力面决定 | 预设声明能力面与建议序列，选择交给运行期循环 |
| 在 UI 里直接判断「这个智能体能不能跑」 | 权限判断不能只在界面 | `AgentPolicy` + 后端返回错误码 |

## 12. 未落实的职责（缺口清单）

| ID | 缺口 | 影响 | 对应评审项 | 建议 |
| --- | --- | --- | --- | --- |
| G-01 | ~~`toolWhitelist` 无强制点~~ **已处置（2026-12-02；1093 I-04 改判）** | 能力面由 `capabilitySurfaceOf` 从 `toolWhitelist` 派生并在调用边界过滤；白名单不构成授权，放行归运行期 `policy` 管道 | R-03 | 见已清理的变更说明「能力工具化与职责接线」（2026-12-02，`git log --oneline -- 'docs/变更说明-2026-12-02-*'`） |
| G-02 | `capabilities` 仅展示 | 无实际危害，但易被误用为授权依据 | §4 不变量 11 | 在协议注释与本文件双处标注「仅展示/审计」 |
| G-03 | 配额/出口/审批三插件未实现 | 智能体运行次数与成本无上限 | R-01 关联 | 先在 `AgentPolicy` 留钩子，再做 `policy-quota` |
| G-04 | ~~运行态不跨重启，`interrupted` 不可达~~ **已处置（1093 I-04）** | 启动对账把本库在途运行标 `interrupted`（保留 `outputs`） | R-01 | 跨重启续跑不在本批范围 |
| G-05 | `archive` 的归属未写清 | 容易被读成「1079 没删干净」 | §6.3 | 本文件 §5.10 已定义；同步到 CONTRACTS 的技能表 |
| G-06 | 技能定义仍分散两处：描述符（`skills.ts`，字段已显式构造）与模板/默认值（`harness-workflow`） | 新增技能仍需改两处；工具绑定已单源（1087 I-04 处置，映射只在 `harness-skill` 的 `skillToolId`），剩余缺口是参数模板与默认值两处 | R-08 | 收敛为 `SkillDefinition` 单源（ADR-004） |
| G-07 | 确认职责叠加：计划门 + 原生逐次确认 | 用户可能被弹两次；或安全策略不清晰 | R-13 | 明确「计划门是否等同逐次确认」，二选一 |
| G-08 | `.agents/skills` 与 checkout 不一致 | 误导在本仓工作的 AI 代理 | R-10 | 标注适用仓库或移出 |
| G-09 | ~~**现状事实（非本设计引入）**：无「智能体调起智能体」的执行面——能力面只有 `skill_load` + 两枚规划工具 + 白名单内 `image.*`，`AgentRegistry.list()` 不递归，无调度工具与子运行因果~~ **旧口径如上；2026-12-14 本批落码后不再成立**：新增 `packages/harness-agent/src/tools/dispatch-tools.ts` 的 `AGENT_DISPATCH_TOOL_ID`，`packages/harness-agent/src/loop.ts` 的 `capabilitySurfaceOf` 按 `callablePresets` 非空并入该工具，`host/src/main/harness-agent-host.ts` 的 `callTool` 调度支按集合／深度／可用性在调用边界拒，子运行复用 `packages/harness-agent/src/executor.ts` 的 `AgentExecutor.run` | 四角色的「可调度」已从前一格的**声明 + 编译期判据 + 界面可见**推进到**运行期可拒、可起子运行**；**残余仍是缺口**：父运行的 `signal` 未透传给子运行（取消不级联）、子运行终态不回传父运行、父运行内没有自动分派，对外仍只能说「角色 1 可以分派」，不能说「自动分派 5 员」 | 本文 §5.16 与 §5.11 第 3 条；执行面步骤见 [实施方案](02-需求/1098-四角色预设与调度执行面/1098-四角色预设与调度执行面-实施方案.md) 的 I-06…I-10 | 错误码沿用 `invalid_arguments`、未开新码（本行原建议的两条红线已由该批满足）；残余三面按 §13.1 另批处置，`capability_denied` 仍无发射点（见 `G-10`） |
| G-10 | ~~描述符无「可调子智能体」位~~ **已落码（2026-12-14）**：字段挂在 `packages/harness-protocol/src/index.ts` 的 `AgentPresetDescriptor`（只增不删）。`HarnessErrorCode` 闭集里最接近的 `capability_denied` **仍无调度发射点**（实测仅 `packages/harness-protocol/src/index.ts` 的类型联合与名单数组字面），越集拒因仍借 `invalid_arguments`（与 `agentCallable` 的现状同形） | **界面消费面已推进一半（2026-12-15 更正原读数）**：本行原写「`grep -rn callablePresets apps/desktop/src` 现读 0 命中／设置页与座位下拉都不消费」——该读数随 1105／1106 落码作废，现读 5 命中分布在 3 个文件（`apps/desktop/src/shared/sessionModes.ts` 的分组判据、`apps/desktop/src/renderer/src/components/settings/SettingsSessionModesPanel.tsx` 与 `apps/desktop/src/renderer/src/components/settings/SettingsAgentsPanel.tsx` 的只读展示）；**座位下拉仍不展示**（1107 的 WP-UI 未落码，见 [1107 实施方案](02-需求/1107-会话模式角色扩展/1107-会话模式角色扩展-实施方案.md) §5.1），故「不运行某角色时说明它能调谁」仍未实现 | 本文 §5.16 | 消费面（展示 + 取消级联 + 子终态回传）另批做，需求侧记在 [REQUIREMENTS.md](REQUIREMENTS.md) 的 `REQ-G-16` 与 §7 `GAP-10`；同步面已更正：`apps/desktop/src/shared/ipc.ts` 是协议整表 re-export，协议加字段无须改该文件（登记见 [需求清单](02-需求/1098-四角色预设与调度执行面/1098-四角色预设与调度执行面-需求清单.md) §7 第 1 条） |

## 13. 变更纪律

### 13.1 新增智能体（checklist）

1. 在 `packages/harness-agent/src/identity.ts` 的 `AGENT_IDENTITY_RECORDS` 登记身份记录（单包，不新建包；骨架只能是既有工厂之一），`packages/harness-agent/src/presets/<short>.ts` 只留语料出处与薄转发。
2. `presetId = agent-{name}`；记录顺序派生 `packages/harness-agent/src/presets/index.ts` 的 `AGENT_PRESET_MANIFEST`，并加入 `HARNESS_PLUGIN_IDS`、`HARNESS_BUNDLES` 的 `agents` 组（缺一处会静默不生效）。
3. 优先复用现有骨架；确需新骨架时，骨架放 `harness-agent` 并导出，内容词表留在本包。
4. 每个技能步骤声明 `responsibility`；描述符的 `skillScope` 由步骤派生，`skillBindings` 与 `toolWhitelist` 由骨架自动生成（不要手写第二份）。
5. 同批写 `packages/harness-agent/agents/{short}/AGENT.md`（frontmatter 与正文，规范见 [AI-CONSTRAINTS.md](AI-CONSTRAINTS.md)），
   并由统一入口 `packages/harness-agent/scripts/check.mjs` 校验（调用 `scripts/lib/ai-doc-checks.mjs`
   的 `checkAgentPackage`，按 `AGENT_PRESET_MANIFEST` 与目录逐项配对）；根脚本 `scripts/check-ai-constraints.mjs`
   只做聚合与覆盖检查，不 import 产品包。
6. 单测覆盖：描述符（名称/描述/`skillScope`/`skillBindings`/`toolWhitelist`/`inputHints`/`plan`）、
   建议调用序列条数与技能绑定、条件与 `optional` 一致性（描述符没有 `inputModes`，输入提示走 `inputHints`）。
7. 本文件 §5 增加一行与一个小节；`docs/README.md` 的需求台账同步；冒烟插件计数更新；`npm run check:ai` 通过。
8. 不在执行器里加任何与 `presetId` 相关的分支。

### 13.2 新增技能

1. 先判定：内置（改代码）还是自定义（走 `project`/`custom`/`user` 目录能力包；`custom_skills` 表自 1093 起只是只读 legacy）。
   能用参数表达的不要新增内置技能。
2. 绑定工具：在 `packages/harness-tool/src/tool-ids.ts` 的 `IMAGE_TOOL_IDS` 加工具 id、在
   `packages/harness-tool/src/tools.ts` 的 `IMAGE_TOOLS` 注册名称/描述，并补 `inputSchema`/`policy`/`available`；
   在 `packages/harness-skill/src/skill-specs.ts` 让技能 `toolId` 指向它；工作流编译实现放
   `packages/harness-workflow`（`prepareWorkflow`），不要用技能名硬编码分支。
3. 内置技能必须同时更新：`BUILTIN_SKILL_SPECS`（`harness-skill`，分派/参数/执行器/门禁都从它派生）、
   描述符与参数（runtime，显式字段）、默认值与模板（`harness-workflow`）、参考图策略、宿主参数剥离规则
   （若被智能体调用）、MCP 快照（若暴露），以及 `packages/harness-skill/skills/{id}/SKILL.md`；
   新增描述符字段先登记到 `HARNESS_SKILL_DESCRIPTOR_FIELDS` 再更新快照。
4. 技能不做编排、不读会话、不写库；产物只经运行时回传。
5. 确认与限额沿用运行时，不在技能内自带。

### 13.3 新增工具

1. 工具定义注册在 `packages/harness-tool` 的 `ToolRegistry`；执行只经 runtime 的 `ToolExecutionPipeline`，
   工作流编译只经 `harness-workflow`。`packages/*` 不新增绕过管道的执行路径。
2. 默认不进 MCP；1093 D-09 第九轮定案：新能力只走桌面 IPC，不新增 MCP 工具面。
3. 先定义「是否需要逐次确认与审计」，再写实现；权限由 `policy` 三值与审批面决定，不依赖调用方自觉。

### 13.4 四角色扩充的改动面清单（施工工单；2026-12-14 加注：本节已落码，文本按开工前形态照录，落码后的现态读数见 §14.3 与 §14.4）

按「先让闸门转红、再让它转绿」的顺序排列——同批必须一起改，缺任一处都会静默不生效或让判据撒谎。

**A. 新增面（四份预设的自有落点）**

| 落点 | 要做什么 |
| --- | --- |
| `packages/harness-agent/src/presets/` | 四枚预设常量。角色 3 复用 `preset-kit.ts` 的 `createVisualPreset` 还是新骨架，由 §13.1 第 3 条判（现四套骨架：`createVisualPreset`／`createCommercePreset`／`createMenuPreset`／`createFurniturePreset`，都不是「编排型」，**优先新写一份编排型骨架而不是硬套视觉骨架**） |
| `packages/harness-agent/src/presets/index.ts` 的 `AGENT_PRESET_MANIFEST` | 8 → 12 条，**尾部追加**、顺序即界面顺序（§5.17）；同批改文件头注释里的「8 条」与「Q-11=A 的 8 条」表述 |
| `packages/harness-agent/agents/{script,storyboard,artist,retail-ops}/AGENT.md` | 四份约束文档（形制见 `docs/AI-CONSTRAINTS.md`）；目录名取预设短名（`agent-script` → `script`）。现读 `ls packages/harness-agent/agents` = 8 个目录；缺目录即被 `packages/harness-agent/scripts/check.mjs` 第二部分的「清单 ↔ 目录」配对判红 |
| `packages/harness-core/src/assembly.ts` 的 `HARNESS_PLUGIN_IDS` | 30 → 34 枚（**「现读」二字已失效，2026-12-16 现读 37 枚、其中 `agent-` 前缀 16 枚＝`agent-runtime`＋15 份预设**；本行的「30 → 34」与「9 枚＝runtime＋8 份」按 1098 拟稿时点照录，不作现值引用。复算：`node -e` 解 `packages/harness-core/src/assembly.ts` 的 `HARNESS_PLUGIN_IDS` 数组字面量，命令见 `docs/02-需求/1107-会话模式角色扩展/1107-会话模式角色扩展-实施方案.md` §3.1 第 3 条）。复算（勿用 `grep -c "^  '"`：实测该形制在整文件命中 33，含数组外行）：`node -e "const s=require('fs').readFileSync('packages/harness-core/src/assembly.ts','utf8');const m=s.match(/export const HARNESS_PLUGIN_IDS = \[([\s\S]*?)\] as const/);console.log([...m[1].matchAll(/'([^']+)'/g)].length)"` |
| `host/src/main/harness-bundles.ts` 的 `HARNESS_BUNDLES` | `agents` 组补四枚 id（现读该组 9 枚 = `agent-runtime` + 8 份预设，改后 13）。复算：`node -e "const s=require('fs').readFileSync('host/src/main/harness-bundles.ts','utf8');const m=s.match(/id: 'agents',[\s\S]*?\]/);console.log([...m[0].matchAll(/'agent-[a-z-]+'/g)].length)"`。**这一处漏了不报错、只在运行期表现为「目录里少四个」**——§13.1 第 2 条把「三处缺一处会静默不生效」写死了 |
| `apps/desktop/src/renderer/src/workspace/agentRouting.ts` 的 `AGENT_ROUTING_KEYWORDS` | 补四个键的 `object`／`context` 词表。C-09b 要求每词属**单一** preset 独占集，故新角色词与既有 8 员词**不得重叠**（重叠须降二级并登记进 `AGENT_ROUTING_SHARED_WEAK_WORDS`）；C-09c 要求每 preset ≥3 条可溯源独占词——**可溯源**指能在 `agents/{short}/AGENT.md` + `presets/{short}.ts` + `presets/data/{short}/**` 里 `grep` 到，补不出来的词应当删（见脚本注释）。键数复算：`grep -c "^  'agent-" apps/desktop/src/renderer/src/workspace/agentRouting.ts`（现读 8，改后 12） |

**B. 字段与判据（可调集）**

| 落点 | 要做什么 |
| --- | --- |
| `packages/harness-protocol/src/index.ts` 的 `AgentPresetDescriptor` | 只增 `callablePresets?: readonly string[]`（挂载位待 OPEN-06 裁定；若裁定挂 `AgentPreset` 则本行不做） |
| `packages/harness-agent/src/preset.ts` | 新增一份纯函数作判定真源（如 `callablePresetProblem`），形状照 `run-modes.ts` 的 `agentRunModeTableProblem()`——**返回问题串而不是抛错**，供判据脚本与单测双向调用（2026-12-17 加注：`callablePresetProblem` 已在 `preset.ts` 落码；被仿的 `agentRunModeTableProblem` 随 1114 D-01 删除，见本文头注） |
| `packages/harness-agent/scripts/check.mjs` | 新增判据（集合成员在册、无自引用、角色 1／2 无 `agent-ecommerce`、角色 4 无视觉族五员）；同时更新文件头注释里的「8 份 `AGENT.md`」 |
| `apps/desktop/src/shared/ipc.ts` 与 `docs/CONTRACTS.md` | 描述符字段只增的同步面（`AgentListResult` 直出描述符，客户端类型要跟上） |
| `scripts/check-ai-constraints.mjs` | 汇总行里的「8 份 `AGENT.md`」是**写死的中文串**（不是断言，改错了不会转红），须同步改成 12 或改成自报数（推荐后者：`AGENT_PRESET_MANIFEST.length`） |

**C. 「8」的锁：现读清单与逐处处置**

| 位置 | 现状形制 | 处置 |
| --- | --- | --- |
| `apps/desktop/tests/domain/agent-preset-manifest.test.ts` | `toHaveLength(8)` 两处 + 有序 8 项 `toEqual` 数组 + `new Set(...).size).toBe(8)` | 改 12、数组尾部追加四枚；这是 §5.17「尾部追加」的主要受益面（前 8 项不动） |
| `apps/desktop/tests/renderer/agentRouting.test.ts` | `toHaveLength(8)` 一处 + 键集与 manifest 相等断言 + `expect(tableWords.length).toBe(158)` 的表内词位锁 | 计数与词位数现读后改；18 句夹具的 `want` 需复核：新四员若与现有夹具语句抢词，会改变误派判定 |
| `host/tests/main/harness-agent-catalog.test.ts` | 自带一份 8 项 `PRESET_PLUGIN_IDS`、有序 `toEqual`、`toHaveLength(8)`、`PLAN_LENGTH` 逐预设步数表 | 四处同批改；`PLAN_LENGTH` 要按 §5.12–§5.15 的步数（4／4／5／4） |
| `packages/harness-agent/src/presets/index.ts` | 注释「8 条」两处（prose，不转红） | 同批改文案 |
| `apps/desktop/src/renderer/src/workspace/agentRouting.ts` | 注释「8 条 `pluginId`」（prose） | 同批改文案 |
| `apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx` | 注释「8 条 preset 的 `descriptor.icon` 恒未赋值」（prose，且是 icon 缺省的**唯一**依据） | 同批改文案 |
| `scripts/check-ai-constraints.mjs` | 输出串与头注各一处「8 份 `AGENT.md`」（prose，复算见本节末） | 见 B 表末行 |
| `packages/harness-agent/scripts/check.mjs` 与 `scripts/lib/ai-doc-checks.mjs` | 前者的头注两处「8 份 `agents/<short>/AGENT.md`」与「连同 8 份…」；后者一处注释「8 份 `AGENT.md` frontmatter」 | prose；两处断言都用 `AGENT_PRESET_MANIFEST.length` 自报，**不会转红** |
| `host/tests/main/harness-agent-presets.test.ts` | 头注「8 份 preset 在 `packages/harness-agent/src/presets/<id>.ts`」 | prose。**本文件不是增员锁**：它用自带 5 项 `PRESETS` 夹具（`toBe(5)`／`registry.list().length` 等），加 4 条预设不动它 |
| 测试文件内的**测试名**（prose 锁） | `agent-preset-manifest.test.ts` 的「清单恰 8 条，表键与 `descriptor.presetId` 同值同序（Q-11=A）」与注释「8 条内置预设的技能面…」；`agentRouting.test.ts` 的「manifest 恰为 8 条（复算：…）」「c+ 入库规模按签字稿定稿：一级 144 + 二级 14 = 158 条表内词位」「1094 C-12：八个 preset 各有正例与反例」「反例：任一 preset 的正例句都不会误命中其它 7 个 preset」；`harness-agent-catalog.test.ts` 的「agent-runtime + 8 个预设插件装配后 agents 目录返回 8 个描述符…」 | 改名的同时改数：「其它 7 个」在增员后是 11；这些串**不参与判定**，留着旧数只是撒谎 |
| `agentRouting.test.ts` 的 `POSITIVE` 夹具（**真锁**） | 8 项 `Record<presetId, 正例句>`，被 `expect(Object.keys(POSITIVE)).toEqual([...AGENT_ROUTING_PRESET_IDS])` 钉住；同批还有 18 句 `FIXTURES` 与 `toBe(158)`／`toBe(14)` 两枚词位锁 | 必须补四句正例，且每句要**走一级独占词唯一命中**（同文件断言 `result.tier).toBe(1)`）——这与 `check-agent-keywords.mjs` 的 C-09c「每 preset ≥3 条可溯源独占词」是同一批工作量，不能只补清单不补词 |
| `host/src/main/harness-agent-host.ts` | 注释「不属这 8 条」 | 改文案 |
| `AGENTS.md`／`docs/ARCHITECTURE.md`／`docs/README.md`／本文件 | `AGENTS.md` 首段：「以 25 个插件实现…（编译期清单 30 个 id，其余 5 个已声明未实现；生产 desktop profile 24 个，dev profile 25 个含 dev-hmr）」→ 四枚新插件都已实现，故 **25→29、30→34、24→28、25→29，「其余 5 个」不变**。`AGENTS.md` 门禁段明文「改 `AGENTS.md` 必须同步其中的数量口径…改前先复算」，本批受该条约束。`docs/ARCHITECTURE.md` 现读命中：「30 个」×1、「25 个」×2、「24 个」×1、「8 份」×1、「八个」×2，另有逐枚列 `agent-*` 插件与 `src/presets/{...}.ts` 文件名的两处清单。`docs/README.md` 现读命中：「8 份」×1、「八个内置智能体」×1。本文件 §3 表格行「内置 8 份预设」与本节措辞 | **`check-doc-refs` 与 `check-five-piece` 都不校这些数**（实测 `grep -c "AGENT_PRESET\|preset\|agent-" scripts/check-doc-refs.mjs` = 0）：闸门不转红，只能靠本条清单拦住。复算：`grep -rc "30 个 id" AGENTS.md`（1）、`grep -c "agent-" docs/ARCHITECTURE.md`（9）、`ls packages/harness-agent/src/presets/*.ts \| wc -l`（9 = 8 份预设 + `index.ts`）。改写按枚点名，不批量替换数字 |

> **点名更正**：本轮收到的落点清单把「锁住 8」说成六处、并把 `scripts/check-doc-refs.mjs` 列入其中。实测该脚本
> `grep -c "AGENT_PRESET\|preset\|agent-" scripts/check-doc-refs.mjs` **为 0**——它只校文档引用与路径，不认识预设清单；
> 真正的数值锁在三个测试文件（上表前三行，共 8 枚断言点），其余六行是**不会转红的 prose 计数**。
> 上表按现读实况列，不沿用「六处」这个数。

> **同数不同轴——批量替换数字会改错的八处（实测现读，均与预设条数无关，不动）**：
> `packages/harness-domain/RESOLUTION.md` 的「8 个内置比例」与 `scripts/lib/ai-doc-checks.mjs` 里
> `if (ratios.length !== 8)` 的比例覆盖锁；`apps/desktop/tests/renderer/locale-mode-terms.test.ts` 的
> 「那 8 枚是真简繁异形」；`host/tests/main/harness-runtime.test.ts` 与 `host/src/main/harness-plugins.ts` 的
> 「既有 8 枚 confirm 计数例」；`packages/harness-agent/agents/character/AGENT.md` 与
> `packages/harness-agent/agents/ecommerce/AGENT.md` 的「八个字段」；`scripts/check-doc-refs.mjs` 头注的历史「那 8 条」；
> `scripts/check-ai-constraints.mjs` 头注的「08 个垂直智能体包」。
> 复算（本命令、本仓现读，不含 `docs/`，口径＝整行命中数）：
> `grep -rnE "8[[:space:]]*(份|条|个|键|行|枚)|八个" apps packages host core ui scripts AGENTS.md | wc -l` → **41**。
> 上面两段点名其中与预设清单无关的 8 处，其余为需逐处处置的增员面；命中的扩展名口径比本命令宽的要少，
> 换 `grep` 与换 `node` 遍历会得不同数（本仓实测 41 与 37），故**判据只认写明的这一条**。

> **改写 prose 时别碰这一处**：`scripts/check-ai-constraints.mjs` 头注里的「1092 I-07：08 个垂直智能体包并入
> `harness-agent` 后」指**并入前**的历史包数，与本清单条数无关，不随 8→12 变动。
> 同文件的「8 份」实测 2 处：头注一处、`console.log` 汇总串一处。后者是**写死的中文串**、不是断言，
> 改错了不会转红；两处都要改，推荐把汇总串改成 `AGENT_PRESET_MANIFEST.length` 自报数，此后不再随增员改写。

**D. 测试：新增 / 改写 / 反向证据**

1. 新增：`packages/harness-agent/test/`（现读四份：`executor.test.ts`／`loop.test.ts`／`plan-tools.test.ts`／
   `run-modes.test.ts`）下补四枚预设的描述符断言（§13.1 第 6 条列的字段集）+ 可调集判定纯函数的
   正反对（在册成员过、自引用与越族成员红）。
2. 改写：上表 C 前三行的计数与数组。
3. **反向证据（P-1 硬禁必做项，缺此项即视为未验）**：往 `agent-retail-ops` 的 `callablePresets`
   **注入一枚 `agent-character`**，跑 `node packages/harness-agent/scripts/check.mjs`，要求 **非 0 退出**且失败行点名
   `agent-retail-ops`；再把注入撤掉跑一次要求 0 退出。两臂都要留命令与退出码。
   恒真注入（断言本身不看集合内容）等于无操作注入，不作证据。
4. 接线锁：`grep -c "callablePresets" packages/harness-agent/scripts/check.mjs` ≥1 且判据真读字段——
   只加字段不加判据，绿 run 不证明任何东西。

**E. 契约快照：不需要重写（实测射程）**

`node scripts/contract-snapshot.mjs --check` 的两段射程是 MCP `tools/list` 四工具定义与 `skills.list` 的
描述符字段集（`HARNESS_SKILL_DESCRIPTOR_FIELDS`，`packages/harness-protocol/src/index.ts`），
**不含** agent 描述符；`agents.*` 默认不注册 MCP。⇒ 本扩充不产生快照基线变更，
**也不得**为「顺手」跑 `--write`：`AGENTS.md` §3 的命令表注明「不带 `--check` 会覆写基线」，
而覆写基线是**不可逆面**，按 `AGENTS.md` §6 第 1 条（破坏性或不可逆操作）须先取得授权。收口仍跑 `--check` 一次并记退出码。



**F. 与 §13.1 checklist 的差额（落码批必须补，本批刻意不做）**

| §13.1 条 | 本批状态 | 落码批要做什么 |
| --- | --- | --- |
| 第 3 条「优先复用现有骨架」 | **刻意偏离**：四套骨架（`createVisualPreset`／`createCommercePreset`／`createMenuPreset`／`createFurniturePreset`）都把技能步进计划，而角色 1／2／4 无技能步；硬套会造出「声明了技能却调不到」的假面 | 新写一份编排型骨架（同包导出，按第 3 条后半句），角色 3 复用 `createVisualPreset` 的判断也在此批一并定 |
| 第 7 条「本文件 §5 增加一行与一个小节」 | 只写了小节（§5.12–§5.15），**§5.1 总表未增四行**——增员未落码时总表要保持「现状实况」 | 落码同批在 §5.1 增四行，并把本文 §1 的 2026-12-14 例外段撤下（该段的效力到落码为止）。**执行实况加注（2026-12-14 文档同步棒）**：§5.1 总表已补四行，§1 例外段按本仓维护约定**就地加注作废、未抹除原文**，与本列推荐形制不同 |
| 第 7 条「`docs/README.md` 的需求台账同步」 | 未同步 | 落码同批改 `docs/README.md` 的「八个内置智能体」与 §4 计数（现读「八个」×1、「8 份」×1） |
| 第 7 条「冒烟插件计数更新」 | 未同步 | `node scripts/smoke-desktop.mjs` 的插件计数断言随 `HARNESS_PLUGIN_IDS` 30→34 更新（见 V-17） |
| 第 8 条「不在执行器里加 `presetId` 分支」 | 本设计的判定真源是纯函数 + 编译期判据，不在执行器分派 | 落码时若把越集拒做进 `loop.ts` 的分支，即违反第 8 条——拒点应在调用边界（§5.16 判定归属第 2 条） |



## 14. 验收口径

### 14.1 本文职责面（既有）

本文的变更不产生运行时行为，验收以文档一致性为主：

```bash
node scripts/check-package-boundaries.mjs     # 新增预设包后仍需 EXIT 0
node scripts/contract-snapshot.mjs --check    # 职责变更不得改变 MCP 四工具
npm run typecheck
npm test -w @soforge/harness-agent         # 预设描述符/步骤断言
npx vitest run host/tests/main/harness-agent-tool-binding.test.ts   # 工具/技能/智能体接线
npm run check:ai                              # AGENT.md / SKILL.md 与代码一致
```

人工核对：本文件 §5 的内置预设与 `AGENT_PRESET_MANIFEST` 一一对应（条数以清单现读为准，本文不另记数）；§8 的技能表与
`BUILTIN_SKILLS`、`SkillDefinition`（待建）一致；§9 的 ● 归属与代码调用点一致。

### 14.2 本批（只写文档）的验收

1. `git diff --cached --name-only` 输出为空（全仓口径，本批不 stage 任何东西）。
2. **本批只写这两份文档**：判据是 `git status --porcelain -- docs/REQUIREMENTS.md docs/DESIGN-AGENTS-SKILLS.md`
   得两行 ` M`，且本批对任何 `.ts`／`.tsx`／`.mjs`／`package.json` 零写入。**不得用全仓 `git status` 作本条判据**：
   本仓是多棒共享工作树，收笔时全仓另有数十项他棒改动（含 `AGENTS.md`、`docs/CONTRACTS.md`、`docs/README.md`、
   `scripts/check-doc-refs.mjs` 与若干 `.ts`），把它们算进本批即归因错误——归属以 mtime 与逐路径 status 为准。
3. `npm run check:docs` EXIT 0（= `check-five-piece` + `check-doc-refs` + `check-package-boundaries`
   + `check-agent-keywords` + `check-news-copy` 五段串跑，实测于根 `package.json` 的 `check:docs`）。
4. `node scripts/check-doc-refs.mjs` EXIT 0。
5. `grep -nE '\.(ts|tsx|mjs|json|md):[0-9]+' docs/REQUIREMENTS.md docs/DESIGN-AGENTS-SKILLS.md` 无命中。
6. `grep -nE "[0-9]+(\.[0-9]+)?\s*(元|万元|块|円)|[￥¥]\s*[0-9]" docs/REQUIREMENTS.md docs/DESIGN-AGENTS-SKILLS.md`
   无命中。**判据是部分的**：同一命令对 `docs/news/*.md` 也 0 命中（实测 news 不带「数字+币种」词形），
   故此条只防今后拄入，不证明 news 面无价格。
7. `grep -c "未落码" docs/DESIGN-AGENTS-SKILLS.md` ≥ 1，且 §1 例外段与 §14.2/§14.3 的节号在该段内被点名。
8. `grep -c "^  {" packages/harness-agent/src/presets/index.ts` = 8（本批未动清单）。
   **第 8 条自此失效（2026-12-14 落码批后复跑＝12；1102 后该命令读数 0，条数改以 `grep -c "^    id: 'agent-" packages/harness-agent/src/identity.ts` = 12 复算）**；第 7 条仍成立（本文保留「未落码」字样属历史口径的点名，
   不是现状声明）。第 1／2 条的「零代码」只约束那个文档批本身，落码批另计。

### 14.3 四角色落码批的验收条款（每条一个可执行判据）

基线读数（本文写入时实测，**旧口径照录**）：manifest 8、`HARNESS_PLUGIN_IDS` 30、`HARNESS_BUNDLES.agents` 9、
`agents/` 目录 8、`AGENT_ROUTING_KEYWORDS` 键 8；`agent-preset-manifest.test.ts` 10 例 /
`agentRouting.test.ts` 49 例 / `agent-palette.test.ts` 3 例 / `harness-agent-catalog.test.ts` 3 例
＝ 4 文件 65 例全绿（`npx vitest run` 于 `apps/desktop`）。

**落码后现态（2026-12-14 复跑，上一段是写入当时的基线、不回改；1102 后来源同步）**：五枚计数全部前进——
manifest **12**、`HARNESS_PLUGIN_IDS` **34**、`HARNESS_BUNDLES.agents` **13**、`agents/` 目录 **12**、
描述符分派投影键 **12**（1102 起渲染层无本地词表，投影随描述符来自 `identity.ts` 记录）。逐条复算：
`grep -c "^    id: 'agent-" packages/harness-agent/src/identity.ts`、
上表 V-02 的 `node -e` 式、V-03 的 `node -e` 式、`ls packages/harness-agent/agents | wc -l`、
`node scripts/check-agent-keywords.mjs` 的 C-09e（投影 == 记录，逐词逐序）。
同批分派词表随增员前进：`node scripts/check-agent-keywords.mjs` 现读 **EXIT 0**、汇总行给
**词条槽 182（一级 168 + 二级 14，弱词登记 14 条）**，身份记录 12 == manifest 派生 12、投影 12 == 记录 12，严格可溯源独占 117 条，
18 句夹具正确命中 12（一级 10／二级 2）、误派 0、误回落 0，另有「刀」一条待观察（词挂在 `agent-weapon`、
语料只在 `agent-food`）。算式：旧槽 158 + 四枚新员各 6 条一级词 = 182（`158 + 4 × 6`）。
**`TIER1_SLOT_FLOOR` 在 1102 按现词表抬高为 168**（现读一级槽 168 == 下限 168，余量 0；算式见 `scripts/check-agent-keywords.mjs` 的 `TIER1_SLOT_FLOOR` 注释）。
本文 §13.4 表 C 里「`toBe(158)`／`toBe(14)`」「一级 144 + 二级 14 = 158」等锁位串是**工单文本对改动前形态的描述**，
按原样保留；测试文件里的对应断言已随本批前进，复算以本节脚本汇总行为准，不以 §13.4 的行文为准。

**1107 后现态（2026-12-15 复跑，文档收口棒；本节上段「落码后现态」的读数自此是 1098–1102 时点值）**：同一批五枚计数再前进——
manifest **15**、`HARNESS_PLUGIN_IDS` **37**、`HARNESS_BUNDLES.agents` **16**、`agents/` 目录 **15**、描述符分派投影键 **15**（复算式逐条同下表 V-01…V-05，实测读数见 1107 的
[方案验收](02-需求/1107-会话模式角色扩展/1107-会话模式角色扩展-方案验收.md) §3）。分派词表随三枚新员前进：`node scripts/check-agent-keywords.mjs` 现读 **EXIT 0**、汇总行给
**词条槽 200（一级 186 + 二级 14，弱词登记 14 条）**、黑名单 7 条未回表、签字补齐 60/60、严格可溯源独占 **135** 条／自家语料命中 135 条，
身份记录 15 == manifest 派生 15、投影 15 == 记录 15，18 句夹具正确命中仍是 12（一级 10／二级 2）、误派 0、误回落 0，另有 **15 条正例唯一一级命中**；
待观察由 1 条增至 **2** 条（「刀」挂 `agent-weapon`、语料只在 `agent-food`；「驱动」挂 `agent-vehicle`、语料只在 `agent-artist`）。
算式：旧槽 182 + 三枚新员各 6 条一级词 = 200（`182 + 3 × 6`）。`TIER1_SLOT_FLOOR` 未随本批改写、仍为 168，故一级槽余量由 0 变为 **18**。
本棒未复跑需要注入源码的反向证据臂（V-11…V-14）与真机面（V-17 的 `npm run smoke:desktop` 由实现批跑过并留档），下表 V-01…V-05 的「期望」列已就地标注时点。

| 编号 | 判据 | 期望 |
| --- | --- | --- |
| V-01 | `grep -c "^    id: 'agent-" packages/harness-agent/src/identity.ts`（1102 起；`presets/index.ts` 由记录派生、无字面条目） | 12（＝1098 批时点值；1107 尾追加三员后同命令现读 **15**，见本节末段「1107 后现态」） |
| V-02 | `node -e "const s=require('fs').readFileSync('packages/harness-core/src/assembly.ts','utf8');const m=s.match(/export const HARNESS_PLUGIN_IDS = \[([\s\S]*?)\] as const/);console.log([...m[1].matchAll(/'([^']+)'/g)].length)"` | 34（1098 批时点值；1107 后现读 **37**） |
| V-03 | `node -e "const s=require('fs').readFileSync('host/src/main/harness-bundles.ts','utf8');const m=s.match(/id: 'agents',[\s\S]*?\]/);console.log([...m[0].matchAll(/'agent-[a-z-]+'/g)].length)"` | 13（1098 批时点值；1107 后现读 **16**＝agent-runtime + 15 份预设） |
| V-04 | `ls packages/harness-agent/agents \| wc -l` | 12（1098 批时点值；1107 后现读 **15**——目录名不带 `agent-` 前缀，复算别加 `agent-*` 通配） |
| V-05 | `node scripts/check-agent-keywords.mjs` 的 C-09e（描述符投影键 == 身份记录；1102 起渲染层无本地词表） | 12（1098 批时点值；1107 后现读 **15**，逐词逐序仍等值） |
| V-06 | `node packages/harness-agent/scripts/check.mjs` | EXIT 0（含清单 ↔ 目录配对与新判据） |
| V-07 | `node scripts/check-agent-keywords.mjs` | EXIT 0（C-09a 身份记录==清单派生、C-09e 投影==身份记录、C-09b 独占归属、C-09c 每 preset ≥3 可溯源独占词与一级槽下限、C-09d 18 句夹具零误派） |
| V-08 | 在 `apps/desktop` 跑 `npm run test` | EXIT 0，汇总 `Test Files`／`Tests` 两行留存 |
| V-09 | 在 `apps/desktop` 跑 `npx vitest run ../../host/tests/main/harness-agent-catalog.test.ts` | `Test Files 1 passed`；从仓根直跑得「1 failed / no tests」＝配置假阴，不作证据 |
| V-10 | 有序数组锁：`agent-preset-manifest.test.ts` 的 `toEqual` 前 8 项与改动前逐字相等，末 4 项为四枚新 `pluginId` | 断言过 |
| V-11 | **P-1 反向证据（必做）**：注前取基线 V-06=0；把 `'agent-character'` 注入 `agent-retail-ops` 的 `callablePresets`；跑 `node packages/harness-agent/scripts/check.mjs` | 非 0，且输出行含 `agent-retail-ops` 与 `agent-character`；撤注入后回 0 且 `git status --porcelain -- packages/harness-agent/src/presets/` 为空 |
| V-12 | **角色 1／2 排除 ecommerce 的反向证据**：把 `'agent-ecommerce'` 注入 `agent-script` 的 `callablePresets`，跑 V-06 同命令 | 非 0；撤注入后回 0 |
| V-13 | 集合成员在册的反向证据：注入一枚不存在的 id（如 `'agent-nope'`），跑 V-06 同命令 | 非 0（证判据真读集合内容，排除恒真注入＝无操作注入） |
| V-14 | 无技能步合法性正向：角色 1／2 的 `steps` 不含 `skill` 步，跑 V-06；并断言 `capabilitySurfaceOf` 结果的工具 id 集不含 `image.*` 任一（新测试） | V-06 EXIT 0，断言过（§5.11 第 2 条） |
| V-15 | 描述符字段只增：`node scripts/contract-snapshot.mjs --check` | EXIT 0；本批不得出现 `--write` 的调用记录 |
| V-16 | 六语零新键（默认裁定）：`git status --porcelain -- apps/desktop/src/renderer/src/locales` | 输出为空；若 OPEN-08 裁定改 `descriptor.name` 对外文案，则本条改为 `de-DE`/`en-US`/`ja-JP`/`ko-KR`/`zh-CN`/`zh-TW` 六目录同批出现且键集相等 |
| V-17 | 运行期终态：`npm run smoke:desktop` | EXIT 0（`inject` 缺项在测试面静默、只在此处暴露） |
| V-18 | prose 计数扫面：`grep -rnE "8 个内置预设\|8 份\|8 条\|8 键\|八个\|30 个 id\|25 个插件实现" AGENTS.md docs/README.md docs/ARCHITECTURE.md docs/REQUIREMENTS.md docs/DESIGN-AGENTS-SKILLS.md packages/harness-agent/src/presets/index.ts apps/desktop/src/renderer/src/workspace/agentRouting.ts apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx host/src/main/harness-agent-host.ts scripts/check-ai-constraints.mjs` | 指本清单的命中为 0 或已按现读改写。**口径**：该命令数整行命中、含本条款自身写下的字面，本文落码前实测 41 行（活探针，非 0 基线）。**判据部分机检**：这些是注释与文案，改错不转红，须逐个命中点名 |
| V-19 | 描述符新字段是可选：`npm run typecheck` | EXIT 0。`apps/desktop/tests/renderer/agent-palette.test.ts` 用自造 fixture 构造 `AgentPresetDescriptor` 字面量（现读 3 例全绿，不读 manifest）——若把 `callablePresets` 声明成必填，红点出现在 typecheck 而非该测试的 run（vitest 剥类型不报错） |

### 14.4 落码后复跑核对（2026-12-14，文档同步棒）

上表是**验收计划**，本节记哪些行已由本棒当场复跑、哪些没有——判据不因文档同步而视为自动通过。

| 行 | 本棒复跑读数 |
| --- | --- |
| V-01／V-02／V-03／V-04／V-05 | 12／34／13／12／12，全等期望值 ✓（1102 后 V-01 改由 identity 记录复算、V-05 改由 C-09e 投影键复算，读数仍 12） |
| V-06 | `node packages/harness-agent/scripts/check.mjs` EXIT 0，汇总行自报「12 条；可调集声明 4 条／成员 24 枚（在册、非自含、不撞族别禁集）」，逐员行给 `agent-script(steps:4,skills:0,…,callable:7)`／`agent-storyboard(…,callable:7)`／`agent-artist(steps:5,skills:2,…,callable:7)`／`agent-retail-ops(…,callable:3)` ✓ |
| V-07 | `node scripts/check-agent-keywords.mjs` EXIT 0，槽数现态见 §14.3 基线段 ✓ |
| V-15 | `node scripts/contract-snapshot.mjs --check` EXIT 0（4 个工具，`tools` sha256 前缀 `4bff648958c6`）✓；仓内无本棒发起的 `--write` |
| V-16 | **原形制在本共享工作树不可执行**：`git status --porcelain -- apps/desktop/src/renderer/src/locales` 现读 12 行 ` M`（六语 × `desktop.json`+`workspace.json`），但脏面属他批（新增行抽样可见模型连接「全局默认」与提示词整理文案，无一条含四枚新角色名）⇒ 替代口径：`git diff -- apps/desktop/src/renderer/src/locales \| grep -E "^\+" \| grep -E "剧本统筹\|分镜统筹\|原画智能体\|网店运营\|agent-script\|agent-storyboard\|agent-artist\|agent-retail-ops"` 现读 0 命中，且 HEAD 的 `zh-CN/workspace.json` 已有「分镜提示词」（`grep -c` = 1）⇒ 判「1098 未新增六语键」成立，**不判 V-16 通过**（porcelain 非空这一事实要留给单一工作树复跑） |
| V-18 | prose 扫面**命中数不作基线**（该命令数整行命中、含本条自身写下的字面，行数随本文增删变动）；本棒把命中逐处归类，结果如下——**本仓已同步**：`packages/harness-agent/src/presets/index.ts` 头注（「Q-11=A 的 8 条 + 1098 R-01 的 4 条 = 12 条」）、`apps/desktop/src/renderer/src/workspace/agentRouting.ts` 注释（「与 `AGENT_PRESET_MANIFEST` 的 12 条 `pluginId` 相等」）、`apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx` 注释（「12 条 preset 的 `descriptor.icon` 恒未赋值」）、`host/src/main/harness-agent-host.ts` 注释（「不属这 12 条」）、`scripts/check-ai-constraints.mjs`（已改自报数，注释点名「原字面是『8 份』」）、`docs/README.md`（「十二个内置智能体」）、`docs/ARCHITECTURE.md`（「十二个内置智能体」「29 个实现 / 34 个编译期 id」「桌面 profile 28 个」）。**仍属撒谎的现行陈述**：`AGENTS.md` 首段的「25 个插件实现…编译期清单 30 个 id…生产 desktop profile 24 个，dev profile 25 个」——现读 29/34/28/29，该文件在本棒禁改面，已开 `docs/REQUIREMENTS.md` 的 OPEN-10 登记（改它需用户授权）。**其余命中是历史读数或工单文本**（本文 §13.4 表 C 与表 F、`docs/REQUIREMENTS.md` 的 2026-12-11 台账行、本节 V-18 自身字面），按规矩保留 |
| V-19 | `npm run typecheck`（仓根，全工作区）EXIT **0**，日志末段是 `@soforge/react-ui` 的 `tsc --noEmit` ⇒ `callablePresets` 是可选成员、`agent-palette.test.ts` 的自造 fixture 未被破坏这一判据成立 ✓ |
| V-08／V-09／V-10／V-11…V-14／V-17 | **本棒未复跑**（文档同步棒零代码写入，跑测试与冒烟属实现／验收棒的列）。V-11…V-14 的三臂反向证据需注入源码，只能由持有该路径的棒执行；V-17 `npm run smoke:desktop` 是 `AGENTS.md` 记的该域终态判据，本棒只登记其未复跑状态 |
