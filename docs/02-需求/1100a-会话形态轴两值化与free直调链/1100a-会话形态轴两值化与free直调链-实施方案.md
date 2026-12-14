# 1100a 会话形态轴两值化与free直调链 — 实施方案

| 项 | 值 |
| --- | --- |
| 需求号 | 1100a |
| 状态 | 已实施（2026-12-14；实际检查结果见[方案验收](1100a-会话形态轴两值化与free直调链-方案验收.md)） |
| 关联文档 | [需求清单](1100a-会话形态轴两值化与free直调链-需求清单.md) · [方案评估](1100a-会话形态轴两值化与free直调链-方案评估.md) · [方案验收](1100a-会话形态轴两值化与free直调链-方案验收.md) · [前端对接文档](1100a-会话形态轴两值化与free直调链-前端对接文档.md) |
| 落地范围 | 需求清单 R-01…R-07；方案评估 D-01…D-06；写点 A1–A11 与 T1／T2 |

## 1. 目标与交付物

把形态轴收敛为协议两值并删除 `extract` 形态：协议元组、包内声明表、宿主白名单、领域联合与渲染层注册表同步；渲染层直调标记由 `minimal` 更名为 `free` 且保持内部唯一非智能体行；删除 `extract*` 输入提示位与回退链；六语称谓与路由提示按最新裁定改口；补齐表自检、T1 死名锁与 T2 回归锁；交付本目录五件套并更新索引。边界与不做事项见[需求清单](1100a-会话形态轴两值化与free直调链-需求清单.md) §6。

## 2. 领域与责任

| 层／归属 | 单源或责任 | 不变量 |
| --- | --- | --- |
| 协议层 | `packages/harness-protocol/src/index.ts` 的 `AGENT_RUN_MODES`、`AgentRunInputMode`、`AgentInputHints` | 协议形态闭集恰两值；提示位不含 `extract*`；`free` 不入元组 |
| 智能体包 | `packages/harness-agent/src/run-modes.ts` 的 `AGENT_RUN_MODE_SPECS` 与 `agentRunModeTableProblem` | 声明表形态集与协议元组同集，无 `extract` 行 |
| 宿主边界 | `host/src/main/bindings/ipc/agent-ipc.ts` 的 `VALID_MODES` | 白名单由 `AGENT_RUN_MODES` 派生；非法形态（含历史值）拒绝且不触达执行器 |
| 领域类型 | `packages/harness-domain/src/types/workspace.ts` 的 `WorkspaceAgentMessageDoc.mode` | 类型联合只含两值；旧文档行读取不改写 |
| 渲染层注册表 | `apps/desktop/src/renderer/src/workspace/composerModes.ts` 的 `COMPOSER_MODES`、`PROTOCOL_MODE_IDS`、`composerModeTableProblem` | `free` 是唯一非智能体直调行；不可选不可默认；表自检通过 |
| 直调链与偏好 | `apps/desktop/src/renderer/src/workspace/composerMode.ts`、`services/agent-context-prefs.ts` | 直调链 helper 用 `FREE_*`／`composeFree*`；旧偏好值只降级不改写 |
| 预设与词条 | `packages/harness-agent/src/*-preset-kit.ts`、`presets/{ecommerce,food,furniture}.ts`、六语 `desktop.json`／`workspace.json` | 预设提示用 `analyze*`；六语零新键、只改名／改文案 |
| 派生与测试 | `apps/desktop/src/renderer/src/workspace/promptDraft.ts`、`apps/desktop/tests/renderer/free-mode-gate.test.ts` | `CHAIN_MODES` 由表派生；T1／T2 与既有注入／禁令牌锁保持有效 |

## 3. 用户与系统流程

