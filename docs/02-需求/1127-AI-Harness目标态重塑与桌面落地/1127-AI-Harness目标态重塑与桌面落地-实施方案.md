# 1127 AI-Harness目标态重塑与桌面落地 — 实施方案

| 项 | 值 |
| --- | --- |
| 需求号 | 1127 |
| 名称 | AI-Harness目标态重塑与桌面落地 |
| 状态 | **实施中**（2026-12-18：用户已授权；B1→B2→B3 落码与文档收口在飞，读数回填[方案验收](1127-AI-Harness目标态重塑与桌面落地-方案验收.md)） |
| 关联文档 | [需求清单](1127-AI-Harness目标态重塑与桌面落地-需求清单.md) · [方案评估](1127-AI-Harness目标态重塑与桌面落地-方案评估.md) · [方案验收](1127-AI-Harness目标态重塑与桌面落地-方案验收.md) · [前端对接文档](1127-AI-Harness目标态重塑与桌面落地-前端对接文档.md) |
| 上游依据 | 需求清单 §4 的 `R-01`…`R-13` · 方案评估 §4 的 `D-01`…`D-10` · 1119 三份设计稿 · `docs/DESIGN-LONG-TASK-SPEC.md` · `docs/DESIGN-PRESET-SPEC.md` · `docs/CONTRACTS.md` |
| 索引 | 已登记：`docs/README.md` §2 本目录行；文档清理收口后份数句按当树复算 |

## 1. 目标与交付物

| 目标 | 关联 | 交付物 | 不做的事 |
| --- | --- | --- | --- |
| 清理相悖文档、目标翻正 | `R-01`／`D-01`／`D-02` | 1119 三份稿状态翻正；旧代 design-preview、`docs/news`、旧代需求目录仓外归档＋清单；`docs/README.md` 重建；`AGENTS.md`／`README.md`／`REQUIREMENTS.md` 收口 | 不改仍有效的近批记录原文；不把历史当现态；不删 git 历史 |
| 插件描述符与统一目录包 | `R-02`／`R-03`／`D-03` | `PluginDescriptor` 目录、`ctx.plugins`、`PackageDescriptor`／`PackageTrustStore` 语义、`ctx.packages` 聚合、`skillPackages` 全量改名、`skill:*` DTO 保持 | 不新增插件 id、不改盘格式与 frontmatter 键、不建旧名别名、不做第三档可执行插件 |
| 长任务调度与台账服务化 | `R-04`／`R-05`／`D-04` | `ctx.runs`（队列／占用槽／limits／取消／确认／预算估算挂点）、`ctx.checkpoints`（同一台账实例）、`agents:run-limits`、迁移对照 10 条 | 不重写 `runAgentLoop`／`free-create-chain`；不改台账 v1 与 256 KiB；不做独立持久队列 |
| 交付结论与预算提示 | `R-06`／`R-07`／`D-05`／`D-06` | `report_unit.conclusion?`、投影 `conclusion?`、终态摘要区、`LongTaskBudgetEstimate`、`agents:budget-estimate`、composer 提示位、三语词条 | 不加 `longTask` 第五键；不做独立交付工具／新事件；预算提示不阻断提交；不展示 `artifactPath` 摘要（不在本轮授权字段内） |
| 资产→Skill 与目录预设管理 | `R-08`／`R-09`／`D-07`／`D-08` | 8 枚角色 Skill、7 枚 dedicated 预设、37→29／16→8／15→7／32→24、词表闸重签；6 条 `preset:*` 通道＋DTO＋设置页管理 | 不恢复子智能体维度；不保留 `carrier:'asset'` 预设身份；不改既有技能 `skill:*` 通道 |
| 红线收口与桌面验收 | `R-10`…`R-13`／`D-09`／`D-10` | 父字段退场、`SCHEMA_VERSION` 8 去列、`AppLocale` 3 值、`AGENTS.md` 计数、基线 3 红修复、七条门禁＋构建＋冒烟＋真机走查与未执行清单 | 不新增依赖；不伪造真模型／在线出图／安装态读数；不做 B4a／B4b／B5 |

## 2. 领域与责任

