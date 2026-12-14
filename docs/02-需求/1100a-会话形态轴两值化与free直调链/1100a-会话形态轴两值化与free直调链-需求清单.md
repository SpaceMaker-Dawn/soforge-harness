# 1100a 会话形态轴两值化与free直调链 — 需求清单

| 项 | 值 |
| --- | --- |
| 需求号 | 1100a |
| 状态 | 已落码（2026-12-14；验收读数与未执行项见[方案验收](1100a-会话形态轴两值化与free直调链-方案验收.md)） |
| 关联文档 | [方案评估](1100a-会话形态轴两值化与free直调链-方案评估.md) · [实施方案](1100a-会话形态轴两值化与free直调链-实施方案.md) · [方案验收](1100a-会话形态轴两值化与free直调链-方案验收.md) · [前端对接文档](1100a-会话形态轴两值化与free直调链-前端对接文档.md) |
| 上游设计 | [1099 终版开发规划](../../design-preview/1099-四模式与自由会话形态-方案细化与开发规划.md) §1 · [1099 语义裁定](../../design-preview/1099-四模式与自由会话形态-语义裁定.md) 的 1099 D-09 与 1099 D-18 |
| 索引 | [docs/README.md](../../README.md) |

## 1. 来源

1. 用户落批的 1099 D-09／1099 D-18 最新裁定：形态轴只保留 `analyze`／`create` 两值，旧 `extract` 退场，不做兼容层、不保留别名归一；渲染层内部直调链标记由 `minimal` 更名为 `free`，只做内部标记、不进入协议、不作为用户可选或默认形态。
2. [1099 终版开发规划](../../design-preview/1099-四模式与自由会话形态-方案细化与开发规划.md) §1 的 1100a 写点 A1–A11 与判据 T1／T2；本批只施工 1100a，不提前落 1100b／1102／1101′。
3. 用户补充裁定（A9）：六语 `desktop.json` 的 `agents.minimal.*` 改名为 `agents.free.*`，保留 `organize` 与 `toolTitle`、删除 `organizeTitle`；`workspace.json` 路由提示统一为「直接生成／直接產生」口径，不新增六语键。
4. 仓内规矩：新需求先交付五件套并同步 [docs/README.md](../../README.md) 索引；本目录即该规矩下的过程件。

## 2. 产品意图与业务规则

| 维度 | 内容 |
| --- | --- |
| 用户与场景 | 桌面端创作者在会话输入区选择「分析模式」或「创作指令」，或在无智能体直调链里选择出图工具；用户不需要看到内部形态枚举，也不应看到已退役的「极简模式」称谓。 |
| 业务对象 | 会话形态轴（协议两值 `AGENT_RUN_MODES`、渲染层注册表 `COMPOSER_MODES`）、输入形态提示位（`AgentInputHints`）、会话形态偏好记忆、六语界面词条、工作流计划步骤键。 |
| 期望结果 | 协议、宿主白名单、领域联合、渲染层注册表与决策链只认两值形态；历史 `extract` 值按未知形态拒绝或降级，不再被归一；`free` 只作为渲染层内部直调标记且唯一；六语称谓改为「自由模式」与「直接生成」，不新增键；表自检与 T1／T2 死名锁可机检通过。 |
| 不做会怎样 | 新请求仍可能携带已退场的 `extract`；历史别名在读写两侧继续漂移；内部直调行与协议值的边界失真；界面继续对用户显示「极简模式」「纯生成」等旧口径；后续 1102／1101′ 在旧词表上统计，产生二次返工。 |
| 判定口径 | 协议闭集由 `AGENT_RUN_MODES` 单源声明；生产源码旧名零残留（工作流计划步骤键除外）；`composerModeTableProblem()` 通过；T1／T2 用例与全量门禁通过；旧数据不迁移且不改写盘上值。 |

业务规则：

1. 会话形态轴只认 `analyze`／`create`；历史值与未知值不设别名、不做读侧归一，由既有拒绝或降级链处理。
2. `free` 是渲染层内部直调链标记：不进入 `AGENT_RUN_MODES`，不发往 `agents:run`，不可选、不可作默认，且是唯一一枚非智能体行。
3. `extract` 按三类同名物分流：形态别名删；`extract*` 提示位与回退链删；工作流计划步骤键 `key: 'extract'` 及 `{{steps.extract.parsed}}` 等视觉骨架步骤名保留。
4. 六语词条只改名／改文案、不新增键；`composer.agentSeat.generate`／`generateHint` 的「直接生成（不归属智能体）」工具位口径不动。
5. 旧偏好／旧工作区默认值只按既有 `stale` 降级链读，任何读取路径都不改写已存值；不抬 `SCHEMA_VERSION`。