| 场景 | 前置 | 动作 | 状态变化与用户反馈 | 失败／恢复或终态 |
| --- | --- | --- | --- | --- |
| 正常选择形态并发送 | 渲染层注册表可用 | 用户在「+」菜单选 `analyze` 或 `create`；发送 | 行程取 `composerSubmitWireMode` 为 `analyze`／`create`；徽章与占位随形态变化 | 空资料／空创作指令分别走既有 `emptyErrorHints` 与 `runStartBlocker` 提示 |
| 无智能体直调链 | 当前无智能体，直调标记为 `free` | 用户在出图工具位选择 `t2i`／`edit`，点整理或直接生成 | 工具标题读 `agents.free.toolTitle`；整理按钮读 `agents.free.organize`；直调链不进入 `agents:run` | 空正向由 `runStartBlocker` 的 `emptyPrompt` 拦，走 `workspace.draft.emptyBlocked`，不落 `create` 的创作指令错误位 |
| 历史偏好值读取 | 会话偏好存过 `extract` 或工作区默认值存过历史值 | 打开会话或设置页读取默认形态 | 查表 miss，走既有 `stale` 降级链（会话 > 工作区 > 内置），落 `BUILTIN_DEFAULT_MODE`（`create`）并保留既有失效提示 | 读取路径不写盘、不改写旧值；用户改选后按新值写入一次 |
| 发送历史或未知形态 | 旧客户端或异常调用传入 `extract`／`minimal`／`free`／未知值 | 调用 `agents:run` 入口 | 宿主 `VALID_MODES` 判不通过，抛既有错误「运行输入形态不合法」，不触达执行器 | 无自动改写、无兼容重试；调用方按既有错误处理路径反馈 |
| 资料位切换与撤销 | 输入框已有正文 | 切到资料位再回切，或点撤销条的「撤销」 | 形态切换不销毁正文；撤销对称回到切前形态，正文原样在场 | 既有 N1 行为由真挂载用例守住，本批不改交互 |
| 表单自检与旧名扫描 | 开发者改动注册表或源码 | 跑 `composerModeTableProblem()` 与 `free-mode-gate.test.ts` | 表自检返回 `undefined`；生产源码旧名零命中（计划步骤键豁免） | 自检失败或死名命中即测试红，阻止回归 |

## 4. 契约与数据

1. **协议**：`AGENT_RUN_MODES = ['analyze', 'create'] as const`；`AgentRunInputMode` 由元组派生。`AgentInputHints` 只保留 `createLabel?`、`instructionPlaceholder?`、`analyzeLabel?`、`analyzePlaceholder?`、`analyzeEmptyError?`；删除 `extractLabel`／`extractPlaceholder`／`extractEmptyError` 及历史注释。
2. **宿主**：`host/src/main/bindings/ipc/agent-ipc.ts` 的 `VALID_MODES = new Set<string>(AGENT_RUN_MODES)`；删除 `normalizeRunInput` 及 `extract` 归一腿；调用点直接传 `input as AgentRunInput`；白名单失败抛既有错误串。
3. **领域**：`WorkspaceAgentMessageDoc.mode: 'analyze' | 'create'`；旧文档行可能残留历史字符串，读路径按不透明历史值保留、不改写盘上值，读不出形态按「未记忆」处理。
4. **渲染层**：`InternalComposerMode = 'free'`；`ComposerModeId = AgentFormMode | InternalComposerMode`；`PROTOCOL_MODE_IDS = [...AGENT_RUN_MODES, 'free']`；`COMPOSER_MODES` 三行 `analyze`／`create`／`free`，其中 `free` 为 `runsAgent: false`、`selectable: false`、`defaultable: false`、`requiresPayload: false`、无 `emptyErrorKey`；`wireMode` 为 `'analyze'` 或 `'create'`。删除 `normalizesTo` 及别名分支；`composerModeTableProblem()` 校验唯一行、协议值命中、最低可选数、唯一非智能体行与内置默认可默认性。
5. **直调链与派生**：`FREE_SKILL_IDS = ['t2i', 'edit'] as const`、`FreeSkillId`、`isFreeSkillId`、`composeFreePrompt`、`composeFreeNegative`；`composerDirectModeId()` 返回 `free`；`chainableComposerModeIds()` 由表派生；`promptDraft.ts` 的 `CHAIN_MODES` 继续由 `chainableComposerModeIds()` 派生，零语义改动。
6. **偏好存储**：命名空间与键形制不变（`soforge.agentRunContext` 的 `session.<sessionId>`、`ws.<workspaceId>`）；`readAgentContext`／`resolveEffectiveMode`／`readWorkspaceDefaultMode` 仅做查表与降级，不产生写盘；`writeAgentContext`／`writeWorkspaceDefaultMode` 对表外值直接返回且无副作用；不抬 `SCHEMA_VERSION`。
7. **词条**：六语 `apps/desktop/src/renderer/src/locales/<locale>/desktop.json` 中 `agents.minimal.*` → `agents.free.*`，保留 `organize`／`toolTitle`，删除 `organizeTitle`；zh-CN／zh-TW 的 `workspace.json` 中 `composer.routing.miss`／`manualGenerate`／`useGenerate` 改直接生成口径；其他四语路由文案已是直接口径不改；`composer.agentSeat.generate`／`generateHint` 不改；不新增键。
8. **MCP 与安全面**：四工具快照不变；凭据面、审计闭键不改；本批无新 IPC 通道或错误码。