| 层 | 位置 | 本批职责 | 不变量由谁保证 |
| --- | --- | --- | --- |
| 内核 `packages/harness-core` | `plugin-descriptor.ts`（新）、`assembly.ts`、`kernel.ts`、`services.ts` | 描述符目录、`resolveAssembly` 校验、`ctx.plugins` 只读投影 | 描述符闭集＋单元测试（键集≡`HARNESS_PLUGIN_IDS`）；`AssemblyIssueCode` 7 值不变；不 import 实现包 |
| 协议 `packages/harness-protocol` | `index.ts`、`desktop-ipc.ts` | `RunLimits`、`LongTaskBudgetEstimate`／`AgentBudgetEstimateParams`、`conclusion?` 相关线型；`preset:*` DTO 与通道键 | 只增字段；不 import agent；`contract-snapshot --check` 绿（MCP 四工具不变） |
| 能力层 `harness-domain`／`harness-skill`／`harness-agent`／`harness-runtime` | `session-projection.ts`；`package-descriptor.ts`（新）＋`skill-provider.ts`／`skill-fs.ts`；`run-scheduler.ts`（新）／`executor.ts`／`long-task.ts`／`long-task-tools.ts`／`preset-fs.ts`／`identity.ts`；`runtime.ts` | 结论折叠、包脊柱与服务、调度拆分、预算估算、8 资产→Skill、`skill_load` 走 `packages.loadSkill` | 纯函数单测＋服务端口；跨包只经服务；`longTask` 四键不扩；资产清单／词表／门禁同批重签 |
| 宿主 `host/src/main` | `harness-plugins.ts`、`harness-agent-host.ts`、`harness-bindings.ts`、`harness-kernel-host.ts`、`bindings/ipc/{transport,skill-ipc,agent-ipc,preset-ipc}.ts`、`workspace-db.ts`、`workspace-long-task.ts`、`index.ts` | 统一 `ctx.packages`＋`ctx.plugins`＋`ctx.runs`＋`ctx.checkpoints` 装配；IPC 投影；台账注入；schema 8；三语主机面 | `ctx.provide` 一缝一提供者；隐藏能力只在宿主；`check-package-boundaries`；schema／列／索引负向断言 |
| 桌面 `apps/desktop` | `WorkspaceComposer.tsx`、`SessionLongTaskCard.tsx`、`SettingsAgentPresetsPanel.tsx`、`SettingsSubagentsPanel.tsx`、`preload/index.ts`、renderer service、三语 JSON、DOM 测试 | 摘要卡、预算提示、目录预设管理、资产→Skill 后座位／技能文案、新通道桥接 | 渲染层只消费 IPC／投影；不 import agent 实现；`npm run typecheck`；DOM 用例；真机两视口 |
| 文档与门禁 | `docs/**`、`AGENTS.md`、`README.md`、`.agents/skills/*`、`scripts/*` | 清理与收口；门禁计数与来源更新 | `npm run check:docs`／`check:ai`；归档清单可追溯；未执行项单列 |

## 3. 用户与系统流程

### 3.1 座位与技能（资产→Skill 后）

1. 启动时 `HARNESS_PLUGIN_IDS` 仅含 29 枚；`agents` bundle 只剩 `agent-runtime`＋7 枚 dedicated 预设；`agents:list` 返回 7 枚（含 `agent-artist` 与 `agent-novelist`）。
2. 用户打开座位下拉只看到这 7 枚；原 8 类资产角色以 `kind: skill` 目录包存在于 `packages/harness-skill/skills/<role>/SKILL.md`，经 `ctx.packages` 出现在技能列表，无 `tool` 声明，不占 Agent 座位。
3. 预设可用 `skill_load` 装载相关角色 Skill；词表门禁按 7 枚重签，旧资产路由词退出路由表。

### 3.2 长任务运行（正常／失败／取消）

1. 提交 `agents:run` → 调度器（`ctx.runs`）校验 disposing／预设可用／登录／输入／策略；需入队时按账号等待上限判定；否则立即占位，执行体按 `sessionShape` 选 `runAgentLoop`（本批在册预设全为 `plan`）。
2. 执行体通过网关读写；`report_unit(done, conclusion?)` 先校验（含 ≤200 字），再写 `unit`＋`progress` 事件并镜像台账；`exit_plan_mode` 仍做唯一 fail-closed 预算预检。
3. 确认等待占账号槽；取消 queued 移出队列并补位；取消 running abort；取消 awaiting-confirmation 解除等待；账号切换／`dispose` 级联整个账号或全部 live runs。
4. 启动重启：`interruptActiveAgentRuns`→首次持久化 `ctx.checkpoints.resume`→产物对账→必要事件回填（不带结论）。运行终态卡片读 `SessionProjection.longTask`，终态才显示摘要区。
5. 失败：队列满 `run_limit`；预设不可用 `plugin_unavailable`；未知预设预算估算 `invalid_arguments`；`conclusion` 非法 `invalid_arguments` 且零写入。

### 3.3 预算提示（只提示）

