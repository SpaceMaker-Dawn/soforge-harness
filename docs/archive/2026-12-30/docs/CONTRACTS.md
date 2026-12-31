# SoForge Harness 契约

> 客户端与宿主之间的**事实源**是 `packages/harness-protocol`（方法、事件、错误码、DTO 类型与
> 结构校验器）。Electron IPC 与 MCP 都只是它的投影。改契约前先读本文件；
> **字段只增不删，枚举只增不改义**，改契约必须同批更新协议、投影类型与本文。
> 2026-12-03（1087 I-06）起，工作区/能力词表（`IMAGE_TOOL_IDS`、`BUILTIN_SKILL_SPECS` 等）
> 归 `harness-tool`/`harness-skill`（工作区类型留在 `harness-domain`），协议只保留客户端↔宿主线上契约与桌面 IPC 投影类型，见文末「协议包职责边界」。

## MCP 四工具（形状不变；冻结已解除，2026-12-07 第九轮）

> D-09 第九轮定案（2026-12-07）：MCP 面**冻结解除**，但本批不扩 MCP——旧四工具**不留兼容投影**，
> 也不做过渡期双读；契约基线按新代码重算，`--write` 需单独授权。新能力只走桌面 IPC。
> 本批未改 MCP 形状：`node scripts/contract-snapshot.mjs --check` 仍 EXIT 0（四工具 / 11 字段），
> 基线待获授权后再重算。

MCP 传输（`packages/harness-runtime` → `transport-mcp` 插件，HTTP on 127.0.0.1 + Bearer token +
Origin/Host 校验）暴露且仅暴露四个工具；`skillId` 语义保持，逐次确认自 1097 第 18a 轮起随授权档位（见下表 `skills.invoke` 行）：

| 工具 | 语义 |
| --- | --- |
| `skills.list` | 列出宿主层 `comfyui` 类别技能（含启停过滤与不可用原因） |
| `skills.invoke` | 逐次确认后提交生成；授权档位取 `full-access` 时免应答（由宿主在工具管道之前注入 `allow`，并写 `skills.autoapprove` 审计行）；确认作用域里的 `client` 由宿主加 `mcp:` 前缀（见「授权档位与确认面」节）；`params` 封闭，未知字段拒绝 |
| `runs.get` | 按 `runId` 取运行快照（幂等，终态不可逆） |
| `runs.cancel` | 取消在途运行并回传 ComfyUI stop 结果（失败进快照与审计） |

- `skills.invoke` 保留单数 `reference` 兼容；内置 `edit` 可改用 `references` 传入 1–4 张图片，二者互斥，其他内置/自定义技能仍只接受单图。
- 协议版本串：`2025-03-26` / `2025-06-18` / `2025-11-25` / `2026-07-28`（legacy 与 modern 双分发）。
- `llm-text` 类技能默认不对 MCP 暴露；`agents.*` 默认不注册。
- 快照基线：`gates/mcp-tools.snapshot.json`（`contract-snapshot.mjs` 默认比对，
  `--write` 显式覆写且须单独授权；基线重算与契约变更同一批提交）。

## 错误分类

协议侧定义 27 类（`HarnessErrorCode`，唯一定义源 `harness-protocol`）：
`invalid_arguments`、`not_authenticated`、`access_denied`、`skill_disabled`、`permission_denied`、
`capability_denied`、`extension_disabled`、`confirmation_denied`、`run_limit`、`quota_exceeded`、
`engine_offline`、`provider_offline`、`run_not_found`、`parent_cancelled`、`execution_failed`、
`service_unavailable`、`plugin_unavailable`、`forbidden`，以及 1093 I-02/I-03 只增的 9 类：
`TOOL_APPROVAL_REJECTED`、`TOOL_APPROVAL_CANCELLED`、`TOOL_APPROVAL_UNAVAILABLE`、`TOOL_ABORTED`、
`TOOL_UNKNOWN`、`TOOL_ARGS_INVALID`、`TOOL_ENVIRONMENT_UNAVAILABLE`、`SKILL_NOT_FOUND`、
`SKILL_BODY_TOO_LARGE`。

运行时 / 工具栈的冻结发射面为其中 19 类：原 10 类子集 `invalid_arguments`、`not_authenticated`、
`access_denied`、`skill_disabled`、`permission_denied`、`run_limit`、`engine_offline`、`run_not_found`、
`forbidden`、`execution_failed`，加上上述 1093 新增 9 类。新增错误码只增不改义。

## 方法与事件（目标 RPC 契约）

`HARNESS_METHODS`：`host.describe`、`skills.list`、`skills.invoke`、`runs.get`、`runs.cancel`、
`agents.list`、`agents.run`、`agents.run.get`、`agents.run.cancel`、`sessions.list`。
事件：`run/updated`、`skills/changed`、`host/status`、`agent/step`。
`agents.list/run/run.get/run.cancel` 与 `agent/step` 已由宿主实现（1070；桌面 IPC 投影
`agents:list/run/run-get/run-cancel/step-event`，另有账号级 `agents:settings-list/put`、
`agents:runs-list`）；`agents.*` 仍不对 MCP 暴露；`sessions.list` 保持类型级声明（对应会话批次）。
运行输入 `AgentRunInput = { sessionId?, chapterText?, instruction?, toolId?, promptPresetText?, promptPresetNegative?, promptPresetIds?, documents? }`；
**1114 D-01（2026-12-16）形态轴退场后入参不再有 `mode` 位**——`instruction` 是唯一写入位，「是否必须给输入」改由 `packages/harness-agent/src/identity.ts` 的 `payloadRequired` 表达（执行面的拒因在 `packages/harness-agent/src/executor.ts` 的 `validateInput`）；
1079/1090 只增可选字段，旧调用方无需变更。`sessionId?` 为 1093 I-02 新增的会话归属（只进桌面 IPC 面，
不进 MCP 工具快照）；`toolId?` 是 1090 历史字段（极简档出图工具身份），1093 I-06 档位轴取消后
执行面零消费，字段保留为历史书写面。
**1133（2026-12-22）文档附件只增**：`AgentRunInput` 只增可选 `documents?: AgentRunDocument[]`
（`AgentRunDocument = { name: string; text: string }`，协议 `packages/harness-protocol/src/index.ts`）；
`AgentToolCallToken` 只增可选 `documents?`。归一化由 `packages/harness-agent/src/documents.ts` 的
`normalizeRunDocuments` 单源负责（最多 8 份、文件名 200 字符、单份 2,000,000 字符，CRLF→LF，空白/非法丢弃，
空名回落 `文档 N`）；`documentsManifestOf` 只向每轮模型输入暴露 `{name, chars}` 清单、全文不进每轮输入；
`payloadTextOf`/`validateInput` 将文档正文计入载荷与预算（有文档无文字也可通过），不进 MCP 四工具。
**形态轴的处置史（现已整面退场，本节只留溯源）**：1093 I-06（2026-12-07）取消档位轴后，形态轴按 1099 终版 D-09／D-18 两值化（1100a 落地），协议值域曾由 `packages/harness-protocol/src/index.ts` 的 `AGENT_RUN_MODES = ['analyze', 'create'] as const` 单源承载，`AgentRunInputMode` 由该元组派生，宿主 `agents:run` 白名单 `VALID_MODES` 从元组构造，执行器曾按 `packages/harness-agent` 的 `AGENT_RUN_MODE_SPECS` 声明表（`payloadField`／`requiresPayload`）校验、由 `agentRunModeTableProblem` 复算表与元组一致性。**1114 D-01 把这条轴连同上述全部标识符删除**：元组、派生类型、`AgentRunInput.mode`、描述符 `forms`、三枚 `analyze*` 提示字段、`AGENT_RUN_MODE_SPECS` 与 `run-modes.ts` 整件、渲染层 `apps/desktop/src/renderer/src/workspace/composerModes.ts` 注册表，不设别名回退、不做过渡期双读；这次删除是走 `AGENTS.md` 第 6 节取得的**点名授权**，不延伸到其它字段或枚举。
渲染层的直调标记随 `packages/harness-agent/src/identity.ts` 一侧继续存在，但换了载体：`apps/desktop/src/renderer/src/workspace/composerOwnership.ts` 的 `ComposerOwnership = 'agent' | 'free'` 与 `FREE_COMPOSER_OWNERSHIP`／`composerOwnershipOf`／`isDirectDispatchOwnership`——`free` 仍是**只是直调链标记**（不进协议、不发 `agents:run`），复算面在 `apps/desktop/tests/renderer/composer-ownership.test.ts`。
MCP 四工具快照零差异（`node scripts/contract-snapshot.mjs --check` 退出码 0 复算）。

**流式增量是推送腿，不是新契约面**（1114 D-04／D-06）：协议事件闭集 `packages/harness-protocol/src/index.ts` 的 `HarnessEvent` 增 `'agent/token'`，载荷 `AgentTokenDelta = { agentRunId, stepId, channel, text }`，`channel` 取 `AgentTokenChannel = 'content' | 'reasoning'`（正文道与推理道分离，互不并入）；桌面 IPC 投影是 `packages/harness-protocol/src/desktop-ipc.ts` 的 `agentTokenEvent: 'agents:token-event'`，宿主只向存活窗口广播。**该腿一律不落盘**：不进 `persistStep`、不进会话事件、不进审计与日志、不进任务快照；`agent/step` 仍是整步快照且**只有它**是事实源，其 `output` 自 1114 起带 `text`／`reasoning`／`incomplete` 三枚可选字段（推理原文只进本机 SQLite，不进 MCP 面）。渲染层按合并窗口归并（现读 `apps/desktop/src/renderer/src/services/agent-stream.ts` 的 `AGENT_STREAM_FLUSH_MS`），运行进入终态即作废在途读数。通道名三点（协议声明 → 宿主发送 → 预加载订阅）由 `host/tests/main/agent-token-leg.test.ts` 与 `apps/desktop/tests/renderer/agent-token-assembly.test.ts` 复算。
**结算步 `output` 的截断标记（1116）**：`agent/step` 快照的 `output` 自 1116 起在**轮次步**多一枚可选布尔 `broken`，含义是「本轮模型输出是一段未闭合的调用块（正文被输出上限截断）」；同条快照此时**不写 `text`**——半截协议 JSON 既不是交付正文，也不得顺着 `packages/harness-agent/src/loop.ts` 的历史腿喂回模型——并连带 `incomplete: true`。执行层的恢复上限是 `BROKEN_BLOCK_RECOVERIES`，超限后整轮以 `AgentError` 的 `execution_failed` 落 `failed` 终态，不再静默报完成。该位只出现在桌面 IPC 的 `agent/step` 快照与本机结算记录里：`packages/harness-protocol` 的类型未扩（`AgentStepSnapshot.output` 本就是自由形状 `Record<string, unknown>`）、MCP 四工具零改动、`LlmResult` 的字段面只沿用既有 `incomplete`（1116 新增的是它的**置位来源**＝`packages/harness-llm/src/openai.ts` 的 `truncatedByLength` 读 `finish_reason`）。复算＝`node --test packages/harness-agent/test/loop.test.ts` 与 `node --test packages/harness-llm/test/llm.test.ts`。


**轮次是会话事件，历史不是第二处真值**（1114 I-04／I-05）：一问一答以两枚具名 kind 进 `session_events`——`packages/harness-domain/src/session-projection.ts` 的 `SESSION_EVENT_KINDS` 只增 `turn/user`／`turn/assistant`，载荷 `{role,text,runId,presetId}`，`role` 与 kind 同轴、空正文整条丢弃。写侧唯一入口是宿主 `host/src/main/session-turns.ts` 的 `appendTurnEvent`，挂在 `host/src/main/harness-agent-host.ts` 的 `persistRun` 上（用户轮记在**首次**持久化、不看运行状态；助手轮只记 `succeeded` 的结算终稿，取消与失败的半截正文留在气泡但不进下一轮），并按 `(runId, role)` 幂等；**无 `sessionId` 的调用（MCP 面）整条轮次面不参与**。读侧 `readAgentHistory` 经网关只读成员 `sessionHistory(sessionId, excludeRunId)` 交给 `packages/harness-agent/src/executor.ts` 拼在本次输入之前，**取数在执行时而非派发时**（同账号串行排队下，派发后才结束的上一轮必须被看见）；`packages/harness-agent/src/free-create-chain.ts` 那条链不消费历史（见 1114 实施方案 §7）。上限取统一配置 `config/config.yaml` 的 `agent:` 段（`historyRounds`／`historyMaxChars`，两枚数值**未冻结**，见 `docs/REQUIREMENTS.md` §8 `OPEN-13`），该段不进 `packages/harness-protocol/src/desktop-config.ts` 的 `PublicAppConfig`，故渲染层与 MCP 面都拿不到；越界在装载处整段回落默认并留一条 `[turns] 历史上限不合法` 告警。轮次事件**不在** `SESSION_EVENT_TRIM_KINDS` 里（永不裁剪），满库且无可裁行时按既有规则整批 fail-closed 拒写、由写侧留痕而不改运行语义。装配链四段（`host/src/main/index.ts` → `createHarnessPlugins` → `createAgentHostPlugins` → 网关两腿）由 `host/tests/main/harness-plugin-history-leg.test.ts` 现文锁住，端到端两轮问答的模型可见面由 `host/tests/main/agent-turn-leg.test.ts` 的 AC-06 组复算。

**「新增会话态＝五处写点」不再是开放门（该门已随 1114 D-01 关闭）**：1094 会话态可扩展轮登记的五处写点——`AGENT_RUN_MODES` 元组、`AGENT_RUN_MODE_SPECS` 声明表、`packages/harness-domain/src/types/workspace.ts` 的 `mode` 联合、渲染层 `composerModes.ts` 注册表、六语 `agents.form.*` 与 `agents.formHint.*`——**五处现盘均已不存在**。新增预设差异只走 1099 D-19 的身份单源 `packages/harness-agent/src/identity.ts`（1102 落，当时 12 条记录；1107 尾追加三员后现读 15 条，复算
`grep -c "^    id: 'agent-" packages/harness-agent/src/identity.ts`，含 `payloadRequired`／`routingKeywords` 等字段（`sessionShape` 随 1131 `R-06` 已从记录字段闭集除名），
外加不可派生的 `agents/<short>/AGENT.md` 与夹具）；不再有「形态」这一差异轴，差异表现为可用能力面、入参必填位与提示词不同。
1093 I-04（2026-12-07）：`AgentRunStatus` 不增枚举，`interrupted` 由声明变为**可达**——启动装配时
`WorkspaceDb.interruptActiveAgentRuns()` 把本库内在途（queued/running；`awaiting-confirmation` 随 1131 `R-02`／`R-06` 从状态集退场，旧库残留的该值行按「不留兼容也不批量改写」口径既不中断也不归一——复算＝`host/tests/main/agent-run-reconciliation.test.ts` 的 legacy 臂）运行统一标为
`interrupted` 并保留 `outputs`；不提供跨重启续跑，旧库中的历史运行随整库重建失效、不批量改写。
枚举 1070 只增：`RunStatus` 增 `'skipped'`（计划条件步骤跳过）、`AgentStepKind` 增 `'llm'`
（计划内文本步骤，提示词模板内置于步骤定义）。
1078 智能体预设扩展：新增 `agent-scene`/`agent-monster`/`agent-weapon`/`agent-vehicle` 4 个预设插件，
`agents.list` 多返回 4 个描述符（`presetId`/`name`/`description`/`skillScope`/`inputHints`/`plan` 概要），
**不新增或修改方法、事件与 DTO 字段，线上形状不变**。技能由建议调用序列声明（`generate` 固定 `t2i`、`detail` 固定 `edit`，
并派生 `skillScope`）；1093 I-04 起执行面为运行期自主循环，建议序列只进提示词、实际步数可变，
描述符形状不变；宿主网关按技能类型归一参数
（`archive` 不携带 `count`/`ratio` 等，1079 后为历史/内部调用防御）属宿主适配层实现，不改变技能参数契约。

