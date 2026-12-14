# 1100a 会话形态轴两值化与free直调链 — 前端对接文档

| 项 | 值 |
| --- | --- |
| 需求号 | 1100a |
| 状态 | 已实施（2026-12-14；面向桌面端渲染层消费者） |
| 关联文档 | [需求清单](1100a-会话形态轴两值化与free直调链-需求清单.md) · [方案评估](1100a-会话形态轴两值化与free直调链-方案评估.md) · [实施方案](1100a-会话形态轴两值化与free直调链-实施方案.md) · [方案验收](1100a-会话形态轴两值化与free直调链-方案验收.md) |
| 适用版本 | 桌面端当前工作树；MCP 四工具与外部协议快照不变 |

## 1. 适用消费者与范围

| 消费者 | 位置 | 本需求带来的变化 |
| --- | --- | --- |
| 会话输入区 | `apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx`、`apps/desktop/src/renderer/src/workspace/composerModes.ts` | 可选形态只剩 `analyze`／`create`；`+` 菜单不出现 `free`；直调链工具位改用 `agents.free.toolTitle` 与 `agents.free.organize`，工具集合由 `FREE_SKILL_IDS` 约束 |
| 会话视图与座位 | `apps/desktop/src/renderer/src/components/WorkspaceView.tsx` | 直调工具判定改用 `isFreeSkillId`；水合仍走 `hydrateAgentMode` 与 `composerCanonicalMode`，旧形态值不做别名归一 |
| 会话偏好与设置默认形态 | `apps/desktop/src/renderer/src/services/agent-context-prefs.ts` | 旧 `extract`／`minimal` 偏好值查表 miss 落 `stale` 降级链，读侧不改写；`free` 不落会话记忆 |
| 六语界面 | `apps/desktop/src/renderer/src/locales/<locale>/{desktop,workspace}.json` | `agents.minimal.*` 改名 `agents.free.*`（删 `organizeTitle`）；zh-CN／zh-TW 路由三键改直接生成口径 |
| 外部 MCP 消费者 | 不适用 | `agents.*` 不对 MCP 暴露；MCP 四工具形状与快照不变 |

不在本文范围：1102 的描述符 `forms`／`sessionShape`／`routingKeywords` 投影、1101′ 的座位下拉末项文案与形态芯片显隐、引用直通交互。

## 2. 用户流程与权限

所有流程沿用既有登录门与权限档位，不新增匿名入口、角色条件或 IPC 通道；登录后工作区的输入、取消、重试与登出行为不变。

| 编号 | 流程／场景 | 前置 | 操作与可见结果 | 失败／恢复 |
| --- | --- | --- | --- | --- |
| FE-01 | 形态选择与切换 | 欢迎态或已有会话，未锁座 | 点「+」菜单只看到分析模式与创作指令两枚可选项；选择后 hero 徽章与输入框占位随之改口；`free` 不出现且不可选、不可默认 | 菜单打不开或表自检失败属实现缺陷；空资料／空创作指令由既有校验提示 |
| FE-02 | 直调链工具位 | 无智能体，当前形态为内部直调标记 `free` | 出图工具选择器仅含 `t2i`／`edit`；标题读 `agents.free.toolTitle`，整理按钮读 `agents.free.organize`；整理走既有开关与链路 | 空正向由 `runStartBlocker` 的 `emptyPrompt` 拦并提示 `workspace.draft.emptyBlocked`；链不完整按既有 `workspace.draft.chainBlocked` 提示 |
| FE-03 | 路由提示口径 | 输入未命中智能体或用户选择直接生成 | zh-CN 显示「未识别到匹配的智能体，按直接生成执行」等直接生成口径；zh-TW 显示对应直接產生口径；其他四语保持既有直接口径 | 不改 `composer.agentSeat.generate`／`generateHint` 的「直接生成（不归属智能体）」工具位口径 |
| FE-04 | 历史形态值回落 | 本机会话偏好或工作区默认形态存过 `extract`／`minimal` | 读侧按查表 miss 走 `stale` 降级链，回落到生效默认值 `create`；设置页沿用既有失效提示，不新增弹窗 | 读取路径不改写盘上值；用户重新选择后按新值正常写入一次 |
| FE-05 | 资料位切换与撤销 | 输入框已有正文 | 切到资料位、回切或点撤销条「撤销」时正文原样保留；撤销对称回到切前形态（N1 既有行为） | 本批不改交互；由 `workspace-view-seat-dom.test.tsx` 的 N1 用例守住 |

