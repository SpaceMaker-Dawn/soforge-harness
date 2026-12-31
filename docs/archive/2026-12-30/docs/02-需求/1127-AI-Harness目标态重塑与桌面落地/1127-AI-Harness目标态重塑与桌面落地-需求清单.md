# 1127 AI-Harness目标态重塑与桌面落地 — 需求清单

| 项 | 值 |
| --- | --- |
| 需求号 | 1127 |
| 名称 | AI-Harness目标态重塑与桌面落地 |
| 状态 | **实施中**（2026-12-18：用户批准按 1119 推荐默认全面落地；`R-01`…`R-13` 已确认，代码／文档在飞，验收读数见[方案验收](1127-AI-Harness目标态重塑与桌面落地-方案验收.md)） |
| 关联文档 | [方案评估](1127-AI-Harness目标态重塑与桌面落地-方案评估.md) · [实施方案](1127-AI-Harness目标态重塑与桌面落地-实施方案.md) · [方案验收](1127-AI-Harness目标态重塑与桌面落地-方案验收.md) · [前端对接文档](1127-AI-Harness目标态重塑与桌面落地-前端对接文档.md) |
| 上游依据 | 用户 2026-12-18 原话（§1.1）· `docs/design-preview/1119-Agent-Harness-垂类DSH-AI应用目标态重塑蓝图.md` · `docs/design-preview/1119-Agent-Harness-垂类DSH-AI应用目标态重塑-细化设计.md` · `docs/design-preview/1119-Agent-Harness-垂类DSH-AI应用目标态重塑-实施方案.md` · `docs/REQUIREMENTS.md` §1／§10 · `AGENTS.md` · `docs/DESIGN-LONG-TASK-SPEC.md` · `docs/DESIGN-PRESET-SPEC.md` |
| 索引 | 已登记：[docs/README.md](../../README.md) §2 新增本目录行；份数句在文档清理收口后按当树复算 |

## 1. 来源与裁定

### 1.1 用户原话（逐字）

> 「清除所有与新版本（AI Harnes应用 Long Task Spec 预设Super Agent长任务目标）目标相悖的文档和内容，开始全面落地桌面端的实施」

> 「The user changed the approval policy from "ask the user for approval" to "never ask the user for approval".」

### 1.2 释义（非原话）

1. **目标锚**：新版本是「垂类 Super Agent 的 AI Harness 软件」——用户给命题或文案，预设 Agent 按 Agent Long Task Spec 拆计划、按稳定交付单元产出文本与图像、在单元边界等确认、断点可续、全程可审计；所有预设 Agent 支持 Long Task Spec；只有 Agent 预设可称 Agent，其余能力一律作为 Skill 加载。
2. **清理判据**：现行文档与内容中，凡把旧定位、旧形态轴、旧子智能体维度、旧六语、旧移动端主次、旧四身份／建议卡、旧营销定价当作「当前目标」或与上述目标冲突的，必须删除、归档或改写；历史证据不冒充现态。文档清理与代码落地同批收口，不留两套互相矛盾的口径。
3. **落地判据**：按 `docs/design-preview/1119-*` 三份设计稿的推荐默认执行 **B1（插件范式底座）＋B2（长任务脊柱与资产→Skill 收口）＋B3（红线授权收口）**，使桌面端真正成为「可落地长任务」的 AI Harness 应用：目录包统一、运行/检查点服务化、逐单元结论与终态摘要、启动前预算提示、目录预设管理、8 资产→Skill、协议／存储残面退场。
4. **授权判据**：用户已关闭逐项审批并在同一指令中授权「全面落地」与「清除相悖内容」；1119 的 Q-01…Q-13 按推荐默认取用，其中 Q-05／Q-07／Q-08a／Q-08b／Q-10 触及红线的改动逐项在验收中单列证据与回滚边界。此解释是本批执行依据，不把未做的 B4a／B4b／B5 写成完成。

### 1.3 取号与基线