2026-12-02 智能体工作流强化（字段只增，方法不增不减）：
- 桌面 IPC 当时新增两个通道 `agents:run-confirm`（参数 `agentRunId`, `'approve' | 'reject'`）与
  `agents:run-resume`（参数 `agentRunId`），对应桥接方法 `agentsRunConfirm`/`agentsRunResume`；
  MCP 暴露面不变（`agents.*` 仍不注册）。1093 I-04 起渲染层无调用点（`services/agents.ts` 的包装导出
  仍在但零消费者）；宿主保留这两个通道作防御，**未删除**。〔上句的「未删除」于 2026-12-19 失效，保留供对照〕
  **1131 `R-04` 已把两条通道整条退场**（已入库 `3b058bc`；复算＝`git grep -rn run-resume HEAD -- packages host apps/desktop/src` 0 命中）：协议桥声明与通道名枚值、
  `apps/desktop/src/preload/index.ts` 的注入、`host/src/main/bindings/ipc/agent-ipc.ts` 的 handle、
  `apps/desktop/src/renderer/src/services/agents.ts` 的包装函数同批删除，不留兼容投影、不留别名——`packages/harness-protocol/src/desktop-ipc.ts`
  只剩一处注释指称旧通道已被决策三值取代。复算＝`git grep -n -E "agentsRunConfirm|agents:run-confirm|agents:run-resume" -- packages host apps/desktop/src`
  的代码面命中只剩该注释行。续跑语义唯一入口仍是 `host/src/main/harness-agent-host.ts` 的 `resumeLedgerForRun`（`firstPersist` 支）。
- `AgentRunStatus` 曾复用既有 `'awaiting-confirmation'`（此前仅声明，2026-12-02 起由人工确认门步骤产生；1093 I-06 后自主循环不再产生该门，仅保留历史/防御口径）；该枚值随 1131 `R-02`／`R-06` 整面退场（同批入库 `3b058bc`；复算＝`git grep -rn awaiting-confirmation HEAD -- packages host apps/desktop/src` 只剩注释与用例名字样），在途态闭集回到 `queued`／`running` 两值加 `#starting` 瞬态；`AgentStepKind`
  复用既有 `'gate'`（此前预留）。`AgentStepSnapshot` 只增可选 `startedAt`/`endedAt`/`durationMs`。
- 预设层新增步骤级可选执行策略 `retries`/`backoffMs`/`timeoutMs`（llm 与 skill 步骤）与 `kind: 'gate'`
  步骤（含可选 `confirmText`）；这些是编译期常量字段，不进线上 DTO。
- 失败运行的 `snapshot.outputs` 现在也会写入（此前仅成功/部分完成时写），属只增行为。
- 同账号并发改为排队：`agents.run` 在有在途运行时返回 `status: 'queued'` 的快照，快照只增 `queuePosition`；
  队列上限 3（不含执行中的那个），**队列满**才返回 `run_limit`（错误码不变，触发条件由「已有在途」变为
  「队列已满」）。排队运行可由 `agents:run-cancel` 取消且不产生任何技能/模型调用。

2026-12-04 智能体运行并入会话输入（1088，**零契约改动**）：`agents.*` 方法集、桌面 IPC 通道与 DTO 字段均未增删改，
MCP 四工具快照 sha256 无 diff；变化只在消费侧——运行入口从弹窗移到底部输入框，`agent/step` 事件与 `agents.run.get`
轮询由常驻生命周期桥持有。会话文档 `WorkspaceMessageDoc` 联合只增一种 `kind: 'agent'`（字段见已清理的
1088 前端对接文档 §3.2，按 `git log --oneline -- 'docs/02-需求/1088-*'` 回溯），
`schemaVersion` 保持 `1`、工作台 `SCHEMA_VERSION` 本条登记时为 `5`（现值 `8`，见 `host/src/main/workspace-db.ts` 的 `SCHEMA_VERSION`：1093 I-01+I-09 单向抬升后于 1106 DISPATCH-P 由 `6` 抬至 `7` 以落 `agent_runs.parent_run_id` 与 `idx_agent_runs_parent`，该列与索引又随 1127 B3 整面退场并单向抬到 `8`（表数仍 10、`idx_agent_runs_user` 保留）；旧库不逐级迁移、命中即隔离重建）；产物图存引用不存 URL，因此云端推送的媒体改写与
缩略图清理不遍历 agent 消息。`agents:runs-list`（账号级历史）通道与 `AgentRunRecordSummary` 保留，UI 不再消费。
`AgentPresetDescriptor` 的**字段集不受 MCP 快照保护**（2026-12-09 第 4 轮补写，避免把 `--check` 的绿当成描述符兼容闸）：
`gates/mcp-tools.snapshot.json` 只快照 `skills.list` / `skills.invoke` / `runs.get` / `runs.cancel` 四工具的入参形状，
`agents.*` 不对 MCP 暴露（见本节上文），所以描述符增删字段（例：`inputModes` 已随 1095 A1 方案 ② 从协议类型、
4 份 kit 与其时 8 份 `AGENT.md` frontmatter 退场；1098 起该目录已有 12 份，退场事实不随增员重算）不会让 `node scripts/contract-snapshot.mjs --check` 变红。
描述符字段的真实守卫是三处：`packages/harness-protocol/src/index.ts` 的类型面、
`scripts/lib/ai-doc-checks.mjs:238` 与 `scripts/lib/ai-doc-checks.mjs:247` 的 `inputModes` 负探针（出现即按未知键失败），
以及 `apps/desktop/tests/domain/agent-preset-manifest.test.ts` 的「descriptor 不再声明 `inputModes`」断言（1098 实现批复算：原 `:112` 行锚已随增员漂移，改按测试名起首串「全部预设都没有 stepsByMode」定位）。


## 会话状态（1099 终版；1100a 起）

- **座位定档（`seatLocked`）**：座位（模式／智能体）由会话首条 `user` 消息定档，中途不可切走。判据是
  `apps/desktop/src/renderer/src/components/WorkspaceView.tsx` 的 `seatLocked`：
  `messages.some(item => item.kind === 'user') || (agentRunStarting !== null && agentRunStarting === activeSessionId)`
  ——首条 `user` 消息已落，**或**当前会话处于在途 `agentRunStarting` 窗口，两条件同锁（1101′ 不得只保留前一项）。
- **形态是记录属性**：`analyze`／`create` 形态挂身份／预设记录，`forms` 有序、首项默认；仅当记录 `forms.length > 1`
  时可切并出现形态切换芯片——四身份模式当前均为单形态、不出芯片；不新增第二枚模式选择器（座位下拉即模式控件，1099 Q-5）。
- **直通标识是轮级内存态**：由「引用」置位、一次性、发送即消费（细则见 1099 D-15／D-16）；只在本轮生效，
  **不进会话锁判据**（不影响 `seatLocked`），**不落 prefs**（如 `apps/desktop/src/renderer/src/services/agent-context-prefs.ts`），
  **不落 SQLite**。
- **`free` 只是渲染层直调链标记**：不进协议、不发 `agents:run`；1114 D-01 之后它的载体是 `apps/desktop/src/renderer/src/workspace/composerOwnership.ts` 的 `FREE_COMPOSER_OWNERSHIP` 与 `isDirectDispatchOwnership`（原 `AGENT_RUN_MODES` 元组与渲染层 `COMPOSER_MODES` 注册表已随形态轴一并删除，`runsAgent`／`selectable`／`defaultable` 这类行字段不再由形态表承载，直调分叉依据见下）；
  座位表末位「直接生成（不归属智能体）」走该直调链：它只是工具位，不是第五个座位、不是模式，不叫自由模式；
  **自由模式只指角色③（`agent-artist`）的自由创作链**（1099 D-21）。
  **［2026-12-16 行为修正批］** 该行与「自动（按需求）」一并从座位下拉删除，座位下拉只剩预设那一组（`apps/desktop/src/shared/agents.ts` 的 `selectableAgentEntries`＝启用 ∧ `available` ∧ 可调集非空，分组判据 `apps/desktop/src/shared/agentPresets.ts` 的 `isRolePresetDescriptor`），`free` 直调链改由附件／自定义技能／归档导入进入。**［2026-12-17 1114 Q-01 现态加注］** 本句的三重判据按当轮裁定收回到两重：座位下拉＝启用 ∧ `available` 的**全部**预设，可调集非空不再是落座条件，`isRolePresetDescriptor` 只剩设置页分组一处用途；本句照录是为保留 12-16 那一轮的当时态，不作现态引用。**［2026-12-18 三次加注］** 连那句加注本身也已过期：`isRolePresetDescriptor` 连同它所在的 `apps/desktop/src/shared/agentPresets.ts` 整件已随 1117 退场（复算＝`git grep -n isRolePresetDescriptor -- apps packages host core scripts` 的在场文件全部在测试目录（判据＝同条命令接 `| grep -vc test`，本棒实跑＝**0**；本棒另测在场文件共 2 枚，枚数随并行代码腿漂移、不作现态口径），覆盖面＝该四目录的已跟踪件；限定生产面另加路径排除后取退出码＝**1**，即 0 命中），故「只剩设置页分组一处用途」不再成立——设置中心两页分区的新判据由 1117 落码批新立，本段不复述其字段名（代码腿定名未收口），活探针＝`git grep -n "^export function" -- apps/desktop/src/shared/agents.ts`（现读该文件另有分区 helper 与两页取集函数）
  （`apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx` 的 `roundEdit`，分叉依据＝`apps/desktop/src/renderer/src/workspace/agentRouting.ts` 的 `resolveAgentSeat` 返回的 `runsAgent`），不再由座位选；
  现态口径见 `docs/REQUIREMENTS.md` §10 第 8 条。
- **1099 当时不抬 `SCHEMA_VERSION`**：`host/src/main/workspace-db.ts` 的 `SCHEMA_VERSION` 当时保持现读值（6）；旧记录遗留形态值查表未命中落默认，
  不改写盘上值、不迁移（1099 D-09／D-18）。1106 DISPATCH-P 曾按用户授权将其抬至 `7`，1127 B3 又单向抬至 `8`（见「能力工具与技能绑定」节父子归因轴退场条），两跳都与形态值无关。

## 能力工具与技能绑定（内部契约，2026-12-02；2026-12-03 纠偏；2026-12-07 1093 收敛）

工具与技能的接线是**实现层契约**，不进 MCP 四工具、不新增 MCP 方法，线上形状只增字段
（桌面侧 1093 新增工具审批通道，见下文「IPC 投影」）：

- `IMAGE_TOOL_IDS`（2026-12-03 由 `harness-protocol` 迁出，1092 I-08 归入 `harness-tool`）定义四个能力工具：
  `image.t2i`、`image.edit`、`image.archive`、`image.custom`。内置技能声明 `BUILTIN_SKILL_SPECS`、
  技能→工具映射 `skillToolId`、`builtinSkillSpecOf` 同在 `harness-skill/src/skill-specs.ts`；
  `harness-agent` 依赖 `@soforge/harness-tool` 与 `@soforge/harness-skill`。
- **工具是模型可调用的能力，不拥有编译器**（2026-12-03 1087 I-05；2026-12-07 1093 I-02 扩为可调用能力）：
  `harness-tool/src/tools.ts` 的 `IMAGE_TOOLS` 声明 id、名称与描述，注册面注入 `inputSchema`/`policy`/`available`；
  执行只经 `harness-runtime` 的 `ToolExecutionPipeline`（`policy → approval → guard → exec → post-execute`），
  「请求 → ComfyUI 工作流」的**唯一编译入口**仍是 `harness-workflow` 的 `prepareWorkflow`，
  其唯一调用点在管道的 guard 段。工具目录不持有 `prepare`。
- **技能→工具允许同键多对一**（1093 I-03，Z-07）：`skillToolId` 单源在 `harness-skill/src/skill-specs.ts`；
  `HarnessSkillCatalog.prepare`（`harness-runtime/src/skills.ts`）按「内置 → project → custom → user」
  多来源解析，多个技能可共享同一工具。描述符与计划必须指向同一工具；未登记工具以 `TOOL_UNKNOWN` 拒绝
  （参数非法抛 `invalid_arguments`），fail closed。1087 的「单一分派键唯一，否则 `invalid_arguments`」硬断言
  已取消（历史决策保留于此）。`packages/harness-skill/src/skills.ts` 不存在，历史引用以 `skill-specs.ts` 为准。
- `HarnessSkillDescriptor` 只增可选字段：2026-12-02 增 `toolId`（内置技能分别为
  `image.t2i`/`image.edit`/`image.archive`，`custom-*` 统一为 `image.custom`）；
  2026-12-03（1087 I-03）增 `maxCount`/`agentCallable`，返回体字段集正式冻结，见下节。
- `AgentPresetDescriptor` 只增可选 `skillBindings`（`{ skillId, toolId, responsibilities }[]`）；
  `AgentPlanStepSummary` 只增可选 `responsibility`（`main-visual`/`detail`/`scene`/`variant`/`proof`）。
  预设步骤的 `responsibility` 是编译期常量字段，不进线上 DTO，经计划摘要投影给界面。`AgentPresetDescriptor.capabilities` 是展示/审计用字符串，**不构成授权**；授权一律来自注册表与运行期 `policy`（1093 I-02b；W-11）。
