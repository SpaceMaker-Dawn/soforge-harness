# 1127 AI-Harness目标态重塑与桌面落地 — 前端对接文档

| 项 | 值 |
| --- | --- |
| 需求号 | 1127 |
| 名称 | AI-Harness目标态重塑与桌面落地 |
| 状态 | **实施中**（2026-12-18；面向桌面端渲染层与 preload 桥的消费方） |
| 关联文档 | [需求清单](1127-AI-Harness目标态重塑与桌面落地-需求清单.md) · [方案评估](1127-AI-Harness目标态重塑与桌面落地-方案评估.md) · [实施方案](1127-AI-Harness目标态重塑与桌面落地-实施方案.md) · [方案验收](1127-AI-Harness目标态重塑与桌面落地-方案验收.md) |
| 适用版本 | 桌面端工作树（Electron 45.4.1＋React 19）；MCP 四工具与外部协议快照不变；无移动端改动 |

## 1. 适用消费者与范围

| 消费者 | 位置 | 本批改动 |
| --- | --- | --- |
| 会话输入区 | `apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx` | 新增启动前预算提示位（只提示，不禁用提交） |
| 会话流长任务卡 | `apps/desktop/src/renderer/src/components/workspace/SessionLongTaskCard.tsx`、`WorkspaceView.tsx`、`WorkspaceThread.tsx`、`WorkspaceAgentCard.tsx` | 终态交付摘要区＋逐单元结论；compact 不变；数据仍只读 `SessionProjection.longTask` |
| 设置中心「Agent 预设」 | `apps/desktop/src/renderer/src/components/settings/SettingsAgentPresetsPanel.tsx` | 新增目录预设管理：来源／启停／信任／不可用原因／根路径开关 |
| 设置中心「技能管理」／原「子智能体」入口 | `apps/desktop/src/renderer/src/components/settings/SettingsSubagentsPanel.tsx`、`SettingsScreen.tsx` | 8 枚资产角色改为 Skill 包入口；不再称「子智能体」；座位只剩 7 枚 dedicated 预设 |
| 桥接层 | `apps/desktop/src/preload/index.ts`、`apps/desktop/src/renderer/src/services/desktop.ts`、`packages/harness-protocol/src/desktop-ipc.ts` | 新通道：`agents:budget-estimate`、`preset:*` 6 条；`agents:run-limits`（B2 调度） |
| 既有技能包管理 | `SkillPackagesSection.tsx` | 通道与 `SkillPackageDescriptor` 12 键／`SkillRootDescriptor` 5 键 DTO 不变；来源切到 `ctx.packages` |

**不变项**：长任务四键与默认值；`report_unit` 的 required `key,status`；`SessionProjection.longTask` 既有六键（`known`／`units`／`total`／`done`／`currentKey`／`derivedFromSeq`）与单元 `key`／`title`／`status`；MCP 四工具；`skill:*` 通道载荷；`AgentPresetDescriptor` 既有投影字段。

## 2. 用户流程与权限

### FE-01 长任务终态摘要

1. 会话流长任务卡读到投影 `known:true` 且 `total > 0`，全部单元处于 `done`／`skipped`／`failed`（终态）时，在既有进度区后渲染 `data-testid="long-task-summary"`。
2. 每单元一行：状态词（`workspace.longTask.status.<status>`）＋标题（`title || key`）＋结论 `data-testid="long-task-unit-conclusion"`（只有 `conclusion` 非空时渲染；不在场不占位、不渲染空 span、不伪造结论）。
3. `compact === true`（运行中内联条）不渲染摘要区；非终态不渲染；`known:false` 整卡不渲染；空账本显示既有空态。
4. 进度条／计数仍用 `longTaskPercentOf` 与 `done/total`，摘要区不新增计数真值。

### FE-02 启动前预算提示

