# Agent 长任务规划与执行规范（Agent Long Task Spec）

| 项 | 值 |
| --- | --- |
| 定位 | 预设 Agent 的**长任务规划与执行**唯一规范：交付单元、循环预算、工具边界、进度事件、用户自定义专项预设的声明与验收口径 |
| 效力 | 与 [DESIGN-PRESET-SPEC.md](DESIGN-PRESET-SPEC.md) 并列；长任务字段、循环语义、读取边界与 `unit`／`progress` 事件以本文为准，与旧版提示词或旧目录说明冲突时以本文为准，**不考虑老版本兼容** |
| 术语前提 | 项目中只有 **Agent 预设（专家智能体）** 可以被称为「Agent」；其他能力一律作为 **Skill（技能）** 加载（含历史上被称为「子智能体／资产智能体」的那 8 枚对象），遵循 [DESIGN-PRESET-SPEC.md](DESIGN-PRESET-SPEC.md) §18 与 `packages/harness-skill` 的通用技能规范，在项目中显式归类到 **Skill** 类目 |
| 实现真值 | 代码与契约优先：`packages/harness-protocol/src/index.ts` 的 `AgentLongTaskPolicy`／`AgentPresetDescriptor.longTask`，`packages/harness-agent/src/long-task.ts`，`packages/harness-agent/src/loop.ts`，`packages/harness-tool/src/workspace/read.ts`，`packages/harness-domain/src/session-projection.ts` |
| 当前落码状态 | **部分实现**：策略解析、循环回合覆写、提示词注入、`read_workspace` 工具与路径白名单、`report_unit` 交付单元回报与计划清单播种、`unit`／`progress` 事件写侧与折叠、长任务进度用户可见反馈（会话流进度卡 + 运行卡片内紧凑条，三语词条，真机两视口已取读数）、进度台账落盘与续跑自愈（产物核验/对账/同 key 去重）、计划提交前预算预检、确认门落单元边界判据（声明面 + 运行面）、目录化预设包装载器（三根扫描/信任启停/对账日志/`longTask` 读取/宿主接线）已落码并有测试；资产智能体塌成技能、独立交付清单摘要、座位面 `unavailableReason` 接入与真模型端到端等仍属未完成，逐条归口 [VERSION-NEXT-BACKLOG.md](VERSION-NEXT-BACKLOG.md) |

---

## 1. 目标与边界

本规范解决三个问题：

1. **预设智能体能稳定跑长任务**：把超出单次回复容量的交付拆成稳定交付单元，按轮次预算逐步规划与执行，每轮只交付一个单元，中断后可续跑、完成后给出交付清单。
2. **用户可以自定义专项 Agent 预设**：领域专家只需声明目标、交付单元形状、预算、可读工作区范围与可用 Skill，不需要改内核，也不需要写第二个循环。
3. **最大化「一切皆插件」**：内核只提供循环、工具管道与服务容器；预设内容、技能知识、工具工作流与宿主能力各自以插件或目录包形式挂载，不把领域逻辑写进内核。

**不在本规范内**：ComfyUI 工作流 JSON 的内部实现；`soforge-design` 组件规范；通用 Skill 执行契约（归 [DESIGN-AGENTS-SKILLS.md](DESIGN-AGENTS-SKILLS.md) 与 `packages/harness-skill`）；UI 视觉规范（归 [DESIGN.md](DESIGN.md)）。

---

## 2. 唯一 Agent 类目与 Skill 归类（新版本口径）

| 类目 | 判定 | 承载 | 是否可称为 Agent |
| --- | --- | --- | --- |
| **Agent 预设** | 在册的专项／专家智能体：拥有独立座位、独立运行、自己的 `longTask` 策略与可用能力面 | 预设目录包 `AGENT.md`＋身份声明（内置主清单为编译期记录 `AGENT_IDENTITY_RECORDS`，1127 把原 8 枚资产角色塌成 `kind: skill` 后现读 7 枚，复算 `git grep -c "id: .agent-" HEAD -- packages/harness-agent/src/identity.ts`；〔原句「内置 15 枚……1126 起 15 枚全量声明 `longTask`」为 1126 时点口径，本行按现盘翻正，枚数不在本文钉死〕；目录包装载器 `preset-fs.ts` 已落码；现读 7 枚全量声明 `longTask`） | **是，且仅此一类** |
| **Skill** | 声明式能力包：给在场 Agent 提供领域知识、字段口径、写法约束或某项受治理能力；由 `skill_load` 装载正文，不拥有独立运行 | `packages/harness-skill` 内置声明与 `project`／`custom`／`user` 三根目录包 | **否**；界面与文档归 Skill 类目，不得以「智能体」命名 |
| **历史对象「子智能体／资产智能体」** | 1117 前与预设并列的第二维 | **一律塌成 Skill（角色技能）**，保留写法与字段口径，不保留独立座位、运行、授权与调起语义 | 否；「子智能体」不再是项目一级名词 |
| 插件 / 工具 / 工作流 | 内核装配单元 / 能力工具 / ComfyUI 工作流 JSON | `packages/*`、`host/src/main/bindings/`、`packages/harness-workflow` | 否 |

**硬规则**：

- 新增任何「能独立规划、独立运行、独立落盘」的角色 → 只能是 **Agent 预设**；新增任何「只提供口径或能力」的知识 → 只能是 **Skill**。
- 预设与技能正文不得出现「调起另一个 Agent」的声明或指令；跨角色协同只有两种合法形态：**技能装载**（把说明书并入当前 Agent 上下文）与**工作区文件接力**（上一角色落盘、下一角色读取）。
- 目标冲突一律按新版本口径处理：不留旧字段别名，不做双读，不保留兼容投影。

---

## 3. 长任务模型

一次长任务 = 一个 Agent 预设的一次运行，按下列阶段推进：

```
输入/指令 → 预算与单元规划 → [单元执行（读→写/产出→回报摘要）]* → 交付清单 → 终态
                    ↑________________ 每完成一个单元立即进入下一个 ________________|
```

| 概念 | 定义 | 约束 |
| --- | --- | --- |
| **交付单元（unit）** | 可被独立验收、可被中断后安全续跑的最小产出块（一章正文、一张图、一张角色卡、一套卖点） | 必须有稳定 `key`（续跑与事件都用它指代）；不得用序号代替 |
| **单元预算** | 单单元目标体量 `unitChars` | 模型规划时须满足 `ceil(总量 / unitChars) ≤ maxTurns`；不成立先缩小任务范围或调预算，不得中途截断已开始的单元 |
| **回合预算** | 本预设单次运行的回合上限 `maxTurns` | 循环上界与超限错误文案读**同一个解析值**；超限按执行失败收口，不静默「完成」 |
| **确认门** | 需要用户显式放行的点 | 必须落在单元边界，不得切在单元中间；确认粒度沿用既有工具审批/确认门口径 |
| **交付清单** | 长任务收口呈现 | `done / skipped / failed` 终态集合 + 每单元一句结论；不得在对话里复述全文 |
| **进度回喂** | 每单元向会话层报告 `已完成/总数 + 当前 key`（〔原句「每单元/每步」的「每步」随 `step` 档退场，于 2026-12-19 失效，保留供对照〕） | 按 `progressMode` 档位开关（现读两档 `off`／`unit`，且 `off` 在宿主调用边界真不写事件；〔原句写作「现盘三档 `off`／`step`／`unit`……落码前 `off` 仍照推事件」——那是 1131 批 `R-05` 落码前的取数，于 2026-12-19 失效，保留供对照。该收窄已随 `3b058bc` 入库，入库态同为两档（复算＝`git grep -n AGENT_LONG_TASK_PROGRESS_MODES HEAD -- packages/harness-agent/src/long-task.ts`）〕）；事件落 `unit`／`progress` 并经投影折叠 |