- `AgentPresetDescriptor` 曾只增可选 `callablePresets`（`readonly string[]`，1098 R-04／`REQ-G-11`，挂协议面见 OPEN-06 裁定）：
  它当时只表达「可以点名调起谁」（以下三段均为退场前的口径，逐句作史述读），**同样不构成授权**——集合内容的合法判定**当时**在编译期（`packages/harness-agent/src/preset.ts`
  的纯函数 `callablePresetProblem`，**当时**由 `packages/harness-agent/scripts/check.mjs` 的判据 10 消费（判据本身已随同一批删除，见本节末的判据位注）：在册、非自含、
  不撞 `CALLABLE_PRESET_BANS`）。**［2026-12-18 现态翻正］该字段与整条越集拒止链已随 1117 退场**（代码腿已入库 `8777131`；〔原括注「工作树未提交，代码腿在飞」属该轮取数口径，其现在时于 2026-12-19 失效，保留供对照。复算＝`git log --oneline -3 -S callablePresets -- packages/harness-protocol/src/index.ts` 首行即 `8777131`，`git merge-base --is-ancestor 8777131 origin/main` 取退出码 0〕）：
  复算＝`git grep -n dispatch_agent -- packages host core scripts apps/desktop/src` 取退出码（本棒实跑＝**1**，即 0 命中），
  `callablePresets` 与 `dispatch_agent` 在生产面同样 0 命中（复算＝`git grep -n "callablePresets" -- "packages/*/src/**" "host/src/**" "core/src/**" "apps/desktop/src/**"` 取退出码，本棒实跑＝**1**；覆盖面＝这四条 glob 下的 323 枚已跟踪件）。
  该字面剩下的在场点只在测试侧，形制是反证锁与退役名清单而非残留声明；枚数随并行代码腿漂移故本行不钉数，判据改写成不变量：
  `git grep -l "callablePresets" -- apps packages host core scripts | grep -vc test` 现读＝**0**（即在场文件全部含 `test`，本棒另测在场文件共 6 枚）；两层判据与逐枚读数见
  [1117 方案验收](02-需求/1117-子智能体维度退场与预设目录化/1117-子智能体维度退场与预设目录化-方案验收.md) §1.5 的定义行）。
  **判据位注（2026-12-18 本棒补）**：上行「判据 10 消费」里的两个在场点都已消失——`callablePresetProblem` 在四条源 glob
  （`packages/*/src/**`／`host/src/**`／`core/src/**`／`apps/desktop/src/**`）现读 0 命中（复算＝`git grep -n "callablePresetProblem" -- "packages/*/src/**" "host/src/**" "core/src/**" "apps/desktop/src/**"`
  取退出码，本棒实跑＝**1**；该字面现只活在 `packages/harness-agent/test/identity.test.ts` 的反证锁与两处注释），`check.mjs` 侧那条判据也已删净、原位只留注释
  「判据 10 已随 1117 I-02 的可调集轴整面退场删除……编号保留不复用：文档与用例按号交叉引用」（复算＝`git grep -n "判据 10" -- packages/harness-agent/scripts/check.mjs`
  现读只命中该条退场注释的连续三行，无在册实现）。故本节的「判据 10」自此只是**历史编号**、不再指向任何现行校验；编号不复用是为让 1098／1106 的按号引用继续可解。
  退场前它是三层拒止（**史述，保留供 1098／1106 的验收记录对账**）：① `capabilitySurfaceOf` 只在集合非空时并入
  `dispatch_agent`（`packages/harness-agent/src/tools/dispatch-tools.ts`，该件已整件删除）→ ② 循环预检抛既有串
  「工具不在能力面内：dispatch_agent」→ ③ 宿主调度支按 `AgentRegistry` **回读**的那份集合判集合／深度／`available`
  （`host/src/main/harness-agent-host.ts` 的 `isDispatchToolId` 分支与 `AgentDispatchDeps` 端口随 1117 I-04 删；串闭集见
  1098 实施方案 §4.2；调用方身份取 `AgentToolCallToken.callerPresetId`，宿主不信 token 自报的集合）。
  「缺省或空数组 ⇒ 该角色没有任何调起能力」的 fail-closed 语义随字段一并失去承载位，**不再是运行期事实**。
  父子关系**曾落库（1106 DISPATCH-P 起）；2026-12-18 随 1127 B3（1119 Q-08b／I-10）整面退场**——以下四行是退场前的形状，作史述读：
  子运行的 `AgentRunSnapshot` 曾带可选 `parentRunId`（取自派发入参 `dispatchedByRunId`，缺省不出现键），
  宿主 `persistRun` 曾写 `agent_runs.parent_run_id`（当时 `SCHEMA_VERSION` 7，索引 `idx_agent_runs_parent`；`WorkspaceDb.putAgentRun` 的 `ON CONFLICT` 只更新状态／产物／错误／更新时间，不覆盖父列），
  `getAgentRun`／`listAgentRuns` 与 `WorkspaceDb.listAgentRunsByParent(userId, parentRunId, limit)` 曾按账号读回（行值非空才带 `parentRunId` 键，无父记录不出键）；
  `agents:runs-list`（`IPC.agentRunsList`／`DesktopBridge.agentRunsList`）的行 `AgentRunRecordSummary` 曾同带可选 `parentRunId`，有值才透出。
  **退场的五面与复算**：协议字段（`AgentRunSnapshot`／`AgentRunRecordSummary`／`AgentRunRecord`／`AgentToolCallToken`）、调度器与执行器的透传腿、DDL 列与父索引、按父查询方法、通道映射同批删除；
  复算＝`git grep -n -E "parentRunId|dispatchedByRunId|listAgentRunsByParent" -- "packages/*/src" "host/src" "core/src" "apps/desktop/src"` 取退出码（本棒实跑＝**1**，即生产面 0 命中）。
  列与索引当初按用户裁定刻意保留为两步拆分的中间态（读写腿原归 [1117 实施方案](02-需求/1117-子智能体维度退场与预设目录化/1117-子智能体维度退场与预设目录化-实施方案.md) 的 I-05），
  实际收口落在 1127 B3；`idx_agent_runs_user` 不在退场集内，也不得据此条推论其它字段可随意保留。
  父子关系**不写入审计闭集**：`HarnessAuditEntry` 现为 9 枚字段（`time`／`client`／`tool`／`skillId`／`presetId`／`runId`／`confirmation`／`status`／`errorCode`；其中 `presetId` 是 1127 C 档新增的**可选归因位**，见下条，仍不是父 id 位），没有父 id 位；
  内存记录位 `AgentRunRecord.dispatchedByRunId` 曾与协议同名接口并存（只作出入参透传），**已随 1127 B3 与协议字段同批删除**，
  而**调度深度判据已随 1117 I-04 退场**——`host/src/main` 不再有任何按深度拒止的分支（复算＝`git grep -n "深度" -- host/src/main/harness-agent-host.ts`，本棒现读 0 命中；
  同件里 `packages/harness-agent/src/loop.ts` 曾留的过期头注「深度判定在宿主调度支」也已随 1127 B3 改写（复算＝`git grep -n "深度判定在宿主调度支" -- packages/harness-agent/src/loop.ts` 取退出码，本棒实跑＝**1**，即 0 命中）；那条「登记给代码腿改写」的交接就此闭环）。
  原「调度工具 `wait()` 返回的 `succeeded` 是**该调度步自身**的终态（＝调起已受理），不是子运行的终态」一条随调度工具整件退场，**自此无承载对象**（史述保留）。
  审计行的 `runId` 仍是**当次运行** id（1106 在调起链上它取被派发那一跑 id；子运行面已随 1127 B3 退场，「补审计父位」自此无承载对象）。1106 DISPATCH-P 当时只增可选字段，不改枚举与错误码。
  描述符字段集不受 MCP 快照保护（见本节上文「`AgentPresetDescriptor` 的**字段集不受 MCP 快照保护**」一段），
  故 1117 的两项描述符变更——删 `callablePresets`、只增可选 `carrier`（承载形态分区字段，见下条）——都不让 `contract-snapshot --check` 变红。
- `AgentPresetDescriptor` 只增可选 `carrier`（`'dedicated' | 'asset'`，见 `packages/harness-protocol/src/index.ts` 的 `AgentPresetCarrier`，1117 D-25／I-30）：
  它是设置中心两页分区的**唯一判据**，真值源只有 `packages/harness-agent/src/identity.ts :: AGENT_IDENTITY_RECORDS` 一份，描述符经投影直取该字段，
  渲染层按 `apps/desktop/src/shared/agents.ts :: agentPresetCarrier` 派生（缺省按 `dedicated` 读，目录未带该位时资产条目只是不出现，不会被错列进「Agent 预设」页），
  **不得再写第二份 id 清单**。该字段与 1114 退场的运行形态轴、1117 退场的可调集轴均无关，且**不作用座位取值域**——
  座位名单仍取 `selectableAgentEntries`（1114 Q-01：在册全量，不按任何分组轴筛选）。「可调集非空是分层硬前提」这条旧判据已随 `callablePresets` 退场而失效，
  由本字段接替（成因与登记见需求清单 §8 的 V-8／D-25）。
- `AgentPresetDescriptor` 只增可选投影字段 `forms`（有序、首项默认）、`sessionShape`（`'plan' | 'free-create'`）与
  `routingKeywords`（`{ object: readonly string[]; context: readonly string[] }`，1102／1099 D-19 与 D-03 偏离）：
  由 `packages/harness-agent/src/identity.ts` 的 `AGENT_IDENTITY_RECORDS` 直取装配、随 `agents:list` 到客户端
  （桌面端不依赖 `@soforge/harness-agent`）；三者均可选，旧宿主或降级目录不带 `routingKeywords` 时投影为空，
  渲染层不静默退化直调链或直接生成。〔上句的三字段口径于 2026-12-19 只剩一枚有效，保留供对照：`forms` 已随 1114 D-01 的形态轴整面退场；`sessionShape` 随 1131 `R-06` 的会话链轴整面除名（同批入库 `3b058bc`——协议类型 `AgentPresetSessionShape`、记录位、描述符投影位与目录包 frontmatter 键同批消失，声明该键的包按「未知 frontmatter 键」整包拒收；复算＝`git grep -n AgentPresetSessionShape HEAD -- packages host apps/desktop/src` 与去掉 `HEAD` 的同命令都是 0 命中。〔原句「工作树 0 命中、HEAD 仍 7 命中」取的是 `4ffabd9` 那代 HEAD，随入库于 2026-12-19 失效，保留供对照〕）。描述符现存的可选投影字段只有 `routingKeywords` 一枚，`payloadRequired` 见下条〕
- `AgentPresetDescriptor` 只增可选字段 `payloadRequired?: boolean`（1106 AUTH-2／`REQ` 预设粒度空载荷同源；`AgentIdentityRecordBase` 同名可选字段经
  `packages/harness-agent/src/identity.ts` 的 `withDescriptorProjection` 仅在记录声明 `true` 时投影入描述符，其余记录不出现该键）：
  仅 `agent-storyboard`（角色 2）与 `agent-artist`（角色 3）＋ 1107 的 `agent-ad-creative`／`agent-novelist` 四份身份记录设 `payloadRequired: true`，其余 3 条缺省（`AGENT_IDENTITY_RECORDS` 现读 7 条 − 声明 4 条）；
  `packages/harness-agent/src/executor.ts` 的 `validateInput(input, descriptor?)` 在 `descriptor?.payloadRequired === true` 时对主载荷字段空串／纯空白抛
  `AgentError('invalid_arguments', …)` 并点名「该预设需要先提供输入内容」；生产调用点在 `packages/harness-agent/src/run-scheduler.ts` 的 `RunScheduler.submit`（宿主 `harness-agent-host.ts` 把调度器提供为 `ctx.runs`，`agent-ipc.ts` 的 `agents:run` 消费该缝），不传描述符或未声明该字段的
  预设行为不变（1114 D-01 起形态轴整面退场，`create`／`analyze` 不再是用户可选形态、形态声明表与 `run-modes.ts` 已不在仓）：未声明该字段的三员（`agent-script`／`agent-retail-ops`／`agent-video-blogger`）空载荷照常入队，首步按 `when: 'input.chapterText'` 记 `skipped`；
  渲染层 `WorkspaceComposer.tsx` 与 `WorkspaceView.tsx` 的 `startAgentFromComposer` 提交前读同一描述符字段并入既有空值判据，不写角色 id 名单。
  该字段属描述符字段集，不受 MCP 快照保护；只增可选不改既有枚举与错误码。
- `AgentPresetDescriptor` 只增可选 `longTask?: AgentLongTaskPolicy`（2026-12-18，现行规范 [DESIGN-LONG-TASK-SPEC.md](DESIGN-LONG-TASK-SPEC.md)）：
  四键可选闭集 `{ maxTurns?: number; unitChars?: number; readScope?: readonly string[]; progressMode?: 'off' | 'unit' }`，缺省值由 `packages/harness-agent/src/long-task.ts` 的 `resolveLongTaskPolicy` 单源给出（24／1200／`[]`／`unit`）。〔原句的 `progressMode` 闭集写作 `'off' | 'step' | 'unit'` 三值，随 1131 `R-05` 收窄为两值——代码已在工作树落码、**尚未入库**，取数时 HEAD 仍为三值〕该两值闭集已随 `3b058bc` 入库（复算＝`git grep -n AGENT_LONG_TASK_PROGRESS_MODES HEAD -- packages/harness-agent/src/long-task.ts` 读回 `off`／`unit`）。`'step'` 不再有任何语义：声明面点名拒绝（`longTaskPolicyProblems` 与 `packages/harness-agent/scripts/check.mjs` 判据 12、`scripts/lib/ai-doc-checks.mjs` 同批改），目录包 frontmatter 写该值按非法值整包拒收，运行期 `resolveLongTaskPolicy` 按缺省 `'unit'` 回落（fail closed，用例断的是「回落值＋点名理由」而非「无提示通过」）。`'off'` 的效力面（1131 `Q-02` 裁定）＝只关 `unit`／`progress` 会话事件的写入与进度投影显示，**不关** `report_unit` 工具、不关台账单元水位——续跑精度不因档位降级；收口点在宿主 `report_unit` 支与计划播种支（见 `host/src/main/harness-agent-host.ts` 的 1131 R-05 注释），不在提示词文案里。
  真值源仍是 `packages/harness-agent/src/identity.ts` 的 `AGENT_IDENTITY_RECORDS`（`agent-novelist` 声明 18／1200／`['outputs/articles']`／`unit`），描述符经 `withDescriptorProjection` 直取；
  声明面由 `packages/harness-agent/scripts/check.mjs` 判据 12 校验。〔原句在此还并列 `validateRuntimeIdentity` 作为运行期校验点：该函数随 `packages/harness-agent/src/identity-runtime.ts` 整件删除（1131 批 `R-06` 死面退场；该件在入库前还带一句「代码已在工作树落码、**尚未入库**」，该限定随 `3b058bc` 于 2026-12-19 失效，保留供对照），现读复算＝`git grep -rn validateRuntimeIdentity HEAD -- packages` 与去掉 `HEAD` 的同命令都是 0 命中（同一注在 `4ffabd9` 那代 HEAD 下量到的是「只剩该件与其测试件」）〕该字段只增可选，不进 MCP 快照保护面。
- **只读工作区工具（2026-12-18）**：`WORKSPACE_READ_TOOL_ID = 'read_workspace'`（`packages/harness-tool/src/workspace/read.ts` 的 `WORKSPACE_READ_TOOL`，`policy: 'allow'`，入参 `{ path: string }`）。
  仅当预设 `longTask.readScope` 非空时由 `capabilitySurfaceOf` 暴露；路径由 `resolveWorkspaceReadPath` 按段前缀匹配白名单，宿主经 `HarnessRuntime.readWorkspaceFile` 与 `createWorkspaceReadPort` 再复核真实根、符号链接、UTF-8 与 64 KiB 上限。
  与 `write_article` 同为模型可见工具但无确认门；不新增 MCP 工具、不改 `skills.list` 字段集。
- **文档附件分页读取工具（1133，2026-12-22）**：`READ_DOCUMENT_TOOL_ID = 'read_document'`（`packages/harness-agent/src/tools/document-tools.ts` 的 `READ_DOCUMENT_TOOL`，`policy: 'allow'`，入参 `{ name: string, offset?: number, limit?: number }`）。
  仅当运行输入带至少一份非空文档时由 `capabilitySurfaceOf(preset, documents?)` 在规划工具之后、`report_unit` 之前暴露；宿主 `callTool` 支路纯内存分页切片（不触盘、不写事件，`runId = 'document:<name>'`）：offset 缺省 0、limit 缺省与上限均为 3000 字符，页头「文档 `<name>`（第 a-b 字 / 共 n 字）」，文末追加「（已到文末）」，offset ≥ 总字数返回越界提示，未知名与非法入参以 `invalid_arguments` 拒绝。
  `exit_plan_mode` 在声明 `longTask` 的运行里先按计划清单单元数是否超过 `maxTurns` 预检，超限在写任何 `plan/set`/`unit` 事件前以 `invalid_arguments` 拒绝。该工具不放 MCP 四工具与 `skills.list` 字段面。
- **长任务交付单元事件与回报工具（2026-12-18 细化批）**：`SESSION_EVENT_KINDS` 只增 `unit`／`progress` 两枚；`foldSessionEvents` 产出 `SessionProjection.longTask`（`known/units/total/done/currentKey/derivedFromSeq`，终态不回退、`done` 现算、乱序与重放幂等）。
  **写侧已落码**：`exit_plan_mode` 在 `token.unitTracking === true` 时把计划清单播种为 `unit`（`[x]`→`done`、`[ ]`→`pending`）+ `progress`（`currentKey` 首未完成项）；模型可见工具 `REPORT_LONG_TASK_UNIT_TOOL_ID = 'report_unit'`（`{key, status, title?, artifactPath?}`，`status ∈ pending/running/done/skipped/failed`；`artifactPath` 为只增可选相对工作区路径）在宿主 `callTool` 支路写 `unit`+`progress` 并经折叠回执 `已回报交付单元 <key>（<status>）：<done>/<total>`；带 `artifactPath` 报 `done` 时宿主先核验产物存在（缺失 `invalid_arguments` 零写入）。
  `report_unit` 仅在预设声明 `longTask` 时进入能力面；`AgentToolCallToken` 只增可选 `unitTracking?: boolean`，未置位的运行调用 `report_unit` 或提交计划均不写单元事件（旧事件谱不变）；未登录/缺会话/非法入参零写入。该工具不进 MCP 四工具与 `skills.list` 字段集。
  **界面消费（同批落码）**：`apps/desktop/src/renderer/src/components/workspace/SessionLongTaskCard.tsx` 的 `SessionLongTaskCard` 只读 `SessionProjection.longTask`，在会话流顶部显示计数/当前单元/进度条/单元状态/终态 chip；`WorkspaceAgentCard` 在 `running` 时显示同组件紧凑条；三语 `workspace.longTask.*` 词条，空/未知态不渲染、不伪造。