## 5. 实施步骤

| 编号 | 对应写点 | 层／文件 | 改动 | 完成判据 |
| --- | --- | --- | --- | --- |
| I-01 | A1／A10（协议面） | `packages/harness-protocol/src/index.ts` | `AGENT_RUN_MODES` 收成 `['analyze', 'create']`；`AgentInputHints` 删 `extract*` 字段与历史注释 | 协议元组两值；类型检查通过；无 `extract*` 字段 |
| I-02 | A2 | `packages/harness-agent/src/run-modes.ts` | 删除 `mode: 'extract'` 行与旧说明，保留 `agentRunModeTableProblem()` 与表同集校验 | `AGENT_RUN_MODE_SPECS` 只剩两行，表自检通过 |
| I-03 | A3 | `host/src/main/bindings/ipc/agent-ipc.ts` | `VALID_MODES` 由 `AGENT_RUN_MODES` 派生；删除 `normalizeRunInput`；非法形态抛「运行输入形态不合法」 | `extract`／`minimal`／`free`／未知值被拒且执行器调用数 0 |
| I-04 | A4 | `packages/harness-domain/src/types/workspace.ts` | `mode` 联合收成 `'analyze' \| 'create'`，注释说明旧文档行不透明、不改写 | 类型检查通过；旧文档夹具读取不变写 |
| I-05 | A5／A6 | `apps/desktop/src/renderer/src/workspace/composerModes.ts` | 删 `extract` 行与 `normalizesTo`／别名分支；`minimal` 改名 `free`；`InternalComposerMode = 'free'`；`PROTOCOL_MODE_IDS` 派生；表自检保留唯一非智能体行、最低两枚可选形态、`COMPOSER_MODE_MIN_COUNT = 2` | 注册表三行；`composerModeOf('extract'／'minimal')` 为 `null`；`composerModeTableProblem()` 为 `undefined` |
| I-06 | A5b | `apps/desktop/src/renderer/src/services/agent-context-prefs.ts` | 删 `extract → analyze` 别名归一；旧偏好值走 `stale` 降级链且不写盘；注释对齐 1099 D-09 | 旧值读回落 `BUILTIN_DEFAULT_MODE` 且写入数为 0；写侧拒绝表外值 |
| I-07 | A7 | `apps/desktop/src/renderer/src/workspace/composerMode.ts` | `MINIMAL_SKILL_IDS`→`FREE_SKILL_IDS`、`MinimalSkillId`→`FreeSkillId`、`isMinimalSkillId`→`isFreeSkillId`、`composeMinimalPrompt`→`composeFreePrompt`、`composeMinimalNegative`→`composeFreeNegative`；注释改自由模式链路；叠加逻辑保持；`free` 行无 `emptyErrorKey` | 旧名零残留；`FREE_SKILL_IDS` 为 `['t2i', 'edit']`；组合提示词断言不变 |
| I-08 | A8 | `apps/desktop/src/renderer/src/workspace/promptDraft.ts` | 仅核对 `CHAIN_MODES` 派生与无 `'minimal'` 残留，不改语义与分支 | `CHAIN_MODES` 等于 `chainableComposerModeIds()`；旧值链抛「决策链不完整」 |
| I-09 | A9 | 六语 `locales/<locale>/desktop.json` 与 `workspace.json` | `agents.minimal.*` → `agents.free.*`（留 `organize`／`toolTitle`、删 `organizeTitle`）；zh-CN／zh-TW 路由三键改直接生成口径；不改 `agentSeat.generate`／`generateHint` | 六语键存在性用例通过；新增键面无交集 |
| I-10 | A10 | `packages/harness-agent/src/{commerce,menu,furniture}-preset-kit.ts`、`presets/{ecommerce,food,furniture}.ts`、`composerModes.ts` | 预设 `inputHints` 删 `extract*` 并同步 `analyze*`；渲染层 `placeholderHints`／`emptyErrorHints` 删 `extract*`；计划步骤键 `key: 'extract'`、`extractSystem`、`extractInstruction`、`{{steps.extract.parsed}}` 保留 | 提示位回退链三分支消失；预设 hints 断言改为 `analyze*` 且绿 |
| I-11 | A11 | `apps/desktop/tests/{renderer,domain}`、`host/tests`、`packages/harness-agent/test`、`core/tests` | `minimal-mode-gate.test.ts` 改名 `free-mode-gate.test.ts`；同步称谓、旧形态臂与历史夹具；保留 seed／replay 禁令牌锁与 `tier-axis-retired` 的 `RETIRED`；新增 T1 死名锁与 T2 表自检 | 全量测试通过；T1 生产源码旧名零残留；T2 计数与唯一性断言通过 |
| I-12 | 文档面 | `docs/02-需求/1100a-会话形态轴两值化与free直调链/`、`docs/README.md` | 建五件套；README 增加本目录行并按 `find docs -name '*.md' \| wc -l` 复算更新总 md 计数与 02-需求 分项 | `check-five-piece` 与索引链接检查通过；README 既有并行改动保留 |
| I-13 | 门禁面 | `scripts/check-five-piece.mjs` | 需求号匹配支持 4 位数字加一位小写后缀（`1100a`）；索引重复计数同样接受后缀 | 五件套门禁绿；不放松名称、H1、互链、编号闭环检查 |
| I-14 | 验证面 | 仓根命令 | 依次执行 `npm run typecheck`、`npm test --workspaces --if-present`、`node scripts/check-package-boundaries.mjs`、`node scripts/contract-snapshot.mjs --check`、`npm run check:docs`、`npm run build`、`npm run smoke:desktop` | 各命令退出码与读数记入[方案验收](1100a-会话形态轴两值化与free直调链-方案验收.md) |