- 取号：`docs/02-需求/` 现读 18 个目录、最大号 1126；1119 已被三份设计稿占用。本批取 **1127**，与 1119 建议的 1120–1125 不冲突且排在 1126 之后。
- 基线：HEAD `bd1ab89`；工作树仅 `design/mobile/screenshots/` 未跟踪；`npm run typecheck` 与 `npm run build` 通过；`npm run check:docs`、`npm run check:ai`、`node scripts/contract-snapshot.mjs --check` 通过；`npm test --workspaces --if-present` 在 desktop 套件红 3 项（见 §3）并在其后停止，非全绿基线。
- 1119 三份稿在盘未跟踪、状态「待用户拍板」；本批以用户 2026-12-18 指令把推荐默认化为执行口径，并在文档收口时翻正状态。

## 2. 产品意图

### 2.1 参与者与场景

- **桌面端创作者**：在座位里只看到 7 枚真正的 Agent 预设；角色／场景／怪物／武器／载具／电商／餐饮／家具 8 类视觉能力出现在「技能」面，作为可装载的 Skill 被 Agent 使用，不再冒充 Agent 座位或独立运行。
- **桌面端长任务用户**：长任务跑完能看到逐单元「结论＋状态＋标题」的终态交付清单；在提交前能看到输入体量估算、预设预算上限与越界提示，提示不阻断提交；运行中仍只读 `SessionProjection.longTask` 一份进度真值。
- **使用自定义预设的用户**：在设置中心看到目录预设的来源、启停、信任与不可用原因，能对可执行目录包完成一次显式信任确认或撤销，并能启用／停用目录包根。
- **仓库维护者／AI 代理**：面对一套不再互相打架的现行文档：目标、架构、插件目录、目录包、长任务服务、契约与验收读数一致；旧时代设计稿与对外营销稿不再被当作现行目标。

### 2.2 操作与预期结果

| 操作 | 预期结果 | 判据 |
| --- | --- | --- |
| 打开桌面端座位下拉／设置中心「Agent 预设」 | 只列 7 枚 dedicated 预设；不再出现 8 枚资产 Agent；技能面（技能管理／技能包）能看到 8 枚角色 Skill | `R-08` |
| 读项目定位文档／架构文档／`docs/README.md` | 只呈现新版本目标态与当前文档；旧定位、旧维度、旧营销口径不再作为现行内容；归档去向可追溯 | `R-01` |
| 查看设置中心插件／目录包信息 | 37→29 枚内置插件描述符可查询（kind／trustTier／source／configKeys）；`ctx.plugins` 与 `ctx.packages` 均在场；`KernelHostStatus.services` 含 `plugins`／`packages`／`runs` | `R-02`／`R-03`／`R-04` |
| 技能目录包与预设目录包操作 | 同一 `ctx.packages` 服务统一列表、对账、启停与信任；`skill:*` 既有 12／5 键 DTO 不变；旧状态文件逻辑可合并，盘格式不变 | `R-03` |
| 发起一个长任务 | 预设不可用、未登录、非法输入等按既有次序拒；占用槽／等待队列按账号可配（默认 1／3），取消与切账号级联；重启后按台账对账续跑 | `R-04`／`R-05` |
| 模型调用 `report_unit` 带 `conclusion` | 只增可选字段（≤200 字）；非法入参零写入；折叠为 `SessionProjection.longTask.units[].conclusion`；终态卡片渲染摘要区，无结论不占位 | `R-06` |
| 在输入框选预设并输入文本 | 调 `agents:budget-estimate` 得估算与上限提示；越界只提示仍可提交；未声明 `longTask`／空输入／读取失败时仅展示上限；唯一强制点仍在 `exit_plan_mode` | `R-07` |
| 在「Agent 预设」页管理目录包 | 六条 `preset:*` 通道可用：列表、根、改根、启停、确认信任、撤销信任；不可用原因如实展示；坏包不影响内核 | `R-09` |
| 升级后检查协议与存储 | `AppLocale` 仅三值；`SCHEMA_VERSION = 8` 且无 `parent_run_id` 列／索引；父字段与 `listAgentRunsByParent` 零残留；MCP 四工具不变 | `R-10`／`R-11` |
| 跑验收命令 | 七条统一门禁＋定向用例＋DOM／真机走查有真实读数；未执行的真实模型链、在线出图与安装态明确标未执行 | `R-12`／`R-13` |

