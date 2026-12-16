# 1114 预设Agent对话链与章节落盘 — 实施方案

| 项 | 值 |
| --- | --- |
| 需求号 | 1114 |
| 名称 | 预设Agent对话链与章节落盘 |
| 状态 | **部分落码待收口**（2026-12-17 现读）。已落码：I-01／I-02／I-03／I-06／I-07／I-08／I-12；未落码：I-04／I-05（轮次型会话事件与宿主历史重建，含 Q-02 的上下文窗口上限）、I-09／I-10（工作区文本写盘工具与 `agent-novelist` 预设，受 Q-04 阻塞）、I-11 的用例面已随各包同批落（流式增量与推理透传两组），文档面已于 2026-12-17 第二轮落齐七件现态面（逐面见方案验收 §5 的 I-11 行），余「轮次上下文」与「写盘越界」两组用例随 I-04／I-09 未落；I-03 的「座位放开」子项受 Q-01 阻塞，界面面已落、放开面未落。逐条判据的实际读数只回填[方案验收](1114-预设Agent对话链与章节落盘-方案验收.md)，本件的完成判据不等于「已通过」。 |
| 关联文档 | [需求清单](1114-预设Agent对话链与章节落盘-需求清单.md) · [方案评估](1114-预设Agent对话链与章节落盘-方案评估.md) · [方案验收](1114-预设Agent对话链与章节落盘-方案验收.md) · [前端对接文档](1114-预设Agent对话链与章节落盘-前端对接文档.md) |
| 决策依据 | 方案评估 §4 的 D-01…D-13；需求清单 §4.2 的 E-01…E-15 |

## 1. 目标与交付物

| 交付物 | 对应需求 | 对应决策 | 边界（不做的事） |
| --- | --- | --- | --- |
| 形态轴在协议／执行器／渲染层／六语／用例五面清零 | R-01 | D-01／D-10／D-11 | 不动 `AgentPresetSessionShape`，不动计划门与「进入规划」 |
| 会话轮次成为一等事实 + 宿主重建历史 | R-03／R-07 | D-02／D-03 | 不给工作台快照加列，不新增第二张表 |
| 模型层流式与推理透传 + 网关增量回调 + token 推送腿 | R-05／R-06 | D-04／D-05／D-06 | 增量不落盘，不把循环重排成异步迭代器 |
| 正文气泡与可折叠思考区 | R-04／R-12 | D-04 | 不为流式另开一条「界面上有、盘上没有」的展示腿 |
| 工作区文本写入工具与越界拒止 | R-11 | D-07／D-08／D-09 | 不全局并入能力面，不扩 MCP |
| 小说预设的大纲—追问—逐章—写盘改造 | R-02／R-08／R-09／R-10 | D-08／D-09 | 不改出图链、不改授权三档语义 |
| 两条链全覆盖的流式 + 共享 Markdown 渲染腿 | R-13／R-14 | D-12／D-13 | 不引入第三方渲染库，不支持表格与语法高亮，不改计划卡的校验规则 |

## 2. 领域与责任

| 层 | 本批职责 | 落点 |
| --- | --- | --- |
| 内核／能力包（形态无关） | 事件词表与投影（轮次事实）、运行循环（历史入参、增量回调）、工具定义（写入工具入参形状与策略）、模型适配（SSE 与推理字段） | `packages/harness-domain/src/session-projection.ts`、`packages/harness-agent/src/loop.ts`、`packages/harness-agent/src/preset.ts`、`packages/harness-tool/src/tools.ts`、`packages/harness-llm/src/openai.ts` |
| 宿主绑定（系统能力） | 按会话标识重建历史、广播增量、把工作区写文件落到磁盘、越界拒止与审计 | `host/src/main/harness-agent-host.ts`、`host/src/main/workspace-output.ts`、`host/src/main/workspace-db.ts` |
| 协议（单一事实源） | 运行入参形状、事件联合、桌面 IPC 通道与契约 | `packages/harness-protocol/src/index.ts`、`packages/harness-protocol/src/desktop-ipc.ts` |
| 客户端（只消费协议） | 正文与思考渲染、增量合并、写盘回显、六语词条 | `apps/desktop/src/renderer/src/workspace/agentCard.ts`、`apps/desktop/src/renderer/src/components/workspace/WorkspaceAgentCard.tsx`、`apps/desktop/src/renderer/src/services/agents.ts` |