## 6. 发布与恢复

本批无数据库结构变更、无配置格式变更、无迁移脚本；不改 `SCHEMA_VERSION`。发布门为 I-14 各检查通过。由于协议形态值与内部 `free` 标记是源码级闭集变更，回滚方式是整批回退代码与文档；用户盘上已存的历史偏好值未被改写，回滚后旧版本仍能按自身规则读取，无需恢复数据。发布后观察点为：发送形态只出现 `analyze`／`create`、无智能体直调链不产生 `agents:run` 调用、六语界面出现 `agents.free.*` 文案且不再出现「极简模式」「纯生成」。

## 7. 未决与偏差

1. **A9 偏差**：按用户最新裁定把 `agents.minimal.*` 改名 `agents.free.*` 并保留 `organize`／`toolTitle`、删 `organizeTitle`，不同于 1099 规划「删除整节」的字面；详见[方案评估](1100a-会话形态轴两值化与free直调链-方案评估.md) D-04。
2. **门禁适配偏差**：`scripts/check-five-piece.mjs` 原先只认 4 位纯数字需求号，本批为 `1100a` 增加一位小写后缀支持（I-13），不改变其他五件套规则。
3. **未顺手修**：`create` 服务端／渲染层 `requiresPayload` 分裂（1099 规划 R-2）未改；`scripts/lib/ai-doc-checks.mjs` 的 `INPUT_MODES` 旧词表仅用于错误提示文本，未在 A1–A11 写点内，保留并登记。
4. **后续批**：1102、1101′、1100b 未开始；本批不做座位末项文案、芯片显隐、身份单源与引用直通交互。
5. **工作树**：本批不执行 commit／stage／push／publish／deploy；共享工作树既有未提交改动保留。