- **长任务进度台账（同批 2）**：`host/src/main/workspace-long-task.ts` 的 `createWorkspaceLongTaskPort` 在会话工作区内读写 `.soforge/long-task/<sha256(sessionId)[:16]>/<sha256(runId)[:16]>.json`，形制 `{version:1, runId, sessionId, units:[{key,title,status,artifactPath?}], updatedAt}`（字段闭集、重复 key/未知键整份拒、256 KiB 上限、临时文件 + `rename` 原子替换）；`exit_plan_mode`/`report_unit` 后按投影镜像覆盖本运行台账（同 key 去重、终态不回退）；`persistRun` 首次持久化按旧台账 + 产物对账并在事件面缺失时恢复 `unit`/`progress` 投影。该台账不进 MCP 四工具与协议消息；`AgentToolCallToken` 只增可选 `longTaskMaxTurns`/`longTaskUnitChars`（计划提交预算预检，不落盘不审计）。确认门落单元边界判据（`packages/harness-agent/src/long-task-gates.ts`）为执行面内部规则：不新增协议字段/事件，活动单元中仅 `write_article`/图像等产物工具的 `ask` 视为完成边界确认（每单元一次），其余 `ask` 以 `invalid_arguments` 拒；`policyOverride=allow/deny` 不构成确认门故豁免。目录化预设包（`packages/harness-agent/src/preset-fs.ts`）为声明面补充载体：`AGENT.md` frontmatter 闭集＋`longTask` 块/流式声明（经 `longTaskPolicyProblems` 校验），不新增协议字段；启停/信任状态落 `userData/preset-packages.json`（不入库、不进任务快照），信任/撤销写 `presets.trust` 审计行；坏包以 `AgentPresetDescriptor.unavailableReason` 呈现。**IPC 透出（2026-12-18 补充）**：`agents:list` 的 `AgentListResult.agents` 含不可用目录包条目（`available: false` + `unavailableReason`，字段既有、无增删）；`agents:run` 在写会话锁（`agent/select`）之前按同源目录拒绝不可用预设（错误文案带原因），`AgentExecutor.run` 与排队拉起入口以 `plugin_unavailable` 拒绝。
  **仍待实现**：台账落盘与跨进程续跑、独立交付清单结论字段（见 `docs/VERSION-NEXT-BACKLOG.md` §2）。
- **预设信任审计行的归因位（1127 C 档，2026-12-18）**：`presets.trust` 行按包归因——`HarnessAuditEntry` 新增可选 `presetId`（声明两处：`packages/harness-core/src/services.ts` 与 `packages/harness-runtime/src/contracts.ts`；字段只增不删、不开自由文本位；扩这枚闭键属用户 2026-12-18 的 C 档点名授权——`AGENTS.md` §1 第 4 条把「审计闭键」列为豁免不扩面项，故新键要留裁定出处）。生产写链上的**三处逐键转写现已全部列出该键**：`host/src/main/harness-agent-host.ts` 的 `audit` 回调 → `host/src/main/harness-bindings.ts` 的 `toAppEntry`（`audit-jsonl` 插件把 core 条目转 runtime 条目，按 `entry.presetId === undefined ? {} : { presetId: … }` 条件转写）→ `host/src/main/audit-store.ts` 的落盘白名单（走同一 `clean()` 脱敏管道：先掩密钥再剥控制字符、截 160）。故**现态＝三腿闭环**：真机 `harness-audit.jsonl` 的 `presets.trust` 行带 `presetId`（2026-12-18 临时档案真机臂起正式构建、走 renderer 桥 `presetConfirmTrust`，新增行的键集为 `client`／`confirmation`／`presetId`／`time`／`tool`，`presetId`＝被信任包 id；对照臂抽掉 `toAppEntry` 那一行后同一场景退化为四键，故归因确由该腿承载）。复算＝`host/tests/main/preset-packages-host.test.ts` 的四枚 1127 用例（宿主适配器五键锁、撤销行 `denied` 锁、`HarnessAuditStore` 落盘腿锁、`audit-jsonl` 插件腿转写锁），后两例同时钉住缺键行形状；包层发射面另见 `packages/harness-agent/test/preset-fs.test.ts`。兼容面：`presetId` 可选，缺键的历史行照旧解析且不被补成空串键（键集锁断四键形状）、读侧无渲染面消费审计（现读 `apps/desktop/src` 162 件 `.ts`／`.tsx` 内 `audit` 0 命中）。
- **行为变化（同一批）**：内置预设的 `toolWhitelist` 由 `[]` 改为 `['image.t2i','image.edit']`（**适用面更正（1098 实现批）**：该值属有技能步的预设；三员编排型 `agent-script`／`agent-storyboard`／`agent-retail-ops` 无技能步，派生面仍是 `[]`）；
  1093 I-04/I-06 起统一由 `toolWhitelistOf(steps)` 从建议调用序列派生，是运行期**能力面的唯一来源**：
  `capabilitySurfaceOf` 按「白名单 ∩ 工具注册表」构造可调用面（另加恒定的 `skill_load` 与规划工具，
  1098 I-07 起曾「仅当 `callablePresets` 非空时并入 `dispatch_agent`」那一支**已随 1117 退场**，现面只剩白名单 ∩ 注册表 ＋ 恒定两项），
  自主循环在调用边界拒绝面外工具（`invalid_arguments`），未知白名单 id 静默跳过（fail closed）。
  该字段不构成授权，实际放行由运行期 `policy → approval → guard → exec` 管道裁决。
- 治理边界不变：确认、并发限额、审计、运行快照仍由技能与 runtime 负责；工具不向渲染层或 MCP 直接暴露通道，
  模型侧调用一律经宿主运行的 `ToolExecutionPipeline`，不绕过治理。MCP 四工具与 `agents.*` 暴露面、
  `skillId`、逐次确认语义至该批次止均未变（外部链确认形态的现行口径见首段「MCP 四工具」）。
- 声明字段与运行时对齐（2026-12-03，1087 I-02；1093 I-04 迁移强制点）：`builtinParameters(spec)` 的 `count.min/max`
  由 `spec.maxCount` 派生、`acceptsReference` 取 spec 值；`agentCallable` 由宿主网关在技能调用入口强制
  （`host/src/main/harness-agent-host.ts` 的 `callTool` 分支；`agentCallable: false` 的 `archive` 即使被误写进能力面也以 `invalid_arguments` 失败）。

### `skills.list` 返回体冻结字段集（2026-12-03，1087 I-03）

`HarnessSkillDescriptor` 的字段集由协议常量 `HARNESS_SKILL_DESCRIPTOR_FIELDS` 冻结，共 **11 个**：

`skillId`、`kind`、`name`、`description`、`acceptsReference`、`parameters`、`imageLabels`、
`imageRatios`、`toolId`、`maxCount`、`agentCallable`。

- `maxCount`/`agentCallable` 是 2026-12-03 只增的可选字段（内置技能提供，自定义技能缺省）；
  旧 MCP 客户端忽略即可。接口只增字段时必须同批登记到冻结字段集，类型级断言
  `SkillDescriptorFieldsComplete` 会让漏登记在 `typecheck` 失败。
- `listSkills` / `builtinDescriptor` **显式构造**描述符，不再展开 `BUILTIN_SKILL_SPECS`
  （对象展开会绕过 TS excess property check，曾把未声明字段泄漏进返回体）。
- 契约快照基线 `gates/mcp-tools.snapshot.json` 由 `scripts/contract-snapshot.mjs` 生成，
  现含三段：四工具定义、`toolsSha256`、`skillsList`（11 字段与字段集 sha）。
  复算口径：`toolsSha256 = sha256(JSON.stringify({source,toolCount,tools}, null, 2) + "\n")`
  （与 1068 基线同一序列化方式，当前 `4bff648958c6…`）；`skillsList.sha256 = sha256(JSON.stringify(fields) + "\n")`
  （当前 `5e6eb34f8caa…`）；整体 `sha256` 为不含该字段的快照序列化摘要。默认 `--check` 比对，
  `--write` 显式覆写基线；四工具 `inputSchema` 形状未变。

### 协议包职责边界（2026-12-03，1087 I-06）

`harness-protocol` 的职责收敛为两类：

1. **客户端 ↔ 宿主线上契约**：方法名、事件、错误码、DTO 类型与结构校验器；
2. **桌面 IPC 投影类型**：`desktop-ipc.ts`/`desktop-models.ts` 的 channel 常量与桌面 DTO。

以下内容**不再**进协议：能力/技能词表（`IMAGE_TOOL_IDS` 在 `harness-tool`，`BUILTIN_SKILL_SPECS`、
`skillToolId` 在 `harness-skill`）、能力实现（`IMAGE_TOOLS` 目录在 `harness-tool`）。协议对 `harness-domain`
只保留 **type-only** 边（IPC/工作区 DTO 引用的类型）；**零值导入**由
`scripts/check-package-boundaries.mjs` 第 6 条判据复算。新增词表应按归属放入 `harness-tool`/`harness-skill`
等属主包，不要继续往协议里堆（评审 A-06 的已知债）。

## IPC 投影（桌面）

- channel 常量与桌面 DTO：`packages/harness-protocol/src/desktop-ipc.ts`（IPC channel、engine 配置与桌面类型同属协议包）；`apps/desktop/src/shared/{ipc,engine,config}.ts` 仅保留兼容 re-export；
- `core/types/ipc.ts` 从协议包 re-export 客户端所需类型，不再是第二份定义源；
- 云端 BFF 词表：`core/types/schema.ts`（与后端路由表同批维护）+ `core/types/index.ts`
  （ApiResponse/PageResult 信封与语义别名）；
- handler 分域：`host/src/main/bindings/ipc/{app,window,auth,harness,models,comfy,engine,files,
  workspace,session,data,skill,agents,plugins}-ipc.ts`。
- 1074 工作区环境只读投影：`workspaceEnv`（`workspace:env`）返回
  `WorkspaceEnvInfo {path,name,branch}`（分支只读解析 `.git/HEAD`，失败为 `null`）；
  `workspaceOpenFolder`（`workspace:open-folder`）由宿主 `shell.openPath` 打开库内路径。
  两者沿用 `workspaceUser` 归属校验，路径按 workspaceId 由宿主解析，渲染层不回传路径。
  公共配置投影 `PublicAppConfig` 只增 `llm.model`，`baseUrl`/`apiKey` 永不进入渲染层。
- 1076 模型连接投影：`models:list`、`models:save`、`models:delete`、`models:activate`、`models:probe`
  （DTO 定义于 `packages/harness-protocol/src/desktop-models.ts`）。密钥单向：`apiKey` 只允许出现在
  `models:save` / `models:probe` 请求体，任何响应、事件与公共投影只含 `hasKey`；密钥经系统安全存储
  加密落盘 `userData/models.bin`，明文不落盘、不入日志/审计/任务快照。连接上限 20；
  `models:activate` 传 `null` 表示取消激活（回落统一配置）。
  同批**只增可选字段** `kind`（`ModelConnectionKind = 'remote' | 'local'`，与渲染层 `ModelProviderKind`
  同词表；`normalizeModelConnectionInput` 校验，词表外抛中文消息）：`ModelConnectionInput.kind` 随
  `models:save` 落盘，`ModelConnectionPublic.kind` 回读，保存时未送该位则留原值。老 `models.bin`
  没有这一位时公共投影字段缺席（不是 `remote`）——不抬 `STORE_VERSION`、不写迁移、不改用户档案，
  读侧对词表外的历史值按「未提供」处理而非丢整行。派生口径仍在渲染层（`apps/desktop/src/shared/model-presets.ts`），
  1076b 把它补成三级：已落库的 `kind` > 命中预设的方式（`providerKindOf(matchModelPreset(baseUrl))`）> **地址形状**
  （`baseUrlKindOf(baseUrl)`：`LOOPBACK_HOSTS`（`localhost` / `127.0.0.1` / `::1` / `[::1]` / `0.0.0.0`）与
  RFC1918 私有段（10/8、172.16/12、192.168/16）与 `*.local` 判 `local`，其余含地址解析失败判 `remote`——宁可多问一次 Key）。
  `providerKindOf` 对「没命中任何预设」与「命中的预设本身是远程」给的是同一个 `remote`，故未命中时必须落到第三级，
  否则局域网 Ollama 会显示成「远程 API」并弹 API Key 框；地址反推只填 `kind` 缺席的空位，**不覆盖已落库值**（那是用户改过的）。
  表单侧同一判据（1076b 必修2）：抽屉草稿的 `kind` 有**未定态**（`null`＝用户没点过接入方式卡、档案里也没落过位），
  未定态只驱动界面反馈（卡片高亮 / 下拉过滤 / Key 框显隐），**不回写草稿**；提交口按「命中预设 > 地址形状」现算再送，
  故新建内网地址不点卡也落 `local`——老写法把 `emptyDraft().kind='remote'` 一路提交，等于替用户做了选择（POOL-2）。
  点过卡即粘住，之后改地址不再翻。
  `kind` 只驱动表单联动，不改变 `protocol`（两者都是 `openai-compatible`）与宿主侧取数/探测口径。