**不变量由谁保证**

| 不变量 | 保证者 | 固定方式 |
| --- | --- | --- |
| 模型可见的历史必须能从日志重建 | 宿主按 `sessionId` 从 `session_events` 取数 + 投影纯函数 | 用例断「注入的消息序列 == 事件折叠结果的前缀」，不靠调用方自觉 |
| 一次工具调用不得绕过管道 | `packages/harness-runtime/src/tool-pipeline.ts` | 写盘工具只经 `callTool` 注册，越界与拒答分支各有用例 |
| 增量不得成为持久事实 | 宿主推送腿与 `persistStep` 解耦 | 用例断一次运行的 `putAgentSteps` 调用次数与步数同阶、与增量条数无关 |
| 写入不得越出工作区 | 宿主写函数归一 + 前缀断言 | 越界用例覆盖盘符、反斜杠、`..`、UNC、保留名、符号链接位 |
| 形态轴确实退场 | 静态检索判据 | 退场反证锁断源码与词条两侧形态词面命中 0 |

**分层判据（防把两轴当一个轴删）**：`apps/desktop/src/renderer/src/workspace/composerModes.ts` 的 `free` 行（`runsAgent: false`）与协议 `AgentPresetSessionShape` 都不属于形态轴，I-03 必须**保留**它们；判据见方案验收 AC-04 与 AC-05。

## 3. 用户与系统流程

### 3.1 正常链（对话 → 流式 → 写盘）

```
用户提交（座位＝某预设，无形态可选）
  → 宿主按 sessionId 从 session_events 取最近 N 轮 → 组 messages
  → 追加「用户轮」事件
  → 循环调网关完成方法（带增量回调）
      → 适配层发 stream:true → SSE 逐块 → 正文道/推理道分别回调
      → 宿主把增量作为 token 事件推送（不落盘）
  → 本轮无工具调用 → 判完成 → 结算步 output 落正文与推理原文 → 追加「助手轮」事件
  → 渲染层增量合并上屏，结束时以结算记录为准校平
（小说预设）模型决定调写盘工具 → 管道 policy→approval→guard→exec
  → 宿主归一路径、断言在 outputs/articles 内 → 写文件 → 返回相对路径 → 界面回显
```

### 3.2 拒绝与失败路径

| 场景 | 系统行为 | 用户反馈 | 恢复 |
| --- | --- | --- | --- |
| 档位为「逐次确认」且用户拒绝写盘 | 不写文件，工具返回拒绝结果，本轮不追加写盘留痕 | 卡片内显示被拒原因与目标相对路径 | 用户可改指令或抬档后重跑该轮 |
| 路径越出 `outputs/articles` | 宿主在守卫段拒，按既有错误闭集返回，不触磁盘 | 界面显示「越界」类原因，不显示半截路径 | 用户改指令 |
| 模型不支持推理 | 适配层不产出推理道，结算步 `output` 无推理字段 | 思考区整块不渲染（无空壳、无占位文案） | 无需恢复 |
| 流式连接中断 | 已收部分落定为不完整正文，标注中断 | 气泡显示不完整标记与重跑入口 | 重跑该轮 |
| 运行取消 | 停循环、停推送；已写出的文件不回滚 | 取消态列出已写出的相对路径 | 继续对话或手工删文件 |
| 历史超限 | 按轮数与字符上限截断后请求，不静默丢整轮 | 上下文用量面可观测 | 无需恢复 |
| 同名章节已存在 | 追加串行序号，不覆盖 | 回显实际落盘路径 | 无需恢复 |

### 3.3 追问链（R-10）