**完成判据**（与既有自主循环一致）：一轮无工具调用（`{"calls":[]}` 或纯文本）即任务完成；全部单元完成后的最终回复必须是交付清单而非半截正文。

---

## 4. 预设声明契约

预设级覆写位位于 `AgentPresetDescriptor.longTask`（协议类型 `AgentLongTaskPolicy`，只增可选；身份记录同名字段经投影直取）。四键全部可选，**缺省值与非法值回落内置默认（fail closed）**：

| 键 | 类型 | 缺省 | 语义 | 校验 |
| --- | --- | --- | --- | --- |
| `maxTurns` | 正整数 | `24`（`DEFAULT_LONG_TASK_MAX_TURNS`） | 本预设单次运行回合上限 | 整数 `1–500`；越界拒绝 |
| `unitChars` | 正整数 | `1200`（`DEFAULT_LONG_TASK_UNIT_CHARS`） | 单个交付单元的目标字符体量 | 整数 `1–200000`；越界拒绝 |
| `readScope` | 字符串数组 | `[]`（不可读） | 工作区只读白名单：相对路径目录或精确文件 | 只允许相对路径；拒绝绝对路径、盘符、反斜杠、`~`、`.`/`..`、控制字符；**任一条目非法整表作废**（不可读） |
| `progressMode` | `'off' \| 'unit'` | `'unit'` | 进度回喂档位：关闭／每单元 | 闭集枚举，未知值由 `longTaskPolicyProblems` 判非法；运行期 `resolveLongTaskPolicy` 不抛错、回落 `DEFAULT_LONG_TASK_PROGRESS_MODE`＝`'unit'`；`off` 的效力面＝关 `unit`／`progress` 会话事件写入与进度投影新增，**不关** `report_unit` 工具、**不关**台账单元水位（〔原句写作 `'off' \| 'step' \| 'unit'` 并称「现盘该枚举只喂提示词文案、不控事件写侧……（未落码，现盘仍三值）」——1131 批 `R-05` 已在 2026-12-19 落码，原句于当日失效，保留供对照。该收窄已随 `3b058bc` 入库，入库态同为两值且 `off` 控写侧〕） |

**声明规则**：

- 唯一声明面是预设自身（内置为 `AGENT_IDENTITY_RECORDS` 记录字段，目录包为预设目录包声明）；描述符投影不得手写第二份，渲染层不得另立清单。
- 1126 起内置预设全量声明 `longTask` 并走 `runAgentLoop`。〔原句称「在册 15 枚……14 枚写 `longTask: {}`，`agent-novelist` 保留四键值，`agent-artist` 并链写 `longTask: {}`」为 1126 时点口径；1127 塌角色后现读为 7 枚且全部声明——复算 `git grep -c "longTask: {" HEAD -- packages/harness-agent/src/identity.ts`＝声明行数，`git grep -c "longTask: {}," HEAD -- packages/harness-agent/src/identity.ts`＝空对象写法行数（差值即写满四键的那枚）〕
- 门禁 `packages/harness-agent/scripts/check.mjs` 判据 12 要求全部在册预设声明 `longTask`、拒绝非法 `longTask` 声明（四键闭集与取值域由 `longTaskPolicyProblems` 单源判定）；运行期 `resolveLongTaskPolicy` 不抛错，按字段回落默认值。〔原句在此还有一条「拒绝在册预设声明 `sessionShape: 'free-create'`」：1131 批 `R-06` 除轴后该判据整条删除——`sessionShape` 已不在 frontmatter 键闭集，声明它的目录包由 `preset-fs` 按未知键整包拒收，原句于 2026-12-19 失效，保留供对照；该判据删除已随 `3b058bc` 入库〕
- 运行期扩展身份记录的 `validateRuntimeIdentity` 随 `packages/harness-agent/src/identity-runtime.ts` 整件退场（1131 批「死面退场」项；已随 `3b058bc` 入库——复算＝`git cat-file -e HEAD:packages/harness-agent/src/identity-runtime.ts` 退出码非 0，且 `git ls-files -- packages/harness-agent/src/identity-runtime.ts` 0 行）。〔原句「运行期扩展身份记录走 `validateRuntimeIdentity`，非法 `longTask` 返回点名理由（fail closed）」于 2026-12-19 对工作树失效，保留供对照〕

**示例（默认声明与小说创作预设的现行声明）**：

```ts
longTask: {} // 键存在即开启能力面，解析为 24／1200／[]／unit

longTask: {
  maxTurns: 18,
  unitChars: 1200,
  readScope: ['outputs/articles'],
  progressMode: 'unit',
}
```

---

## 5. 执行循环协议（`runAgentLoop`）

1. **解析策略**：进入循环前 `resolveLongTaskPolicy(preset.descriptor.longTask)` 得到完整四键；`loop` 内所有读取只消费这一个对象。
2. **回合循环**：`for turn = 1..maxTurns`；每轮先发 `turn` 步骤记录、经 `AgentGateway.completeText` 取回复（流式增量只推送不落盘）。
3. **调用块解析**：每轮回复一个 JSON 调用信封；0 调用即完成；截断信封（`sawBrokenBlock`）按「本轮未交付」重试，连续超过 `BROKEN_BLOCK_RECOVERIES` 次才失败并提示已写文件仍有效。
4. **能力面**（`capabilitySurfaceOf`）：
   - 常驻：`skill_load`、`enter_plan`、`exit_plan_mode`；
   - 声明了 `longTask`（键存在即算，含空对象）时：`report_unit`（交付单元回报，`policy: 'allow'`，详见 §7）；
   - `longTask.readScope` 非空时：`read_workspace`（只读、`policy: 'allow'`、不弹确认）；
   - 本次运行输入带至少一份非空文档附件（`token.documents`）时：`read_document`（按 `name`/`offset`/`limit` 分页读取附件文本，`policy: 'allow'` 不弹确认；不触盘、不写事件，与规划工具/`report_unit` 同由宿主 `callTool` 支路直处理）；
   - 白名单：`descriptor.toolWhitelist` 中已登记且可用的工具（如 `image.t2i`、`write_article`）。
   - 能力面只决定「可暴露」，不等于授权；每次调用仍经 `policy → approval → guard → exec` 管道。
5. **调用执行**：逐个校验工具在能力面内；`callTool` token 携带 `callerPresetId`、会话/运行归因、策略覆盖、`readScope`（非空才写键）与 `unitTracking`（声明 `longTask` 的运行置 `true`）；工具结果回注下一轮。`report_unit` 与规划工具同形制，由宿主 `callTool` 支路直接写 `session_events`（不进 `HarnessRuntime.invoke` 的技能/图像工具面）。
6. **超限**：循环结束仍未完成 → 抛 `AgentError('execution_failed', '自主循环超过最大轮次（<resolved.maxTurns>）')`，错误文案与循环上界同源。
7. **规划协作**：`enter_plan`／`exit_plan_mode` 把计划落为会话 `plan/set` 等事件；规划态只读（图像工具与写盘被宿主压成 `deny`），但 `read_workspace` 与 `skill_load` 允许用于规划。**收口点**：声明 `longTask` 的运行在提交计划后**不构成终态**——同一运行继续按单元执行，直到交付清单才收口（〔原句写作「现盘相反：`exit_plan_mode` 一提交即判完成、后续单元要另起一轮」——该形态随 1131 批 `R-03` 收窄并已随 `3b058bc` 入库，复算＝`git grep -n PLAN_EXIT_TOOL_ID HEAD -- packages/harness-agent/src/loop.ts` 读回的判定带 `longTask === undefined` 守卫；未声明 `longTask` 的运行仍保留「提交计划即收口」〕）。
8. **提示词纪律**（`longTaskRulesOf`）注入：拆分最小单元、预算与单元体量、一轮只交付一个单元、逐单元报摘要、完成给交付清单、写不完如实说明、`readScope` 白名单与 `progressMode` 档位说明。
   带文档附件时另注入文档纪律：每轮运行输入只给 `{name, chars}` 清单、不塞全文，模型须用 `read_document` 按 `offset`/`limit` 分页读完相关单元再下结论、不得臆造未读内容；无文档时能力面与提示词保持原形（1133）。