1. 用户选好预设并输入文本后，渲染层调用 `window.soforgeDesktop.agentsBudgetEstimate({ presetId, input })`（`input` 与 `agentsRun` 同形）。
2. 可估算时显示「预计 N 字符 ≈ U 个交付单元（本预设预算 M 轮 × K 字/单元＝L 字符）」；`problem` 非空时追加越界提示；退化时只展示策略上限（`budgetLimitChars`／`maxTurns`／`unitChars`）。
3. 提示不阻断提交：提交按钮、Enter 发送、草稿转换等既有流程不因 `problem` 禁用；`exit_plan_mode` 服务端预检仍是唯一强制点。
4. 估算调用失败（IPC 错误／旧预加载缺方法）不阻塞发送：隐藏提示按既有流程提交；错误不弹阻断框。

### FE-03 目录预设管理与信任

1. 「Agent 预设」页读 `presetListPackages(userId)` 与 `presetRoots(userId)`；每包显示名称／来源／启停／信任态／`unavailableReason`（有则显示，不伪造原因）。
2. 非内置包可启停；可执行包未信任时启用先弹确认并调用 `presetConfirmTrust(userId, id, hash)`；已信任可撤销（`presetRevokeTrust`）；确认／撤销成功后重读列表；失败显示错误原话。
3. custom／user 根可改路径／显式启用（project 根只读）；根操作后重读 `presetRoots` 与列表；开启根不自动信任可执行包。
4. 内置 7 枚预设在卡片网格中展示，但不提供目录启停／信任操作；坏包／被禁用包不消失，显示不可用原因，不可落座。

### FE-04 座位与技能面

1. 座位下拉与设置页「Agent 预设」只列 7 枚 dedicated 预设（`agent-script`／`agent-storyboard`／`agent-artist`／`agent-retail-ops`／`agent-video-blogger`／`agent-ad-creative`／`agent-novelist`）；原 8 枚资产角色不再出现在座位或预设管理。
2. 技能管理／技能包面列出 8 枚角色 Skill（`kind: skill`，无 `tool` 键）；它们由 `skill_load` 装载，不拥有独立运行或座位；界面不得把它们称作「智能体」或「子智能体」。
3. 若当前会话曾绑定已退场资产预设 id（老档案），按既有失效路径回落／提示不可用；不在本批新增旧 id 别名。

### FE-05 权限与账号

- 目录预设信任确认／撤销走宿主 IPC 并落 `presets.trust` 审计行；调用第一参 `userId` 与现有 `skill:*` 通道同口径；未登录／无权限按既有错误形状返回。
- 预算估算只读当前用户可选的预设；未知 presetId 返回 `invalid_arguments`；不泄露其他账号的模型／密钥。
- 长任务摘要只读当前会话投影；不跨会话读取。

## 3. 契约表

| 通道／字段 | 形状 | 消费点 |
| --- | --- | --- |
| `IPC.agentsBudgetEstimate = 'agents:budget-estimate'` | 入参 `AgentBudgetEstimateParams = { presetId: string; input: AgentRunInput }`；出参 `IpcResult<LongTaskBudgetEstimate>` | `WorkspaceComposer.tsx` |
| `LongTaskBudgetEstimate` | `{ estimatedTotalChars: number\|null; maxTurns: number; unitChars: number; budgetLimitChars: number; estimatedUnits: number\|null; problem: string\|null; degraded: 'no-long-task'\|'empty-input'\|'estimate-unavailable'\|null }` | 预算提示位 |
| `IPC.agentsRunLimits = 'agents:run-limits'` | 出参 `IpcResult<RunLimits>`；`RunLimits = { maxOccupiedPerAccount: number; maxQueuedPerAccount: number }` | 调度/设置只读面（本批只增通道，不改既有提交） |
| `IPC.presetListPackages = 'preset:list-packages'` | 入参 `userId: string`；出参 `IpcResult<PresetPackageDescriptor[]>` | `SettingsAgentPresetsPanel.tsx` |
| `IPC.presetRoots = 'preset:roots'` | 入参 `userId`；出参 `IpcResult<PresetRootDescriptor[]>` | 同上 |
| `IPC.presetSetRoot = 'preset:set-root'` | 入参 `userId, source: PresetRootSource, patch: PresetRootPatch`；出参 `IpcResult<PresetRootDescriptor[]>` | 根设置 |
| `IPC.presetSetPackageEnabled = 'preset:set-package-enabled'` | 入参 `userId, id, enabled`；出参 `IpcResult<PresetPackageDescriptor[]>` | 包启停 |
| `IPC.presetConfirmTrust = 'preset:trust-confirm'` | 入参 `userId, id, hash`；出参 `IpcResult<PresetPackageDescriptor[]>` | 信任确认 |
| `IPC.presetRevokeTrust = 'preset:trust-revoke'` | 入参 `userId, id`；出参 `IpcResult<PresetPackageDescriptor[]>` | 撤销信任 |
| `PresetPackageDescriptor`（15 键） | `id`, `name`, `description`, `version`, `source: 'builtin'\|'project'\|'custom'\|'user'`, `path`, `enabled`, `executable`, `trusted`, `hash`, `resourceCount`, `editable`, `longTask?`, `unavailableReason?`, `error?` | 目录预设卡片 |
| `PresetRootDescriptor`（6 键） | `source: 'project'\|'custom'\|'user'`, `path`, `enabled`, `editable`, `exists`, `packageCount` | 根设置 |
| `SessionProjection.longTask.units[]` | 既有 `key`／`title`／`status` 只增 `conclusion?: string` | `SessionLongTaskCard.tsx` |
| `report_unit` 入参 | 既有 `key`（required）＋`status`（required）＋`title?` 只增 `conclusion?`（string，≤200 字；空串／空白视为不提供） | 模型工具声明（只读消费者无直接调用） |