### 2.3 规则与状态

1. **唯一 Agent 类目**：只看 Agent 预设，其余能力一律 Skill；8 枚 `carrier:'asset'` 记录、预设目录、插件 id 与 `agents` bundle 成员同批退出；`carrier` 字段与「资产智能体」历史文案不得再作为现行称呼。
2. **长任务四键不变**：`maxTurns`／`unitChars`／`readScope`／`progressMode` 闭集、默认值与范围不改；不加第五键；结论只作为 `report_unit` 的可选 `conclusion`，不进台账 v1。
3. **只增与退场并举**：`conclusion`、`LongTaskBudgetEstimate`、`RunLimits`、目录包 DTO 与 6 条 `preset:*` 通道是只增；`parentRunId`／`dispatchedByRunId`／`listAgentRunsByParent` 属用户已授权的退场；`AppLocale` 六值→三值与 `SCHEMA_VERSION` 7→8 属用户已授权的枚举改义／存储抬版。
4. **界面单一投影**：长任务 UI 只消费 `SessionProjection.longTask`；预算提示只读估算通道，不在渲染层另算预算真值；`problem` 不阻断提交。
5. **不兼容旧版本**：`ctx.skillPackages`→`ctx.packages` 不建别名；目录包与内置 id 冲突丢弃并给 `unavailableReason`；坏目录包只降级该包，不炸内核。
6. **清理与可追溯**：被清除的旧稿若含审计价值，先归档到仓外并登记清单（路径／原因／md5），仓内只留现行口径；不在仓内留半旧半新两套说法。

### 2.4 故障面枚举

| 场景 | 结果／反馈 |
| --- | --- |
| 坏目录包（frontmatter／longTask／可执行未信任） | 该包 `available:false`／`unavailableReason`，其他包与内核照常；`agents:run` 在会话锁前拒绝 |
| 未知预设预算估算 | 原样返回 `invalid_arguments`；其他读取异常降级 `estimate-unavailable`；未声明 `longTask` 降级 `no-long-task` |
| `report_unit` 的 `conclusion` 超长／非字符串 | `invalid_arguments` 拒绝，事件／台账零写入 |
| 超预算计划提交 | 仍在 `exit_plan_mode` 写入任何计划／单元事件前 `invalid_arguments` 拒绝 |
| 运行队列已满／账号切换／应用退出 | `run_limit` 拒绝；切换取消该账号全部 live runs；退出取消全部 live runs |
| 旧库 v7 命中 | 沿用隔离重建约定；仓库内无 `ALTER TABLE` 迁移脚本 |
| 旧协议语种值请求 | 按非法值拒绝／回落既有错误路径；不再无提示兼容 |

## 3. 现状基线（写盘时点现读）