---

## 6. 工作区读取与安全边界

`read_workspace` 是本规范新增的唯一只读工作区工具（id 常量 `WORKSPACE_READ_TOOL_ID = 'read_workspace'`，定义在 `packages/harness-tool/src/workspace/read.ts`）：

| 层 | 强制点 | 行为 |
| --- | --- | --- |
| 能力面 | `capabilitySurfaceOf` | `readScope` 为空时工具**不暴露**；模型无法调用 |
| 工具入参 | `resolveWorkspaceReadPath` | 纯函数归一与按段前缀匹配；空白名单、越界、绝对/盘符/反斜杠/`..`/`.`/`~`/控制字符一律按 `TOOL_ARGS_INVALID` 拒绝 |
| 运行入口 | `HarnessRuntime.readWorkspaceFile` | 校验会话上下文、端口在场，再过同一条工具管道（`policy: allow`，仍写 `tool/call`／`tool/result` 观测事件） |
| 宿主端口 | `host/src/main/workspace-read.ts :: createWorkspaceReadPort` | 只从会话绑定的工作区根解析；`realpath` 后复核仍在工作区与 `readScope` 内（防符号链接逃逸）；拒绝符号链接、非普通文件、非 UTF-8 文本与超过 `WORKSPACE_READ_MAX_BYTES`（64 KiB）的文件 |

**不变量**：

- 读取是只读动作，**不弹确认**；强度在调用边界的路径白名单与宿主真实根断言，不靠提示词自觉。
- 授权粒度仍是「工具 × 会话」，`readScope` 是能力面与调用边界约束，不是授权主体。
- 工具结果只含相对路径与正文，不回传工作区绝对路径。
- 规划态允许读取（读取不坏只读纪律）；写盘仍走 `write_article` 的 `ask` 逐文件确认。

---

## 7. 进度事件与投影

| 事件 kind | 载荷（最小形状） | 折叠语义 |
| --- | --- | --- |
| `unit` | `{ key, status?: 'pending'\|'running'\|'done'\|'skipped'\|'failed', title? }` | 按稳定 `key` 追加或更新；终态不回退；`done` 由 `units` 现算（只计 `done`）；`running` 时成为 `currentKey` |
| `progress` | `{ currentKey?: string \| null }` | 推进水位与当前单元；不信任自报的 `done/total` 计数 |

投影结果位于 `SessionProjection.longTask`（`SessionLongTaskProjection`）：`{ known, units, total, done, currentKey, derivedFromSeq }`；无事件时为未知态，不伪造单元。乱序输入按 `seq` 折叠、同 `seq` 重放幂等；脏载荷不炸读路径。

**写侧（2026-12-18 细化批已落码）**：

| 触发 | 写入事件 | 规则 |
| --- | --- | --- |
| `exit_plan_mode` 提交计划（仅 `token.unitTracking === true`） | 对计划清单每项写 `unit`：`[x]`→`done`，`[ ]`→`pending`（`key` 取 `parsePlanMarkdown` 的稳定 `item-N`，`title` 取条目文本）；再写一枚 `progress`（`currentKey` = 第一个未完成项 key，无未完成项则省略该键） | 计划写入 `plan/set`+`todo/write`+`plan/mode` 之后追加；未启用 `unitTracking` 的旧调用事件谱逐字不变 |
| 模型调用 `report_unit`（`{key, status, title?}`） | 先写 `unit`（`status` 取 `pending/running/done/skipped/failed`），再写 `progress`（`status==='running'` 时带 `{currentKey:key}`，否则 `{}`） | 仅 `token.unitTracking === true` 且 `key` 非空 ≤120 字符、`status` 合法、`title` ≤200 字符可写；未声明 `longTask`／缺会话／未登录／非法入参一律在调用边界拒（`invalid_arguments` 或 `service_unavailable`）且事件零增长 |
| `report_unit` 回执 | 返回 `已回报交付单元 <key>（<status>）：<done>/<total>` | `done/total` 读自写入后的折叠投影 `SessionProjection.longTask`，不由模型自报 |

投影响应：终态单元不回退（已 `done/skipped/failed` 的 key 再报非终态被忽略）；`running` 使该 key 成为 `currentKey`，报终态且该 key 为当前单元时 `currentKey` 清空；`done` 只计 `status === 'done'`。
模型侧纪律：`longTaskRulesOf(policy, { unitReporting: true })` 注入「每开始/完成/跳过/失败一个单元调用 `report_unit`，key 与计划清单一致，续跑不换 key」。
**档位生效面（工作树与入库态同值）**：现读 `off` 在宿主调用边界收口 `unit`／`progress` 事件写入（台账落盘与续跑对账不受影响）、枚举已是 `'off' | 'unit'` 两值闭集；〔原句写作「现盘 `progressMode` 只决定提示词文案，`off` 档仍照写 `unit`／`progress` 事件（提示词却声称「已关闭进度事件推送」，属假文案）……随 1131 批 `R-05`，`off` 变为真不写事件、`step` 档整枚退场」——该收窄与真生效已于 2026-12-19 落码并随 `3b058bc` 入库，原句作为现态描述失效、保留供对照；该注写下时入库态仍三值且假文案未修，现入库态同为两值、假文案已修，本段对工作树与入库态同真〕

### 7.1 进度台账与续跑自愈（2026-12-18 细化批 2 已落码）

实现位于 `host/src/main/workspace-long-task.ts`（端口 `createWorkspaceLongTaskPort`），台账落在**会话绑定工作区**内：

- 路径：`.soforge/long-task/<sha256(sessionId)[:16]>/<sha256(runId)[:16]>.json`（按运行命名空间隔离，文件名不含明文 id）；
- 形制：`{ version: 1, runId, sessionId, units: [{ key, title, status, artifactPath? }], updatedAt }`；字段闭集，未知键/重复 key/非法 `artifactPath`/版本不符整份拒绝（`parseLongTaskLedger`）；
- 写侧：`exit_plan_mode` 播种、`report_unit` 更新后以当前投影镜像覆盖本运行台账（`applyLongTaskLedgerUnit` 同 key 合并去重、终态不回退、保留既有 `artifactPath`）；临时文件 + `rename` 原子替换，单份上限 256 KiB；台账写失败只告警不打断事件写（台账是镜像）；
- 产物为准：`report_unit` 入参只增可选 `artifactPath`（相对工作区路径，≤240 字符，复用 `normalizeWorkspaceRelativePath`）；`status === 'done'` 且携带时先经 `checkArtifact` 断言产物是会话工作区内真实普通文件（拒符号链接/越界），不存在即 `invalid_arguments` 拒绝且事件/台账零写入；未携带 `artifactPath`（非文件产物/人工回报）保持原状；
- 续跑：新运行首次持久化（`persistRun` 的 `firstPersist`）经 `resume` 读本会话最近一次其它运行的有效台账（排除当前运行；坏文件只记文件名忽略），按工作区产物对账并回写：`pending/running` + 产物在 → `done`（`artifact-present`）；`done` + 产物缺失 → `pending`（`artifact-missing`）。事件面缺失（新进程/事件被裁剪）时按对账后台账整表恢复 `unit` + `progress` 投影；事件面仍在时只补记 `artifact-present` 的 `done`（投影终态不回退，`artifact-missing` 下调只落台账与告警）；
- 边界：台账目录/台账文件/产物为符号链接一律拒绝或视为不存在；问题串不回传工作区绝对路径；并发运行各自独立台账文件（key 仍为会话内稳定）。