- 1076b 可选池与每会话模型选择（复用上面 1076 的既有 channel，**不新增 IPC channel**）：
  - `models:activate(id, sessionId?)` 一通道两义：不带（或空）`sessionId`＝写全局默认 `activeId`，`id: null`
    取消激活并回落统一配置；带非空 `sessionId`＝只写会话表 `sessionModels[sessionId]`，不动 `activeId`，
    `id: null` 清除该会话记录。DTO 见 `DesktopBridge.modelsActivate(id: string | null, sessionId?: string | null)`
    （`packages/harness-protocol/src/desktop-ipc.ts`），preload 与 `services/desktop.ts` 原样透传第二个参数。
    `sessionId` **只认字符串**：非字符串（对象/数字等）在 IPC 入口即抛「会话标识不合法」，不经 `String()` 归一——
    `String({})` 得 `[object Object]`、`String(123)` 得 `'123'` 都是真值，会写进一条永不生效、界面却显示成已选的死记录。
  - `ModelConnectionInput.enabled?` / `ModelConnectionPublic.enabled?`：可选池成员位，**缺席即启用**，只有显式
    `false` 才是停用；`normalizeModelConnectionInput` 把 `null`/`''` 视作未提供、非布尔抛中文消息（「模型启用状态不合法」），
    写侧按**存在性**（`!== undefined`）而非真值展开——真值判据会把显式 `false` 吞成「没送」。保存未送该位留原值
    （改名不该把停用抹成启用）。停用行不进会话区可选池，也不再充当全局默认。
  - `ModelState.sessionModels?: Record<string, string>`（`sessionId -> connectionId`）与连接同落 `userData/models.bin`：
    无记录＝该会话未显式选择；`STORE_VERSION` 仍为 1，不写迁移、不回填，老档案读回空表；删连接行连带抹掉引用它的会话记录。
    条数护栏（1076b 必修5）：写侧满 **512** 格按**插入序**逐出最早那一格（本仓没有会话删除的回写钩子，不清就随会话数线性长胖），
    读侧 `parseStoredSessionModels` 同一判据截断；不引入 TTL / 最近使用——那要档案里没有的时间位与可复算口径。
    被淘汰的会话不报错，按下面的 (会话, 连接) 判据静默回落。
  - 取数判据是 **(会话, 连接) 这一对成立**（该会话有记录 + 记录指向的连接仍在档案 + 那一行启用）才按该连接解析，
    否则**静默按全局默认链解析**——不报错、不硬猜换行。拒绝只发生在写入面（`ModelConnectionStore.setSessionModel`
    对空会话标识 / 未知连接 / 停用行抛中文消息，界面显宿主原话并重读清单）。会话区展示位只在
    `effective.source === 'none'` 时才说「未配置模型」（1076b 必修3）：空池但走统一配置兜底时首档与芯片都报实际在用的模型名，
    说明沿用既有 `composer.model.active`，不新造文案。会话腿消费点：`harness-agent-host`
    的 `completeText` 按运行载荷 `sessionId` 走 `models.adapterFor(sessionId)`，无会话归属的调用面仍用 `ctx.llm`
    的全局委托路由；该消费点以 `agent-runtime` 在 cordis 声明 `inject: 'models'` 为装配前提——漏声明不是「拿到
    `undefined` 自动走全局」，而是整枚插件 `plugin_failed: agent-runtime` 并连带 `HARNESS_BUNDLES.agents` 整组 PENDING。1127 把原 8 枚资产角色塌成 `kind: skill` 角色 Skill 包后，该组只剩 `agent-runtime` ＋ 7 枚 dedicated 预设〔原句称「连带 16 枚 `agent-*` PENDING（1098 增 4 员后为 13 枚、1107 尾追加三员后现读 16 枚）」，本句按现盘翻正；枚数不在本文钉死〕，复算
    `grep -c "'agent-" host/src/main/harness-bundles.ts`：该读数即 `HARNESS_BUNDLES.agents` 组行数（现读为 `agent-runtime` ＋ 7 份预设；〔原句「= agent-runtime + 15 份预设」为 1126 前口径〕；单元级替身
    ctx 看不见这条守卫）。装配锁：`host/tests/main/harness-plugin-cascade.test.ts` 断真内核 `state === ACTIVE`，
    终态判据是仓根 `npm run smoke:desktop` 退出码 0；`packages/harness-agent` 只把运行载荷里已有的 `sessionId` 转交给 `AgentGateway.completeText`
    的可选 `options`（不解析、不传端点与密钥）。`packages/harness-llm` 与 `LlmRequest` 未改，会话解析整体留在宿主。
- 1111 远端型号列表与批量落库投影（只增不改：新增 1 条 channel 与 1 个可选写侧字段）：
  - `models:list-remote`（`IPC.modelsListRemote`，`packages/harness-protocol/src/desktop-ipc.ts`；桥方法
    `DesktopBridge.modelsListRemote(request)`）：DTO `ModelRemoteListRequest {id?, draft?}` /
    `ModelRemoteListResult {models: string[], truncated: boolean}` 定义于
    `packages/harness-protocol/src/desktop-models.ts`，与 `models:probe` 的 `ModelProbeRequest` 同形制——
    `draft` 服务「正在填的表单」，`id` 服务「已存连接重新拉取」。宿主腿
    `host/src/main/bindings/ipc/models-ipc.ts` 的 handler 直接把 `event.signal` 交给
    `host/src/main/model-connection-service.ts` 的 `listRemote`，渲染层取消/防抖重发即中止上一次请求。
    **与探测的两处口径差**：不要求型号 id（用户正是先列再挑），也不回落全局默认链（列表要的是「这一家有什么」，
    拿别的地址去敲只会列出无关型号）；地址非法/缺席统一抛 `LlmError('not_configured', '请先填写合法的接口地址')`。
    出参只有型号 id 字符串、顺序沿用远端返回，条数在宿主投影处截到 `MODEL_REMOTE_LIST_LIMITS.maxModels`（60），
    超出置 `truncated: true` 并由界面明示——截断不能对用户隐身。逐条长度沿用 `MODEL_CONNECTION_LIMITS.model`
    （列出来却存不下是缺陷）。无计费、无缓存、不落任何凭据：`GET /models` 每次现敲。
  - 密钥单向口径随之扩围：`apiKey` 允许出现的请求体由 `models:save` / `models:probe` 增至三处（加
    `models:list-remote`），仍是**只写不读**——任何响应、事件与公共投影只含 `hasKey`，`ModelRemoteListResult`
    里没有密钥位。`draft.apiKey` 留空且带 `draft.id` 时沿用该行已存密钥（编辑态不必重填），`clearKey: true`
    则按空处理。
  - 批量落库**不另开通道**：`ModelConnectionInput.models?: string[]`（1111）是 `models:save` 入参的一个可选位。
    非空即「一次添加多枚型号」，`host/src/main/model-connection-store.ts` 的 `saveBatch` 按 `[model, ...models]`
    去重展开成 N 条单型号连接（同一 `baseUrl`；未送密钥且同地址已有带密钥的行时新行沿用该行密文，送了或要求清除则
    按同地址逐行覆写，使一次勾选只对应一份凭据）。额度按**去重后的新增数**判（已存在的行不占额度），
    超出 `maxConnections` 整批拒并回报还能添加几条——悄悄截掉一半比拒绝更糟。命名：未填名称时每行取自己的型号，
    填了名称且为多枚勾选才追加 `· 型号` 后缀让同名兄弟行可辨。本位**不回读**、不进 `ModelConnectionPublic`
    （落库后每行仍是一枚型号），缺席即单条保存、与改造前逐字一致。批量校验只认字符串数组：形制非法当场抛中文消息，
    空串条目丢这一条，空数组与缺省同义。
  - 模型设置面板的「全局默认」独立层与逐行检测按钮退场属界面收敛，**不减协议字段**：`ModelState.effective`、
    `models:probe` 与 `models:activate` 通道原样保留（`models:activate` 的无会话那一腿仍供既有调用面与首条自动置位），
    只是渲染层不再把它做成独立卡；面板改由候选区驱动，`models:list-remote` 的读回不进任何快照/日志/审计。
- 1077 桌面桥同步方法：`DesktopBridge.setUiScale(factor)` 由沙箱 preload 经
  `webFrame.setZoomFactor` 直接应用界面缩放（0.9 / 1 / 1.1），不新增 IPC channel；非法值保持当前缩放。
  渲染层偏好 `sf.desktop.prefs.uiFontSize` 只增枚举字段（默认 `medium` = 100%），根节点 `--ui-zoom`
  仅在缩放实际生效时写入，供会话文字按档位像素做反向补偿；浏览器预览无桥时不缩放。
- 通用设置新增桌面宿主偏好投影：`TrayPrefs` 增加 `closeBehavior`
  （`ask` / `minimize-to-tray` / `quit`，保留 `closeToTray` 兼容字段）；新增
  `notifications:prefs`、`notifications:set-prefs`、`notifications:capabilities`、`notifications:show`、
  `notifications:open-settings`，通知偏好独立落盘 `userData/notification-prefs.json`。
- 1080 会话内提示词整理投影：`DesktopBridge.llmPromptOrganize`（channel `llm:prompt-organize`），
  DTO `PromptOrganizeInput {text,mode,negative?}` / `PromptOrganizeResult {prompt,negative?,intent?,summary?,model,usage?}`
  定义于 `packages/harness-protocol/src/desktop-ipc.ts`。宿主 `prompt-organize` 模块经内核 `llm` 服务执行
  （系统提示与输出清洗在宿主，渲染层不持密钥）；错误透传 `LlmError` 的 code
  （`not_configured`/`unauthorized`/`rate_limited`/`timeout`/`upstream_error`/`invalid_response`/`aborted`），
  响应不含基址与密钥；草稿仅存在于渲染层内存，不改会话文档结构（v5）、云同步与 MCP 四工具快照。
  2026-12-02 强化：宿主先做意图分析再产出正向/反向提示词（`intent` 仅用于确认前展示）；
  `negative` 与输入框已有反向要求合并后返回，确认时分别写入工作流正向/负向输入；
  模型输出优先按 JSON 解析，兼容仅返回一段正向文本的旧输出。
  1081 只增可选 `usage?: {promptTokens?,completionTokens?}`（供应商 token 用量投影，缺失时消费方估算；
  非数值枚按宿主 `projectUsage` 同款口径丢弃、不进用量记账（2026-12-14 项 2）；不进 MCP、不落库）。
  2026-12-13 只增可选 `summary?: string`（宿主把模型返回的一句话总结清洗后截到 `MAX_SUMMARY_CHARS = 200`，
  缺失或空串即省略该键，渲染层在确认卡反向块之后按 `draft.summary` 渲染「总结」区）。同批把无智能体直调的
  LLM 整理默认值从「未落键＝关闭」改为「未落键＝开启」（`readPromptOrganizeEnabled`，显式写 `false` 走渲染层
  本地的 `seedDraftByRule` 规则兑底——确定性组装正向/反向/总结、不调模型；逐字复刻只保留在重放链
  `seedDraftFromSource`，它复刻的是上一轮**实际提交**的那份提示词，可能是整理后的结果）——偏好键布局与
  通道形状不变，仍不进 MCP、不落库。
  同批行为改判（**通道与 DTO 零变化**）：整理失败不再落 `is-failed` 死胡同卡，改自动降级为 ready 规则整理卡，
  并保留「重试整理」与「直接生成（原始提示词）」两条出路（`ruleCause === 'off'` 的主动关闭态不给重试、只给
  原文出路）；`aborted` 语义是「本轮已取消」，不落卡。`origin` / `ruleCause` 是渲染层内部的成因字段，
  **不进本 IPC 契约面**（`PromptOrganizeResult` 形状未变）。
- 1093 I-01 会话投影只读通道：`session:projection`（`DesktopBridge.sessionProjection(userId, sessionId)`）
  返回 `SessionProjection {plan,goal,todo,selection,turns,watermark}`——计划 / 目标 / 清单一次折叠给出，投影**不落库**
  （`session_events` 是唯一权威，无事件即各面 `known: false` 的未知态，界面走「本会话未记录」支）。
  **形状登记的更正**：`selection`（1093 I-06 的会话锁载体）此前漏记在本节形状串里，`turns` 是 1114 I-04 新增——
  两者都是 `SessionProjection` 的既有字段，本批只增 `turns` 一枚；桌面类型面由
  `apps/desktop/src/shared/workspace.ts` 的 `export * from '@soforge/harness-domain'` 直供，故不新增 IPC 通道、
  也不改 `DesktopBridge.sessionProjection` 的方法形状。渲染层消费者当前为 0（轮次用量位未落码，见 1114 实施方案 §7）。
  类型单源 `packages/harness-domain/src/session-projection.ts`，协议包 `desktop-ipc.ts` 只转发。
  评审应修#8：首批那三条 `session:events` / `session:plan` / `session:todo` 已合并为本条单通道
  （两张卡同屏不再各扫一遍全表、各折叠一次），事件日志本身不再单独外抛。可验上界：
  单会话累计 `SESSION_EVENT_MAX_PER_SESSION = 2000` 行、单批 `SESSION_EVENT_BATCH_MAX = 200` 行、
  单事件载荷 `SESSION_EVENT_MAX_BYTES = 64 KiB`、整批载荷 `SESSION_EVENT_BATCH_MAX_BYTES = 1 MiB`，
  超限即整批拒写（`workspace.eventTooMany` / `workspace.eventTooLarge` / `workspace.eventBatchTooLarge`，
  文案带 `现值/上限`）；第四批应修#6 起越界条目**一次报全**（文案尾部带 `#序号`，序号与入参同序、从 1 起）。
  1093 I-02 起运行侧接入写事件（`tool/call`、`tool/result`，经宿主 `WorkspaceDb`；审批事件不落库），
  1093 I-03 增 `skill/load`（模型经 `skill_load` 装载技能包正文，载荷 `{skillId,source,hash,bytes}`），
  满 2000 行时只滚动淘汰最旧的工具观测事件并写一条 `system/trim` 标记，`plan/*`/`goal/set`/`todo/write`
  与 `skill/load` 等状态/装载事件永不裁剪，可裁行不足时 fail closed；1114 I-04 只增 `turn/user`／`turn/assistant`
  两枚轮次 kind（同为永不裁剪面，见本文「轮次是会话事件，历史不是第二处真值」段）。
  整库重建的**动盘前告知**不走 IPC：宿主在重建**前**用原生同步框落下。四类判据（`version`/`shape`/`corrupt`/`unsealable`）
  一律两枚钮且**钮 0 即安全项**：`version`/`shape`/`corrupt` 为「取消 / 继续重建」，`unsealable` 为「保留原件并退出 /
  继续重建」；`defaultId = cancelId = 0`、放行只认钮 1，Enter / ESC / × 三种输入同落安全项，六语文案同批改
  （该句的「六语」＝2026-12-07 时点的本地化面；1118 起界面词条只有 `zh-CN`／`en-US`／`ko-KR` 三语）
  （2026-12-07 第五批必修#2 / DEF-28 取 A 案：上一批只有 `unsealable` 一支落对了钮序，另三支把「继续重建」摆在钮 0，
  误按 Enter 就等于授权动盘）。
  取消一侧的口径是「除构造期可能新建的 `workspace.key.bin` 外不动你的存档」，不写「不改动任何文件」的零副作用承诺
  （2026-12-07 第四批必修#2 之前这一句曾被 DEF-21 窄缩为「只保证存档字节」——形状判定把只读探测开在原件上，
  SQLite 会回写 `-shm`；判定改到 `mkdtemp` 临时副本上做后 `-shm` 已从例外清单划销，例外只剩密钥件一枚）。
  第五批必修#1 把同一口径推到**导入侧**：`inspectArchive()` 与启动侧共用副本探针，版本 / 表集 / 行数一律读副本，
  且副本**不再带 `-shm`**（应修#3：带上它反而读出一张空库）。可验判据：
  `grep -n "readOnly: true" host/src` 只剩「副本」与 `VACUUM INTO` 临时件两类命中。
  件名即实际隔离件名（授权-13 / AC-61）；WAL 现场**三件同搬**，侧件按同后缀映射为 `{隔离件名}-wal` /
  `{隔离件名}-shm`，弹框与投影只报件数（`sidecars`）；主件没能挪走时侧件一件不动、整套如实进 `residue`
  （第五批应修#4 / DEF-27：旧实现先删侧件再挪主件，主件失败会把一套存档拆成两半）。副本读不出可信结构
  （WAL 现场却 `user_version ≤ 0` 且一张活表都没有）判「不确定」⇒ 本轮既不重建也不动盘、报错退出
  （第五批应修#3）：不再拿「原件能开、副本判空」的形状差去换重建授权。留不出副本时按成因分开措辞
  （`backupAbsent` = `storage` / `empty` / `unmovable`），且动盘前一律写「将另存」而非「已另存」
  （第五批应修#7 / DEF-24）。渲染层无需实现确认界面。
- 1093 I-05 规划写通道：`session:plan-set`（`DesktopBridge.sessionPlanSet(userId, SessionPlanSetInput)`），
  `SessionPlanSetInput { sessionId, action: 'enter' | 'write' | 'submit' | 'approve' | 'keep-planning' | 'exit', body? }`；
  动作只追加 `session_events`（`plan/set`、`todo/write`、`plan/mode` 等）并返回重折后的
  `SessionProjection {plan,goal,todo,selection,turns,watermark}`，计划/清单不写入 `sessions.messages_json`（投影不是第二份真值）。
  与只读的 `session:projection` 成对：一读一写，信封仍是 `IpcResult`。