1. composer 选好预设并输入文本后（防抖或提交前）调 `agents:budget-estimate`；显示「预计 N 字符 ≈ U 单元；上限 M 轮 × K 字＝L」；`problem` 非空追加越界提示。
2. 退化时只展示策略上限；读取失败／未声明 `longTask`／空输入分别对应 `estimate-unavailable`／`no-long-task`／`empty-input`。
3. 提交按钮保持可用；`exit_plan_mode` 提交前预检不变。

### 3.4 目录预设管理与信任

1. 设置中心「Agent 预设」页调用 `preset:list-packages`／`preset:roots`；显示来源根、启用态、信任态、不可用原因。
2. 启用可执行目录包前必须 `preset:trust-confirm(id, hash)`；撤销信任 `preset:trust-revoke(id)`；审计写 `presets.trust`；根路径／启停热生效；坏包只变 `available:false`。
3. 内置 7 枚预设不入目录管理列表（或按既有约定不可启停）；目录包与内置预留 id 撞名被丢弃并给 `unavailableReason`。

## 4. 契约与数据

| 面 | 变更 | 兼容／约束 |
| --- | --- | --- |
| 内核 | 新增 `PluginDescriptor`／`PluginKind`／`PluginTrustTier`／`PluginSource`／`HarnessPluginCatalog`；`AssemblyResult.descriptors`；`ctx.plugins` | 只增；`AssemblyIssueCode` 7 值不变；37→29 与资产退场同批重签 |
| 目录包 | 新增 `PackageDescriptor`／`PackageRootInfo`／`PackageKindProvider`／`HarnessPackagesService`；`ctx.skillPackages`→`ctx.packages` | 不建别名；`SKILL_FRONTMATTER_KEYS` 9 键、`PRESET_FRONTMATTER_KEYS` 11 键不改；`skill:*` DTO 12／5 键保持 |
| 运行 | 协议 `RunLimits`；`ctx.runs`；`agents:run-limits`；`ctx.checkpoints` | 默认 1／3；`maxQueuedPerAccount=0` 合法；不迁历史列表／目录 |
| 结论 | `report_unit` 可选 `conclusion`（≤200），`unit` 事件 payload、`SessionProjection.longTask.units[].conclusion?` | 只增；`SESSION_EVENT_KINDS` 14 不变；台账 v1 不加字段；空串归一不写键 |
| 预算 | 协议 `LongTaskBudgetEstimate`／`LongTaskEstimateDegradedReason`／`AgentBudgetEstimateParams`；`agents:budget-estimate`；`ctx.runs.estimateBudget` | 只增；退化 3 值闭集；`longTaskBudgetProblem` 2 处调用 |
| 目录预设管理 | 6 条 `preset:*` 通道与 5 个线型（`PresetPackageSource`／`PresetRootSource`／`PresetRootPatch`／`PresetPackageDescriptor`／`PresetRootDescriptor`）；`PresetPackageDescriptor` 15 键 | 与 `SkillPackageDescriptor` 同位；仅增；不触 MCP |
| 父字段退场 | 删 `AgentRunSnapshot.parentRunId`、`AgentRunRecordSummary.parentRunId`、`dispatchedByRunId`、`listAgentRunsByParent`；DDL 删 `parent_run_id` 列／索引 | 红线项，独立回滚；旧库按隔离重建约定；表数 10 |
| 三语 | `APP_LOCALES` 六→三；`isAppLocale` 同步；协议与 UI 三语一致 | 枚举改义已授权；旧值按非法处理 |
| 存储 | `SCHEMA_VERSION` 7→8；`agent_runs` 列集去 `parent_run_id`、索引集去 `idx_agent_runs_parent` | 无 `ALTER TABLE`；隔离重建；旧数据可见性按现行约定 |
| 长任务 UI | 三语新增摘要标题等词条；`data-testid="long-task-summary"`／`long-task-unit-conclusion`；预算提示位文案；目录预设页 | 词条三语键集对齐；`locale-surface-retired.test.ts` 保持绿；不引入第二份进度真值 |

## 5. 实施步骤