**仍待实现（见待办总表）**：自动产物识别（从 `write_article` 产物推导单元完成）；`artifact-missing` 下调在投影层不可见（折叠终态不回退，只落台账与告警，需另批事件语义）；多运行跨运行共键续跑的显式 key 映射；交付单元「一句话结论」字段与独立终态交付清单摘要（当前进度卡终态只显示已收口与单元状态/标题）；真机紧凑条/终态/空态臂（目录化装载读取 `longTask` 已在 §13 落码）。

### 7.2 确认门落单元边界（2026-12-18 细化批 3 已落码）

判据落 `packages/harness-agent/src/long-task-gates.ts`（纯函数，不改确认机制、不新增协议字段/事件）：

- **声明面** `longTaskGatePlanProblems(gates)`：`LongTaskGateMark = { key, unitKey, boundary: 'before-unit' | 'after-unit' }`。0 门红（未声明/空数组/非数组）；边界不在闭集（例如 `'mid-unit'` 落在单元中间）红；同一单元同一边界最多 1 枚（`before-unit` 与 `after-unit` 各一次合法）；key 重复/缺 `unitKey` 红。当前编译期预设的静态 `gate` 步仍由 `check.mjs` 判据 8 保证恰 1 枚；目录包声明 gates 时复用本函数。
- **运行面** `classifyLongTaskGate({ toolId, asksConfirmation, activeUnitKey, nextPendingUnitKey? })`：仅 `ask` 策略的调用构成确认门（`allow`/`deny` 不构成，不判边界）；无活动单元（未开始/单元间）＝ `before-unit` 放行；活动单元（`report_unit(running)` 之后、终态之前）中：
  - **交付产物工具**（`LONG_TASK_GATE_ARTIFACT_TOOL_IDS = write_article ∪ IMAGE_TOOL_IDS`）的 `ask` 按该单元的 `after-unit` 边界放行——这是与 `write_article` 逐文件 `ask` 的兼容口径（写产物即单元完成确认，不要求先报告 done）；
  - 其他需要确认的工具 → 拒（`invalid_arguments`：「确认门落在交付单元 <key> 中间…」），不触达工具与审批弹窗；
  - 同一活动单元最多 1 次 `after-unit` 确认（循环内 `afterUnitGateUsed` 记录）：同单元第二次产物 `ask` 被拒，必须先 `report_unit(done/skipped/failed)` 收口再进入下一单元。
- **运行接线**：`runAgentLoop` 只对声明 `longTask` 的运行启用；`policyOverride` 为 `allow`（免应答）或 `deny`（管道直拒）时不产生交互确认，跳过边界判据；`activeUnitKey` 由本循环成功调用 `report_unit` 推进（`running` 置位、终态清空）。提示词 `longTaskRulesOf` 增加「确认只能在单元开始前/完成后；产物工具确认按完成边界，同一单元完成后最多一次，先 report_unit(done)」纪律。
- **边界与残留**：不新增 `gate` 事件/协议字段，边界水位为运行内内存（跨进程重启不保留「本单元已确认」计数，但 `report_unit` 状态仍由事件/台账恢复）；`before-unit` 的运行期计数未按单元归因（无下一单元 key 时仅归类不计数），由声明面校验承担「每单元开始前最多一次」；策略覆盖 `allow` 下无确认门，属预期豁免。

---

## 8. 失败与降级

| 情形 | 处理 | 禁止 |
| --- | --- | --- |
| 预算不足（单元数 > `maxTurns`） | 提交计划（`exit_plan_mode`）时预检：清单单元数 > 解析出的 `maxTurns` 即在写任何 `plan/set`/`unit` 事件前以 `invalid_arguments` 拒绝，文案含单元数／每单元体量／预算与建议（`longTaskBudgetProblem`）；**输入框/运行入口的启动前总量估算与界面提示位未接线** | 中途截断已开始的单元 |
| 调用块被输出上限截断 | 不写 `output.text`，标 `broken` 与 `incomplete`，回注缩小体量的纠正消息续跑；超过恢复上限失败并提示「已写入的文件仍然有效；请发送继续」 | 把半截协议当终稿成功 |
| 回合超限 | 运行 `failed` 并带实际预算数 | 静默完成 |
| 读取越白名单／空白名单 | 调用边界拒，回执写明原因与允许范围 | 降级成只读一半或弹确认代替校验 |
| 读盘失败（不存在/非文本/超限/符号链接） | 按失败结果回传模型，不终止整个运行 | 伪造内容 |
| 写盘失败 | 该单元判未完成、不记完成、重试同一 `key` | 先记台账再写文件 |
| 确认门不在单元边界 | 运行面：活动单元中非产物工具的 `ask` 以 `invalid_arguments` 拒绝（不触达工具/审批弹窗）；同活动单元第二次产物 `ask` 拒绝并提示先 `report_unit` 收口；声明面：0 门或非法边界由 `longTaskGatePlanProblems` 拒绝 | 在单元执行中弹确认 / 同一单元反复确认 / 0 门长任务放行 |
| 用户取消／账号切换 | 只取消本会话在途运行 | 遗留半截运行或父子级联 |

---

## 9. 用户自定义专项 Agent 预设指南

目标：用户不改内核即可新增一个「专项解决某领域问题」的 Agent 预设。

1. **确定类目**：需要独立运行、独立计划、独立产出的角色才建为 Agent 预设；只提供写法/口径的知识做成 Skill（`SKILL.md`，`kind: skill`，遵循通用技能 frontmatter 闭集）。
2. **声明身份与领域**：在预设身份记录（目录化后为预设目录包）声明 `id`（`agent-<short>`）、`name`、`description`、`payloadRequired`（需要输入内容才开工时置 `true`）、`carrier: 'dedicated'`、`routingKeywords` 与 `docAnchor`。〔原列表还含 `sessionShape`：该轴随 1131 批 `R-06` 整面除名——记录字段、协议类型、frontmatter 键闭集都随之消失，声明它的目录包按未知键整包拒收，原句于 2026-12-19 失效，保留供对照；除名已随 `3b058bc` 入库，复算＝`git grep -n -A 11 PRESET_FRONTMATTER_KEYS HEAD -- packages/harness-agent/src/preset-fs.ts` 读回的键名列表里没有 `sessionShape`〕
3. **声明长任务策略**：按 §4 声明 `longTask`：
   - 交付是章节/报告类的长文 → 设 `readScope: ['outputs/articles']`、合理 `unitChars`（如 1000–1500）与 `maxTurns`（满足预算联算）；
   - 只需领域知识不需读工作区 → 省略 `readScope`（不可读即最小权限）；
   - 进度回喂按需取 `unit`（默认）／`off`（现读 `AGENT_LONG_TASK_PROGRESS_MODES` 已是这两值的闭集；〔原句「现盘枚举仍含 `step`……落码前写 `step` 仍被接受」是 1131 落码前的取数，于 2026-12-19 失效，保留供对照——该注写下时入库版仍三值、写 `step` 被接受；`3b058bc` 之后写 `step` 在入库版即被拒〕）。
4. **声明可用能力**：步骤里 `skillId` 只引用已登记技能；非技能类工具只在步骤 `tools` 声明（如 `write_article`）；权限不手写、由调用边界策略管道裁决。声明 `longTask` 后系统自动暴露 `report_unit`；写盘与读取工具不得写进预设手写字段，均由计划/白名单派生。
5. **写清领域指令**：系统提示词与步骤说明只描述目标、输入约定、交付单元形状与质量约束；不写「调起其他智能体」。长任务纪律由 `longTaskRulesOf` 自动注入，无需在预设里复述。
6. **登记并验收**：
   - 加入清单后跑 `npm run check:ai`（判据 12 校 `longTask`，其余判据校计划派生面）；
   - 定向测试 `node --test packages/harness-agent/test/long-task.test.ts packages/harness-agent/test/workspace-read.test.ts packages/harness-agent/test/loop.test.ts`；
   - 宿主链接线测试 `npx vitest run --config apps/desktop/vitest.config.ts host/tests/main/agent-workspace-read.test.ts`；
   - 新写权限面时遵守边界：路径白名单在纯函数 + 宿主真实根双层断言，不新增确认弹窗机制。