模型判定信息不足 → 本轮只回一句问话、不调工具 → 循环按「一轮无调用即判完成」正常收敛 → 会话停在等待输入 → 用户答 → 宿主重建的历史里含那句问话 → 模型接着做。**这条链不需要新增控制流**，它的成立完全依赖 I-04／I-05 的历史注入，因此 I-04／I-05 必须先于 I-10 落地。

## 4. 契约与数据

| 面 | 变更 | 兼容处置 |
| --- | --- | --- |
| `AgentRunInput` | 删 `mode` 字段（D-01） | 历史 `input_json` blob 里残留的 `mode` 不改写、读侧零消费；不抬 `SCHEMA_VERSION`（`agent_runs` 无 `mode` 列） |
| `AGENT_RUN_MODES`／`AgentRunInputMode`／`AgentPresetDescriptor.forms` | 整体删除 | `apps/desktop/src/shared/ipc.ts` 是协议整表 re-export，无需另改 |
| `AgentInputHints` | 删三枚 `analyze*` 字段，`createLabel`／`instructionPlaceholder` 按新语义更名 | 渲染层标签链改取预设自带描述，与既有「菜单说明取 `description` 现文」口径一致 |
| `payloadRequired` | 由展示字段升为判定字段（D-11） | 同步 `docs/CONTRACTS.md` 的字段语义行 |
| `SESSION_EVENT_KINDS` | 只增两枚轮次 kind（D-03） | 未知 kind 折叠时忽略的既有规则不变；`SESSION_EVENT_TRIM_KINDS` 本批不扩 |
| `HarnessEvent` | 只增一枚 token 级事件（含 `channel: 正文｜推理`） | 旧客户端忽略未知事件；不进 MCP 面 |
| 桌面 IPC | 新增一枚增量推送通道；`agents:run` 入参去掉形态字段 | `node scripts/contract-snapshot.mjs --check` 应零扩面（MCP 四工具不变） |
| 工作区写文件 | 新工具入参：相对路径 + 文本内容 + 是否新建仅；策略取 `ask` | 只进 `agent-novelist` 能力面（D-09） |
| 冻结数值 | 历史轮数 N、单轮字符上限、增量节流间隔、章节文件最大字节 | 进插件配置并在装载处校验；数值本身待用户确认（Q-02／Q-04），本件不擅自冻结 |

## 5. 实施步骤

按依赖顺序分批，每批各自可编译、各自有判据；批内不跨层夹带无关重构。