| 事实 | 证据与复算 |
| --- | --- |
| 插件编制：37 枚声明、32 枚已实现、5 枚空槽；`HARNESS_BUNDLES` 8 个；desktop／dev／mcp-only 展开 31／32／13 | `packages/harness-core/src/assembly.ts` 的 `HARNESS_PLUGIN_IDS`／`PROFILE_BUNDLES`；`host/src/main/harness-bundles.ts` 的 `HARNESS_BUNDLES`；`node -e` 复算 |
| 预设 15 枚＝8 枚 `carrier:'asset'`＋7 枚 `dedicated`；`agents` bundle 含 `agent-runtime`＋15 枚预设 | `packages/harness-agent/src/identity.ts` 的 `AGENT_IDENTITY_RECORDS`；`host/src/main/harness-bundles.ts` |
| 插件描述符缺失：装配只吃裸 id 表；`ctx.skillPackages` 为单一技能包服务；预设 provider 独立对账；`KernelHostStatus.services` 12 布尔 | `packages/harness-core/src/assembly.ts`；`host/src/main/harness-plugins.ts`；`host/src/main/harness-agent-host.ts`；`host/src/main/harness-kernel-host.ts` |
| 长任务基础已落：`report_unit`／`read_workspace`／`unit`／`progress`／折叠／台账／确认门／进度卡；缺 `conclusion`、摘要区、启动前估算、`ctx.runs`／`ctx.checkpoints` 服务化 | `packages/harness-agent/src/{long-task,long-task-gates,loop}.ts`；`host/src/main/workspace-long-task.ts`；`packages/harness-domain/src/session-projection.ts`；`apps/desktop/src/renderer/src/components/workspace/SessionLongTaskCard.tsx` |
| 目录预设装载器与 `unavailableReason` 已在；管理 UI 与 `preset:*` IPC 未落 | `packages/harness-agent/src/preset-fs.ts`；`host/src/main/harness-agent-host.ts`；`apps/desktop/src/renderer/src/components/settings/SettingsAgentPresetsPanel.tsx` |
| 父字段残余：`AgentRunSnapshot.parentRunId`／`AgentRunRecordSummary.parentRunId`／`dispatchedByRunId`／`listAgentRunsByParent`；`SCHEMA_VERSION = 7` 含 `parent_run_id` 列与 `idx_agent_runs_parent`；10 张表 | `packages/harness-protocol/src/{index,desktop-ipc}.ts`；`host/src/main/workspace-db.ts`；`host/src/main/harness-agent-host.ts` |
| 协议 `APP_LOCALES` 六值，而 UI locale 目录只有三语 | `packages/harness-protocol/src/desktop-ipc.ts` 的 `APP_LOCALES`；`apps/desktop/src/renderer/src/locales` |
| 文档面：122 份 md、18 个需求目录；旧设计稿／旧五件套／对外营销稿与现行目标并存，`docs/README.md` 含大量历史过程叙述 | `find docs -name '*.md'`；`docs/README.md`；`docs/design-preview/`；`docs/news/`；`docs/02-需求/` |
| 基线测试红 3 项：`agent-long-task-progress.test.ts` 的规则文本仍带 `report_unit`（未按 `unitReporting` 门控）；`agent-turn-leg.test.ts` 对无工作区告警的断言过严；`harness-plugin-history-leg.test.ts` 的源码邻近锁被 1117 新参数挤断 | 基线日志 `tmp/baseline-test.log`；基线 `npm test --workspaces --if-present` 于 desktop 套件退出 1（3 failed／1697 passed／1 skipped） |

## 4. 需求拆解