**最小声明骨架**（字段形制以现行 `AgentIdentityRecord` 为准；目录化后同语义进入包声明）：

```ts
{
  id: 'agent-research-brief',
  name: '研究简报智能体',
  description: '按主题检索资料并逐节产出研究报告，每节落盘为独立交付单元。',
  carrier: 'dedicated',
  payloadRequired: true,
  longTask: {
    maxTurns: 20,
    unitChars: 1500,
    readScope: ['outputs/briefs'],
    progressMode: 'unit',
  },
  skeleton: 'createOrchestrationPreset',
  // spec 声明首步/确认门/末步；末步 tools 仅声明确实需要的写盘工具
}
```

〔原骨架在 `description` 与 `carrier` 之间还写有 `sessionShape: 'plan'` 一行，随 1131 批 `R-06` 除轴于 2026-12-19 从示例移除，保留供对照。〕

---

## 10. 一切皆插件（扩展点与职责）

| 扩展诉求 | 落点 | 不做什么 |
| --- | --- | --- |
| 新领域 Agent 预设 | 预设身份记录／预设目录包（插件表逐预设注册） | 不改内核循环，不新增分支 |
| 新领域知识/写法 | Skill 包（`packages/harness-skill` 内置或三根目录包） | 不建第二类「Agent」，不申请独立运行 |
| 新能力工具 | `packages/harness-tool` 声明 + 管道调用 + 宿主实现端口（必要时注册工作流） | 不绕过 `ToolExecutionPipeline` 直调宿主 |
| 新出图后端/工作流 | `packages/harness-workflow` 模板与绑定表（见 [DESIGN-PRESET-SPEC.md](DESIGN-PRESET-SPEC.md) §17） | 不改预设字段，不写死后端名进预设 |
| 新宿主能力 | `host/src/main/bindings/` 实现端口并经网关投影 | 不把 Electron/系统能力放进 `packages/*` |
| 新长任务策略档位 | 先改本规范与协议闭集，再同批改解析器、门禁与测试 | 不在预设提示词里偷偷改预算 |

---

## 11. 门禁与判据映射

| 判据 | 承接 |
| --- | --- |
| `longTask` 四键闭集、取值域、`readScope` 相对路径 | `packages/harness-agent/scripts/check.mjs` 判据 12；`longTaskPolicyProblems` 单测 |
| 在册内置预设必报 `longTask`（现读 7 枚，复算见 §2）、`agent-artist` 并链与能力面；`free-create` 链与 `sessionShape` 轴整面退场（已随 `3b058bc` 入库；〔原句写作「在册 0 枚 `free-create`」——轴本身已除名，该判据不再是「计数为 0」而是「无处可写」，于 2026-12-19 失效，保留供对照〕） | `packages/harness-agent/scripts/check.mjs` 判据 12；`packages/harness-agent/test/long-task-coverage.test.ts` |
| `AGENT.md` frontmatter `longTask` 与描述符双侧比对（缺省按 `{}` 键排序规范化） | `scripts/lib/ai-doc-checks.mjs` 的 `checkAgentPackage`；`npm run check:ai` |
| 回合上限与超限文案同源 | `packages/harness-agent/test/loop.test.ts`「Agent Long Task」用例（`maxTurns: 2` 臂） |
| 读工具按 `readScope` 暴露；token 携带 `readScope` | 同文件能力面与 token 断言；`workspace-read.test.ts` 纯路径判定 |
| 读取整链（权限、越界、符号链接、缺注入） | `host/tests/main/agent-workspace-read.test.ts`（真管道 + 真端口 + 临时目录） |
| 事件词表与折叠语义 | `packages/harness-domain/src/session-projection.ts`；`apps/desktop/tests/domain/session-events-fold.test.ts` 的 `Agent Long Task` 用例组 |
| 交付单元回报与写侧（计划清单播种、`report_unit`、未启用/非法入参零写入） | `packages/harness-agent/src/tools/long-task-tools.ts`；`host/src/main/harness-agent-host.ts` 的 `callTool` 两支；`host/tests/main/agent-long-task-progress.test.ts` |
| `report_unit` 仅在声明 `longTask` 时进入能力面，规则文本注入回报纪律 | `packages/harness-agent/test/loop.test.ts`、`host/tests/main/agent-long-task-progress.test.ts` |
| 长任务进度卡（会话流）与运行卡片内紧凑条、三语词条、空/未知态与终态 | `apps/desktop/src/renderer/src/components/workspace/SessionLongTaskCard.tsx` 的 `SessionLongTaskCard`／`longTaskPercentOf`；`WorkspaceView.tsx`、`WorkspaceThread.tsx`、`WorkspaceAgentCard.tsx`；`apps/desktop/tests/renderer/long-task-card-dom.test.tsx` |
| 合同字段只增不删 | `AgentLongTaskPolicy` 为新增可选类型；`AgentToolCallToken.unitTracking?` 为内部调用上下文可选键；既有 MCP 四工具形状不变 |

---

## 12. 与旧版本的冲突裁定

- 旧版 `LONG_TASK_RULES` 静态常量与固定 24 轮上限不再作为独立事实源：规则内容合并进 `longTaskRulesOf`，默认值与 `DEFAULT_LONG_TASK_MAX_TURNS` 单源。
- 旧版「子智能体／资产智能体」相关称谓、字段与调起语义全部退场；**本规范不接受任何兼容回退**。
- 旧版六语界面词条已按 1118 收敛为中英韩三语；新文档与实现不补旧语种。
- 若后续批次与本规范字段/语义冲突，以更新后的代码与契约快照为准，并同批改写本文。

---

## 13. 声明面细化：从编译期记录到目录包

**2026-12-18 细化批 4 已落码**：`packages/harness-agent/src/preset-fs.ts` 提供 `parsePresetMarkdown`／`scanPresetRoot`／`PresetPackageProvider`，按 `skill-fs.ts` 三根形制装载目录包并从包声明读取 `longTask`；宿主 `presetRoots`/`presetStatePath` 已于 `host/src/main/harness-agent-host.ts` 接线（`host/src/main/index.ts` 随应用资源目录与 `userData` 解析，不取 `process.cwd()`）。**接线≠根存在**：现盘 dev 态的项目根解析到 `apps/desktop/resources/presets`，而该目录不在盘（`apps/desktop/resources` 只有图标件）；装机态 `extraResources` 只搬 `packages/harness-skill/skills`→`skills`，不含预设根（复算 `ls apps/desktop/resources` 与读 `apps/desktop/electron-builder.yml` 的 `extraResources` 段）——用户自供目录包目前只能落 `userData` 两根，项目根两态落地随 1131 批 `R-07`。编译期 `AGENT_IDENTITY_RECORDS` 仍是内置预设（现读 7 枚，见 §2 表内复算命令）的单一事实源；目录包是并列新增载体，**同语义、不新增第二份内置声明**：

| 面 | 现行（过渡） | 目录包目标 | 校验归口 |
| --- | --- | --- | --- |
| 声明载体 | 身份记录 `longTask` 字段 | 预设目录包声明中的 `longTask` 块（`AGENT.md` 对应声明面） | `longTaskPolicyProblems` |
| 四键语义 | `AgentLongTaskPolicy` | 原样（`maxTurns`／`unitChars`／`readScope`／`progressMode`） | `resolveLongTaskPolicy` |
| 未知键/重复键 | 编译期对象字面量由 TS 约束 | 装载器拒绝整包（未知键、重复键、非对象、非标量形制） | 装载器 + 门禁 |
| 非法值 | `check.mjs` 判据 12 红；运行期按字段回落默认 | 装载阶段整包判无效（不进入在册集合，不「部分生效」），运行期仍按字段回落作纵深 | 装载器 + 判据 12 |
| 能力派生 | `capabilitySurfaceOf` 读描述符 | 同左（描述符投影由装载器组装） | 单测/门禁 |
| `unavailableReason` | 字段已在协议，无生产者 | 断包/坏包只让该预设不可用并在座位面显示原因，启动对账日志点名 | 装载器 |