| 步骤 | 内容与落点 | 完成判据 |
| --- | --- | --- |
| I-01 | 文档清理与目标翻正：旧代 `docs/design-preview`（1119 之前）、`docs/news`、与目标冲突的旧需求目录移出仓外并登记；重建 `docs/README.md`；更新 1119 三份稿状态与 Q 表；同步 `AGENTS.md`／`README.md`／`REQUIREMENTS.md` | 仓内仅现行口径；归档清单含 md5；`npm run check:docs` 绿 |
| I-02 | B1 插件描述符：新增 `packages/harness-core/src/plugin-descriptor.ts`（37→29 项描述符、kind／trustTier／source／configSchema）；`assembly.ts` 第 4 参＋描述符校验＋`descriptors`；`kernel.ts` `context.provide('plugins')`；`kernel-host.ts` services +`plugins`；单测 `plugin-descriptor.test.ts` | 描述符键集≡`HARNESS_PLUGIN_IDS`；非法描述符／未知 patch 键映射 `plugin_missing`／`plugin_failed`；`ctx.plugins` 只读投影；services 键集 14 |
| I-03 | B1 目录包统一：新增 `packages/harness-skill/src/package-descriptor.ts`；`SkillPackageProvider` 与 `PresetPackageProvider` 适配 `PackageKindProvider`；`HarnessPackagesService`（list／get／roots／reconcileAll／启停／信任／`loadSkill`／`attach`）；`harness-plugins.ts` 提供 `ctx.packages`；`runtime.ts` 改 `packages`／`loadSkill`；`transport.ts`／`skill-ipc.ts` 迁移并裁回旧 DTO；`harness-agent-host.ts` attach 预设面；`harness-kernel-host.ts` services +`packages` | `skillPackages`／`reconcileSkillRoots` 0 残留；`skill:*` 键集 12／5 锁；坏包不炸内核；`ctx.packages.reconcileAll()` 逐包一行 |
| I-04 | B2 调度服务：协议 `RunLimits`；新增 `packages/harness-agent/src/run-scheduler.ts`（limits／liveRuns／get／submit／cancel／confirm／resume／estimateBudget／cancelOwner／dispose）；`executor.ts` 瘦身为 runner；`agent-runtime` 提供 `ctx.runs`；`transport.ts`＋`agent-ipc.ts` 迁移；`agents:run-limits` 通道；`KernelHostStatus.services.runs`；新增 `run-scheduler.test.ts` 10 条对照 | 默认 1／3、`0` 语义、入队／占用／取消／切换／双链／limits 用例通过；既有执行器用例行为不变；`agents:run-limits` 桥接 |
| I-05 | B2 检查点服务：`workspace-long-task.ts` 导出 `LongTaskCheckpointStore` 别名；`agent-runtime` 提供 `ctx.checkpoints`；`createAgentGateway` 用注入同一实例；重启恢复步 1–5 回归 | 台账 v1／256 KiB／原子写不变；`ctx.checkpoints` 在场；事件面缺失恢复不带 `conclusion` |
| I-06 | B2 结论与摘要卡：`long-task-tools.ts` 增 `conclusion?` 与 200 字校验；宿主 `report_unit` 写 payload（空不写）；`session-projection.ts` 折叠保留 `conclusion`；`SessionLongTaskCard.tsx` 终态摘要区；三语词条；`long-task-card-dom.test.tsx` 增例；`long-task-tools.test.ts` 新文件 | 接受／超长／非串／空串归一；折叠幂等＋终态不回退；终态／非终态／无结论／compact DOM 断言；`SESSION_EVENT_KINDS` 14 |
| I-07 | B2 预算估算：协议 DTO 与 `AgentBudgetEstimateParams`；`long-task.ts` 增 `estimateLongTaskBudget`；`ctx.runs.estimateBudget`；`agents:budget-estimate` handler／桥接；`WorkspaceComposer.tsx` 提示位；单测两臂＋退化×3＋组合＋预检不回归 | 退化判别顺序正确；`problem` 不阻断提交；`longTaskBudgetProblem` 2 处调用；DOM 断言提交可用；MCP 不变 |
| I-08 | B2 资产→Skill：`packages/harness-skill/skills/<8 角色>/SKILL.md`；`identity.ts` 删 8 条记录；`packages/harness-agent/agents` 删 8 目录；`presets`／`presets/data` 退场；`HARNESS_PLUGIN_IDS` 37→29；`HARNESS_BUNDLES.agents` 16→8；`plugin-descriptor.ts` 同步；`check-agent-keywords.mjs` 重签；`agents:list`／UI／locale 文案翻正；`smoke` 32→24 | 在册 7 枚；`agents:list` 7；8 技能在场且无 `tool`；`check-agent-keywords` 绿；`check:ai`／smoke 绿；计数复算 29／24／5／23／24 |
| I-09 | B2 目录预设管理：新 `host/src/main/bindings/ipc/preset-ipc.ts`；协议 DTO＋6 条 `preset:*` 通道；`index.ts` 注册；`preload`／`desktop.ts` 桥接；`SettingsAgentPresetsPanel.tsx`（列表／信任／启停／根／原因）；`SettingsSubagentsPanel.tsx` 入口改指 Skill 面；DOM 用例 | 6 通道与桥接逐键对齐；确认／撤销写 `presets.trust` 审计；不可用原因展示；坏包不炸内核；既有设置 DOM 不回归 |
| I-10 | B2 父字段退场：协议删 `parentRunId` 字段；`agent-ipc.ts`／`harness-agent-host.ts`／`workspace-db.ts`（SQL 去父键、删 `listAgentRunsByParent`）／`executor.ts`／`preset.ts`／`loop.ts`／`free-create-chain.ts` 去 `dispatchedByRunId`／`parentRunId`；相关测试改负向 | `parentRunId`／`dispatchedByRunId`／`listAgentRunsByParent` 生产面 0；`SCHEMA_VERSION` 仍 7；`parent_run_id` 仅 DDL 两处 |
| I-11 | B3 红线收口：`APP_LOCALES` 六→三与 `isAppLocale`／注释／退场锁翻正；`SCHEMA_VERSION` 8 去 `parent_run_id` 列／索引；`workspace-db-schema.test.ts`；`AGENTS.md` 计数 24／29／5／23／24 与存储行；`CONTRACTS.md`／`REQUIREMENTS.md`／`ARCHITECTURE.md`／`DESIGN-*`／`VERSION-NEXT-BACKLOG.md` 现态 | `APP_LOCALES` 3 值；`SCHEMA_VERSION` 8；`parent_run_id`／`idx_agent_runs_parent` 0；表数 10；`check:docs`／`check:ai`／契约快照绿 |
| I-12 | 基线红修复与测试改签：`longTaskRulesOf` 按 `unitReporting` 门控 `report_unit` 规则；`agent-turn-leg` 告警断言按实际口径调整或代码去噪；`harness-plugin-history-leg` 邻近锁改符号锚；各批受影响测试按新契约改签 | 3 项基线红转绿；改前／改后读数成对留档；定向＋全量套件通过 |
| I-13 | 验收与走查：`npm run typecheck`／`npm test --workspaces --if-present`／`npm run build`／四门禁／`smoke:desktop`；两视口真机走查（摘要／预算提示／预设管理／7 座 8 技能）；回填方案验收；未执行面单列 | 七条门禁 RC 0；DOM／真机读数与截图路径；LT-14 等未执行明示 |
| I-14 | 提交与回滚：默认不提交、不推送；红线项（结论、父字段、枚举、schema）各自独立文件边界可单独回退；旧库隔离重建路径不写迁移脚本；归档件可凭 git 历史恢复 | 改动清单与回滚说明；归档 md5 清单；验收记录中没有「已通过」的未执行臂 |