## 3. 契约表

| 编号 | 字段／入口 | 出处（路径 + 符号） | 渲染侧读取方式 | 兼容口径 |
| --- | --- | --- | --- | --- |
| FE-06 | 协议形态闭集 | `packages/harness-protocol/src/index.ts` 的 `AGENT_RUN_MODES`、`AgentRunInputMode` | 经 `@desktop/shared/ipc` 透传；渲染层 `composerWireMode`／`composerSubmitWireMode` 只返回 `analyze`／`create` | 恰两值；`extract`／`minimal`／`free` 均不在元组，历史值与未知值不设别名 |
| FE-07 | 输入提示位 | `packages/harness-protocol/src/index.ts` 的 `AgentInputHints` | 渲染层 `composerModes.ts` 的 `placeholderHints`／`emptyErrorHints` 读取 `analyze*`／`instructionPlaceholder`；无 `extract*` 回退链 | 字段只留 `createLabel?`、`instructionPlaceholder?`、`analyzeLabel?`、`analyzePlaceholder?`、`analyzeEmptyError?`；旧字段已删 |
| FE-08 | 渲染层注册表 | `apps/desktop/src/renderer/src/workspace/composerModes.ts` 的 `COMPOSER_MODES`、`COMPOSER_MODE_MIN_COUNT`、`PROTOCOL_MODE_IDS`、`composerModeTableProblem` | `InternalComposerMode = 'free'`；`ComposerModeId = AgentFormMode \| 'free'`；`PROTOCOL_MODE_IDS` 为 `['analyze', 'create', 'free']` | 三行注册表：`analyze`／`create` 可选可默认，`free` 为 `runsAgent: false`、`selectable: false`、`defaultable: false`、`requiresPayload: false`、无 `emptyErrorKey`；`COMPOSER_MODE_MIN_COUNT = 2` |
| FE-09 | 直调链 helper | `apps/desktop/src/renderer/src/workspace/composerMode.ts` 的 `FREE_SKILL_IDS`、`FreeSkillId`、`isFreeSkillId`、`composeFreePrompt`、`composeFreeNegative` | `WorkspaceComposer.tsx` 的 `freeTool` 取 `FreeSkillId`；工具位标签与整理按钮读 `agents.free.*` | 旧 `MINIMAL_*`／`composeMinimal*`／`minimalTool` 名已删；叠加逻辑保持 |
| FE-10 | 决策链值域 | `apps/desktop/src/renderer/src/workspace/promptDraft.ts` 的 `CHAIN_MODES` 与 `composerModes.ts` 的 `chainableComposerModeIds` | `CHAIN_MODES` 由注册表派生（可选行加内部直调标记），不手抄 | `extract`／`minimal` 不在链值域，携带即抛「决策链不完整」；`free` 可作内部直调链形态 |
| FE-11 | 会话偏好存储 | `apps/desktop/src/renderer/src/services/agent-context-prefs.ts` 的 `readAgentContext`、`resolveEffectiveMode`、`readWorkspaceDefaultMode`、`writeAgentContext`、`writeWorkspaceDefaultMode` | 读取经 `composerCanonicalMode` 查表；未知或旧值落 `stale` 并回落到会话 > 工作区 > 内置 > 表首项的下一层 | 存储键 `session.<sessionId>`／`ws.<workspaceId>` 形状不变；读取不写盘、不改写旧值；写侧对表外值与不可默认值直接 no-op；不抬 `SCHEMA_VERSION` |
| FE-12 | 领域消息形态 | `packages/harness-domain/src/types/workspace.ts` 的 `WorkspaceAgentMessageDoc.mode` | 类型联合收为 `'analyze' \| 'create'`；旧文档行保留历史字符串并按不透明历史值读出 | 不改写盘上值；读不出形态按「未记忆」处理 |
| FE-13 | 六语词条与路由提示 | 六语 `apps/desktop/src/renderer/src/locales/<locale>/desktop.json` 的 `agents.free`；zh-CN／zh-TW `workspace.json` 的 `composer.routing.miss`／`manualGenerate`／`useGenerate` | 组件通过既有 `t(...)` 读取 `agents.free.toolTitle`／`agents.free.organize`；路由提示直接取三键 | `agents.minimal` 与 `agents.free.organizeTitle` 已删；不新增六语键；`composer.agentSeat.generate`／`generateHint` 不变 |