**目录包装载器形制（已落码）**：

- 包形：目录包 `<root>/<name>/AGENT.md`（可带资源文件）或根级扁平 `<root>/<name>.md`；`project`/`custom`/`user` 三根；
- frontmatter 键闭集：`kind(id) name description version payloadRequired carrier skills tools longTask`（现读；1131 批 `R-06` 起 `sessionShape` 不在闭集内，见本行末注）（`kind` 必须 `agent`、`id` 匹配 `agent-<short>`、`carrier` 仅 `dedicated`——`asset` 资产角色已归 Skill）；重复键/未知键/类型错/缩进越界整包无效；`skills`/`tools` 支持流式数组 `[a, b]`，`longTask` 支持缩进块或单行 JSON 流式写法（**可选**，非法 `maxTurns`/未知键等整包 `error`），声明 `sessionShape` 的包按未知键整包 `PRESET_FRONTMATTER_INVALID` 拒收；〔原句此处写作「`sessionShape` 只收 `plan`（`PRESET_SESSION_SHAPES = ['plan']`；1126 起声明 `free-create` 整包 `PRESET_FRONTMATTER_INVALID` 拒收）」——1131 批 `R-06` 把该键从 `PRESET_FRONTMATTER_KEYS` 除名、`PRESET_SESSION_SHAPES` 常量一并删除，拒收改由「未知键」这条通用规则承担，原句于 2026-12-19 失效、保留供对照；该除名已随 `3b058bc` 入库〕；
- 文件面：内容哈希覆盖包内排序后的「相对路径 + 字节」（内容变化使旧信任失效）；含脚本/二进制/可执行位/shebang 的包标记 `executable`；入口/资源符号链接一律拒绝；`reconcileLog()` 启动对账逐行点名根状态、包数与不可用原因；
- 状态面：状态 JSON（`userData/preset-packages.json`，临时文件 + rename 原子写、损坏回落默认）记录根启停、包启停与 `trustedHash`；**缺省仅内置预设启用**，三根与目录包须显式启用，可执行包须 `confirmTrust(id, hash)`（哈希不符拒）后才启用，`revokeTrust` 清哈希停用；信任确认/撤销写审计行 `tool: 'presets.trust'`（`allowed`/`denied`）；根必须是绝对路径且不得等于 `process.cwd()`；
- 宿主接线：`createAgentHostPlugins` 在提供 `presetRoots` 时把目录包（含不可用项：`available:false + unavailableReason`，内置 id 撞名过滤）经 `provider.catalogPresets()` 注册为预设来源，启动打印对账日志；`agents:list` 经同一目录透出 `available`/`unavailableReason`（`AgentListResult` 既有字段，无协议增删），`agents:run` 在**会话锁写入前**拒绝不可用预设，`AgentExecutor.run` 与排队拉起入口以 `plugin_unavailable` + 原因拒绝；管理 UI、信任/启停操作 IPC 仍待后续批；
- 边界：目录包 `steps` 为空（无静态计划，长任务由 `longTask` 驱动）；目录包的 `routingKeywords`／`docAnchor`／`plan` 等编译期面暂不声明；未与资产 8 枚→Skill 迁移同批完成。

**约束**：目录包装载器不得在 `process.cwd()` 上解析根（须随应用资源目录）；不得因迁移而恢复任何旧字段别名；`steps` 仍是唯一控制流声明面，`longTask` 只是运行预算/边界策略。

---

## 14. 验收场景矩阵

| 场景号 | 场景 | 判据文件 | 状态 |
| --- | --- | --- | --- |
| LT-01 | 缺省策略 24／1200／空读白名单／`unit`；合法覆写生效；非法字段回落默认且 `readScope` 整表清空 | `packages/harness-agent/test/long-task.test.ts` | 已实现 |
| LT-02 | 声明校验四键闭集、整数范围、进度档位、相对路径；未知键拒绝 | 同文件、`check.mjs` 判据 12 | 已实现 |
| LT-03 | 预算联算 `ceil(总量/unitChars) > maxTurns` 给出可读提示；边界值相等为通过；提交计划前预检（超限零写入、等值通过） | 同文件、`host/tests/main/agent-long-task-ledger.test.ts` | 已实现（计划提交预检；输入框/运行入口总量估算未接线） |
| LT-04 | 回合上限与超限文案同源（`maxTurns: 2` 臂）；提示词注入预算/体量/白名单/档位/回报纪律 | `packages/harness-agent/test/loop.test.ts` | 已实现 |
| LT-05 | 读工具仅在非空 `readScope` 暴露；纯路径归一与按段白名单匹配、越界/绝对/`..` 拒绝 | `packages/harness-agent/test/workspace-read.test.ts`、`loop.test.ts` | 已实现 |
| LT-06 | 读取整链：白名单内可读、不弹确认、`tool/call`+`tool/result`；越界/空白名单/符号链接/缺注入/未绑定均拒 | `host/tests/main/agent-workspace-read.test.ts` | 已实现 |
| LT-07 | 事件折叠：`unit`/`progress` 词表、终态不回退、`done/total` 现算、乱序/重放幂等、脏载荷不炸 | `apps/desktop/tests/domain/session-events-fold.test.ts` | 已实现 |
| LT-08 | 计划清单播种：`exit_plan_mode` 提交 `[x]`/`[ ]` 清单生成 `unit` 与 `progress`；未启用 `unitTracking` 事件谱不变 | `host/tests/main/agent-long-task-progress.test.ts` | 已实现 |
| LT-09 | `report_unit`：`running` 置当前单元、`done` 推进计数、终态不回退、回执读折叠 `done/total`；未声明/非法入参零写入 | 同文件 | 已实现 |
| LT-10 | `report_unit` 仅在声明 `longTask` 时进入能力面；规则文本按能力面注入回报纪律 | `host/tests/main/agent-long-task-progress.test.ts`、`loop.test.ts` | 已实现 |
| LT-11 | 跨进程续跑：中断后以工作区已落盘产物为准自愈台账，同 key 续跑不重记（产物在台账未记→done；台账 done 产物缺失→pending；事件面缺失整表恢复；重复持久化幂等） | `host/tests/main/workspace-long-task.test.ts`、`host/tests/main/agent-long-task-ledger.test.ts` | 已实现（台账/产物核验/续跑对账；`artifact-missing` 下调因投影终态不回退只落台账与告警） |
| LT-12 | 界面呈现：进度（已完成/总数 + 当前单元）、单元状态列表、终态「全部单元已收口」按 `SessionProjection.longTask` 渲染，不显示「进行中」为终态；运行卡片内紧凑条；空/未知态不伪造 | `apps/desktop/tests/renderer/long-task-card-dom.test.tsx`；真机两视口读数见 §16.3 | 已实现（DOM + 真机两视口走查；紧凑条/终态真机臂未执行） |
| LT-12b | 独立交付清单摘要卡（每单元一句话结论） | 未实现（待结论字段落库后） | 未实现 |
| LT-13 | 目录包装载：三根扫描、信任/启停、坏包 `unavailableReason` 与对账日志、读取 `longTask`、根禁 `process.cwd()`、宿主注册目录包、`agents:list` 透出不可用条目与 `agents:run` 预拒绝 | `packages/harness-agent/test/preset-fs.test.ts`、`host/tests/main/preset-packages-host.test.ts` | 已实现（细化批 4 + unavailableReason IPC 补充；管理 UI/信任操作 IPC 与资产迁移未落） |
| LT-15 | 确认门声明面：0 门红、边界不在 `before-unit`/`after-unit`（落单元中间）红、同单元同边界 >1 红、≥1 合法 | `packages/harness-agent/test/long-task-gates.test.ts` | 已实现 |
| LT-16 | 确认门运行面：单元完成后产物 `ask` 放行（每单元一次）、同活动单元第二次产物 `ask` 拒且不触达网关、非产物 `ask` 落单元中间拒、`policyOverride=allow` 豁免、提示词注入确认门纪律 | 同文件、`packages/harness-agent/test/loop.test.ts` 的 `Agent Long Task 确认门边界` 用例 | 已实现（运行内固化；跨进程计数与 before-unit 计数见 §7.2 残留） |
| LT-14 | 真模型端到端：多章连写、`report_unit` 调用、读取白名单、截断恢复与进度事件回放 | 未执行（需真实模型端点） | 未执行 |
| LT-17 | 内置预设全量声明 `longTask`（现读 7/7，见 §2 复算命令）且全部走 `runAgentLoop`；`agent-artist` 并链（`longTask: {}`、能力面含 `report_unit` 与 `image.t2i`／`image.edit`）；目录包声明 `sessionShape` 即整包拒收（1131 批 `R-06` 除轴，已随 `3b058bc` 入库）〔原句写作「`agent-artist` 并链（`plan`＋`longTask: {}`…）」与「目录包拒 `sessionShape: free-create`」——轴除名后已无处写该值、`free-create` 这个取值名也不再是被判据，原句于 2026-12-19 失效、保留供对照〕 | `packages/harness-agent/test/long-task-coverage.test.ts`、`packages/harness-agent/test/preset-fs.test.ts`、`packages/harness-agent/scripts/check.mjs` 判据 12 | 已实现（1126 立判据，枚数随 1127 塌角色变 7；除轴那半条随 1131 `R-06` 已入库 `3b058bc`，判定由验收棒现跑取得） |