## 3. 现状基线（开工前现读）

| 事实 | 开工前现读 | 复算口径 |
| --- | --- | --- |
| 协议形态元组 | 含 `'extract'` 的三值 | 读 `packages/harness-protocol/src/index.ts` 的 `AGENT_RUN_MODES` |
| 包内声明表 | 有 `mode: 'extract'` 行 | 读 `packages/harness-agent/src/run-modes.ts` 的 `AGENT_RUN_MODE_SPECS` |
| 宿主边界 | 有 `normalizeRunInput` 的 `extract → analyze` 归一腿 | 读 `host/src/main/bindings/ipc/agent-ipc.ts` |
| 渲染层注册表 | 有 `extract` 行与 `minimal` 直调行；有 `normalizesTo`／别名分支 | 读 `apps/desktop/src/renderer/src/workspace/composerModes.ts` |
| 直调链命名 | `MINIMAL_SKILL_IDS`／`composeMinimalPrompt`／`composeMinimalNegative`／`minimalTool` | 读 `apps/desktop/src/renderer/src/workspace/composerMode.ts` 与 `WorkspaceComposer.tsx` |
| 会话偏好 | `extract → analyze` 别名归一 | 读 `apps/desktop/src/renderer/src/services/agent-context-prefs.ts` 的 `resolveEffectiveMode` |
| 预设输入提示 | `AgentInputHints` 含 `extractLabel`／`extractPlaceholder`／`extractEmptyError`，带三段回退链 | 读 `packages/harness-protocol/src/index.ts` 与 `packages/harness-agent/src/*-preset-kit.ts` |
| 六语词条 | `desktop.json` 有 `agents.minimal.*`（含 `organizeTitle`） | 复算六语目录的 `agents.minimal` |
| 路由提示 | zh-CN／zh-TW 的 `composer.routing.miss`／`manualGenerate`／`useGenerate` 用「纯生成」口径 | 读六语 `workspace.json` 对应三键 |
| 需求文档面 | `docs/02-需求/` 仅有 1098 五件套 | 列目录 |

> 上表是开工前现读，按维护约定保留；实施后的验收读数见[方案验收](1100a-会话形态轴两值化与free直调链-方案验收.md)。

## 4. 需求拆解与工程交付项

### 4.1 需求条目

| 编号 | 需求 | 判定归属 | 状态 |
| --- | --- | --- | --- |
| R-01 | 协议元组、包内声明表、宿主白名单、领域联合收成 `analyze`／`create` 两值；`extract` 退场且不做别名归一 | A1–A4 | 已确认 |
| R-02 | 渲染层注册表删 `extract` 行，`minimal` 更名为 `free`；`free` 保持内部直调标记与唯一性；`PROTOCOL_MODE_IDS` 为协议两值加 `free` | A5／A6 | 已确认 |
| R-03 | 删除 `extract*` 输入提示位与回退链；预设 `inputHints` 同步为 `analyze*`；保留工作流计划步骤键 `extract` | A10 | 已确认 |
| R-04 | 六语 `desktop.json` 将 `agents.minimal.*` 改为 `agents.free.*`（留 `organize`／`toolTitle`，删 `organizeTitle`）；zh-CN／zh-TW 路由提示改「直接生成／直接產生」；零新键 | A9 | 已确认 |
| R-05 | 注册表自检补齐最低两枚可选形态、唯一非智能体直调行等约束；新增 T1 死名锁与 T2 表自检 | A6／A11 | 已确认 |
| R-06 | 历史会话偏好与工作区默认值不做迁移、不改写盘上值；旧值走既有 `stale` 降级链；不抬 `SCHEMA_VERSION` | A4／A5b | 已确认 |
| R-07 | 五件套、索引与门禁验证收口：`docs/README.md` 登记本目录并复算 md 计数，门禁脚本兼容带后缀需求号，工作树验证全绿 | A11＋文档面 | 已确认 |

### 4.2 工程交付项

| 编号 | 交付物 | 对应写点 | 完成判据所在 |
| --- | --- | --- | --- |
| E-01 | 协议两值元组、`AgentInputHints` 清理、声明表删 `extract` 行 | A1／A2／A10 | 方案验收 AC-01／AC-04／AC-07 |
| E-02 | 宿主白名单拒绝与领域联合收窄 | A3／A4 | 方案验收 AC-02／AC-06 |
| E-03 | 渲染层注册表、直调链命名、派生常量与表自检 | A5／A6／A7／A8 | 方案验收 AC-03／AC-05／AC-07 |
| E-04 | 会话偏好历史值走 `stale` 降级且不改写 | A5b | 方案验收 AC-06 |
| E-05 | 六语词条改名、删 `organizeTitle` 与路由提示改口 | A9 | 方案验收 AC-08 |
| E-06 | 预设 kits／presets 的 `inputHints` 同步与提示位回退链清理 | A10 | 方案验收 AC-07 |
| E-07 | 测试面迁移、`minimal-mode-gate` 改名 `free-mode-gate` 与 T1／T2 新锁 | A11 | 方案验收 AC-04／AC-05／AC-09 |
| E-08 | 五件套文档、README 索引与 md 计数、`check-five-piece` 后缀适配 | 文档面 | 方案验收 AC-10／AC-11 |