| 编号 | 批次 | 改动面 | 完成判据 |
| --- | --- | --- | --- |
| I-01 | 协议形态轴退场 | `packages/harness-protocol/src/index.ts`（元组、类型、`AgentRunInput.mode`、`forms` 字段、三枚 `analyze*` 提示字段）与 `packages/harness-protocol/src/desktop-ipc.ts` | `npm run typecheck` 退出码 0；协议侧检索形态轴标识符命中 0；`node scripts/contract-snapshot.mjs --check` 退出码 0（MCP 形状未动） |
| I-02 | 执行器、宿主绑定与规格表退场 | 删 `packages/harness-agent/src/run-modes.ts` 整件；`packages/harness-agent/src/executor.ts` 的 `validateInput` 改按 `payloadRequired`；`packages/harness-agent/src/identity-runtime.ts` 去形态成员校验；`packages/harness-agent/src/identity.ts` 15 条记录删 `forms`；`packages/harness-agent/src/tools/dispatch-tools.ts` 的派生 mode 支删除；`host/src/main/bindings/ipc/agent-ipc.ts` 去形态投影 | `packages/harness-agent` 包内 `node --test` 退出码 0；`node scripts/check-ai-constraints.mjs` 退出码 0 |
| I-03 | 渲染层形态面退场 | `apps/desktop/src/renderer/src/workspace/composerModes.ts` 与 `apps/desktop/src/renderer/src/workspace/composerMode.ts` 摘形态半边、保留 `free` 路由半边并更名归位；`apps/desktop/src/renderer/src/components/WorkspaceView.tsx` 与 `apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx` 删形态芯片／菜单行／撤销 toast／记账位与 `AgentFormMode` 引用；`apps/desktop/src/renderer/src/components/workspace/WorkspaceAgentCard.tsx` 删 `agents.form.${message.mode}` 徽标；`apps/desktop/src/renderer/src/components/settings/SettingsAgentPresetsPanel.tsx` 与 `apps/desktop/src/renderer/src/components/settings/SettingsSubagentsPanel.tsx` 删 `forms` 行；`apps/desktop/src/renderer/src/workspace/agentCard.ts` 去 `mode`；`apps/desktop/src/renderer/src/services/agent-context-prefs.ts` 与 `apps/desktop/src/renderer/src/services/auth-tier-prefs.ts` 与 `apps/desktop/src/renderer/src/workspace/authTiers.ts` 去形态读写与别名；`apps/desktop/src/renderer/src/styles/workspace.css` 的 `.agent-card-mode` 规则随之摘除；`apps/desktop/src/shared/agents.ts` 的座位判据按 Q-01 放开；六语 `desktop.json` 删 `agents.form`／`agents.formHint`，六语 `workspace.json` 删 `composer.modeUndo` | 定向 vitest 退出码 0；两侧检索（源码 + 词条）形态词面命中 0；`node scripts/check-package-boundaries.mjs` 退出码 0 |
| I-04 | 轮次会话事件 | `packages/harness-domain/src/session-projection.ts` 词表只增两枚轮次 kind 并接进 `foldSessionEvents`；宿主在派发运行前追加用户轮、结算后追加助手轮 | 折叠用例：两轮问答后投影给出等长轮次序列；`core/tests` 与 `host/tests` 相关件退出码 0 |
| I-05 | 宿主历史装配 | `host/src/main/harness-agent-host.ts` 按 `sessionId` 从事件面重建最近 N 轮（带字符上限），作为消息前缀；`packages/harness-agent/src/loop.ts` 的 `runAgentLoop` 增加可选历史入参并拼进 `messages`；N 与上限进插件配置并在装载处校验 | 用例断「第二轮的模型消息含第一轮用户原文与助手终稿」；超限用例断截断不丢整轮；假 gateway 计数可复算 |
| I-06 | 模型层流式与推理 | `packages/harness-llm/src/openai.ts` 发 `stream: true`、解析 SSE 的 `delta.content` 与 `delta.reasoning_content`、处理 `[DONE]` 与半截帧；`packages/harness-llm/src/contracts.ts` 的 `LlmResult` 只增 `reasoning`、`LlmService` 只增带回调的完成方法；`packages/harness-core/src/services.ts` 的服务声明同步 | 包内 `node --test`：多帧样本重组等于整段、无推理字段时 `reasoning` 缺席、中断帧落定半截文本；`host/src/main/prompt-organize.ts` 的非流式腿不回归 |
| I-07 | 网关增量与推送腿 | `packages/harness-agent/src/preset.ts` 的 `AgentGateway` 完成方法增可选增量回调（两道分离），`packages/harness-agent/src/executor.ts` 与 `packages/harness-agent/src/free-create-chain.ts` 透传（**两条链都挂**：D-13／R-13，`free-create-chain.ts` 的回调要接在真正发请求的那一枚 `gateway.completeText` 上，不是接在编排函数入口）；协议增 token 事件；宿主新增广播函数与 IPC 通道、preload 暴露、`packages/harness-protocol/src/desktop-ipc.ts` 契约行 | 用例断「收到 N 个增量只产生一次结算写」；**循环链与自由创作链各一组增量用例**（只测循环链不证 `agent-artist` 挂上）；取消臂断半截正文仍落定；`node scripts/contract-snapshot.mjs --check` 退出码 0 |
| I-08 | 对话呈现 | `apps/desktop/src/renderer/src/workspace/agentCard.ts` 的 `stepDocsOf` 带上正文与推理原文；`apps/desktop/src/renderer/src/components/workspace/WorkspaceAgentCard.tsx` 新增正文气泡（内容经 I-12 的共享 Markdown 件渲染）与折叠思考区（思考原文**按字面呈现、不做排版**，它是模型原文而非交付物）；`apps/desktop/src/renderer/src/services/agents.ts` 绑定增量并按节流合并；六语新增词条；样式落本仓自有样式表 `apps/desktop/src/renderer/src/styles/workspace.css` | DOM 用例：正文非空、思考区在场时可展开／缺席时命中 0、增量合并后长度单调增；**两侧读数**核类名在 CSS 里确有规则（防「类名有、CSS 零规则」陷阱） |
| I-09 | 工作区写文件工具 | `packages/harness-tool/src/tools.ts` 增工具定义（schema／`policy: 'ask'`／错误码沿用闭集）；`host/src/main/harness-agent-host.ts` 的 `callTool` 增分支；`host/src/main/workspace-output.ts` 增文本写函数，含**按 Unicode 字母保留**的路径清洗、归一后前缀断言、同名串行序号；装配锁钉「唯一生产调用点已挂上」 | 越界用例全臂被拒且不触磁盘；中文标题用例断「章数 == 文件数」；拒绝臂断无文件产生；审计行在场 |
| I-10 | 小说预设改造 | `packages/harness-agent/src/identity.ts` 的 `agent-novelist` 记录（步骤、`toolWhitelist` 并入写盘工具、`payloadRequired`）与 `packages/harness-agent/agents/novelist/AGENT.md`（大纲 → 追问 → 逐章 → 写盘的方法论与禁止项） | `node scripts/check-ai-constraints.mjs` 退出码 0；`node scripts/check-agent-keywords.mjs` 退出码 0（词表独占与溯源下限不回归）；假 gateway 用例断首轮产出大纲、信息不足首轮是问句 |
| I-11 | 用例与文档面 | 形态轴相关用例文件逐件点名跟改（面清单与件数见 §5.1，删锁登记原句）；新增四组用例（轮次上下文／流式增量／推理透传／写盘越界）；`AGENTS.md` 红线第 4 条形态轴例外句与计数面复算更新；`docs/CONTRACTS.md` 形态轴节改写、`docs/REQUIREMENTS.md` 与 `docs/README.md` 索引登记 | 全量 `npm test`、`npm run typecheck`、`npm run build`、`npm run check:docs`、`node scripts/smoke-desktop.mjs` 退出码全 0；退场反证锁在场。**2026-12-17 第二轮现态**＝文档面已落（七件现态面逐处翻正并就地加注，逐面清单与复算见方案验收 §5 的 I-11 行；本轮 `npm run check:docs` 与 `node scripts/check-ai-constraints.mjs` 退出码 0）；四组新增用例里「流式增量」与「推理透传」两组已随 I-06／I-07／I-08 落，「轮次上下文」与「写盘越界」两组随 I-04／I-09 未落 |
| I-12 | 共享 Markdown 渲染腿 | 把 `apps/desktop/src/renderer/src/components/workspace/SessionPlanCard.tsx` 的 `PlanMarkdown` 抽成共享件（暂名 `apps/desktop/src/renderer/src/components/workspace/MarkdownLite.tsx`），按计划卡现文逐字搬移既有四种形制的分支与 `ws-plan-md*` 类名，再补 R-14 的九类；`apps/desktop/src/renderer/src/styles/workspace.css` 内新增正文侧类名（**类名与规则两侧读数**）；计划卡改用该件并保持既有 `data-testid="plan-markdown"` 与用例不回归 | 形制用例逐类给样例文本→DOM 结构断言（标题是结构节点、`**粗**` 变 `<strong>`、围栏代码块保留换行且不解析内部标记）；注入用例断原始 HTML／`javascript:` 链接／未闭合标记都不会产出可执行元素；`node scripts/check-package-boundaries.mjs` 退出码 0（渲染件不进 `packages/*`） |