- 1093 IX-09 启动告知只读通道：`app:startup-notice`（`DesktopBridge.appStartupNotice()`）返回
  `StartupNoticeProjection | null`——`{kind:'rebuilt'|'corrupted'|'flush', backup?, from?, residue?, unsealable?, sidecars?, flushFailed?}`
  事后回执（隔离件名、原结构版本、未能移走/封装/清理的残留件名——第五批应修#5 起也含构造期按前缀 +
  龄期回收不掉的 `sf-archive-probe-*` 探针目录名，一律只给件名不给路径；解不开时的成因 `header`/`auth`、
  同批封入的侧件件数、本轮快照写盘失败次数），DTO 单源 `packages/harness-protocol/src/desktop-ipc.ts`，
  宿主取数口是 `IpcHostBindings.startupNotice?()` → `WorkspaceDb.startupNoticeState()`（第四批应修#5 起为**现读**，
  不再是启动期一次性暂存，故启动之后才暴露的 `flush` 支也取得到）。**只读**：通道不回传存档内容、绝对路径与任何密钥，
  读一次不清空（界面重载仍可读到）；无告知即 `null`。渲染端消费者当前为 0，消费批 = `I-03` / `I-05`。
- 1093 I-02 工具审批面：请求推送 `tools:approval-event`（`ToolApprovalRequest {requestId,toolId,toolName,reason,sessionId?,agentRunId?}`，
  桌面实现推给渲染层 `ToolApprovalDialog`；`client === 'desktop'` 没有窗口时以 `unavailable` 收口，
  窗口销毁按 `cancelled` 收口），决策通道 `tool:approval-decide`（`requestId` + `'allow-once' | 'allow-session' | 'reject'`，
  `DesktopBridge.toolApprovalDecide` / `onToolApprovalEvent`）。`allow-session` 的授予只存在管道的会话内存态，
  账号切换即清空；既有 `agents:run-confirm` 的 `'approve' | 'reject'` **不扩值**（一个批计划门、一个批本次工具调用）。
  新增错误码 `TOOL_APPROVAL_REJECTED` / `TOOL_APPROVAL_CANCELLED` / `TOOL_APPROVAL_UNAVAILABLE` /
  `TOOL_ABORTED` / `TOOL_UNKNOWN` / `TOOL_ARGS_INVALID` / `TOOL_ENVIRONMENT_UNAVAILABLE` 与
  `SKILL_NOT_FOUND` / `SKILL_BODY_TOO_LARGE`，只增不改义。
- 1093 I-03 技能文件系统能力包：目录能力包成为技能权威载体（`SKILL.md` + frontmatter + 可选资源，或根级扁平 `.md`）。
  - 根路径与默认开关：`project` = 应用资源 `resources/skills`（打包在 asar，只读、默认启用、不可改路径）；
    `custom` = `userData/skills/custom`；`user` = `userData/skills/user`。custom/user 默认停用，由用户在设置页
    显式开启（D-15 C 双层：目录级信任之外，调用仍必经运行期工具管道）。
  - 描述符（`packages/harness-protocol/src/desktop-ipc.ts`）：`SkillPackageDescriptor
    {id,name,description,source,path,enabled,executable,trusted,hash,resourceCount,editable,error?}` 与
    `SkillRootDescriptor {source,path,enabled,editable,exists}`；`source` 闭集 `builtin|project|custom|user`。
  - 通道：`skill:list-packages`（四源并集）、`skill:roots`（只读）、`skill:set-root`、`skill:pick-root`、
    `skill:set-package-enabled`、`skill:trust-confirm`（id + 当前内容哈希）、`skill:trust-revoke`，以及热更新事件
    `skill:changed`。桥接方法 `DesktopBridge.skillListPackages/skillRoots/skillSetRoot/skillPickRoot/
    skillSetPackageEnabled/skillConfirmTrust/skillRevokeTrust/onSkillChanged`。**MCP 投影不变**：`skills.list` 仍为
    11 字段基线，以上字段不进 MCP。
  - `skill:list-custom` 只增 `source` / `path`（legacy 行固定 `source:'custom'`、`path:''`；`enabled` 沿用既有字段，
    不增义），`skill:list` 行只增 `source:'builtin'`；旧 `skill:put-custom` / `skill:delete-custom` 保留为 1091
    自定义编辑器写面，不代表目录来源权威。
  - 信任（D-03/D-15）：含可执行内容（脚本/二进制/可 `import`/`require` 的模块、POSIX 执行位或 shebang）的包
    首次启用必须显式确认**当前内容哈希**；同包同哈希不重复确认，内容变化或撤销后须重新确认；未确认不可调用。
    确认/撤销写 `HarnessAuditEntry` 既有闭键（`tool:'skills.trust'`、`skillId`、`confirmation:'allowed'|'denied'`），
    不开自由文本位。信任状态独立 JSON `userData/skill-packages.json`（`version:1`、三根启停、
    `packages['<source>:<id>'] {enabled?,trustedHash?,trustedAt?}`），临时件 + rename 原子写、0600；
    不进数据库、不动 `SCHEMA_VERSION`。
  - 错误码（`HarnessToolError` / `SkillFsError`，只增不改义）：`SKILL_NOT_FOUND`、`SKILL_BODY_TOO_LARGE`
    （正文上限 `SKILL_BODY_MAX_BYTES = 128 KiB`）、`SKILL_FRONTMATTER_INVALID`、`SKILL_DISABLED`、
    `SKILL_TRUST_REQUIRED`；frontmatter 键闭集，未知/重复键即拒载。
  - 数据面：`custom_skills` 表不删除、不迁移、不双写，退化为只读 legacy；工作台快照照旧。
- 1115 桌面骨架存续与崩溃兜底（**协议面零改动**：不新增 channel、不扩 `DesktopErrorCode`、不改 `CloseAction`
  四值；只改变既有窗口通道在失败时的表现与宿主对「关闭」的档位）：
  - 失败回执（D-07 路径甲）：`host/src/main/bindings/ipc/window-ipc.ts` 的 `requireWindow` 在取不到窗口
    或窗口已销毁时**抛错**，经本节末尾那条信封规则落成 `{ok:false,error:{code:'desktop_error',message}}`；
    渲染层 `apps/desktop/src/renderer/src/runtime/adapters/electron/bridge.ts` 的 `KNOWN_CODES` 不含该码，
    按既有回落得到 `DesktopError('bridge-failed')`——**不扩枚举**，粒度只到「桥调用失败」。改前三条 action
    是 `activeWindow()` 上加可选链再 `return null`，即「无窗口＝成功」的静默假回执。只读的 `windowState`
    刻意保持宽松（取不到窗口仍回 `{maximized:false,focused:false}`），否则每次挂载都会变成一条提示。
  - degraded 关闭档：`host/src/main/tray-policy.ts` 的 `resolveCloseAction` 增**第 5 枚可选入参**（缺省 `false`），
    为真时直接判 `quit`、跳过托盘询问；调用侧 `host/src/main/tray.ts` 传 `host/src/main/renderer-recovery.ts`
    的 `isDegraded()`。枚举 `hide | ask | confirm | quit` 取值与语义不变，收紧靠入参而非新取值；正常态四档
    判定逐字保持。该位作用域整进程，**重载落定不等于恢复**：需连续在场满稳定窗（`STABLE_RELOAD_MS`）才由
    `settleRecoveryAttempts()` 结算并 `clearDegraded()`，不得粘滞到后续会话。理由是真机读数——本机 `app://`
    首页约 98–140ms 即落定，落定即清零会让外部连崩的每一轮都重新拿到首轮重载额度（重载无界），
    见 [1115 方案验收](02-需求/1115-桌面骨架存续与崩溃兜底/1115-桌面骨架存续与崩溃兜底-方案验收.md) §4 D-10。
  - 后备页装载不属于协议面：`crash.html` 由宿主 `loadURL`／`loadFile` 装入既有 `app://soforge` 公共配置协议，
    零新增 scheme、零 `extraResources`、不放宽 CSP。技术原因只经 URL **hash** 的 `#reason=<slug>` 位携带，
    写侧 `crashPageUrl` 与读侧 `crash.ts` 的 `crashReason` 各有一道 slug 形制闸，不匹配即整段不显示——
    stack、原始 message 与**故障描述里的**本机路径都不进地址、不进界面。本批新增的 `[1115]` 日志行只带窗口号、
    Electron 自己的 `reason` 枚举、退出码与轮次（真机崩溃会话现读：47 行日志中 7 行 `[1115]`，
    无 stack、无 message、无仓库路径），不带故障描述；宿主既有的诊断日志（如
    `host/src/main/config-loader.ts` 的解析失败行会打印配置文件路径）不属本条约束面。
  - `windowStateEvent` 的推送在后备页装载后仍会到达：消费方**不得**把「收到推送」读成渲染层健康
    （口径同[前端对接文档](02-需求/1115-桌面骨架存续与崩溃兜底/1115-桌面骨架存续与崩溃兜底-前端对接文档.md) §3）。
  - 崩溃与无响应事件只进宿主日志（`[1115]` 前缀行），不占 `HarnessAuditEntry` 任何闭键、不开自由文本位；
    凭据面不因本批扩围。
  - 判据落点：`host/tests/main/window-ipc-envelope.test.ts`、`host/tests/main/renderer-recovery.test.ts`、
    `host/tests/tray-policy.test.ts`、`apps/desktop/tests/renderer/crash-page-dom.test.tsx`、
    `apps/desktop/tests/renderer/skeleton-survivability.test.tsx`、
    `apps/desktop/tests/renderer/window-bar-failure-dom.test.tsx`；MCP 四工具以
    `node scripts/contract-snapshot.mjs --check` 反证未受影响。
- 1128 产出工作区边界与越界例外（2026-12-18 落码批登记；状态＝**已落码已入库、第二轮独立验收＝部分验收**——15 条 AC＝通过 4／部分通过 9／未执行 2，未执行面实名＝在线出图／真机两跳例外／装机态（现盘无含 `app.asar` 的包件）／文件级真符号链接臂（目录级 `junction` 已取真证据）；判定与取证面见[1128 方案验收](02-需求/1128-ComfyUI产出工作区边界与越界例外/1128-ComfyUI产出工作区边界与越界例外-方案验收.md)。〔原句「已落码待收口，验收棒复算前不作验收结论」属落码批登记口径，其现在时于 2026-12-19 两轮复算后失效，保留供对照〕）：
  - **产出目录字面单源**：`WORKSPACE_OUTPUTS_DIRNAME`（值 `'outputs'`）、`WORKSPACE_IMAGES_SUBDIR`（值 `'images'`）、
    `workspaceOutputRelDir()`、`workspaceOutputDir()` 只在 `host/src/main/workspace-containment.ts` 定义；写侧
    （落盘目录与返回的 `relPath`）与读侧（`host/src/main/bindings/media-protocol.ts` 的可服务前缀）同取该模块。
    定稿落点 `outputs/images/<会话段>/<名>-<serial>.<ext>`；历史 `relPath` 不迁移（新落点仍在 `<root>/outputs`
    子树内，读侧前缀不需要放宽）。章节链的 `outputs/articles` 是另一条轴：定义在
    `packages/harness-tool/src/workspace/article-write.ts` 的 `ARTICLE_OUTPUT_DIR` 与
    `packages/harness-agent/src/identity.ts` 的 `readScope`，包面不得反向 import 宿主 helper，故这两处字面
    **不与图片链合并单源**，改由 `host/tests/main/workspace-write-scope.test.ts` 的
    `NESTED_OUTPUTS_LEGITIMATE` 白名单逐文件登记（新增即红）。
  - **包含性判定按解析后的真实路径**：`isWorkspaceContained()`（两侧同过 `resolve` 再比 `relative` 的相对段，
    不用 `startsWith(root + sep)` 式字符串前缀）＋ `isWorkspaceRealContained()`（对最近存在祖先做
    `realpathSync` 复判并把尚未落盘的尾段补回；realpath 失败按出界处理）。输入侧的字符归一只是
    `workspaceSegment()`（可落盘名），**不构成边界**：归一后仍要过同一条判定。
  - **拒绝码的最小方案**：新增宿主错误类 `WorkspaceBoundaryError`，实例带 `code = 'workspace_escape'` 与
    `reason ∈ output-root-missing | escape-before-write | escape-after-realpath | outside-overwrite-rejected`；
    该码经 `host/src/main/bindings/ipc/transport.ts` 的 structured 判定透传进 `IpcResult.error.code`。
    **不扩 `HarnessErrorCode` 闭集**（定义在内核面、只覆盖内核工具／运行时错误，边界判定发生在宿主文件层且
    零内核消费方；扩集会动 `docs/contract-snapshot.json` 而无从取证）。渲染层侧的码位扩的是桌面自有枚举
    `DesktopErrorCode`（`core/errors.ts`）＋ `KNOWN_CODES`（`apps/desktop/src/renderer/src/runtime/adapters/electron/bridge.ts`），
    形制随宿主取 snake 而非本表其余成员的 kebab——两侧字面必须逐字相同，否则解包时被压成 `bridge-failed`。
    分派判据是 `apps/desktop/src/renderer/src/workspace/data/outputGuard.ts` 的
    `isWorkspaceBoundaryRejection()`／`outputSaveOutcome()`／`outputSaveToastKeys()`（按实例＋码值，不按文案）。
  - **例外通道＝写类唯一放行面**：新增 `IPC.workspaceSaveExternal`（值 `'workspace:save-external'`）与桥方法
    `DesktopBridge.workspaceSaveExternal()`；请求体复用 `SaveWorkspaceOutputArgs`、**不含任何位置字段**
    （渲染层既不拼装也不回传绝对路径），目标只来自宿主 `dialog.showSaveDialog` 的返回值且必须过 `isAbsolute`。
    返回 `WorkspaceExternalSaveResult {saved, canceled, name?, bytes?}`（不含绝对路径）；确认框取消＝零写零审计；
    目标已存在即 `outside-overwrite-rejected` 恒拒（Q-07=A：删除／覆盖类一律不走例外，与写侧同码同文案）；
    **无可复位档位键**（Q-10=A）。确认框形状逐字照抄 `dataImport`：`type:'warning'`、`defaultId`／`cancelId`
    同指取消、`noLink:true`、两枚按钮。
  - **例外留痕**：`userData/workspace-external-writes.jsonl`（`host/src/main/workspace-output.ts` 的
    `EXTERNAL_WRITE_LOG`，`appendFileSync` 带 `mode 0o600`），每行 `{time, workspaceId, riskAccepted, name,
    pathHash, outcome}`；`pathHash` ＝ `resolve` 后整路径 sha256 的前 12 位 ⇒ 审计件内不出现明文绝对路径
    （Q-08=A），确认框正文也只出现 `basename`。**本批不扩 `HarnessAuditEntry` 闭集**（`host/src/main/audit-store.ts`
    属在飞他批面），故例外留痕另落一枚 userData JSONL；该台账的读回与界面呈现未落码。
  - **界面入口未落码（登记为残余）**：渲染层服务函数 `saveWorkspaceOutputExternal()` 与词条
    `workspace.toasts.outputExternalSaved`／`outputExternalCanceled` 三语齐备但暂无消费方——例外通道在界面上
    没有触发入口，属前端对接文档 FE-03 的下半段，需另批接 UI 再动词条。
  - 判据落点：宿主 `host/tests/main/workspace-containment.test.ts`／`workspace-output.test.ts`／
    `workspace-external-write.test.ts`／`workspace-external-ipc.test.ts`／`media-protocol-workspace.test.ts`／
    `ipc-transport.test.ts`，渲染层 `apps/desktop/tests/renderer/output-guard.test.ts`，机检
    `host/tests/main/workspace-write-scope.test.ts`（只断不变量：未分类写／删腿＝0、helper 之外的独立 `'outputs'`
    字面＝0、未登记的 `outputs/` 前缀字面＝0，普查行数不写进断言）。