## 5. 已确认口径与待确认口径

已确认（本轮按最新裁定落地，不重开）：

1. 1099 D-09：不设兼容层、不做别名归一；`extract` 与 `minimal` 旧值不保留在协议或注册表。
2. 1099 D-18：`free` 只作渲染层内部直调链标记；`free` 行 `requiresPayload: false`、无 `emptyErrorKey`，空正向由 `runStartBlocker` 的 `emptyPrompt` 拦。
3. A9 口径：`agents.minimal.*` 改名 `agents.free.*`，留 `organize`／`toolTitle`，删 `organizeTitle`；路由三键只改中文两语；不改 `composer.agentSeat.generate`／`generateHint`。
4. 旧数据不迁移、不改写盘上值、不抬 `SCHEMA_VERSION`；不新增六语键。
5. 工作流计划步骤键 `extract` 与五员视觉骨架保留；`create` 的 `requiresPayload` 分裂另案登记，本批不顺手改。

待确认：无阻塞本批的未决项。后续批次依赖（不阻塞本批收口）：1102 身份单源与描述符投影、1101′ 座位／芯片呈现与引用直通、1100b 契约与入账文本同步；`create` 服务端／渲染层 `requiresPayload` 分裂按 1099 规划风险 R-2 另登缺陷。

## 6. 范围与非目标

在范围内：R-01…R-07 与写点 A1–A11、T1／T2、五件套与索引、门禁脚本对带后缀需求号的兼容。

明确不做：

1. 不改座位下拉末项文案、不改形态芯片显隐、不做可见交互重排（属 1101′ 签样面）。
2. 不落身份单源、描述符投影与路由词表迁移（属 1102）。
3. 不改 `AGENTS.md`、`docs/CONTRACTS.md`、`docs/REQUIREMENTS.md`、`docs/DESIGN-AGENTS-SKILLS.md`、`docs/news/**` 与 1099 两页（1100b／其他成员负责）。
4. 不改凭据面、审计闭键、MCP 四工具语义；不抬 `SCHEMA_VERSION`；不新增六语键。
5. 不顺手修改 `create` 渲染层 `requiresPayload: true` 与服务端 `false` 的分裂（1099 规划 R-2）。

## 7. 偏差与边界

1. **A9 与 1099 规划字面的差异（按最新裁定）**：1099 规划 §1.1 写「删除 `agents.minimal.*` 整节」，用户最新裁定为改名 `agents.free.*` 并保留 `organize`／`toolTitle`、仅删 `organizeTitle`；本批按最新裁定落地六语，方案评估 D-04 记录取舍。
2. **`check-five-piece` 的带后缀需求号适配**：门禁脚本原以 4 位纯数字匹配文档头需求号，无法承载 `1100a`；本批最小改动允许 4 位数字加一位小写后缀，并把索引计数号同样扩展到带后缀形制（实施方案 I-13）。
3. **允许保留的同名物**：`packages/harness-agent/src/preset-kit.ts` 的 `key: 'extract'`、`extractSystem`、`extractInstruction` 与模板 `{{steps.extract.parsed}}` 及其他预设的 `extractSystem` 保留；`host/src/main/prompt-organize.ts` 的 `extractJsonObject` 是无关 JSON 提取 helper，非死名。
4. **测试与脚本中的历史夹具**：`tier-axis-retired.test.ts` 的 `RETIRED` 名单未动；`host/tests/main/agent-plan-mode.test.ts`、`agent-loop-session-events.test.ts` 的 `stepsByMode.minimal`、`workspace-sync-conflict.test.ts` 与 `workspace-db-session-lock.test.ts` 的 `productMode: 'minimal'` 为不透明历史夹具；`scripts/lib/ai-doc-checks.mjs` 的 `INPUT_MODES` 仅用于 AGENT.md 输入形态错误提示，不在 A1–A11 写点内，保留并登记。
5. **工作树既有改动**：开工前工作树已有其他成员未提交改动；本批只改目标段落，未回退或覆盖既有 hunk；`docs/README.md` 的既有大段改动保留，仅增补本目录一行与 md 计数。
6. **行锚约定**：新增文档引用源码一律「路径 + 符号名」，不新增 `路径:行` 行号锚。