## 4. 交互反馈

| 场景 | 用户可见反馈 | 不变量／禁止项 |
| --- | --- | --- |
| 形态切换成功 | hero 徽章与输入框占位按新形态更新；资料位切换时撤销条播报形态名并保留正文 | 不允许清空正文；不允许把 `free` 显示为用户可选形态或默认形态 |
| 无智能体直调链整理／生成 | 工具标题为 `agents.free.toolTitle` 加工具名；整理按钮为 `agents.free.organize` | 不允许向 `agents:run` 发送 `free`；整理开关仍走本地偏好 |
| 空正向提交 | 走 `runStartBlocker` 的 `emptyPrompt`，提示 `workspace.draft.emptyBlocked` | 不允许落到 `create` 形态的创作指令空错误位；`free` 行不得新增 `emptyErrorKey` |
| 旧偏好或旧工作区默认值 | 读侧回落到生效默认值（内置默认 `create`），设置面沿用既有 `stale` 提示 | 不允许静默归一为 `analyze`；不允许回写盘上旧值；不新增弹窗或提示键 |
| 历史值或未知形态发往宿主 | 宿主返回既有「运行输入形态不合法」错误，由既有失败提示路径显示 | 不允许别名重试、二次改写或静默降级为其他形态 |
| 加载、超时、重试、重复提交、会话失效 | 沿用既有桌面端提交锁、取消与会话恢复逻辑，本批无新增状态或新视觉类 | 不新增加载态／错误码；既有 seed／replay 禁令牌锁保持 |
| 撤销与失败恢复 | 撤销条「撤销」对称回到切前形态，正文与形态均恢复 | 不允许撤销后丢失正文或回到 `extract`／`minimal` |

## 5. 端侧差异与验证

1. 桌面端是唯一消费者；MCP 面不暴露 `agents.*`，四工具快照不变；无移动端或管理端改动。
2. 六语差异：改名后 `agents.free.organize`／`agents.free.toolTitle` 六语均有本地化文案；zh-CN／zh-TW 路由提示改为直接生成口径，de-DE／en-US／ja-JP／ko-KR 路由提示已是直接口径不改；`workspace.json` 与 `desktop.json` 均零新增键。
3. 可访问性：工具位 `aria-label` 与下拉选项继续沿用现有 ARIA 属性，仅文案键换成 `agents.free.*`；不新增控件，不改 DOM 结构与样式类名。

验证映射（与方案验收同轴）：

| 编号 | 判据 | 对应 AC | 证据 |
| --- | --- | --- | --- |
| FE-14 | 渲染层注册表无 `extract`／`minimal` 旧行，`free` 唯一且不可选不可默认，表自检通过 | AC-03／AC-05 | `free-mode-gate.test.ts` T1／T2；全量桌面测试 RC=0 |
| FE-15 | 生产源码旧名零残留（仅计划步骤键豁免），六语词条改名且零新键，路由文案为直接生成口径 | AC-04／AC-08 | `free-mode-gate.test.ts` T1 死名锁；`locale-mode-terms.test.ts`；全量桌面测试 RC=0 |
| FE-16 | 欢迎态座位不误锁、路由投影出现、N1 资料位回切与撤销保留正文、隐藏行注入不入用户面 | AC-09 | `workspace-view-seat-dom.test.tsx`、`workspace-view-hydrate-send-dom.test.tsx`、`composer-mode-menu-dom.test.tsx`、`composer-mode-inject-dom.test.tsx`；全量桌面测试 RC=0 |
| FE-17 | 宿主拒绝历史与未知形态、旧偏好只降级不改写、空正向走 `emptyPrompt` | AC-02／AC-06／AC-07 | `harness-agent-run-mode.test.ts`、`agent-context-prefs.test.ts`、`composer-mode.test.ts`；全量测试 RC=0 |