| 需求 | 内容 | 产品判据 |
| --- | --- | --- |
| R-01 | **目标裁定与相悖内容清理**：1119 三份设计稿决策生效并翻正状态；`docs/README.md` 重建为只描述当前盘面的现行索引；删除／归档与目标相悖的旧设计稿、旧五件套、对外营销稿与旧移动端主次内容；同步 `AGENTS.md`、`README.md`、`REQUIREMENTS.md`、`VERSION-NEXT-BACKLOG.md` 与 `.agents` 技能 | 仓内现行文档不把旧定位／旧维度／旧六语／旧营销当作现态；清理清单含归档去向；`npm run check:docs` 绿 |
| R-02 | **统一插件描述符与 `ctx.plugins`**：新增 `PluginDescriptor` 7 字段闭集、`PluginKind` 10 值、`PluginTrustTier` 4 值、`HARNESS_PLUGIN_DESCRIPTORS`、`resolveAssembly` 消费描述符、`ctx.plugins` 只读目录、`KernelHostStatus.services` 增 `plugins`／`packages` | 描述符键集与 `HARNESS_PLUGIN_IDS` 等；非法描述符／未知 patch 键 fail-closed 且不增 `AssemblyIssueCode`；`configKeys` 只出键名 |
| R-03 | **目录包统一到 `ctx.packages`**：`PackageDescriptor` 脊柱、`PackageTrustStore` 语义、`HarnessPackagesService` 聚合技能与预设 provider；全仓 `skillPackages`→`packages`、`reconcileSkillRoots` 退场，不建别名；`skill:*` 既有 DTO 12／5 键不变 | 生产／测试面 `skillPackages` 与 `reconcileSkillRoots` 0 残留；`ctx.packages.reconcileAll()` 逐包一行；坏包不炸内核；`skill:*` 键集锁通过 |
| R-04 | **`ctx.runs` 调度模型**：账号粒度队列、占用槽、默认 limits 1／3、可配闭集、提交校验次序、FIFO 出队、取消与账号切换级联、双链分流、`agents:run-limits` 只读通道 | 迁移对照 10 条用例通过；既有执行器用例行为不变；`ctx.runs` 在场、`KernelHostStatus.services.runs` 为真 |
| R-05 | **`ctx.checkpoints` 台账服务**：`LongTaskCheckpointStore` 别名、`ctx.checkpoints` 由 `agent-runtime` 提供、网关使用同一实例；重启恢复步 1–5 保持 | 台账 v1 形制／256 KiB／原子写／符号链接断言不变；事件面缺失整表恢复且回填 `unit` 不带 `conclusion` |
| R-06 | **逐单元结论与终态交付摘要**：`report_unit` 只增可选 `conclusion`（≤200 字）；`unit` 事件与 `SessionProjection.longTask` 只增字段；终态 `SessionLongTaskCard` 渲染摘要区（`long-task-summary`／`long-task-unit-conclusion`）；compact 不渲染；三语词条 | 超长／非字符串拒绝且零写入；无结论不占位；折叠幂等、终态不回退；DOM 用例覆盖终态／非终态／无结论／compact |
| R-07 | **启动前预算估算与提示**：新增协议 DTO `LongTaskBudgetEstimate`／退化闭集 3 值、`estimateLongTaskBudget`、`agents:budget-estimate`、`ctx.runs.estimateBudget`、preload／renderer 桥与 `WorkspaceComposer` 提示位；不阻断提交 | 估算／越界／退化（含组合优先序）用例通过；`longTaskBudgetProblem` 仅两处调用（估算提示＋`exit_plan_mode` 强制）；提交按钮不因提示禁用 |
| R-08 | **8 枚资产预设→Skill 包**：在 `packages/harness-skill/skills/<角色>/SKILL.md` 建 8 枚 `kind: skill` 包（无 `tool` 键）；移除 8 条 `carrier:'asset'` 记录、8 个预设目录、8 个薄转发与相关数据引用；`HARNESS_PLUGIN_IDS` 37→29、`agents` bundle 16→8、`agents:list` 15→7、active 32→24；词表门禁重签 | 在册仅 7 枚 dedicated；`agents:list` 返回 7；8 枚角色技能出现在技能列表且无 `tool`；`check-agent-keywords` 重签通过；smoke active=24 |
| R-09 | **目录预设管理 IPC＋UI**：6 条 `preset:*` 通道与 DTO；`SettingsAgentPresetsPanel` 显示来源／启停／信任／不可用原因，提供确认／撤销信任与来源根开关；preload／service 桥接 | 通道与桥接逐键对齐；信任确认／撤销有审计行；坏包原因展示；现有设置页 DOM 用例不回归 |
| R-10 | **父字段退场与存储抬版**：删 `parentRunId`／`dispatchedByRunId`／`listAgentRunsByParent` 读写腿与相关测试断言；`SCHEMA_VERSION` 7→8，去 `parent_run_id` 列／索引；表数仍 10 | 生产面三词 0 残留（DDL 清除后 `parent_run_id` 0）；schema 8、列／索引负向断言、旧库隔离重建用例通过 |
| R-11 | **协议三语与现行口径收口**：`APP_LOCALES` 六→三、`isAppLocale`／退场锁翻正；`AGENTS.md` 计数 24／29／5／23／24 等；`docs/CONTRACTS.md`／`REQUIREMENTS.md`／`DESIGN-*`／`ARCHITECTURE.md` 现态句同批 | 协议 `APP_LOCALES` 3 值；相关注释／测试翻正；`npm run check:docs`／`check:ai` 绿；合同快照绿 |
| R-12 | **桌面端集成与验证**：长任务摘要、预算提示、预设管理与 Skill 面在桌面端接通；修复基线 3 项红；七条统一门禁＋定向用例＋构建＋冒烟＋两视口真机走查 | 类型检查／全量测试／构建／四门禁／冒烟 RC 0；DOM 用例与真机读数回填[方案验收](1127-AI-Harness目标态重塑与桌面落地-方案验收.md) |
| R-13 | **证据与未执行面诚实登记**：记录基线与改后读数、契约 diff、归档清单、回滚边界；真模型 E2E（LT-14）、在线 ComfyUI、安装态与未走查臂显式标未执行 | 方案验收每条 AC 有状态；未执行项单列；不把预置投影或 DOM 用例写成真模型通过 |