---

## 15. 分批实施路线（细化）

| 批次 | 内容 | 依赖 | 出口门禁 |
| --- | --- | --- | --- |
| B0（本批） | 策略类型/解析/门禁、循环覆写与提示词、`read_workspace` 全链、`unit`/`progress` 折叠 + 写侧（计划播种、`report_unit`）、规范与待办文档 | — | `check:ai`、`check:docs`、typecheck、LT-01…LT-10 全绿 |
| B1 | 进度台账落盘与续跑自愈、产物核验与计划提交预算预检（细化批 2）、确认门落单元边界判据（细化批 3：声明面 + 运行面）**均已落码**；残留：自动产物识别、投影层下调语义、确认门跨进程/逐单元 before-unit 计数 | B0 | LT-11、LT-15、LT-16 已绿 |
| B2 | 目录化预设装载器**已落码**（细化批 4：三根装载、信任/启停、对账日志、`longTask` 读取、宿主接线）；残留：座位面 `unavailableReason` 呈现、打包态 `resources/presets` 目录；8 枚资产智能体 SKILL.md 包与插件身份摘除**未落** | B0（可与 B1 并行设计） | LT-13 已绿；资产迁移缺 `check:ai`/词表闸/既有按 id 用例重签 |
| B3 | 界面：进度卡与运行卡片内紧凑条已落基础版（消费 `SessionProjection.longTask`、三语词条）；独立交付清单摘要与预算启动提示接线未落 | B1 的台账/事件稳定形制 | LT-12（DOM 已绿 + 真机两视口已取读数，见 §16.3）；残留真机臂：紧凑条、终态、空态 |
| B4 | 验证：真模型端到端与既有批次未执行真机臂；1117 存储残余方案待用户放行后另批 | B1–B3 | LT-14；不放行的项保持挂起 |

**风险与边界**：`report_unit` 由模型自觉调用，缺失时只影响进度可见性、不改变任务成败；台账落盘前不承诺跨进程续跑；`report_unit` 不授予任何能力，越权写入由调用边界（`unitTracking` + 会话归属）与门禁共同固定；目录化 B2 不得以兼容旧版本为由保留资产预设的插件/座位身份。

**1126 注**：内置预设全部声明 `longTask` 并走 `runAgentLoop`（`agent-artist` 自原自主成图链并链为声明 `longTask: {}` 的计划态；〔原句称「内置 15 枚」为 1126 时点口径，现读枚数与复算命令见 §2〕）；〔原句此处写作「目录包装载器只收 `sessionShape: plan`、拒 `free-create`；`free-create` 链与固定五步驱动保留休眠、无在册预设命中……落码前休眠面仍在盘」——1131 批 `R-04`／`R-06` 已于 2026-12-19 落码并入库 `3b058bc`：`packages/harness-agent/src/free-create-chain.ts` 整件删除、`sessionShape` 轴连类型除名，「休眠仍在盘」这句在落码后入库前只对 `4ffabd9` 那代入库态成立，随 `3b058bc` 入库后它对入库态也不成立，旧读数保留供对照。现读复算＝`git ls-files -- packages/harness-agent/src/free-create-chain.ts` 0 行〕。

---

## 16. 界面反馈契约（用户可见面，2026-12-18 细化批落码）

### 16.1 数据流与刷新

```
report_unit / exit_plan_mode → 宿主写 session_events（unit/progress）
  → session:projection（折叠 SessionProjection.longTask）
  → WorkspaceView 的 projection 状态
      ├─ 会话流顶部：SessionLongTaskCard（完整进度卡，含单元状态列表）
      └─ WorkspaceThread → WorkspaceAgentCard（当前在途运行，紧凑条）
```

- 刷新触发：`WorkspaceView` 的 `startAgentRunBridge.onStep` 每收到一个步骤事件即调用 `refreshProjection(activeSessionId)`（既有接线）；切会话/写计划/运行终态同样重读投影。
- 组件**不维护第二份进度真值**：计数/当前单元/状态全部来自传入投影；外层 `key` 按会话隔离（`long-task-${activeSessionId}`），投影更新即重渲染。
- 未进入 `thread` 视图（欢迎页等）或 `longTask.known === false` 时不渲染进度卡；空账本（`known: true, total: 0`）显示空态，不伪造单元。

### 16.2 状态矩阵（视觉与可访问性）

| 投影状态 | 卡片元素 | 可读反馈 |
| --- | --- | --- |
| `total > 0`，未全终态 | 计数 `{done}/{total} 已完成`、进度条（`role="progressbar"`, `aria-valuenow=done`, `aria-valuemax=max(total,1)`）、当前单元 chip（标题优先、缺标题回退 key） | 进度条按 `round(done/total*100)` 限 0–100（`longTaskPercentOf`），宽度过渡 180ms |
| 某单元 `running` | 单元行状态「进行中」（cyan）；`currentKey` 行同时进顶部 chip | 模型每调用 `report_unit(running/done)` 即更新 |
| 单元 `done / skipped / failed` | 行状态分别「已完成 / 已跳过 / 失败」；`done` 只计 `done`；终态不回退 | 失败行 danger 色；跳过量不伪装为完成 |
| 全部单元终态（`done/skipped/failed`） | 顶部额外 chip「全部单元已收口」；无 `currentKey` 时不渲染当前单元 chip | 不显示任何「进行中」作为终态 |
| 在途运行卡片内 | `WorkspaceAgentCard` 在 `running` 时渲染 `SessionLongTaskCard compact`（仅计数/进度条/当前单元，不铺单元清单） | 历史/非在途卡片不渲染；避免长会话上滚看不到进度 |
| 未知态 `known:false` | 不渲染 | 不伪造空骨架 |