**不做**：不改 `SkillPackageDescriptor`／`SkillRootDescriptor` DTO；不在 B1 把 `kind`／`unavailableReason`／`version` 透进 `skill:*` 响应；不改 MCP；不在前端本地计算预算或结论。

## 4. 交互反馈

| 状态 | 行为 |
| --- | --- |
| 预算估算加载中 | 不阻塞输入／发送；提示位可保持上一结果或隐藏，不显示假数字 |
| 预算估算正常 | 显示估算＋上限；`problem` 非空时追加明确越界提示，语气提示性，提交仍可用 |
| 预算退化 | 只显示上限（默认 24×1200＝28800 字符），不显示估算数字／不伪造单元数 |
| 预算调用失败／桥缺失 | 静默降级不阻断；不得因提示请求失败而禁用提交 |
| 摘要区非终态／无结论／compact | 不渲染摘要区／不渲染结论 span／不渲染摘要区；保持既有进度卡布局 |
| 目录预设加载中／空 | 既有加载态；无目录包时显示空态，不把 7 枚内置预设冒充为目录包 |
| 预设冲突／坏包／未信任 | 显示 `unavailableReason` 原话；不可用包不可落座；可执行未信任启用给出明确信任提示 |
| 信任确认取消／失败 | 不改变信任态；失败展示错误原话；重读列表 |
| 资产预设旧会话 | 按既有不可用／回落逻辑处理；不新增旧 id 兼容视图 |

## 5. 端侧差异与验证

- **端侧差异**：本批只改桌面端（Electron 渲染层＋preload＋宿主 IPC）；`core/` 仅复用既有协议数据层；Web 预览无桌面桥时新通道降级（不出现预算提示／目录预设管理入口按既有桥检测隐藏）；`apps/phone` 不消费本批新通道。
- **浏览器／真机验收场景**：
  - `1320×860` 与 `1024×700` 下，长任务终态卡摘要区在视口内、无横向溢出、逐单元结论与投影一致；运行中 compact 不出现摘要区。
  - composer 在「可估算／越界提示／退化」三态下提示位可见且提交按钮可用；窄视口不挤压发送键。
  - 设置中心「Agent 预设」：7 枚内置可见；坏包／未启用包显示原因；可执行包信任确认／撤销后状态翻面；根切换后列表刷新。
  - 座位与技能面：座位 7 项；8 枚角色 Skill 可在技能面看到；文案无「子智能体」。
- **验证方式**：DOM 用例（`long-task-card-dom.test.tsx`、`workspace-composer-budget.test.tsx`、`settings-agent-presets-dom.test.tsx`、`settings-subagents-dom.test.tsx` 等）＋类型检查＋构建＋`smoke:desktop`＋两视口真机走查；未执行的真实模型链与在线出图在方案验收单列。