## 6. 发布与恢复

- **前置检查**：本批前工作树干净（仅未跟踪截图）；基线 typecheck／build／docs／ai／contract 通过，测试 3 红已记账。
- **上线顺序**：先在宿主与包层落 B1（描述符／目录包），再落 B2 调度／台账／结论／预算／资产→Skill／预设管理／父字段，最后落 B3 协议三语与 schema 8；每一步保持 `typecheck` 与相关测试可跑。
- **数据处置**：schema 7→8 沿用旧库不逐级迁移、命中即隔离重建约定（旧库改名保留，不写 `ALTER TABLE`）；台账目录 v1 不动；用户技能／预设状态 JSON 盘格式不变，逻辑统一不破坏旧文件。
- **失败恢复**：B1 服务改名或描述符错误导致装配失败时，按 1119 的 fail-closed 诊断定位；B2 调度／台账异常按既有运行事件与台账回读；B3 枚举／schema 不可逆，回滚以 git revert 对应提交并重跑隔离重建测试；归档文档可凭清单或 git 历史找回。
- **回滚边界**：红线删减（父字段、`AppLocale`、schema 去列）分别独立、可单独 revert；结论／预算为只增，回滚只需移除新增字段与 UI；资产→Skill 的退场风险集中，回滚需恢复身份记录／插件 id／词表闸／数据目录同批还原。

## 7. 未决与偏差

- 本批按 B1＋B2＋B3 首版推进；B4a／B4b／B5 保持后继；LT-14 真模型、在线 ComfyUI、安装态与部分真机臂未执行时如实登记。
- 文档清理以「旧代冲突稿仓外归档、现行规范重写」为口径；具体归档清单和门禁调整见[方案验收](1127-AI-Harness目标态重塑与桌面落地-方案验收.md) §3。
- 基线 3 项红非本批引入；修复方式与改签理由在方案验收 §4 记录，不用全量全绿掩盖改前状态。
- 本批未引入新 npm 依赖；如实施中发现必须新增，按 `AGENTS.md` §6 停下单独取授权，不静默添加。