## 5. 已确认口径与待确认口径

**已确认（用户 2026-12-18 指令 + 关闭逐项审批）**：1119 三份稿的 D-01…D-08 与 Q-01…Q-13 按推荐默认执行——统一插件描述符与三档（第三档 B4b 仍默认不加载、不在本批）；目录包统一 `ctx.packages` 一份信任逻辑；升格 `ctx.runs`／`ctx.checkpoints`；`report_unit.conclusion` 只增；启动前预算只提示；`AppLocale` 收窄三值；父字段退场与 `SCHEMA_VERSION` 8；资产→Skill 按 1117／1119 既定形制；Q-11 真模型由用户端点提供（未提供→未执行）；Q-12 不扩多形态；Q-13 12 秒常量维持。

**待确认／不在本批**：B4a（4 枚空槽／`ctx.policy`／可选 `ctx.workflows`／`ctx.modelAdapters`）、B4b（第三方可执行插件）、B5（telemetry／真机全臂）保持后继批次；本轮不擅自新增插件 id、不新增依赖。无阻塞本批的设计问题。

## 6. 范围与非目标

- **范围内**：R-02…R-11 的首版落地（对应 1119 B1＋B2＋B3）；R-01 的文档清理与目标翻正；R-12／R-13 的桌面集成与验收。
- **非目标**：B4a／B4b／B5；新增插件 id 或新依赖；真模型 E2E、在线 ComfyUI 出图、安装态签名；保留旧协议字段别名或旧 `ctx.skillPackages` 兼容层；不删除「仍为当前事实」的 1114／1115／1117／1118／1126 有效需求记录（除非与目标抵触且已归档）。
- **有意保留**：`free-create` 链／UI 支路休眠（协议枚举不收窄，1126 已定）；`apps/phone` 是否保留见[方案评估](1127-AI-Harness目标态重塑与桌面落地-方案评估.md) D-02 的清理裁定；`.agents` 技能同步更新服务名与结构以与代码一致。

## 7. 偏差与边界

1. **基线不是全绿**：本批开工时已有 3 项测试红（§3 末行）；验收以「修后通过」与「改前失败」两组读数对照，不把它们隐藏成既有全绿。
2. **授权形态**：用户没有逐项复述 Q-01…Q-13，但在关闭审批后明确要求「全面落地」；本批以 1119 推荐默认执行并把每项红线改动独立记入验收与提交边界，可逐项回滚。
3. **文档清理的取舍**：保留对当前功能仍有效的近批需求记录（1114／1115／1117／1118／1126）与 1119 目标态设计稿作为上游依据；旧代设计稿、旧营销稿与与目标相悖的现行叙述出仓归档（见方案评估 D-02 与验收归档清单）。
4. **未执行面**：真模型端到端（LT-14）、在线 ComfyUI 图片像素、安装态、真实两视口下的预算提示与预设管理交互等，若本机条件不具备则写「未执行」，不以 DOM 用例替代。

## 8. 索引与落盘

- 本批五件套位于 `docs/02-需求/1127-AI-Harness目标态重塑与桌面落地/`，五份互链并在 `docs/README.md` 登记。
- 关联上游：`docs/design-preview/1119-*` 三份（设计输入）、`docs/DESIGN-LONG-TASK-SPEC.md`、`docs/DESIGN-PRESET-SPEC.md`、`docs/ARCHITECTURE.md`、`docs/CONTRACTS.md`、`docs/REQUIREMENTS.md`、`AGENTS.md`。
- 工作树改动不提交、不推送；归档件不写入仓内临时目录。