**顺序依赖**：I-01 → I-02 → I-03 为一条链（协议先行，下游跟改）；I-04 → I-05 为一条链（先有事实再有重建）；I-06 → I-07 → I-08 为一条链（自下而上）；I-09 → I-10 为一条链（先有工具再挂预设）；I-11 穿插在各链收尾，最后统一收口。四条链之间无相互依赖，可并行开工但**共享文件（六语 `desktop.json`、`WorkspaceComposer.tsx`、`docs/REQUIREMENTS.md`）只允许一个写者**。

### 5.1 形态轴退场面清单（2026-12-16 现读）

复算命令（只读，落码后可复跑取「命中 0」的反证）：

```bash
grep -rlE "AGENT_RUN_MODES|AgentRunInputMode|AgentFormMode|agents\.form|modeUndo|ComposerModeUndo|AgentModeSource|composerModeOf|defaultComposerMode" \
  apps/desktop/src apps/desktop/tests host/src core packages/harness-agent packages/harness-protocol
```

| 面 | 现读件数 | 说明 |
| --- | --- | --- |
| 渲染层源码（含 `styles/workspace.css`） | 12 件 | 芯片／菜单／撤销 toast／座位徽标／两条设置面板行／卡片徽标／样式规则 |
| 六语词条 | 12 件 | 每语 `desktop.json`（`agents.form`＋`agents.formHint`）＋ `workspace.json`（`composer.modeUndo`） |
| 用例文件 | 13 件，共 183 条用例 | 窄口径（用例块内出现形态轴标识符字面）**28 条**；宽口径（另含 `'analyze'`／`'create'` 字符串与 `mode:` 键）**73 条**。逐件跟改名单在落码轮现读，本件不预钉「N 件」 |
| 执行器与宿主绑定 | 6 件 | `packages/harness-agent/src` 五件（含 `run-modes.ts` 整件删除）＋ `host/src/main/bindings/ipc/agent-ipc.ts` |
| 协议 | 2 件 | `packages/harness-protocol/src/index.ts` 与 `packages/harness-protocol/src/desktop-ipc.ts` |
| 包内用例 | 1 件 | `packages/harness-agent/test/run-modes.test.ts` |