- 数据属性（DOM/真机用例锚）：卡片 `data-testid="long-task-card"`、`data-watermark`、`data-done`、`data-total`、`data-current`、`data-finished`；单元行 `data-testid="long-task-unit"`、`data-unit-key`、`data-unit-status`；计数 `data-testid="long-task-count"`、当前 `long-task-current`、终态 `long-task-finished`。
- 三语词条（zh-CN／en-US／ko-KR 的 `workspace.json` 的 `longTask.*`，12 个叶子）：标题、计数（单花括号 `{done}`/`{total}`）、进度条 aria、单元列表 aria、当前单元、空态、终态、五档状态；三语键集一致且无空词条（`long-task-card-dom.test.tsx` 锁）。
- 样式：`workspace.css` 的 `.ws-long-task-card` 族沿用现有语义令牌（`--line-soft`、`--cyan-rgb`、`--green-rgb`、`--surface-rgb`、`--ws-danger`），与计划卡/清单卡同边距圆角；只读卡片无按钮、不产生额外操作入口。

### 16.3 真机两视口走查读数（2026-12-18，分条）

**口径**：正式构建 `apps/desktop/out/main/index.js`＋临时 `userData`（`tmp/longtask-walk/profile-walk-*`，不入库）＋ Electron 45.4.1 Chromium＋CDP；会话通过临时 profile 的 `WorkspaceDb` 预置（假登录会话＋一个会话文档＋`plan/set`、`todo/write`、`unit`、`progress` 事件，`longTask = {done:2,total:4,currentKey:'item-3',units:[done,done,running,pending]}`，`derivedFromSeq=9/27`）；打开真实工作台后用 CDP 真鼠标点击左侧会话「长任务走查」；`Emulation.setDeviceMetricsOverride` 切两档视口。**验证的是真实渲染层对真实折叠投影的呈现与布局，不是真实模型运行链**。

| 视口 | 卡片几何（x,y,w,h） | 视口内/命中/无横向溢出 | 文本与计数 | 进度条（aria + 实测） | 单元行 | 截图（仓外） |
| --- | --- | --- | --- | --- | --- | --- |
| 1320×860 | `[346,398,910,139]`；计划栈 `[301,78,1000,459]`（3 子项：计划卡/清单卡/长任务卡） | 卡片在视口内；`elementFromPoint` 命中卡片 header；`scrollWidth=1320=clientWidth`；卡 `clientWidth=908=scrollWidth` | `长任务进度｜2/4 已完成｜当前单元：第三章 归途`，终态 chip 无 | `role=progressbar`、`aria-label=长任务完成进度`、`aria-valuemin/max/now=0/4/2`、fill `442/884=50%` | 4 行×17px：已完成 第一章 初见／已完成 第二章 夜行／进行中 第三章 归途／待执行 第四章 黎明；列表 `clientHeight=scrollHeight=80` | 137,407 B，md5 `45da989d42ab078469ca51e004bf0dad` |
| 1024×700 | `[287,398,692,139]`；计划栈 `[252,78,762,459]`（3 子项） | 卡片在视口内；命中卡片 header；`scrollWidth=1024=clientWidth`；卡 `clientWidth=690=scrollWidth` | 同左（`2/4 已完成`、`当前单元：第三章 归途`） | 同左；fill `333/666=50%` | 4 行×17px 同序同状态；列表 `80/80` 无内部滚动 | 114,975 B，md5 `2e0c914b75f39c61ad041caac817e1fb` |

**结论**：两档视口下长任务进度卡真实可见、几何稳定（同高 139、宽度随主区自适应）、进度条/计数/当前单元/四行状态与投影逐字一致，无横向溢出或遮挡。**未覆盖真机**：运行中 `WorkspaceAgentCard` 紧凑条（需真实在途运行）、终态「全部单元已收口」与空态（DOM 用例覆盖，未另建真机夹具）、独立交付清单摘要卡（未实现）。

### 16.4 现有边界

- 仅显示「单元状态/标题/当前单元/计数」，**不显示每单元一句话结论**（`report_unit` 无 conclusion 字段、事件载荷未带），独立终态交付清单摘要留待台账/结论字段落库。
- 不带重置/重试/取消按钮（取消仍在 `WorkspaceAgentCard` 的既有权柄）；不带运行历史归档视图。
- 真机读数只覆盖预置投影的展示与布局；运行链端到端（模型调用 `exit_plan_mode`/`report_unit` → 落事件 → 投影刷新 → 卡片变化）待真模型环境验证（LT-14）。
- 词条增删后 `docs/REQUIREMENTS.md` 版本行里的历史叶计数为时点值，复算以三语 JSON 为准。
## 17. 步骤 `kind` 的两条轴：作者声明轴与运行快照轴（2026-12-19 随 1131 `R-02` 收口）

- **轴一＝预设作者的计划声明。** `AgentStepKind` 的成员以协议现读为准（复算＝`git grep -n "AgentStepKind =" -- packages/harness-protocol/src/index.ts`），声明面是目录包 `AGENT.md` 的 `steps` 表（承接见 [DESIGN-PRESET-SPEC.md](DESIGN-PRESET-SPEC.md) §5 与 §18.2）。其中「确认门」与「落盘」两档写的是**作者要把把关放在哪**，不是内核循环的执行指令：声明面门禁要求计划恰含一枚确认门步（复算＝`git grep -n "kindCount(steps" -- packages/harness-agent/scripts/check.mjs`）。
- **轴二＝运行期步骤快照。** 运行态步骤记录的唯一工厂是 `packages/harness-agent/src/loop.ts` 的 `recordOf`，其**调用点实参**的集合才是运行真相（复算＝`git grep -n "recordOf(" -- packages/harness-agent/src/loop.ts`，读回的 `kind` 实参只有 LLM 轮与工具调用两类）。⇒ 声明轴上的确认门／落盘两档**不会**出现在运行快照里；这条不变量由闭集锁钉住（复算＝`git grep -n "new Set(kinds)" -- apps/desktop/tests`，命中的那条用例断言去重后的 kinds 等值于运行工厂实际产出的集合，注入一枚别的档即红）。
- **界面后果。** 运行卡片对 `step.kind` 只有一处取词条（复算＝`git grep -n "step.kind" -- apps/desktop/src/renderer/src/components/workspace/WorkspaceAgentCard.tsx`），同处另有「无 `callIndex` 且有 `turnIndex` ⇒ 取 `turn` 档」的回落形制；所以运行卡片**不是**缺了确认门／落盘的分支，而是这两档在运行态取不到值。设置页的计划条走的是声明轴（复算＝`git grep -n "agents.kind" -- apps/desktop/src/renderer/src/components/settings/SettingsAgentsPanel.tsx`）——同一个词条族在两个界面读的是两条不同的轴，动词条前两侧都要看。
- **人工把关的执行面不在本批删除的那套里。** 确认门由**工具审批链**承载：宿主逐次原生确认框 `host/src/main/bindings/confirm-native.ts` 与档位策略 `host/src/main/external-confirm-policy.ts`，档位入口在 composer 工具条的 `AuthTierChip`／`AuthTierMenu`；长任务侧只在单元边界按档位决定是否产生一次交互（见 §7.2）。1131 `R-02` 删的是**调度器侧**的等待态与放行入口（`run-scheduler.ts` 的门腿、占用槽里那枚等待态、渲染层的 `confirmAgentRun`），随该删除提示词草稿卡不再有确认入口（复算＝`git grep -n confirmAgentRun -- apps/desktop/src` 现读 0 命中）。
- **不变量（可判，不钉枚数）。** ① 任何新增的运行期步骤种类必须同时改 `recordOf` 调用点与那枚闭集锁，否则锁红；② 只在声明轴加档位不改变运行态 kinds 集合，故不得据「运行卡片看不到」判该档位失效，也不得据「设置页渲染得出」判内核会执行它；③ 三语 `agents.kind.*` 词条的保留判据是**声明轴上是否仍有在册预设的计划用到该档**（复算＝对在册预设目录包逐个现扫 `kind:` 值分布，包数与分布每轮现读、不写入本文），不是运行态 kinds 集合。