- `IpcResult` 信封与 channel 名不变；错误响应为 `{ok:false,error:{code,message}}`，`HarnessToolError`、
  `AgentError`、`LlmError`、`WorkspaceBoundaryError`（1128 的产出边界拒绝，实例自带 `code`）的协议错误码透传，其他宿主异常归为 `desktop_error`。
- 每次 invoke 有独立 AbortSignal，sender 销毁即触发；harness 调用将 signal 传入运行时，请求中止会
  取消对应 run。MCP `notifications/cancelled` 按 requestId 中止在途请求，四工具与逐次确认语义至该批次止不变（外部链确认形态的现行口径见首段「MCP 四工具」）。

## 隔离与安全

- 智能体上下文（1070 落地）：执行面经封闭 `AgentGateway`（文本补全 / 技能调用 / 只写持久化 / 审计）
  访问宿主能力，不把 `llm`、`comfy`、`store`、`secrets` 传给智能体执行面；单测断言执行器公开面
  与上下文键集合。技能步骤沿用 `HarnessRuntime` 逐次确认与审计链；`ctx.isolate` 的等价语义
  即此封闭网关（偏差记录见 1070 方案评估 D-03）。
- 1079 预设提示词注入：桌面设置页按账号保存预设片段，底部输入框（1088 起，此前为运行弹窗）按触发词解析后写入
  `promptPresetText/promptPresetNegative/promptPresetIds`；执行器在 skill 调用前原样追加正负片段，
  不改变 MCP 四工具、`agents.*` 暴露面或宿主数据库结构。
- 智能体技能选择作用域（1078；1093 I-04 改义）：`skillScope` 由建议调用序列派生（视觉四预设为 `t2i`/`edit`），
  随描述符展示，不再是执行器的步骤边界校验；技能可达性由能力面（`capabilitySurfaceOf`）决定，
  `archive` 等 `agentCallable: false` 的技能由宿主网关在调用入口以 `invalid_arguments` 拒绝；
  选择结果只留在包内步骤输出，不改线上契约。
- 传输层内核服务解析（1070 修复）：IPC 请求期一律经内核宿主 `getService`（内核根上下文）解析，
  不在插件作用域 ctx 上惰性读取其他插件的服务（cordis 以 without inject 拒绝）。
- MCP 传输安全：Bearer token `timingSafeEqual`、Host/Origin 校验、72MB body 上限。
- 密钥：API Key/令牌/加密密钥不进协议消息（唯一例外：1076 `models:save`/`models:probe` 与 1111
  `models:list-remote` 请求体，均只写不读）、日志、审计与任务快照；本地密钥走 `config/config.local.yaml`（已忽略）；
  用户添加的模型连接密钥只存于 safeStorage 加密的 `userData/models.bin`，界面仅显示 `hasKey`。

## 授权档位与确认面（1097 第 18a/18b/18d 轮、第 20 轮与第 23a/23b/25/29 轮已落码，2026-12-10 登记）

三档授权表的唯一真值源在渲染层 `apps/desktop/src/renderer/src/workspace/authTiers.ts`（`ask-every-time` 注入 `policy:'ask'`、`auto-approve` 取 `policy:null` 即零注入、`full-access` 注入 `policy:'allow'` 且带 `suppresses:['tool.approval']`）。档位经 `pushExternalConfirmPolicy()`（`apps/desktop/src/renderer/src/services/auth-tier-prefs.ts`）→ `externalConfirmPolicySet` 通道（`packages/harness-protocol/src/desktop-ipc.ts`）→ `host/src/main/bindings/ipc/app-ipc.ts` 的 handler → 进程内位（`host/src/main/external-confirm-policy.ts`）落到宿主；判定核 `packages/harness-runtime/src/tool-pipeline.ts` 冻结未动，档位只改变它拿到的入参。**本节锚点为 2026-12-10 快照**（HEAD `09b7f8c` + 工作树未提交改动；本节不在 `npm run check:docs` 扫描面内，行位靠自证），引用前复算。

- **档位管到外部 MCP 技能链**：`withExternalConfirmPolicy()`（`host/src/main/harness-plugins.ts`）只在解析出的 `policyOverride` 为 `allow` 时改动作——在工具管道之前给 `HarnessApi.invoke` 的上下文注入 `allow`（`withAllowOverride()`），并于调用之前写一条 `tool:'skills.autoapprove'`、`confirmation:'allowed'` 的决策时审计行；另外两档把原 context 对象原样转发（同一性由 `host/tests/main/harness-runtime.test.ts` 以 `toBe(incoming)` 举证）。
- **外部链 `client` 带不可伪造前缀**：`EXTERNAL_CLIENT_PREFIX`（值为 `mcp:`，同在 `host/src/main/harness-plugins.ts`）由 `withExternalClientTag()` 套在策略装饰器**外层**，五枚方法同形只重写 `client`。判据源是 `packages/harness-runtime/src/tool-pipeline.ts` 的 `scope = run.sessionId ?? client:<run.client>`——外部 MCP 链不带 sessionId，故恒走 `client:` 支；加前缀后外部作用域恒为 `client:mcp:*`，与可信的 `client:agent` / `client:desktop` 永不相交（按该作用域记账的进程级放行集合见 `packages/harness-tool/src/tool-policy.ts`）。传输层自报 `client` 的入口（`packages/harness-runtime/src/mcp.ts` 取 `clientInfo.name`）一字未动。
- **技能包装载受档管控（运行时侧）**：`loadSkill()`（`packages/harness-runtime/src/runtime.ts`）现把 `policyOverride`/`policyReason` 透传进 `pipeline.begin`，并补 `consent` 应答端口（只透传不接应答面会让 `ask` 抛 `TOOL_APPROVAL_UNAVAILABLE`）；被拒的装载写 `confirmation:'denied'` 留痕，与 `invoke()` 的 `APPROVAL_ERROR_CODES` 分支同形。`SKILL_LOAD_TOOL`（`packages/harness-tool/src/skills/skill-load.ts`）的声明值仍是 `allow`，只是运行时可被覆盖 ⇒ 默认档零注入照旧不问，最严档要应答。挂载现状：应用链已于第 20 轮挂上（见下方 R2 的已修记录）。
- **原生弹框静默面收窄**：`host/src/main/bindings/confirm-native.ts` 自第 7 轮把应用内来源（`desktop`/`agent`）的确认转应用内框；本批起自报 `agent` 的外部调用加了前缀后只能落 OS 原生框——这是 P1-1 的修复目的。
- **外部确认等待时长可配**：`externalConfirmDeadlineMs()`（`host/src/main/confirm-prefs.ts`）读 `confirm-prefs.json` 的 `externalConfirmWait` 键；`never` 刻意不在 `EXTERNAL_CONFIRM_DEADLINE_MS` 表内、对它返回 `null`，`withinNativeConfirmDeadline()`（同在 `confirm-native.ts`）对 `null` 不挂计时器 = 无上限永等（HEAD 旧行为）。落盘面是用户数据目录下一份小 JSON，不进 `WorkspaceDb`、不动 schema 版本。
- **1106 AUTH-1 起增只读读回通道与复位对账（取代下文 2026-12-10 时点「没有配套的读侧入口／无重试无读回」的限定）**：协议只增条目 `IPC.externalConfirmPolicyGet`（值 `'confirm:get-external-policy'`，`packages/harness-protocol/src/desktop-ipc.ts`）与桥方法 `DesktopBridge.getExternalConfirmPolicy()`；宿主 `host/src/main/bindings/ipc/app-ipc.ts` 的只读 handler 直接返回 `externalConfirmPolicySnapshot()`（`host/src/main/external-confirm-policy.ts`），预加载 `apps/desktop/src/preload/index.ts` 与渲染层包装 `apps/desktop/src/renderer/src/services/desktop.ts` 同批暴露。渲染层 `apps/desktop/src/renderer/src/services/auth-tier-prefs.ts` 的 `pushExternalConfirmPolicy(tier, verify)` 在复位／切账号重推（`resetAuthTierMemory()` 传 `verify = true`）经推送成功 `.then()` 后读回并用导出纯函数 `policyMismatchOf(pushed, readback)` 对账：读回一致不多推；失配、抛错、`ok:false` 或非法形状时清 `pushedTier`、记日志并只重推 `{ policyOverride: 'ask' }` 一次（不递归读回）；旧桥桩缺 `getExternalConfirmPolicy` 时跳过对账、不额外推送。设置页 `SettingsGeneralPanel.tsx` 只读徽标组件 `ExternalConfirmPolicyBadge.tsx` 经同一桥面读回显示逐次确认／免应答／失配／未知四态且容器内零编辑控件，词条为三语 `externalConfirm.policy*` 五键。〔原句写作「六语」＝1118 批收敛前的本地化面；复算＝`ls apps/desktop/src/renderer/src/locales` 只有 `zh-CN`／`en-US`／`ko-KR` 三目录，且各语 `desktop.json` 的 `externalConfirm` 下 `policyTitle`／`policyAsk`／`policyAllow`／`policyMismatch`／`policyUnknown` 五枚在位〕

- **外部链的免应答是「进程级」作用域，不是会话级（已签口径，非缺陷）**：渲染层写进来的那枚镜像位是宿主进程内的**单值**——`host/src/main/external-confirm-policy.ts:21` 的 `let slot`，缺省形态由 `packages/harness-protocol/src/desktop-ipc.ts` 的 `DEFAULT_EXTERNAL_CONFIRM_POLICY`（`policyOverride: 'ask'` = 逐次确认）给定，写侧唯一入口是同文件的 `setExternalConfirmPolicy()`（`host/src/main/external-confirm-policy.ts:52`），读侧在 `host/src/main/harness-plugins.ts` 的装饰器里现取、不缓存。⇒ 任一会话把档位抬到 `full-access`，免应答覆盖**整个宿主进程的全部外部调用**（跨会话、跨 workspace）；反向同理，任一回收腿打回的是整进程。这与判定核按 `scope = run.sessionId ?? client:<run.client>` 记账的会话级放行集合（`packages/harness-runtime/src/tool-pipeline.ts:64`）是两套东西，别混着读。落盘面为零：`auto-approve` 取 `policy:null` 即不注入，进程重启回缺省 `ask`。
- **回收面已落码（五条腿 + 六处镜像推送点：两条 prune 各自重镜像 + 七枚作用域指针写点重镜像，第 29 轮起、形制按第 34 轮 M-2 补齐、第 36 轮 R-1 补全），不再是规划态**：① 宿主切账号——`host/src/main/harness-plugins.ts:228` 在 `ctx.on('auth/account-changed')` 体内 `runtime.cancelOwner(previousUserId); setExternalConfirmPolicy(null)`；② 渲染层挂载同步——`apps/desktop/src/renderer/src/App.tsx:575` 的挂载 effect 内调 `resetAuthTierMemory()`；③ 主动登出——`apps/desktop/src/renderer/src/App.tsx:501` 的 `handleLogout()` 体内同一句；④ 令牌过期——`apps/desktop/src/renderer/src/App.tsx:516` 的 `handleAuthExpired()` 体内同一句（第 25 轮 R-3 补齐，与③逐字同形）；⑤ **同机换账号但不登出**——`apps/desktop/src/renderer/src/components/WorkspaceView.tsx` 的 `storeSignature` effect 在重载会话之前调 `resetAuthTierMemory()`（第 29 轮 A1；触发源是 `host/src/main/bindings/ipc/auth-ipc.ts:20` 的 `notifyAccountChange`：`authSave` 只要 `previousUserId !== nextUserId` 就广播，不走登出链，而渲染层自身没有任何自发的整页重载，宿主侧唯一一处在归档导入收尾的 `host/src/main/bindings/ipc/data-ipc.ts:60` 的 `reload()`，且那枚重载之后接住档位内存的正是上面 ② 的挂载腿——`authSave` 换账号这条路径上没有重载，所以这条腿不是冗余）——这条腿此前是缺口：上一账号残留的运行期默认层会被 `apps/desktop/src/renderer/src/services/agents.ts:144` 的 `authTierRunPolicy` 随新账号载荷送出，并被下面的 prune 再镜像回宿主；⑥ 会话收敛重镜像——`apps/desktop/src/renderer/src/services/auth-tier-prefs.ts:141` 的 `pruneSessionTiers()` 用 `droppedMirror`（`:144`；〔2026-12-10 第 33 轮落盘批〕同一条循环的遍历集合已并入库面——该行现按「内存键 ∪ `apps/desktop/src/renderer/src/services/auth-tier-prefs.ts:263` 的 `storedSessionTierIds()`」扫，被删掉的会话顺手删掉 `session.<id>` 行，不留**本账号**的孤儿授权行；〔2026-12-10 第 34 轮 · M-1 改判〕盘上行的 `owner` 不只是载盘过滤条件——同文件 `apps/desktop/src/renderer/src/services/auth-tier-prefs.ts:257` 的 `ownedRow()` 现在同时是**删除闸**：会话侧经 `apps/desktop/src/renderer/src/services/auth-tier-prefs.ts:345` 的 `dropOwnedSessionTier()` 只删归属命中的行，工作区侧在 `apps/desktop/src/renderer/src/services/auth-tier-prefs.ts:333` 的 `pruneWorkspaceTierDefaults()` 体内按 `apps/desktop/src/renderer/src/services/auth-tier-prefs.ts:335` 的 `owned` 过滤只收本账号行，别账号的行留在盘上等自己的账号回来收（第 33 轮那句「不作为保留理由」据此作废）；同批 S-2 又在 `apps/desktop/src/renderer/src/services/auth-tier-prefs.ts:143` 加了整轮跳过护栏——名单为空且上面那枚 `storedSessionTierIds()` 非空时 `pruneSessionTiers()` 直接 `return`，故「无桥 / 工作区同步失败传进空名单」不再抹光盘上会话行）判「被删掉的会话是否正是当前镜像那一档」，命中**且没有存活会话仍持同档**（`:145` 的 `pushExternalConfirmPolicy` 前置条件，第 29 轮 B1 收严：否则删掉同档两会话之一就把另一会话的档位冲掉）才按生效链默认层重推（`resolveEffectiveTier(null).tier`），调用点与 1088 的 `pruneAgentContext` 共用同一份 id 清单（`apps/desktop/src/renderer/src/components/WorkspaceView.tsx` 的 `applySessionDocs`（同批 `pruneAgentContext`／`pruneSessionTiers` 那一行））。镜像源的判定基准是 `pushedTier`（`apps/desktop/src/renderer/src/services/auth-tier-prefs.ts:39`），**第 29 轮 A2 起它只在桥面推送成功的那条 `.then()` 分支里记账**（`:91`）——旧形「调用即记账」把意图当成宿主实况，一旦某次推 `ask` 落空，prune 就比不出镜像源、把永久免应答留在宿主里；协议面只开写侧通道（`host/src/main/bindings/ipc/app-ipc.ts:122` 的 `handle` 是渲染层唯一的生产写通道，没有配套的读侧入口）、无重试无读回，故失败方向按第 30 轮的双向口径：抬档落空＝多问一次（保守），**回收（推 `ask`）落空＝少问一次的 fail-open**——宿主留在 `allow` 而渲染层内存与界面已回默认档，只能靠下一次成功推送纠正。复位一律回到缺省 `ask`，且**复位这一步自身不写盘**（只清内存 + 读盘）；〔2026-12-10 第 33 轮落盘批〕这条链的形制是「**清内存 → 按当下归属载盘 → 按默认链推镜像**」——`apps/desktop/src/renderer/src/services/auth-tier-prefs.ts:149` 的 `resetAuthTierMemory()` 依次执行同段 `apps/desktop/src/renderer/src/services/auth-tier-prefs.ts:150` 的 `sessionTiers.clear()`、`apps/desktop/src/renderer/src/services/auth-tier-prefs.ts:151` 的 `hydrateAuthTierMemory()`（只认 `owner` 等于当下 uid 的盘上行，uid 塌成空串即整体跳过载盘）、`apps/desktop/src/renderer/src/services/auth-tier-prefs.ts:152` 的推送 ⇒ 登出 / 令牌过期腿照旧回缺省 `ask`，挂载与同机换账号腿在带登录态时会把本账号的盘上行载回来，推的是生效链解析值而非固定缺省。档位现在落盘，但只走既有 prefs 通道（`apps/desktop/src/renderer/src/services/auth-tier-prefs.ts:234` 的 `NAMESPACE` = `soforge.authRunTier`，键形如 `session.<id>` / `ws.<id>`，各带一枚 `owner`）⇒ 仍不写 `WorkspaceDb`、不抬 schema 版本。取证分两层（〔2026-12-10 第 33 轮落盘批〕再加一层）：宿主腿 `host/tests/main/external-policy-account-reset.test.ts`、渲染层腿 `apps/desktop/tests/renderer/auth-tier-host-mirror-reset.test.ts`、落盘腿 `apps/desktop/tests/renderer/auth-tier-storage.test.ts`（现树 494 行 / 25 例，六个 describe 覆盖「写盘后复位仍读回同档 / 盘上坏值只让本层不生效且不回填 / 工作区互不影响 / 换账号复位与**不越界删**（④ 组两例按 M-1 改判）/ 装配线源码锁 / M-2 作用域触发面 + S-2 护栏 + S-1 界面前置判据（⑥ 组，第 34 轮新增）」）（其中渲染层腿用**两枚**计数锁钉复位面：`apps/desktop/tests/renderer/auth-tier-host-mirror-reset.test.ts:69` 的 `toHaveLength(3)` 只数 `App.tsx` 文件内三处，`apps/desktop/tests/renderer/auth-tier-host-mirror-reset.test.ts:189` 的 `toBe(4)` 才跨文件数渲染层四处——「四处」只含渲染层，不含宿主 `host/src/main/harness-plugins.ts:228` 那条，故与本条标题「五条腿」差一层口径；另含 A1 源码锁⑤、A2 与 B1 各一枚效力例 + 两枚反证）；真机面第 19 轮取到四条腿读数，第 26–28 轮的收口口径与未执行腿见已清理的测试台账当前态段与第 29 轮探针读数（`git log --oneline -- docs/test-report.md 'docs/test-evidence/1097-accept-r29/*'` 回溯，只能回到清理提交 `787a28e` 的库内版本；未入库的工作树副本与归档点见 `docs/README.md` §2 末段）。〔2026-12-10 第 34 轮 · M-2〕镜像触发面由四处增至**六处调用**，逐枚是 `apps/desktop/src/renderer/src/services/auth-tier-prefs.ts:104` 的芯片写、`:137` 的设置页写、`:145` 的会话 prune 重镜像、`:152` 的复位收尾推、`:341` 的工作区 prune 重镜像（本批新增）、`:367` 的 `syncAuthTierMirror()`（本批新增）；后者由 `apps/desktop/src/renderer/src/components/WorkspaceView.tsx` 的自动回落与 `apps/desktop/src/renderer/src/components/WorkspaceView.tsx` 的 `selectWorkspace()` 在两处作用域指针写入之后各调一次。此前工作区指针是第五个能改变生效链的输入却没挂重镜像——从配了 `full-access` 的工作区切到未配的工作区，界面已回「逐次确认」而宿主位仍停在上一工作区推上去的 `allow`（fail-open），本批补上这条触发腿；新增效力例与装配线源码锁见 `apps/desktop/tests/renderer/auth-tier-storage.test.ts` 的 ⑥ 组与 ⑤ 组。〔2026-12-10 第 36 轮 · R-1/N-4〕上面那句「在两处作用域指针写入之后各调一次」是第 34 轮的时点值，现态是**七枚**：`apps/desktop/src/renderer/src/components/WorkspaceView.tsx` 的自动回落 effect 与 `apps/desktop/src/renderer/src/components/WorkspaceView.tsx` 的 `selectWorkspace()`（第 34 轮 M-2 两枚），加 `apps/desktop/src/renderer/src/components/WorkspaceView.tsx` 的 `loadSessions()`、`apps/desktop/src/renderer/src/components/WorkspaceView.tsx` 的 `refreshAfterSync()`、`apps/desktop/src/renderer/src/components/WorkspaceView.tsx` 的 `handleAddWorkspace()`、`apps/desktop/src/renderer/src/components/WorkspaceView.tsx` 的 `reloadWorkspaceRecords()`（归档与恢复两条腿共用）、`apps/desktop/src/renderer/src/components/WorkspaceView.tsx` 的 `selectSession()`（第 36 轮 R-1 五枚，随 `4692bf0` 入库）⇒ 触发面总账为 prefs 六枚推送点 + WV 七枚指针写点共 13 枚能改宿主位的入口。枚数由落盘件 ⑤ 组那枚表驱动锁钉住（`apps/desktop/tests/renderer/auth-tier-storage.test.ts:379` 的 `WRITES` 逐枚点名 + 同件 `:381` 的全文本计数恰 7 与反序反证），效力面另由新建件 `apps/desktop/tests/renderer/auth-tier-scope-mirror-r36.test.ts`（167 行 / 5 例）与源码顺序锁兜底；同批 N-1/N-4 把五份档位测试件的源码比对锁统一改走「代码面」（只剔 trimStart 后以 `//` 开头的整行），残余是块注释 / JSDoc ` * ` 行 / HTML `<!-- -->` 三形制仍不敏感，登记在已清理的测试台账文末那节（`git log --oneline -- docs/test-report.md` 回溯）。越界面另登 T-1（`core/application/workspace-service.ts:90` 起五枚 `this.persist()` 写同一指针、不挂镜像，但该服务四枚方法零生产调用点）与 T-2（`apps/desktop/src/renderer/src/components/WorkspaceView.tsx` 的 `resetWorkspaceState` 体内那枚不写盘的 `setActiveWorkspaceId(null)` + 同件 `loadSessions()` 里的 `if (activeId)` 守卫可并存「UI 无活动区、作用域仍指残留指针」），按用户裁定登记不动码。〔2026-12-16 文档收口棒：本段原以 `apps/desktop/src/renderer/src/components/WorkspaceView.tsx:NNNN` 逐枚指位，按本仓「指代用路径 + 符号名」纪律整段转写——该件行锚在基线 `f4a2c00` 上就已偏 −98…−115 行，改码即失效；WV 侧行锚枚数复算 `grep -c "WorkspaceView.tsx:[0-9]" docs/CONTRACTS.md` 现读 0。本棒只动本行的 WV 锚，同段继承 `auth-tier-prefs.ts` 的裸 `:NNN` 与其余面的行锚未动（属他面，见实施方案 §6.2 第 4 条）。〕