**三个必须避开的检索陷阱**（否则「命中 0」是假的或删多了）：

1. `apps/desktop/src/renderer/src/locales/*/desktop.json` 里的 `settings.model.formAddTitle`／`formEditTitle` 是模型表单文案，不是形态轴，**不得删**。
2. 同文件 `settings.agents.defaultMode*` 十二枚键在渲染层**零消费者**（2026-12-16 检索 `defaultModeTitle`／`defaultModeLabel` 仅命中六语 JSON），属既有死键；与本批无关，**既不计入退场面也不顺带删除**。
3. `apps/desktop/src/renderer/src/runtime/services/i18n.ts` 的 `forms` 是复数「词形」变量（`split('|')`），与形态轴无关，会被朴素 `grep -w forms` 命中。

## 6. 发布与恢复

- **无数据库结构变更**：`agent_runs` 无 `mode` 列、`session_events` 按字符串收 kind，故不抬 `SCHEMA_VERSION`、不写迁移、不备份整库（红线里的「删除改名改义须先备份」针对结构变更，本批不触发）。
- **回滚单位**：按 §5 的五条链各自可独立回退——回退 I-01…I-03 即恢复形态轴；回退 I-06…I-08 即回到整段应答；回退 I-09…I-10 即摘掉写盘能力，不影响对话与流式。
- **盘上留痕处置**：本批写出的章节文件属用户产物，回退代码不删文件；若需清理，由用户明示后逐目录处置，不静默 `rm`。
- **发布前置检查**：`node scripts/check-package-boundaries.mjs`、`node scripts/contract-snapshot.mjs --check`、`node scripts/check-agent-keywords.mjs`、`node scripts/check-news-copy.mjs` 四条只读闸先跑，再跑 `npm run build` 与 `npm run smoke:desktop`（真机装配断言）。

## 7. 未决与偏差

| 项 | 说明 | 责任 |
| --- | --- | --- |
| Q-01 阻塞 I-03 | 座位判据放开到 15 枚会连带分组用例与词表门禁读数，需在 I-03 开工前拿到答复 | 用户 |
| Q-04 阻塞 I-09 | 多章写盘是每文件一次确认还是合并授予，决定守卫段的授予粒度 | 用户 |
| Q-02 数值冻结 | 历史轮数与字符上限的具体数值先进配置、给保守默认，冻结前不写进 `docs/CONTRACTS.md` | 本批实施后回填 |
| 与 1107 判据的偏差 | 1107 把座位名单收在「可调集非空」，本批按 R-02 字面放开，属**改判**而非补充；需在 `docs/REQUIREMENTS.md` 同批点名 | 本批 I-11 |
| 计划标题校验未动 | 截图里「缺少标题：计划正文首行必须是「# 标题」」的既存规则本批不改；大纲链（R-09）走正文渲染腿，不经计划卡，两者不同屏 | 登记，不处置 |
| 推理原文的本地留存面 | D-05 选择落盘，意味着推理原文进本地 SQLite；本批不引入脱敏或导出控制 | 登记为残余 |
| 子运行与调度链的形态字段 | `packages/harness-agent/src/tools/dispatch-tools.ts` 派生子运行时曾按形态取值，退场后子运行入参形状需在 I-02 一并处置，勿留半删状态 | 本批 I-02 |
| I-08 落点与计划文本不一致 | 计划写「`services/agents.ts` 绑定增量并按节流合并」，落码拆成三件：合并与节流在新文件 `apps/desktop/src/renderer/src/services/agent-stream.ts`（可独立测、可整枚重置），`services/agents.ts` 只出 `bindAgentTokenEvents` 一枚绑定腿（与既有 `bindAgentStepEvents` 同形），真正的订阅点在 `services/agent-run-bridge.ts` 的起落里——理由是增量与运行同生命周期，放在服务模块顶层会在桥未启动时就有人攒 token，且切账号时无处回收 | 本批 I-11 已按现文翻正 |
| I-03 词条退场扩到 15 枚计划外键 | 计划 §5.1 陷阱 2 写明 `settings.agents.defaultMode*` 十二枚「既不计入退场面也不顺带删除」，落码仍删除，另删 `settings.agentPresets.metaForms`／`agents.input.chapterPlaceholder`／`agents.error.needChapter` 三枚。理由：这十五枚的触发面全部是形态轴本身（`defaultMode*` 六语现文即「本工作区默认会话态」，而「会话态」按 `docs/REQUIREMENTS.md` §10 第 7 条就是 `AgentFormMode`），D-01 裁定「全退场」包含它们；缺席面由 `apps/desktop/tests/renderer/free-mode-gate.test.ts` 的 `DEAD_KEYS` 锁逐枚钉住（`defaultMode*` 十二枚全覆盖）。**代价**：1107 的跨轴比对判据失去对象——按 `git diff` 现读是**四条断言删除 + 两处用例改名**，原句逐条留在方案验收 §4 改判 4，用例名「…形态轴不串入」同步去掉后半 | 用户可要求恢复；恢复即需重写那四条比对 |
| AC-19 的 15／15 预期按现态改判 | 自由创作链（`packages/harness-agent/src/free-create-chain.ts`）结算只写 `suggestion`，不写 `output.text`，因此 `agent-artist` 落码后**只有思考区、没有正文气泡**；其余 14 枚走 `runAgentLoop` 的完成轮有 `text`。故「15／15 出现正文气泡」不成立，改为「15／15 有中途流式读数、14／15 有终稿气泡」，并立一枚现态锁用例（`apps/desktop/tests/renderer/agent-card.test.ts` 的「现态锁：`agent-artist` 结算只写 suggestion」）。若下一批给该链补正文腿，该锁必须同步改写 | 本批方案验收 AC-19 |
| FE-05 的「以投影重放」措辞 | 前端对接文档 FE-05 写回看走会话投影重放，落码的持久化载体实际是会话文档里的步骤档（`WorkspaceView.tsx` 的两个映射面整枚展开 `step`），I-04 的轮次事件尚未落码。两者的用户可见结果相同（重进会话可回看正文与思考原文），事实源归属待 I-04／I-05 收口时一并裁定 | 本批 I-11 |