- **〔2026-12-16 1113 批·差量〕生效链增至五层，prefs 侧推送点由六枚增至七枚、总账由 13 枚增至 14 枚**：`apps/desktop/src/renderer/src/services/auth-tier-prefs.ts` 新增**内存草稿层**（`EffectiveTierSource` 增 `draft` 字面，`readDraftTier`／`resolveDraftTier`／`writeDraftTier`／`promoteDraftTierTo` 四枚导出），用于输入区在无会话标识的「新会话」草稿态也能选档——上面 ⑥ 那段描述的 `session > workspace > builtin > registry` 四层链**本身一字未改**：草稿层不进 `resolveEffectiveTier`，所以设置页写侧、两条 prune 的重镜像、`syncAuthTierMirror()` 的解析结果与「复位一律回到缺省 `ask`」口径全部照旧。变化只有两处：① 第七枚推送点是 `writeDraftTier`（写完草稿档照旧推宿主位，产物形状与 `ask-every-time`／`full-access` 的覆盖语义不变，不带档名字符串）；② 草稿档的回收**不开新腿**——它由上面 ②③④⑤ 四条复位腿共用的 `resetAuthTierMemory()` 体内一并清掉，转交后它就成了普通会话档（`session.<id>` 行，落盘语义与手选同形）。残余另登两条（1113 方案评估 §6）：Q-01 未被消费的草稿档跨会话粘滞（切到已有会话不清草稿层）；Q-02 工作区指针移动时 `syncAuthTierMirror()` 按默认链重镜像、不读草稿层，界面显示草稿档而外部链回默认档——方向是 fail-closed（多问一次），与本节既有「回收落空＝少问一次的 fail-open」是同族不同向。端到端「草稿档 → 该轮外部技能应答」的真机链路**未执行**（登录门与临时档案无工作区绑定），现由服务层转交例 + 装配源码锁承接。

- **〔2026-12-17 1114 I-09·差量〕章节写盘的确认载荷复用 `skillId`／`skillName` 两枚既有字段，不开协议新位**：写盘工具 `WORKSPACE_WRITE_TOOL`（`packages/harness-tool/src/workspace/article-write.ts`）声明 `policy: 'ask'` ⇒ 每枚文件一次显式确认（Q-04 答复口径）。`packages/harness-runtime/src/runtime.ts` 的 `writeWorkspaceArticle` 在 `pipeline.begin` 的 `consent` 回调里把 `skillId` 填成**归一后的期望相对路径**、`skillName` 填成「工具名（该路径）」，而渲染层 `ToolApprovalDialog` 只渲染 `toolName ?? skillName`，于是「用户放行时看到的落点」无需新增 `HarnessConfirmationRequest` 字段即可见。两条代价按现态记录：① `skillId` 位在这条链上**不是技能 id**，按技能 id 解释该字段的消费方（审计查询、用量统计）会读到一个工作区相对路径，判定面要用它得先看 `toolId`；审计行本身不含路径（`tool: 'workspace.write'` 只记 `confirmation` 与 `errorCode`）。② 同名串行序号在 `prepare`（`port.stage`）阶段才选定，确认框显示的可能是**未加序号的期望名**，实际落点以工具结果文本为准——`host/src/main/harness-agent-host.ts` 的 `WORKSPACE_WRITE_TOOL_ID` 分支把 `已写入 <relPath>（N 字节）` 放进 `wait()` 返回的 `content`，但渲染层卡片没有消费步骤 `content` 的呈现位（1114 方案验收 §4 残余 9），故「界面回显相对路径」半边未落码，不得据本条声称已回显。规划态由宿主 `planReadOnly` 压成 `deny`、优先于任何档位，拒绝即不产生文件；读侧证据在 `host/tests/main/agent-article-write.test.ts` 的「章节写盘的效力」describe（放行才落盘、拒绝与规划态均不碰磁盘，含 `request.skillName` 含路径与 `request.skillId` 等值两枚断言）。

### 残余（本批只登记，未改代码）

- **R1 — 审计可见性差异，不是放行面差异**：传输层自写的审计行仍用对端自报的 `client`（`packages/harness-runtime/src/mcp.ts` 里 `skills.*` 成功支与失败支各一处 `this.audit`，本批未动），harness 层写的带前缀。同一次外部调用在 `harness-audit.jsonl` 里会同时出现 `agent`（传输层）与 `mcp:agent`（harness 层）两种形态；放行判定只看加前缀后的作用域，不受影响。
- **R2 —（第 19a 轮登记 · 2026-12-10 第 20 轮已修）装载档位已挂上应用链**：登记时点（19a 批）的原陈述是「`host/src/main/harness-agent-host.ts` 的 `skill_load` 分支给 `runtime.loadSkill` 组上下文时只带 `client`/`signal`/`sessionId`/`agentRunId`，未像同文件的 `invoke` 路径（`invokeRuntime` 的 `InvokeRuntimeOptions`）那样透传档位两枚」——那句话当时成立，且缺的只是应用链挂载点：内核侧早已收这两枚（`packages/harness-runtime/src/runtime.ts:48-59` 的 `HarnessRuntimeContext` 声明 `policyOverride`/`policyReason`，装载支在 `packages/harness-runtime/src/runtime.ts:192-193` 把覆盖透传进 `pipeline.begin`，调用支同形在 `packages/harness-runtime/src/runtime.ts:327-328`），属「写了但没挂上」。
- **R2 的修复与装配锁（第 20 轮）**：`host/src/main/harness-agent-host.ts:219` 按调用支 `host/src/main/harness-agent-host.ts:245` 的 `policyOverride` 同形补了双 spread ⇒ 已签口径「最严档也要问技能装载」自此在应用链生效；同段并列口径：默认档（`auto-approve` = `policy:null`）仍零注入零新问，第 20 轮唯一新增询问面 = `ask-every-time` 档。装载审批走应用内对话框、不弹 OS 框（`host/src/main/bindings/confirm-native.ts:23` 的 `request.client` 分支把 `desktop`/`agent` 两条链交给渲染层 `ToolApprovalDialog`，无应答面即落 `unavailable`，不回落原生框）；拒因文案取 `policyReason`，消费点在 `packages/harness-runtime/src/tool-pipeline.ts:77` 与 `packages/harness-runtime/src/tool-pipeline.ts:82-83`（冻结件，只读引用）。装配锁为新增文件 `host/tests/main/agent-load-skill-tier.test.ts`（6 枚：网关→`loadSkill` 的形制两枚、缺省零注入一枚、真管道下 ask 弹一次 / 拒装落 `denied` / allow 与缺省都不问三枚），回退该行透传有 4 枚变红。`host/tests/main/agent-loop-session-events.test.ts:207-251` 的 `callTool` 用例 token 不带档位，只证缺省形制、不构成挂载证明。装载支刻意未叠 `planReadOnly()`：`SKILL_LOAD_TOOL` 声明值 `allow`，规划态允许装载，装载只读 `SKILL.md` 正文、不执行不写盘（「规划态是否禁装载」口径未签，待拍）。本节小标题里的「本批只登记，未改代码」限定的是 19a 文档批，R2 的代码改动落在第 20 轮。
- **R3 —（2026-12-10 第 24 轮登记，未修）设置页「原地重选同一档」不重新授权宿主位**：根因在共享件 `ui/react-ui/src/utils.ts:35` 的受控同值早退（`if (Object.is(previousValue, resolvedValue)) return;`），不在档位模块——`apps/desktop/src/renderer/src/services/auth-tier-prefs.ts:95` 的 `writeSessionTier` 自己的同值早退已在第 25 轮撤除（产物层反证件已清理出仓，按 `git log --oneline -- 'docs/test-evidence/1097-accept-r26/*'` 回溯，其读数为 `SHORT_CIRCUIT_IN_BUNDLE_COUNT=0`）。现状口径必须两句并列写、不得写成「已修」：**设置页那条轴要两跳才恢复**（每次询问 → 完全访问；`apps/desktop/src/renderer/src/components/settings/SettingsAuthTierSection.tsx` 的 `commit()` 挂在 `SoSelect` 的 `onChange` 上（该共享件在 1104 里原名 `UiSelect`，本批迁公共包后现名 `SoSelect`，见本节末的 1104 更正），同值那一写根本不发）；**芯片那条轴可以原地复位**（`apps/desktop/src/renderer/src/components/workspace/AuthTierMenu.tsx:127` 的确认钮无条件 `state.select(row.id)`，`apps/desktop/src/renderer/src/components/workspace/AuthTierChip.tsx:58` 每次都调 `writeSessionTier`）。分流读数在第 26 轮的设置轴替代腿（`repickSameRestores:false` + `twoHopRestores:true`），芯片轴「回收态同值重选」的真机读数第 28 轮仍记**未执行**。`ui/react-ui` 是已发布包、受控语义外溢到全部下拉与开关，改它要另批授权，本批一字未动。**1104 更正（2026-12-14）**：该共享件已迁出为公共包 `soforge-design`（`ui/react-ui` 整包删除），上面 `ui/react-ui/src/utils.ts:35` 的行锚随之失效、本条不再指向仓内可读文件；根因形制未变——包侧 `useControllableState` 以 `Object.is` 同值早退，改它仍属框架源仓的另批授权范围。
