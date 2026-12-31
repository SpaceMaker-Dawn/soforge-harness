# 1119 Agent Harness 垂类 DSH AI 应用目标态重塑 —— 实施方案

| 项 | 值 |
| --- | --- |
| 编号 | 1119 |
| 名称 | Agent Harness 垂类 DSH AI 应用目标态重塑 · 实施方案 |
| 层 | L5 `docs/design-preview/`（规划件；不走五件套门禁，不新建 `docs/02-需求/` 目录） |
| 作者阶段 | Agent「需求分析」（Researcher） |
| 日期 | 2026-12-18 |
| 修订 | v1（2026-12-18）：首版；基于蓝图 v3 与《细化设计》v1 的分批施工方案。v1.1（2026-12-18）：第三轮评审修订（B-01…B-11／S-01…S-11／P-1…P-4 一次修完；只改本枚与《细化设计》）。v1.2（2026-12-18）：第四轮评审修订（C-01…C-03／N-01…N-07／P-5／P-6 一次修完；只改本枚与《细化设计》）。v1.3（2026-12-18）：收尾润色轮（R3-01…R3-04 同步；只改本枚与《细化设计》） |
| 状态 | **实施方案 v1（规划件，不写实测）**；蓝图 §5 的 Q 未答之前不落码；本文任何「已完成」「已跑」字样仅指 2026-12-18 前的现盘事实 |
| 效力 | **执行计划，非现状描述、非实测**。工作项落点为「文件（仓内相对路径）＋符号／接口」级别；细化契约以《细化设计》（`docs/design-preview/1119-Agent-Harness-垂类DSH-AI应用目标态重塑-细化设计.md`）为准；与现行代码冲突处以现行代码为准；每批开工前按五件套另取号 |
| 事实基线 | 2026-12-18 现盘（HEAD `7c48daf`）：`git status --porcelain` **199** 条（` M` 142／` D` 6／`D ` 6／`??` 45，含蓝图；写入本文与《细化设计》两枚后为 **201**）；`git diff HEAD --shortstat`＝154 files changed, 5015 insertions(+), 8913 deletions(-)；`git diff --cached --shortstat`＝6 files changed, 4758 deletions(-)；`git diff --shortstat`＝148 files changed, 5015 insertions(+), 4155 deletions(-)；`docs` 下 md 115 篇（写入两枚后 117）。**蓝图 §3.1 是上午时点快照（HEAD `1c1b229`、porcelain 198 基线），本文以现盘为准**（差异见《细化设计》§1.2） |
| 计数约定 | 计数即断言：每个数字附复算命令（《细化设计》§12.2 的 R1…R4）或推导口径；「现读」＝2026-12-18 现盘；「目标」＝目标态推导值（未落码） |
| 引用约定 | 源码引用一律「仓内相对路径＋符号名」，不写行号；路径均为仓内相对路径（格式 token：`SKILL.md`／`AGENT.md`／`AGENTS.md`／`soforge.package.json` 不按路径判） |
| 关联 | 蓝图 v3 · 《细化设计》v1 · `docs/DESIGN-LONG-TASK-SPEC.md` · `docs/VERSION-NEXT-BACKLOG.md` · `docs/02-需求/1117-子智能体维度退场与预设目录化/1117-子智能体维度退场与预设目录化-需求清单.md` · `docs/02-需求/1118-三语适配收敛/1118-三语适配收敛-需求清单.md` |

**怎么读**：想直接开工 → §1 路线 ＋ §2 的 B0／B1；想拍板未答项 → §3 Q 映射表 ＋ §9 待用户拍板清单；想核依赖与并行 → §5；想核验收与红线计数 → §6；想核提交／回滚与风险 → §7／§8。每批的**契约细化**不在此重复，回查《细化设计》对应节（§2…§10）。

> **1126 现态注记（2026-12-18）**：`agent-artist` 已并链（`sessionShape: 'plan'`＋`longTask: {}`），15/15 内置预设全部走 `runAgentLoop`；本文涉及 `free-create` 固定链／两条执行协议的叙述为 1119 规划时点口径，该链保留休眠、无在册预设命中（整面退役／协议枚举收窄待授权），现态以 1126 落码为准。

> **1131 现态注记（2026-12-19）**：上一条里「该链保留休眠……整面退役／协议枚举收窄待授权」已被 1131 批执行掉——`packages/harness-agent/src/free-create-chain.ts` 整件删除、`sessionShape` 轴连同协议类型 `AgentPresetSessionShape`（写作时入库态还是 `'plan' | 'free-create'` 两值，现已整面除名）与调度侧 `RUN_OCCUPIED_STATUSES` 常量一并除名、`progressMode` 收为 `'off' | 'unit'` 且 `off` 在宿主调用边界真生效；「awaiting-confirmation 占槽」（本文 §B2 与风险表 R-11 那几处）随之无处落地，调度占用槽回到 `running` ＋瞬态 `#starting`。上述改动已随 `3b058bc` 入库（复算＝`git grep -n AgentPresetSessionShape HEAD -- packages` 与 `git grep -n RUN_OCCUPIED_STATUSES HEAD -- packages` 现读 0 命中）；〔原句「这些代码只在工作树、尚未入库（写作时现读 HEAD＝`4ffabd9`）」是该 commit 之前的时点值，保留供对照〕；预设枚数现读为 7/7 而非 15/15（1127 塌角色，复算见 [DESIGN-LONG-TASK-SPEC.md](../DESIGN-LONG-TASK-SPEC.md) §2）。

## §0 一页纸

1. **路线**：B0（在飞收口，无新功能）→ B1（插件范式底座＋目录包统一）→ B2（长任务脊柱补全＋1117 落码收口）→ B3（红线授权批）→ B4a（空槽补齐与策略服务）→ B4b（第三方可执行插件包，仅 Q-03 选 B 且单独授权）→ B5（观测、真机与多形态评估）。**最小可用首发＝B0＋B1＋B2**；B3 是红线授权批；B4a／B4b／B5 为后续可选。
2. **未答之前不落码**：蓝图 §5 的 Q-01…Q-13 任何一项未答，其阻塞批次不得开工；Q-03／Q-05／Q-07／Q-08a／Q-08b／Q-10 即使答复「是」，也须按 `AGENTS.md` §6 单独授权口径逐项放行。本文按蓝图「推荐默认」预排，不改默认。
3. **现盘修正（须如实报告）**：任务口述的「HEAD `1c1b229`、porcelain 381、`git diff HEAD` 334／5015／8913」与现盘不符——HEAD 已是 `7c48daf`（`apps/mobile-android`→`apps/phone` 更名已入库，181 文件），180 条已暂存更名已提交，暂存区只剩 6 条 `D `；实际 porcelain 199（写两枚后 201）、`git diff HEAD --shortstat`＝154／5015／8913（写两枚后不变）。B0 的盘面描述据此改写。
4. **零新增插件 id（B1／B2）**：`ctx.plugins` 由内核根上下文 `provide`，`ctx.packages` 由 `skill-provider-custom` 改名，`ctx.runs`／`ctx.checkpoints` 由 `agent-runtime` 提供；`HARNESS_PLUGIN_IDS` 仍 37 枚，B2 摘除 8 枚资产身份后 37→29。
5. **盘面-01（只列一条）**：`apps/phone` 更名文档面对齐归 B0（`AGENTS.md`、`docs/README.md`、`docs/VERSION-NEXT-BACKLOG.md` 写旧名对齐；复算口径：全量 `grep -rln "apps/mobile-android" AGENTS.md docs` 6 文件→B0 后 3 文件，排他 `… | grep -v 'docs/design-preview/1119-Agent-Harness-垂类DSH-AI应用目标态重塑-'` 4 文件→B0 后 1 文件〔仅蓝图〕；蓝图内旧名 5 处 5 行由用户授权后回填，《细化设计》§11 BH-01）。
6. **门禁**：统一 7 条（typecheck／test／check-package-boundaries／check:ai／contract-snapshot --check／check:docs／smoke-desktop），按批裁剪见 §1.2；每批出口命令与红线复算逐条列 §2、§6。

## §1 路线、统一门禁基线与并行点

### 1.1 路线总览

| 批 | 一句话目标 | 前置 | 单独授权 | 五件套取号建议（§4） |
| --- | --- | --- | --- | --- |
| B0 | 在飞收口提交（无新功能、不改语义、不落未决 Q） | 用户明示提交；Q-13 已答（A 签 12 秒） | 提交／推送需用户明示（默认不推） | 不取新号（收口既有在飞批） |
| B1 | 插件范式底座：D-01 第一／二档＋D-02＋`ctx.plugins`／`ctx.packages`（同批改名，不建别名） | B0；Q-01、Q-02 | 否（服务改名＋调用面迁移，不改协议契约） | 1120（建议） |
| B2 | 长任务脊柱补全＋1117 落码收口：`ctx.runs`／`ctx.checkpoints`、D-04、D-05、NX-05、1117 未落面、Q-08a 退场、摘要卡 | B1；Q-04、Q-05（授权）、Q-06、Q-09、Q-08a（授权） | **Q-05／Q-08a 需单独授权**（1117 D-21 已授权的 `AGENTS.md` 五计数句随批，不再授权） | 1121（建议） |
| B3 | 红线授权批：`AppLocale` 6→3、`SCHEMA_VERSION` 7→8 去列、`AGENTS.md` 新红线句、`contract-snapshot --write`（仅触发时）、文档现态句 | B2；Q-07 A、Q-08b A、Q-10 A | **全部项需单独授权** | 1122（建议） |
| B4a | 空槽补齐与策略服务：4 枚空槽（不含 `skill-provider-extension`）、`ctx.policy`、可选 `ctx.workflows`／`ctx.modelAdapters` | B1（＋B3 若涉红线）；Q-01 已答即可，**不依赖 Q-03** | 否（只增；新依赖另需授权） | 1123（建议） |
| B4b | 第三方可执行插件包：子进程隔离宿主、`skill-provider-extension` 落地、安全契约五条 | B1、B4a；Q-03 选 B 且单独授权 | **需单独授权**（进程模型变更、可能新增依赖） | 1124（建议） |
| B5 | 观测、真机与多形态评估：`ctx.telemetry`、LT-14 真模型 E2E、真机臂、多形态评估 | B2；Q-11、Q-12 | 新增依赖需授权；真机端点由用户提供 | 1125（建议） |

### 1.2 统一门禁基线与按批裁剪

| # | 命令 | 说明 | B0 | B1 | B2 | B3 | B4a | B4b | B5 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| G1 | `npm run typecheck` | 全 workspace 类型检查 | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| G2 | `npm test --workspaces --if-present` | 全 workspace 测试 | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| G3 | `node scripts/check-package-boundaries.mjs` | 包边界 8 条规则＋六层矩阵 | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| G4 | `npm run check:ai` | AI 约束（密钥／红线扫描） | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| G5 | `node scripts/contract-snapshot.mjs --check` | MCP 4 工具面＋`HARNESS_SKILL_DESCRIPTOR_FIELDS` 快照核对（`--write` 仅 B3 触发时执行一次） | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| G6 | `npm run check:docs` | `check-five-piece`＋`check-doc-refs`＋`check-package-boundaries`＋`check-agent-keywords`＋`check-news-copy` | ✔ | ✔ | ✔（`check-agent-keywords` 重签后） | ✔ | ✔ | ✔ | ✔ |
| G7 | `node scripts/smoke-desktop.mjs` | 桌面冒烟（B2 后 active 32→24、B4a 后 28 重签） | ✔ | ✔ | ✔ | ✔ | 裁剪（桌面面不动则免） | 裁剪 | ✔ |

- 裁剪口径：G7 在 B4a／B4b 若未改桌面启动路径可免；G6 的 `check-agent-keywords` 在 B2 摘除 8 枚资产身份后必须重签（见 B2-T6）；其余批所有 7 条默认全跑。
- 每条红线的**复算断言**（如 `skillPackages` 0 残留、五计数 24／29／5／23／24、`AppLocale` 3 值、`SCHEMA_VERSION` 8）见 §6.2；不得只跑门禁不复算。

### 1.3 并行点（不破坏依赖序的前提下）

| 并行点 | 可并行的工作 | 约束 |
| --- | --- | --- |
| P-1（B1 内） | 描述符契约（B1-T1／T2）与目录包脊柱（B1-T4／T5）可并行 | 改名 B1-T3 须在 T4／T5 的 `ctx.packages` 接口成形后合入；同一提交序列内以 T3 为最后一步 |
| P-2（B2 内） | `ctx.runs`（B2-T1）与 `ctx.checkpoints`（B2-T2）可并行；1117 落码（B2-T6）在插件身份摘除处须等 T1／T2 改完 `packages/harness-agent/src/executor.ts`／`host/src/main/harness-agent-host.ts` 后再动，避免同文件冲突 | 执行器瘦身（T1）与 `resumeLedgerForRun` 迁移（T2）触及同一文件 `host/src/main/harness-agent-host.ts`，以 T1 → T2 顺序落 |
| P-3（B2 内） | D-04 结论面（B2-T3，Q-05 授权后）与 D-05 预算估算（B2-T4）分文件独立，可并行 | T3 落前必须已有 Q-05 单独授权；T4 先于 T7 的 UI 提示位 |
| P-4（B4a 内） | 4 枚空槽、`ctx.policy`、条件 2 缝互相独立，可各自提 PR 级小批 | 都须等 B1 的描述符目录落地 |
| 并行禁点 | B1 改名 T3 与 B2 的 `ctx.runs`／`ctx.checkpoints` 不可并行（后者消费者基于新名）；B3 必须在 B2 后（红线依赖 Q-08a 退场后的 SQL 现状） | — |

## §2 WBS（批次 → 任务）

> 每任务含：目标、范围与工作项（文件级落点）、前置依赖、新增／更新测试、出口门禁（在该批统一门禁之上单列的局部判据）、提交与回滚边界、风险。《细化设计》只写「做成什么样」，本节只写「怎么做、在哪落、怎么验」。

### B0 在飞收口批（无新功能）

- **目标**：把现盘 199 条（写两枚后 201 条）在飞面按现状收口；不做新范式改写、不落未决 Q；对齐文档面 `apps/phone` 旧名（盘面-01）。
- **范围与工作项**（文件级落点）：
  1. **B0-T1 在飞面收口**：按现盘分组提交在飞改动（` M` 142、` D` 6、`??` 45 去重后成批）——涉及 1117／1118／1115／1114／1116／长任务细化／1107／1108／1109／1111／1112／1113 各在飞批；**排除**：`apps/mobile-android/`（未跟踪构建残留，不提交、不动 `.gitignore`）、`.qoder/`（如有，须排除）。
  2. **B0-T2 文档索引与现态句**：`docs/README.md` 索引与计数（`find docs -name '*.md' | wc -l` 现读 115，写两枚后 117，以提交时实测为准）；`docs/REQUIREMENTS.md` §10 追加；`docs/CONTRACTS.md` 现态句。
  3. **B0-T3 盘面-01 旧名对齐**：`AGENTS.md`、`docs/README.md`、`docs/VERSION-NEXT-BACKLOG.md` 内 `apps/mobile-android` 字样改为 `apps/phone`（纯事实更名对齐，不改语义；分处数：`AGENTS.md` 6 处 3 行、`docs/README.md` 1 处 1 行、`docs/VERSION-NEXT-BACKLOG.md` 2 处 2 行）。复算：全量 `grep -rln "apps/mobile-android" AGENTS.md docs | wc -l` 6 → 3（B0 后＝蓝图＋本两枚 1119 新文档）；排他 `grep -rln "apps/mobile-android" AGENTS.md docs | grep -v 'docs/design-preview/1119-Agent-Harness-垂类DSH-AI应用目标态重塑-' | wc -l` 4 → 1（仅余蓝图；蓝图 5 处 5 行，由授权后回填，不随 B0 擅改）；待改三件 scoped `grep -rln "apps/mobile-android" AGENTS.md docs/README.md docs/VERSION-NEXT-BACKLOG.md | wc -l` 3 → 0。本两枚 1119 新文档自身旧名处数随修订变动、不自报。若用户不同意在 B0 改蓝图外文件，则本项只改为前后对照清单，交用户拍板可否。
  4. **B0-T4 Q-13 子步骤**：若 Q-13 答复「A 签 12 秒」（推荐默认），确认 `host/src/main/renderer-recovery.ts :: UNRESPONSIVE_GRACE_MS` 保持 `12_000` 并随在飞批收口；若答「B 改值」，则先改该常量再收口。
  5. **B0-T5 暂存区清理**：确认交付前 `git diff --cached --shortstat` 收口到「已纳入检查的预期集」；现读暂存区 6 条 `D ` 为 1117 在飞删除，随 B0 提交，不新增暂存。
- **前置依赖**：用户明示提交（默认不推）；Q-13 已答。**新增／更新测试**：无新测试；仅当 B0-T3 触碰 `AGENTS.md` 需 `npm run check:docs` 保持绿。
- **出口门禁**：G1–G7 全跑。复算：`git status --porcelain | wc -l` 收口后应只剩两枚本设计文档（`??`）＋本地残留不计；`git log --oneline -1` 为新提交；`grep -rln "apps/mobile-android" AGENTS.md docs`（全量 6→3）与排他口径 `grep -rln "apps/mobile-android" AGENTS.md docs | grep -v 'docs/design-preview/1119-Agent-Harness-垂类DSH-AI应用目标态重塑-'`（4→1）结果符合处置说明。
- **提交与回滚边界**：按批分组提交（一个在飞批一提交，提交信息带原批号）；不推远端；回滚＝逐提交 `git revert`（不改写历史）。B0 是后续所有批的基线。
- **风险**：在飞面跨多批，收口错序打红判据（R-01）；`?? apps/mobile-android/` 误提交（R-08）。

### B1 插件范式底座（D-01 第一、二档＋D-02）

- **目标**：`PluginDescriptor` 契约与目录、`PackageDescriptor` 共用脊柱、一份 `PackageTrustStore`、`ctx.plugins`／`ctx.packages`，**同批完成 `ctx.skillPackages`→`ctx.packages` 改名与全部消费者／用例／投影迁移（不建别名）**；盘格式不变；不摘插件身份。
- **前置依赖**：B0；Q-01（推荐默认 B）、Q-02（推荐默认 B）。不改协议契约、不涉红线、无需单独授权。

| 任务 | 目标 | 工作项（文件级落点） |
| --- | --- | --- |
| B1-T1 | 插件描述符契约与编译期目录 | 新 `packages/harness-core/src/plugin-descriptor.ts`：`PluginDescriptor`（7 字段，含 `source`：内置项显式写入编译期描述符表；多 bundle 成员按 bundle 序首现规则派生，如 `store-workspace-db`→`bundle:desktop-core`、`transport-mcp`→`bundle:transport-desktop`；5 枚未入 bundle 槽写期望值 `tool-llm-text`→`bundle:llm`、`policy-approval`／`policy-quota`／`policy-egress`／`skill-provider-extension`→`bundle:desktop-core`，B4a 收编时复核一致）／`PluginKind`（10 值）／`PluginTrustTier`（4 值）／`PluginSource`（3 形）／`ConfigFieldSpec`／`HarnessPluginCatalog`／`ResolvedPluginDescriptor`（`PluginDescriptor`＋`enabled`＋`config?`）／`HARNESS_PLUGIN_DESCRIPTORS`（37 键，类型 `Readonly<Record<HarnessPluginId, PluginDescriptor>>`）；`packages/harness-core/src/index.ts` 导出；`packages/harness-core/src/services.ts` 增 `declare module 'cordis' { interface Context { plugins?: HarnessPluginCatalog } }` |
| B1-T2 | `resolveAssembly` 消费描述符、内核提供 `ctx.plugins` | `packages/harness-core/src/assembly.ts :: resolveAssembly`（第 4 参 `descriptors`；`AssemblyResult` 只增 `descriptors`；`plugin_missing`／`plugin_failed` 新映射，`AssemblyIssueCode` 7 值不变）；`packages/harness-core/src/kernel.ts :: createHarnessKernel`（装配后 `context.provide('plugins', catalog)`；fiber 值→`PluginFiberStateView` 映射；不新增插件 id） |
| B1-T3 | 改名 `ctx.skillPackages`→`ctx.packages`＋统一服务（**迁移清单见《细化设计》§3.3／§3.4**） | 新 `packages/harness-skill/src/package-descriptor.ts`（`PackageDescriptor` 脊柱——含类别扩展键 `longTask?: AgentLongTaskPolicy`（`import type` 自 `@soforge/harness-protocol`；`packages/harness-skill/package.json` 增该依赖，见《细化设计》§3.1 类别扩展键）／`PackageTrustStore`／`HarnessPackagesService`／`PackageKindProvider`／`PackageRootInfo`／`PackageReconcileLine`）；**两端保留 `setRootPath`**：`PackageKindProvider.setRootPath(root, path): readonly PackageRootInfo[]` 与 `HarnessPackagesService.setRootPath(kind, root, path): readonly PackageRootInfo[]`（现读有，迁移不得丢）；`PackageKindProvider.roots()` 视图补 `kind`／`packageCount`、`list()` 视图补 `kind`；`packages/harness-skill/src/skill-provider.ts`（`SkillPackageProvider` 适配为技能面 `PackageKindProvider`（`kind: 'skill'`）、`unavailableReason` 补齐、补 `reconcileLog()`、`roots()` 带 `kind`／`packageCount`、`list()` 带 `kind`）；`packages/harness-skill/src/skill-fs.ts`（`SKILL_FRONTMATTER_KEYS` 9 键一字不改，只加只读投影）；`packages/harness-agent/src/preset-fs.ts`（`PRESET_FRONTMATTER_KEYS` 11 键不改；`PresetPackageProvider` 实现 `PackageKindProvider`（`kind: 'agent-preset'`），`roots()` 补 `kind`／`packageCount`，`list()` 视图补 `kind: 'agent-preset'`）；`host/src/main/harness-plugins.ts`（`declare module 'cordis'` `skillPackages`→`packages`；`skill-provider-custom` 的 `ctx.provide('packages', packages)`；`runtime-core` inject 改 `'packages'`、构造实参 `packages:`；`reconcileSkillRoots` 退场→`reconcileAll()`）；`host/src/main/bindings/ipc/transport.ts`（`IpcServices.packages()`＋`requireService<HarnessPackagesService>('packages', '目录包服务')`）；`host/src/main/bindings/ipc/skill-ipc.ts`（`services.packages()`；通道名不改；`setRootPath` 分支迁 `services.packages().setRootPath('skill', root, candidate.path.trim())` 并补用例；返回前投影回 `SkillPackageDescriptor`（12 键）／`SkillRootDescriptor`（5 键）DTO，单测锁键集，新字段只进 B2 `preset:*`）；`packages/harness-runtime/src/runtime.ts`（选项 `skillPackages`→`packages`、`load`→`loadSkill`）；`host/src/main/harness-agent-host.ts`（`createAgentHostPlugins` 的 `agent-runtime` inject 增 `'packages'`；**仅当 `deps.presetRoots` 存在**时构造 `PresetPackageProvider` 并 `ctx.packages!.attach(presetProvider)` 挂 `ctx.effect` detach＋`reconcileLog()`，无 `presetRoots` 时跳过 attach）；`host/src/main/harness-kernel-host.ts`（`KernelHostStatus.services` 12→14：+`plugins`、+`packages`；`IDLE` 同步） |
| B1-T4 | 目录包对账与热重载统一 | `host/src/main/harness-plugins.ts :: createHarnessPlugins`（启动 `ctx.packages.reconcileAll()` 逐包一行打印；`skill-watch` onChange 保持 `skill:changed` 广播）；`host/src/main/harness-agent-host.ts :: createAgentHostPlugins`（`reconcileLog()` 改经统一服务 `reconcileAll()` 打印，不再直接 `console.log`）；`packages/harness-runtime/src/runtime.ts :: HarnessRuntime`（`skill_load` 只经 `packages.loadSkill`） |
| B1-T5 | 描述符单测与「坏目录包不炸内核」 | 新 `packages/harness-core/test/plugin-descriptor.test.ts`（见下）；`host/tests/main/skill-roots-reconcile.test.ts`（改为统一服务 `reconcileAll()` 用例）；`host/tests/main/skill-packages.test.ts`、`host/tests/main/skill-symlink-escape.test.ts`（**不含 `skillPackages` 键，直接 `new SkillPackageProvider(...)` 构造**：构造函数签名／`reconcileLog()`／`kind` 视图适配，断言期望不改）；`host/tests/main/skill-ipc-projection.test.ts`（新：`services.packages()` 投影回 12 键／5 键 DTO 键集锁） |
| B1-T6 | 投影与设置面核验（不改 UI） | 复核 `apps/desktop/src/renderer/src/components/settings/SkillPackagesSection.tsx`、`apps/desktop/src/renderer/src/components/settings/SettingsSubagentsPanel.tsx`、`apps/desktop/src/renderer/src/components/settings/SettingsAgentPresetsPanel.tsx`、`apps/desktop/src/preload/index.ts`、`apps/desktop/src/renderer/src/services/desktop.ts` 在通道不变下零改动（记录「无改」证据）；新增 `KernelHostStatus.services` 键集断言用例（`host/tests/main/harness-kernel-host.test.ts`） |

- **新增／更新测试（B1）**：
  - 新 `packages/harness-core/test/plugin-descriptor.test.ts`：描述符键集≡`HARNESS_PLUGIN_IDS`（37）；kind ∈ 10 值闭集且每枚恰 1 个；`agent-preset` 恰 15 枚且与 `AGENT_IDENTITY_RECORDS` 的 `id` 集相等；trustTier ∈ 4 值且内置全 `builtin`；source 三形语法＋派生规则（多 bundle 首现规则；5 枚未入 bundle 槽的 `source` 期望值逐一锁定 5 值）；`resolveAssembly` 新映射表 7 行逐行断言（非描述符→`plugin_missing`；非法描述符／未知 config 键→`plugin_failed`；既有 4 个 code 不回归；`patch_id_mismatch` 仍不发射）；`ctx.plugins` 投影用例（`list`／`get`／`byKind`／`kinds`／`issues`；`configKeys` 只含键名不含值）。
  - `host/tests/main/skill-packages.test.ts`、`host/tests/main/skill-symlink-escape.test.ts`（直接 `new SkillPackageProvider(...)`，无 `skillPackages` 键；适配构造与 `reconcileLog()`）、`host/tests/main/skill-roots-reconcile.test.ts`（`reconcileAll()`）：统一服务与「坏目录包只进 `unavailableReason` 不炸内核」；新 `host/tests/main/skill-ipc-projection.test.ts`：`host/src/main/bindings/ipc/skill-ipc.ts` 返回键集≡`SkillPackageDescriptor` 12 键／`SkillRootDescriptor` 5 键。
  - `host/tests/main/harness-runtime.test.ts`（7 处改名）、`host/tests/main/agent-load-skill-tier.test.ts`、`host/tests/main/agent-loop-session-events.test.ts`、`host/tests/main/agent-plan-mode.test.ts`（各 1 处改名）：形制迁移，断言期望不改。
  - 新增假设检查：`Object.keys(HARNESS_PLUGIN_DESCRIPTORS).length === 37`（仅 B1 阶段；B2 摘除 8 枚资产后重签为 29，见 B2-T6）；`KernelHostStatus.services` 键集 14。
- **出口门禁（B1）**：G1–G7；改名判据复算 `grep -rn "skillPackages" --include=*.ts --include=*.tsx --include=*.mjs . | grep -v node_modules | grep -v '^./tmp/' | wc -l` → **0**；`grep -rn "reconcileSkillRoots" --include=*.ts --include=*.mjs . | grep -v node_modules | grep -v '^./tmp/' | wc -l` → **0**；`ctx.provide(` 三文件计数复算：`grep -c "ctx.provide(" host/src/main/harness-plugins.ts host/src/main/harness-bindings.ts host/src/main/harness-agent-host.ts` 现读 9／4／1（共 14）→ B1 后 14（净增 0：`skillPackages`→`packages` 同文件改名，处数不变）；含内核 `context.provide('plugins')` 1 处的合计口径 B1 后 15（内核 1 处单列，不计入三文件口径），详见《细化设计》§9.1 与本文 §6.2 行 14；改名判据口径只含 `*.ts`／`*.tsx`／`*.mjs`，`.agents/skills/harness-agent-architecture/SKILL.md` 符号清单残留 `skillPackages` 按《细化设计》§3.4 第 11 行处置（B1 落码经用户授权同步，或出口登记为显式排除的残留项，不计入 23 处／8 文件）。
- **提交与回滚边界**：B1 整体一个功能提交序列（T1／T2 可一小提交，T3 为大提交，T4／T5 另一提交）；不推远端；回滚＝按提交逆序 revert。B1 无不可逆项（不改协议、不改盘格式、不改 `SCHEMA_VERSION`）。
- **风险**：契约面扩张（新类型入内核包，须过包边界）；两套 frontmatter 键集若被顺手改义会打红检查（只读投影，禁止改键集）；改名漏改消费者＝类型／用例打红（`inject` 名单漏改会导致整枚 `plugin_failed`）；`attach` 后预设面 `reconcile` 抛错波及技能面（失败隔离单测）。

### B2 长任务脊柱补全＋1117 落码收口（最小可用首发的收尾）

- **目标**：`ctx.runs`／`ctx.checkpoints` 落地并把两条链接入 `ctx.runs`；D-04 逐单元结论（Q-05 授权后）；D-05 预算启动前估算＋提交前预检；NX-05 资产→Skill；1117 未落面同批（插件身份摘除、`AGENTS.md` 五计数句、词表闸重签、`parent_run_id` 读写腿退场等）；NX-07 摘要卡。
- **前置依赖**：B1；Q-04、Q-05（**需单独授权**）、Q-06、Q-09、Q-08a（**需单独授权**）。

| 任务 | 目标 | 工作项（文件级落点） |
| --- | --- | --- |
| B2-T1 | `ctx.runs` 调度模型（对照《细化设计》§4） | 新 `packages/harness-protocol/src/index.ts`（线 DTO `RunLimits`，与 `AgentLongTaskPolicy` 同位；protocol 不 import `harness-agent`）＋新 `packages/harness-agent/src/run-scheduler.ts`（`import type { RunLimits } from '@soforge/harness-protocol'`，不另立第二份；`RUN_OCCUPIED_STATUSES`、`RUN_LIMIT_RANGES`、`DEFAULT_RUN_LIMITS` 1／3（语义：`maxQueuedPerAccount: 0`＝不允许排队、仍允许占槽 1 个运行；队列上限判定只在确实需要入队时做，《细化设计》§4.1–§4.2／§4.5 用例 10）、`RunSchedulerDeps`（`currentUser`／`presetOf`／`assertCanRun`／`persistRun`／`audit`）、`RunSchedulerService`（`liveRuns(userId)` 只在跑／排队投影、**非历史**；`get`／`cancel`／`confirm`／`resume`／`estimateBudget`））；`packages/harness-agent/src/executor.ts`（`AgentExecutor` 瘦身为执行体：保留 `validateInput`／`payloadTextOf`／`isActive`／`isLive`／`buildOutputs`／`resolvePath`／`renderTemplate` 导出；队列／`#hasOccupied`／`#starting`／`#queuedCount`／`#pendingGates`／限流拒绝迁入 scheduler；`AGENT_QUEUE_LIMIT` 保留为 `DEFAULT_RUN_LIMITS.maxQueuedPerAccount` 口径；**`list(): { agents }` 目录保留不迁**，仍供 `agents:list`／`unavailableReasonOf`）；`packages/harness-agent/src/free-create-chain.ts` 与 `packages/harness-agent/src/loop.ts`（链选择留在执行体，不改两链推导）；`host/src/main/harness-agent-host.ts`（`agent-runtime` apply：构造 scheduler（注入 `currentUser()` 等 `RunSchedulerDeps`）＋`ctx.provide('runs', scheduler)`；`ctx.on('auth/account-changed', prev => scheduler.cancelOwner(prev))`；`ctx.provide('agents', runner)` 保留；`ctx.effect(() => () => scheduler.dispose())`）；`host/src/main/harness-kernel-host.ts`（`KernelHostStatus.services` 增 `runs`；14→15）；`host/src/main/bindings/ipc/transport.ts`（`IpcServices` 增 `runs(): RunSchedulerService`；`createIpcTransportPlugin` 内 `runs: () => requireService<RunSchedulerService>('runs', '运行调度服务')`）；`host/src/main/bindings/ipc/agent-ipc.ts`（`agentsRun`／`agentsRunGet`／`agentsRunCancel`／`agentsRunConfirm`／`agentsRunResume` 改走 `services.runs()`，handler 以 `services.authStore.currentUserId() ?? ''` 取当前用户（通道签名不变；`AuthStore.currentUserId()` 未登录返回 `null`，折空串哨兵——与现网关 `auth.currentUserId() ?? ''` 同口径）；新增 `agents:run-limits` 只读处理器；**`agents:runs-list` 不迁**：仍走 `db.listAgentRuns(owner)`（limit 50，`AgentRunRecordSummary[]`，`loadAgentHistory` 依赖））；`packages/harness-protocol/src/desktop-ipc.ts`（`IPC` 增 `agentsRunLimits = 'agents:run-limits'`；`DesktopBridge` 只增 `agentsRunLimits(): Promise<IpcResult<RunLimits>>`——`RunLimits` 由 index 再导出，protocol 不 import agent）；`apps/desktop/src/preload/index.ts`、`apps/desktop/src/renderer/src/services/desktop.ts`（桥接 `agentsRunLimits`：`agentsRunLimits: () => ipcRenderer.invoke(IPC.agentsRunLimits)` 与 `callBridge((bridge) => bridge.agentsRunLimits())`——`const bridge: DesktopBridge = { … }` 为显式实现，新增必填方法不补即打红 typecheck） |
| B2-T2 | `ctx.checkpoints` 台账与续跑（《细化设计》§5） | `host/src/main/workspace-long-task.ts`（导出 `LongTaskCheckpointStore = WorkspaceLongTaskPort` 别名；常量 1／256 KiB／5 状态不变）；`host/src/main/harness-plugins.ts`（`declare module 'cordis'` 增 `checkpoints?: LongTaskCheckpointStore`）；`host/src/main/harness-agent-host.ts`（`agent-runtime`：`store = deps.longTaskLedger ?? createWorkspaceLongTaskPort(deps.db)`（假库不挂不 provide）；`ctx.provide('checkpoints', store)`；`createAgentGateway` 改经注入 store；重启恢复步 1–5 落点：`deps.db.interruptActiveAgentRuns()`、`resumeLedgerForRun`、`resume` 对账回写、事件面缺失整表恢复＋回填 `unit` 不带 `conclusion`） |
| B2-T3 | D-04 逐单元结论（**Q-05 授权后**；《细化设计》§6） | `packages/harness-agent/src/tools/long-task-tools.ts`（`MAX_UNIT_CONCLUSION_CHARS = 200`；`ReportLongTaskUnitInput.conclusion?`；`isReportLongTaskUnitInput` 校验；`REPORT_LONG_TASK_UNIT_TOOL.inputSchema.properties.conclusion`，`required`／`additionalProperties` 不变）；`host/src/main/harness-agent-host.ts`（`report_unit` 分支写 `unit` payload 的 `conclusion?`（空不写键）；`SESSION_EVENT_KINDS` 仍 14）；`packages/harness-domain/src/session-projection.ts`（`SessionLongTaskUnit.conclusion?`；`foldSessionEvents` 的 `unit` 支保留 `conclusion` 且空不覆盖；终态不回退不变）；`apps/desktop/src/renderer/src/components/workspace/SessionLongTaskCard.tsx`（终态摘要区 `data-testid="long-task-summary"`＋逐单元 `data-testid="long-task-unit-conclusion"`；复用 `longTaskPercentOf`；compact 不渲染；无 `conclusion` 不占位）；三语 `apps/desktop/src/renderer/src/locales/<locale>/workspace.json` 增词条（≤2 枚／语） |
| B2-T4 | D-05 预算估算与预检（《细化设计》§7） | `packages/harness-protocol/src/index.ts`（线 DTO `LongTaskBudgetEstimate`／`LongTaskEstimateDegradedReason` 3 值闭集 `'no-long-task'｜'empty-input'｜'estimate-unavailable'`，与 `AgentLongTaskPolicy` 同位；`AgentBudgetEstimateParams`＝`{ presetId: string; input: AgentRunInput }`；protocol 不 import `harness-agent`）；`packages/harness-agent/src/long-task.ts`（`import type` 自协议，不另立第二份；`LONG_TASK_ESTIMATE_DEGRADED_REASONS` 3 值闭集常量留 agent，与协议同集单测锁；`estimateLongTaskBudget`（`payloadTextOf` 口径的 `string.length`；`longTaskBudgetProblem` 同一公式不复制；`budgetLimitChars = maxTurns * unitChars`）；`resolveLongTaskPolicy` 默认 24／1200 不变）；`packages/harness-protocol/src/desktop-ipc.ts`（`IPC.agentsBudgetEstimate = 'agents:budget-estimate'`；再导出 `LongTaskBudgetEstimate`／`LongTaskEstimateDegradedReason`；`DesktopBridge`（`packages/harness-protocol/src/desktop-ipc.ts`）增 `agentsBudgetEstimate(params: AgentBudgetEstimateParams): Promise<IpcResult<LongTaskBudgetEstimate>>`）；`host/src/main/bindings/ipc/agent-ipc.ts`（处理器调 `services.runs().estimateBudget(presetId, input)`；优先级：未知 preset 的 `AgentError('invalid_arguments')` **原样重抛**，`presetOf`／描述符读取的其他异常 → 退化原因 `estimate-unavailable`，未声明 `longTask` → `no-long-task`；裸返回经 IpcResult `handle` 包裹）；`packages/harness-agent/src/run-scheduler.ts`（只读 `estimateBudget(presetId: string, input: AgentRunInput): LongTaskBudgetEstimate`）；`host/src/main/harness-agent-host.ts`（`exit_plan_mode` 预检调用点不动——唯一 fail-closed）；`apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx`（提示位：可估算／越界提示／退化只展示上限；不阻断提交）；`apps/desktop/src/preload/index.ts`、`apps/desktop/src/renderer/src/services/desktop.ts`（桥接） |
| B2-T5 | NX-05 资产→Skill 包（Q-09 选 A 时按 1117 既定形制） | 在 `packages/harness-skill/skills/<角色>/SKILL.md` 建 8 枚 `kind: skill` 包（无 `tool` 键）；`packages/harness-agent/src/identity.ts` 资产 8 条记录退场、字段常量留原文件；`packages/harness-agent/agents` 对应目录退场；`packages/harness-skill/src/skill-fs.ts` 解析器兼容既有 `SKILL_FRONTMATTER_KEYS` 9 键 |
| B2-T6 | 1117 未落面同批收口 | `packages/harness-core/src/assembly.ts`（`HARNESS_PLUGIN_IDS` 37→29，去 8 枚资产 `agent-*` id；手工改）；`host/src/main/harness-bundles.ts`（`agents` bundle 显式清单 16→8，手工改）；`packages/harness-core/src/plugin-descriptor.ts`（`HARNESS_PLUGIN_DESCRIPTORS` 删 8 枚资产 `agent-*` 条目：键集 37→29、`agent-preset` kind 15→7，与 `HARNESS_PLUGIN_IDS` 同步；手工改——键型 `Readonly<Record<HarnessPluginId, PluginDescriptor>>` 多出 8 键即编译红）；`packages/harness-core/test/plugin-descriptor.test.ts`（同批重签：键集断言 37→29、`agent-preset` 15→7、与 `AGENT_IDENTITY_RECORDS` 的 `id` 集等式保持、kind 10 值闭集与每枚恰 1 kind 保持、5 枚空槽 `source` 锁值不变）；`packages/harness-agent/src/presets/index.ts` 的 `AGENT_PRESET_MANIFEST` 由 `AGENT_IDENTITY_RECORDS.map(...)` 自动派生——删 8 枚身份记录后自动 15→7，**宿主侧无须手改**（`host/src/main/harness-bundles.ts`／`host/src/main/harness-agent-host.ts` 只消费派生结果）；`agents:list` 随之 15→7；`AGENTS.md`（引言五枚计数句 32→24／37→29／5／31→23／dev 32→24，1117 D-21 已授权）；`scripts/check-agent-keywords.mjs`（词表闸重签）；六语词条退场（1117／1118 在飞已做，B2 只复核并补残留）；I-26 镜像物理面、I-28 逐件用例等式重签（以 1117 五件套重签结果为准） |
| B2-T7 | G-06 目录预设管理 IPC＋UI | 新 `host/src/main/bindings/ipc/preset-ipc.ts`（`preset:list-packages`／`preset:roots`／`preset:set-root`／`preset:set-package-enabled`／`preset:trust-confirm`／`preset:trust-revoke`，经 `services.packages()`）；`host/src/main/index.ts`（import `registerPresetIpc` ＋ `ipcModules` 追加 `registerPresetIpc`）；`packages/harness-protocol/src/desktop-ipc.ts`（线 DTO 与 `SkillPackageDescriptor`／`SkillRootDescriptor` 同位：`PresetPackageSource`＝`'builtin'｜'project'｜'custom'｜'user'`、`PresetRootSource`＝`'project'｜'custom'｜'user'`、`PresetRootPatch`＝`{ enabled?: boolean; path?: string }`、`PresetPackageDescriptor`（15 键，含 `longTask?: AgentLongTaskPolicy`／`unavailableReason?: string`／`error?: string`；由 `services.packages()` 的 `PackageDescriptor` 投影去 `kind`，与 `PresetPackageView` 逐键一致——`longTask` 承载见《细化设计》§3.1 类别扩展键）、`PresetRootDescriptor`（6 键：`source`／`path`／`enabled`／`editable`／`exists`／`packageCount`）；6 通道 `preset:list-packages`（出参 `IpcResult<PresetPackageDescriptor[]>`）／`preset:roots`（出参 `IpcResult<PresetRootDescriptor[]>`）／`preset:set-root`（入参 `source`＋`PresetRootPatch`）／`preset:set-package-enabled`（入参 `id`＋`enabled`）／`preset:trust-confirm`（入参 `id`＋`hash`）／`preset:trust-revoke`（入参 `id`）；`DesktopBridge` 只增 `presetListPackages(userId)`／`presetRoots(userId)`／`presetSetRoot(userId, source, patch)`／`presetSetPackageEnabled(userId, id, enabled)`／`presetConfirmTrust(userId, id, hash)`／`presetRevokeTrust(userId, id)`；protocol 不 import agent）；`apps/desktop/src/renderer/src/components/settings/SettingsAgentPresetsPanel.tsx`（列表／信任／启停／不可用原因）；`apps/desktop/src/renderer/src/components/settings/SettingsSubagentsPanel.tsx`（入口改指，1109）；`apps/desktop/src/preload/index.ts`、`apps/desktop/src/renderer/src/services/desktop.ts`（桥接） |
| B2-T8 | Q-08a 退场（**Q-08a 授权后**；《细化设计》§8.3） | 生产点 8 面逐条删：`packages/harness-protocol/src/index.ts :: AgentRunSnapshot.parentRunId`；`packages/harness-protocol/src/desktop-ipc.ts :: AgentRunRecordSummary.parentRunId`；`host/src/main/bindings/ipc/agent-ipc.ts`（`agents:runs-list` 映射停止透出）；`host/src/main/harness-agent-host.ts :: persistRun` 与 `createAgentGateway`；`host/src/main/workspace-db.ts`（`putAgentRun`／`getAgentRun`／`listAgentRuns` SQL 去 `parent_run_id` 引用；`listAgentRunsByParent` 删除；**DDL 列与索引留到 B3**；`SCHEMA_VERSION` 仍 7）；`packages/harness-agent/src/executor.ts`／`packages/harness-agent/src/preset.ts`／`packages/harness-agent/src/loop.ts`／`packages/harness-agent/src/free-create-chain.ts`（`dispatchedByRunId?`／`parentRunId?` 字段与透传删）；测试面 `host/tests/main/harness-agent-dispatch.test.ts`、`host/tests/main/workspace-db-parent.test.ts`、`packages/harness-agent/test/executor.test.ts`、`packages/harness-agent/test/free-create-chain.test.ts`（改「键不存在」负向断言；`docs/test-evidence/1098-acceptance-probe.test.ts` 属历史证据由用户确认后保留） |

- **新增／更新测试（B2）**：
  - 新 `packages/harness-agent/test/run-scheduler.test.ts`：迁移对照 10 条（《细化设计》§4.5 表）；旧 `packages/harness-agent/test/executor.test.ts` 中 `AGENT_QUEUE_LIMIT`／`#queuedCount`／`#hasOccupied` 等价用例全部保留并通过。
  - `packages/harness-agent/test/long-task.test.ts` 增估算两臂＋退化臂 ×3＋组合臂（`policyReadFailure: true`＋`policy: null` → `estimate-unavailable`，`inputText: null`＋`policy: null` 同断）＋`exit_plan_mode` 预检不回归（《细化设计》§7.3 表）。
  - 新 `packages/harness-agent/test/long-task-tools.test.ts`（**新文件**；现盘无）：`conclusion` 接受／超长拒／非字符串拒／空串归一；`host/tests/main/agent-long-task-ledger.test.ts`、`host/tests/main/agent-long-task-progress.test.ts`：投影 `conclusion` 折叠＋终态不回退＋旧事件无键不变；`host/tests/main/workspace-long-task.test.ts`：重启恢复步 1–5。
  - `host/tests/main/harness-kernel-host.test.ts`／`host/tests/main/skill-roots-reconcile.test.ts`：`services` 键集 15；
  - DOM：`apps/desktop/tests/renderer/long-task-card-dom.test.tsx`（终态摘要区＋逐单元结论＋无结论不占位＋compact 不出）；新增 `apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx` 提示位 DOM／单元用例（可估算／越界提示／退化只显上限；提交不被阻断）；`apps/desktop/tests/renderer/settings-agent-presets-dom.test.tsx` 增目录预设管理用例；`apps/desktop/tests/domain/locale-surface-retired.test.ts` 保持绿。
  - IPC 映射／桥接用例（《细化设计》§10.4「类型检查＋IPC 映射用例」）：断言 `packages/harness-protocol/src/desktop-ipc.ts` 的 `IPC` 新增键（`agentsRunLimits`／`agentsBudgetEstimate` 与 `preset:*` 6 通道）与 `apps/desktop/src/preload/index.ts` 的 `const bridge: DesktopBridge = { … }` 逐键显式实现、`apps/desktop/src/renderer/src/services/desktop.ts` 的 `callBridge((bridge) => bridge.<方法>(…))` 逐通道对齐；`npm run typecheck` 兜底漏补桥接方法。
  - 1117 相关用例等式重签：按 1117 五件套重签清单（本表只列判据，不预写推导数——《细化设计》§11 BH-04）。
  - 退场用例：`host/tests/main/harness-agent-dispatch.test.ts`、`host/tests/main/workspace-db-parent.test.ts` 改负向断言。
- **出口门禁（B2）**：G1–G7；复算：`parentRunId`／`dispatchedByRunId`／`listAgentRunsByParent` 在 `host/src`／`packages/harness-agent/src`／`packages/harness-protocol/src`／`host/src/main/bindings` 检索 → 0（`parent_run_id` 仅 `host/src/main/workspace-db.ts` DDL 两处，等 B3）；`longTaskBudgetProblem(` 在 `packages` `host` 调用点复算 2 处（估算 1＋预检 1）并归类断言；描述符 29（键集 ≡ `HARNESS_PLUGIN_IDS` 29；`agent-preset` 15→7；B1 出口「描述符 37」仅 B1 阶段成立）；`AGENTS.md` 五计数复算 24／29／5／23／24（口径见 §6.2）；`node scripts/check-agent-keywords.mjs` 重签后通过；`node scripts/smoke-desktop.mjs` active 32→24（B4a 后 28）。
- **提交与回滚边界**：**Q-05 与 Q-08a 相关改动各自独立提交**（便于逐项回滚与单独审计，不与 1117 面混）；其余按 T1→T8 拆提交；不推远端。B2 中 1117 面（T5／T6）与协议字段删减（T8）均不可逆，回滚＝ revert 提交并重跑对应判据（T8 回滚需重签 `AgentRunSnapshot` 契约，B3 尚未开始故无冲突）。Q-05 回滚＝移除 `conclusion` 字段与摘要区（事件载荷可留空键不出现，向后兼容）。
- **风险**：`ctx.runs` 拆层回归（队列位次、awaiting-confirmation 占槽等，以迁移对照 10 条守）；改写 `packages/harness-agent/src/executor.ts` 与 `host/src/main/harness-agent-host.ts` 碰在飞改动（须等 B0 收口）；协议字段删减触已入库契约（Q-08a 授权）；`AGENTS.md` 五计数写错（以复算命令为准）；`session_events` 64 KiB 预算被 `conclusion` 挤占（`MAX_UNIT_CONCLUSION_CHARS = 200` 远小于 `SESSION_EVENT_MAX_BYTES`）；协议新增通道（`preset:*`、`agents:budget-estimate`、`agents:run-limits`）不在 `contract-snapshot` 覆盖面内（`contract-snapshot` 只看 `packages/harness-runtime/src/mcp.ts` 工具面与 `HARNESS_SKILL_DESCRIPTOR_FIELDS`——见 R-10）。

### B3 红线授权批（全部需单独授权）

- **目标**：把需要单独授权的三项红线变更按 Q-07 A／Q-08b A／Q-10 A 落码：`AppLocale` 6→3；`SCHEMA_VERSION` 7→8＋去列与索引；`AGENTS.md` 新红线句（及触发时的 `contract-snapshot --write`）；同步文档现态句。
- **前置依赖**：B2；Q-07 选 A、Q-08b 选 A、Q-10 选 A；**全部项均需用户单独授权**（B2 前置的 Q-05／Q-08a 不重复计入本批）。

| 任务 | 目标 | 工作项（文件级落点） |
| --- | --- | --- |
| B3-T1 | `AppLocale` 6→3（Q-07；《细化设计》§8.4） | `packages/harness-protocol/src/desktop-ipc.ts`（`APP_LOCALES` 6→3；`AppLocale` 窄化；`isAppLocale` 同步）；消费面（命令范围含 `host/tests`：`grep -rln "APP_LOCALES\|AppLocale" host/src host/tests packages/harness-protocol/src apps/desktop/src apps/desktop/tests` → 11 文件，2026-12-18 实测，落码前复跑重取）：**需改（5 文件）**——`packages/harness-protocol/src/desktop-ipc.ts`（定义源）、`host/src/main/locale.ts`（注释 2 处旧口径改写；`hostLocaleOf`／`setAppLocale` 签名复核）、`apps/desktop/src/renderer/src/runtime/services/i18n.ts`（注释 2 处旧口径改写）、`apps/desktop/tests/domain/locale-surface-retired.test.ts`（翻正：协议闭集亦无退场档）、`host/tests/main/renderer-recovery.test.ts`（注释改「协议 AppLocale 三值」；`NATIVE_LOCALES` 断言不变）；**仅复核、不改（6 文件）**——`host/src/main/confirm-prefs.ts`、`host/src/main/index.ts`、`host/src/main/bindings/ipc/app-ipc.ts`、`apps/desktop/src/renderer/src/runtime/services/platform.ts`、`apps/desktop/tests/renderer/skeleton-survivability.test.tsx`、`host/tests/main/startup-notice.test.ts`（不 import `AppLocale`／`APP_LOCALES`，只调 `setAppLocale`；仅一句注释提及旧六值，可选随批改注释；**不在逐文件改窄集类型断言清单内**） |
| B3-T2 | `SCHEMA_VERSION` 7→8 去列与索引（Q-08b；《细化设计》§8.2） | `host/src/main/workspace-db.ts`（`SCHEMA_VERSION = 8`；`agent_runs` DDL 去 `parent_run_id TEXT`；删 `CREATE INDEX IF NOT EXISTS idx_agent_runs_parent`；`idx_agent_runs_user` 保留；表数仍 10；沿用「旧库不逐级迁移、命中即隔离重建」现约定，不写 `ALTER TABLE`）；测试：`host/tests/main/workspace-db-parent.test.ts`／新列集断言（`agent_runs` 列集不含 `parent_run_id`；索引集不含 `idx_agent_runs_parent`；`SCHEMA_VERSION === 8`；`CREATE TABLE IF NOT EXISTS` 仍 10） |
| B3-T3 | `AGENTS.md` 新红线句＋文档现态句（Q-10） | `AGENTS.md`（存储行 v7→v8／表数／去 `parent_run_id`／`idx_agent_runs_parent` 抬版史；候选 §2／§3 插件与目录包红线句视 B1／B4a 而定）；`docs/CONTRACTS.md`／`docs/REQUIREMENTS.md` 现态句 |
| B3-T4 | `contract-snapshot --write`（仅触发时） | `scripts/contract-snapshot.mjs` 的 `--write` **仅当**改 MCP 工具面或 `HARNESS_SKILL_DESCRIPTOR_FIELDS` 时跑一次并落 `gates/mcp-tools.snapshot.json`，随后必跑 `--check`；否则只跑 `--check` |

- **新增／更新测试（B3）**：`apps/desktop/tests/domain/locale-surface-retired.test.ts` 翻正；`host/tests/main/renderer-recovery.test.ts` 改窄集断言（注释／期望）；`host/tests/main/startup-notice.test.ts` 仅复核（不 import `AppLocale`／`APP_LOCALES`，不属窄集断言清单，可选改一句注释）；新 `host/tests/main/workspace-db-schema.test.ts`（版本 8／列集／索引集／10 表）；旧库隔离重建用例（若既有测试面覆盖，重跑并更新版本期望）。
- **出口门禁（B3）**：G1–G7；复算：`grep -n "export const SCHEMA_VERSION" host/src/main/workspace-db.ts` → 8；`grep -n "parent_run_id\|idx_agent_runs_parent" host/src/main/workspace-db.ts` → 0；`grep -n "export const APP_LOCALES" packages/harness-protocol/src/desktop-ipc.ts` → 3 值；`node scripts/contract-snapshot.mjs --check` 绿；`npm run check:docs` 绿。
- **提交与回滚边界**：T1／T2／T3／T4 各自独立提交（便于逐项审计）；不推远端。**不可逆**：枚举窄化与去列不可逆（旧库命中即隔离重建，旧 locale 请求按非法值拒绝）。回滚＝revert 提交＋重跑判据（T2 回滚后旧库与新库语义需以现约定说明）。
- **风险**：枚举窄化触多文件编译错（按 `grep -rln "APP_LOCALES\|AppLocale"` 实测取全）；去列后旧库隔离重建的数据可见性说明（现约定已如此，需在 `docs/CONTRACTS.md` 现态句写明）；`AGENTS.md` 红线句改动需与 Q-10 授权范围严格一致（不越界改其它红线）。

### B4a 空槽补齐与策略服务（不依赖 Q-03）

- **目标**：4 枚空槽落地（`tool-llm-text`／`policy-approval`／`policy-quota`／`policy-egress`；`skill-provider-extension` 归 B4b）；`ctx.policy`；可选 `ctx.workflows`／`ctx.modelAdapters`；1108／1111／1112／1113／1114 的改写落点。
- **前置依赖**：B1（＋B3 若涉红线）；Q-01 已答即可，**不依赖 Q-03**。

| 任务 | 目标 | 工作项（文件级落点） |
| --- | --- | --- |
| B4a-T1 | 4 枚空槽插件落地 | `packages/harness-core/src/assembly.ts`（`HARNESS_PLUGIN_IDS` 中对应 4 枚由「已声明未实现」转实现，声明未实现 5→1〔仅 `skill-provider-extension`〕；**不改 id 形制**）；**`host/src/main/harness-bundles.ts` 显式收编 4 槽**（现 5 槽不在任何 bundle，必须补入）：`tool-llm-text`→`llm` bundle；`policy-approval`／`policy-quota`／`policy-egress`→`desktop-core`＋`mcp-core` 两 bundle（沿用现多 bundle 成员口径）；`skill-provider-extension` 不动、`agents` bundle 不动；描述符表 `HARNESS_PLUGIN_DESCRIPTORS` 4 枚的 `source` 预期值不变（`tool-llm-text`→`bundle:llm`；`policy-approval`／`policy-quota`／`policy-egress`→`bundle:desktop-core`，按 bundle 序首现规则），入 bundle 后由物化覆盖校验收口（`PluginDescriptor` 是 7 字段闭集，无 `implemented` 字段——「已实现 24→28」由 `host/src/main/harness-plugins.ts` 新增 4 枚插件表项体现）；**B4a 连带复算**：已实现 24→28、已声明未实现 5→1、`desktop` profile 23→27、`dev` profile 24→28、`mcp-only` 13→16、`smoke-desktop` active 24→28（`AGENTS.md` 计数句不在 1117 D-21 已授权范围 → 列为待授权／回填项，不擅改）；实现落点：`tool-llm-text`（工具注册：文本模型工具面）、`policy-approval`／`policy-quota`／`policy-egress`（策略插件，见 B4a-T2）；`host/src/main/harness-plugins.ts`（新插件表项＋`ctx.provide('policy', ...)`）；`host/src/main/harness-kernel-host.ts`（`services` 不强制新增投影；若新增须同步 `IDLE`） |
| B4a-T2 | `ctx.policy` 服务（《细化设计》§9.3） | 新 `packages/harness-core/src/services.ts`（或同文件）`declare module 'cordis'` 增 `policy?: HarnessPolicyService`；`HarnessPolicyService`（`toolPolicyOf`／`budgetPolicyOf`／`confirmPolicyOf`／`listRules`／`registerRule`）；`policy-approval` 提供 `ctx.provide('policy', …)`；`ToolExecutionPipeline` 保持 `policy → approval → guard → exec → post-execute` 强制点不变；`packages/harness-agent/src/run-scheduler.ts`／`packages/harness-agent/src/long-task.ts` 读取改 `ctx.policy.budgetPolicyOf`（估算与 `exit_plan_mode` 预检公式与调用点不变）；`host/src/main/harness-plugins.ts`（`write_article` 的 policy `ask` 走管道，不改强制点） |
| B4a-T3 | 条件服务 `ctx.workflows`／`ctx.modelAdapters`（若开） | 新 `workflow-template` 类插件与 `model-adapter` 类插件（五件套取号新增 id）；描述符表（B1 新增的 `HARNESS_PLUGIN_DESCRIPTORS`）只增对应条目；`packages/harness-core/src/plugin-descriptor.ts` 的 kind 枚举已含 `workflow-template`／`model-adapter`（B1 已闭集），本任务只落实现 |
| B4a-T4 | 1108／1111／1112／1113／1114 改写落点 | 按 1117 五件套重签后的既有批文档；本表不预写推导数（《细化设计》§11 BH-04） |

- **新增／更新测试（B4a）**：策略查询用例（`toolPolicyOf`／`budgetPolicyOf`／`confirmPolicyOf` 读回与现行为逐条一致）；管道强制点用例（deny／ask 必落审批事件，不绕过 `ToolExecutionPipeline`）；4 枚空槽 ACTIVE 断言（内核装配后插件状态，`skill-provider-extension` 仍为空槽未实现）；bundle 收编断言（4 槽所在 bundle 含之；展开数 `desktop` 27／`dev` 28／`mcp-only` 16）；条件服务若开则补描述符单测。
- **出口门禁（B4a）**：G1–G6（G7 裁剪）；复算：声明未实现 5→1；4 枚空槽 `ACTIVE`；已实现 24→28；bundle 展开 `desktop` 23→27／`dev` 24→28／`mcp-only` 13→16；`smoke-desktop` active 24→28；`node scripts/check-package-boundaries.mjs` 绿；`npm run check:ai` 绿；`AGENTS.md` 计数句变动不在 1117 D-21 授权内 → 待授权／回填，不擅改。
- **提交与回滚边界**：B4a 按任务拆提交；不推远端；回滚＝ revert 单任务提交（策略服务回滚需同时还原 `packages/harness-agent/src/run-scheduler.ts`／`packages/harness-agent/src/long-task.ts` 的策略读取，避免引用缺失）。**不引入新依赖则无需单独授权**；若引入新依赖，按 `AGENTS.md` §6 另取授权。
- **风险**：策略面与管线强制点不一致（不得绕过 `ToolExecutionPipeline`）；4 枚空槽落地后 `AGENTS.md` 计数口径可能变动（若改红线段落，归 Q-10／B3 后补授权；本批不擅改）；4 槽收编入 bundle 后展开数与 `smoke-desktop` active 变动（已列连带复算）；`ctx.policy` 与 `ctx.runs` 预算读取短暂并存（迁移以 B4a-T2 一次切完）。

### B4b 第三方可执行插件包（仅 Q-03 选 B 且单独授权才开）

- **目标**：D-01 第三档：子进程隔离宿主；`skill-provider-extension` 空槽落地；安全契约五条全落。
- **前置依赖**：B1、B4a；Q-03 选 B 且单独授权。**默认保持不加载**。

| 任务 | 目标 | 工作项（文件级落点） |
| --- | --- | --- |
| B4b-T1 | 子进程隔离宿主 | 新隔离宿主（承载可执行插件包的 stdio／JSON-RPC 通道；宿主侧代理与资源配额；崩溃隔离）；`packages/harness-core/src/plugin-descriptor.ts` 中 `signed-executable` 信任档的实际装载门禁 |
| B4b-T2 | `skill-provider-extension` 空槽落地 | 该插件实现经隔离宿主装载可执行技能包；该槽现不在任何 bundle（5 槽之一），须同时加入 bundle（建议 `desktop-core`＋`mcp-core`，沿用多 bundle 口径）并更新描述符 `source`；声明未实现 1→0；bundle 展开数与 `smoke-desktop` active 随之重算（不预写推导数，按落码实跑填） |
| B4b-T3 | 安全契约五条 | ①签名信任根与轮换；②能力声明→强制点映射（`provides`／`inject` 白名单；插件工具调用仍必须过 `ToolExecutionPipeline` 与 `ctx.policy`／审批）；③凭据零暴露；④子进程资源与崩溃隔离；⑤安装与依赖审批（`ctx.audit` 审计行） |

- **新增／更新测试（B4b）**：隔离宿主单测（杀掉子进程后宿主 `KernelHostStatus.state` 不 `failed`，依赖插件 PENDING；配额超限拒绝）；签名／轮换用例（坏签名拒装；旧根签新根成功＋审计行；轮换后旧签名包拒装）；能力白名单用例（越白名单 `provides`／`inject` 拒装；代理发起的工具调用命中管线）；凭据零暴露用例；安装审批用例（缺确认不装载，审计行在）。
- **出口门禁（B4b）**：G1–G6（G7 裁剪）；安全契约五条逐条用例；`node scripts/check-package-boundaries.mjs` 绿。
- **提交与回滚边界**：**需用户单独授权**（进程模型变更、可能新增依赖）；整批一个提交序列，不推远端；回滚＝默认关闭第三档装载（开关回默认不加载），再 revert 宿主提交。
- **风险**：第三档是信任面最大扩张（Q-03 未答或答 A 则本批不开，默认保持不加载）；新依赖需授权；凭据或路径泄漏（明文禁入子进程）。

### B5 观测、真机与多形态评估

- **目标**：`ctx.telemetry`（REQ-O）；LT-14 真模型 E2E；LT-12b 与 1115／1118 真机臂；1107／1108／1109／1111／1112／1113 未执行走查臂；多形态（Q-12）。
- **前置依赖**：B2；Q-11、Q-12；新增依赖需授权；真机端点由用户提供。

| 任务 | 目标 | 工作项（文件级落点） |
| --- | --- | --- |
| B5-T1 | `ctx.telemetry`（《细化设计》§9.3） | 新遥测插件（五件套取号新增 id；`ctx.provide('telemetry', ...)`）；`HarnessTelemetryService`（`record`／`startSpan`／`enabled`）；默认 no-op 实现；attributes 禁凭据与绝对路径；`SESSION_EVENT_KINDS` 不变；`packages/harness-core/src/services.ts` `declare module 'cordis'` 增 `telemetry?` |
| B5-T2 | LT-14 真模型 E2E（Q-11） | 用户提供桌面模型连接后跑；证据落 `docs/DESIGN-LONG-TASK-SPEC.md` §14 的 LT-14 槽位（真机档）；若 Q-11 答 B 则先本地 mock 端点并记「非真机」 |
| B5-T3 | 真机臂与走查臂 | LT-12b 紧凑条／终态／空态真机臂；1115／1118 真机臂；1107／1108／1109／1111／1112／1113 未执行走查臂（读数落对应文档） |
| B5-T4 | 多形态评估（Q-12；D-08 仅边界声明） | 若 Q-12 选 A（推荐默认）：只立边界声明与评估记录，不施工；若选 B：另按五件套取号评估（`transport-ipc` 去 Electron 依赖等属独立评估，非首版施工项） |

- **新增／更新测试（B5）**：telemetry 用例（no-op 默认零副作用；attributes 清洗；span 生命周期）；LT-14 有档；真机走查读数。
- **出口门禁（B5）**：G1–G7（真机臂在 G 之外另列证据）；`npm run check:docs`；LT-14 证据槽位非空（真机档）。
- **提交与回滚边界**：按任务拆提交，不推远端；telemetry 可一键关闭（默认 no-op）；真机依赖外部模型。
- **风险**：真机依赖外部模型与密钥（未提供则 LT-14 停在未执行，如实记录）；不纳入首版则边界声明停在文档；新增依赖需授权。

## §3 Q 映射表（Q-01…Q-13，含 Q-08a／Q-08b）

| Q | 问题（摘蓝图 §5） | 推荐默认 | 阻塞批次 | 是否需单独授权 | 依赖工作项 |
| --- | --- | --- | --- | --- | --- |
| Q-01 | 插件装载与信任模型选哪档（D-01）？ | B（统一描述符＋三档；第三档 B4b 且单独授权、默认不加载） | B1 | 否 | B1-T1、B1-T2、B1-T5 |
| Q-02 | 目录包（技能＋预设）是否统一到 `ctx.packages` 与一份信任库（D-02）？ | B（共用脊柱＋各自扩展键，盘格式不变） | B1 | 否 | B1-T3、B1-T4、B1-T5、B2-T7 |
| Q-03 | 是否允许第三方可执行插件包、何时（D-01 第三档）？ | B（子进程隔离＋签名＋显式启用，B4b 才开；默认保持不加载） | B4b | **是** | B4b-T1…T3 |
| Q-04 | 长任务调度是否升格 `ctx.runs`（D-03）？ | B（升格：队列粒度＝账号、活跃槽闭集、队列上限闭集可配、会话内 FIFO、取消与账号切换级联、迁移对照用例） | B2 | 否 | B2-T1、B2-T2 |
| Q-05 | 逐单元结论与交付清单摘要怎么落（D-04）？ | B（`report_unit` 只增可选 `conclusion`＋投影只增字段＋摘要卡） | B2（**前置放行**） | **是** | B2-T3 |
| Q-06 | 预算面是否补启动前估算与界面提示（D-05）？ | B（输入体量估算只提示不阻断；退化＝未声明 `longTask`／空输入／估算不可得；展示策略上限 `maxTurns`×`unitChars`） | B2 | 否 | B2-T4 |
| Q-07 | `AppLocale` 是否收窄为三值（NX-08）？ | A（收窄，放 B3 授权批） | B3 | **是** | B3-T1 |
| Q-08a | 协议/IPC 的 `parentRunId` 与 `dispatchedByRunId`、`listAgentRunsByParent`／`parent_run_id` 读写腿是否退场（不改 `SCHEMA_VERSION`）？ | A（退场） | B2（**前置放行**） | **是** | B2-T8 |
| Q-08b | `SCHEMA_VERSION` 7→8 与去 `agent_runs.parent_run_id` 列／`idx_agent_runs_parent` 何时放行（NX-06 后半）？选项 A／B，详见蓝图 §5 | A（1117 验收后单独批＝B3） | B3 | **是** | B3-T2 |
| Q-09 | 资产→Skill 是否确认按 1117 既定形制执行（1117 D-22／NX-05）？ | A（按 1117 既定形制执行） | B2 | 否 | B2-T5 |
| Q-10 | `contract-snapshot --write`（仅触发时）与超出 1117 D-21 射程的 `AGENTS.md` 新红线句是否随 B3 授权批放行？ | A（同批授权） | B3 | **是** | B3-T3、B3-T4 |
| Q-11 | 真模型 E2E（LT-14）的端点与密钥谁提供（NX-09）？ | A（用户提供桌面模型连接后跑） | B5 | 否（端点由用户提供） | B5-T2 |
| Q-12 | Web／CLI／移动多形态是否进本轮路线（D-08）？ | A（不进，只立边界） | B5 | 否 | B5-T4 |
| Q-13 | 1115 在飞 `UNRESPONSIVE_GRACE_MS`（12 秒）取值是否签？ | A（签 12 秒） | B0 | 否（随 B0） | B0-T4 |

**用户未答之前不落码**：上表任何 Q 未答，其阻塞批次不得开工；已答项以用户答复为准回填并同步蓝图 §5 表（回填蓝图需用户授权）；Q-03／Q-05／Q-07／Q-08a／Q-08b／Q-10 触及红线或需单独授权，即使答复「是」也须按 `AGENTS.md` §6 逐项单独放行后才落码。1117 D-21 已授权的 `AGENTS.md` 引言五枚计数句随 B2 同批，不再逐项授权；`AGENTS.md` §2 目录包受控例外句在飞已改，B0 入库后仅复核。

## §4 五件套取号建议

| 批 | 建议号 | 取名建议 | 取号规则 |
| --- | --- | --- | --- |
| B1 | 1120 | `docs/02-需求/1120-插件描述符与目录包统一/`（五件套五枚） | 开工前按 `docs/02-需求/` 现有最大号＋1 实测取；若被在飞批占用则顺延 |
| B2 | 1121 | `docs/02-需求/1121-长任务脊柱补全与1117落码收口/` | 同上 |
| B3 | 1122 | `docs/02-需求/1122-红线授权批/` | 同上 |
| B4a | 1123 | `docs/02-需求/1123-空槽补齐与策略服务/` | 同上 |
| B4b | 1124 | `docs/02-需求/1124-第三方可执行插件包/` | 仅 Q-03 选 B 且单独授权才取号 |
| B5 | 1125 | `docs/02-需求/1125-观测真机与多形态评估/` | 同上 |

- 「五件套」＝`docs/02-需求/<号>-<名>/` 下五枚：需求清单／功能设计／系统设计／测试设计／验收清单（命名以 `docs/README.md` 现行口径为准，开工前查）。
- 本两枚文档（细化设计／实施方案）**不建** `docs/02-需求/` 目录、不占五件套号；批次开工时另行取号（蓝图约定）。
- 取号前先跑：`ls docs/02-需求 | sort | tail -3` 核最大号。**现读（2026-12-18）：最大号 1118；1119 已被本设计预览（细化设计／实施方案）占用，故批次五件套自 1120 起取号。**

## §5 依赖图、并行点与最小可用首发

```
B0（在飞收口；Q-13）
 └─> B1（Q-01、Q-02）──────────────────────────┐
      ├─> B2（Q-04、Q-05*、Q-06、Q-09、Q-08a*）──┼─> B3（Q-07*、Q-08b*、Q-10*，全部单独授权）
      │     └─> B5（Q-11、Q-12；新增依赖授权）
      └─> B4a（不依赖 Q-03；新依赖另授权）──> B4b（仅 Q-03*=B 且单独授权）
```

（`*` ＝需用户单独授权；实线＝硬依赖；B4a／B4b 可在 B2／B3 之后或并行开工，只要 B1 已收口。）

- **最小可用首发＝B0＋B1＋B2**：B3 是红线授权批（可紧随其后）；B4a／B4b／B5 为后续可选。
- **硬依赖**：B0→B1→B2→B3；B1→B4a→B4b；B2→B5。
- **可并行**（不破硬依赖）：见 §1.3 的 P-1…P-4；B4a 可与 B2／B3 并行（前提 B1 已收口且不碰 `packages/harness-agent/src/executor.ts`／`host/src/main/harness-agent-host.ts` 里 B2 正在改的文件——可等 B2 的 T1／T2 落地后再并行）。
- **不可并行禁点**：B1 改名 T3 与 B2 开工；B3 与 B2（B3 去列依赖 B2 的 Q-08a 退场后 SQL 现状）。

## §6 测试与验收矩阵、红线复算表

### 6.1 测试与验收矩阵（批 → 关键用例 → 门禁）

| 批 | 单元／集成测试（新增或更新） | 可跑门禁 | 复算断言 |
| --- | --- | --- | --- |
| B0 | 无新测试（仅复核既有） | G1–G7 | porcelain 收口、旧名（全量 6→3 文件；排他 4→1 仅蓝图；待改三件 3→0）、`docs` md 数 |
| B1 | `packages/harness-core/test/plugin-descriptor.test.ts`；`host/tests/main/skill-packages.test.ts`、`host/tests/main/skill-symlink-escape.test.ts`、`host/tests/main/skill-roots-reconcile.test.ts`、`host/tests/main/skill-ipc-projection.test.ts`；`host/tests/main/harness-runtime.test.ts` 等 4 枚改名用例；`host/tests/main/harness-kernel-host.test.ts`（services 14） | G1–G7 | `skillPackages` 0；`reconcileSkillRoots` 0；`HARNESS_PLUGIN_IDS` 37；描述符 37（仅 B1 阶段成立；B2 摘除后 29）；`KernelHostStatus.services` 14；`ctx.provide` 三文件 9／4／1（＝14）→ B1 后 14（净增 0）；含内核 `context.provide('plugins')` 口径 15 |
| B2 | `packages/harness-agent/test/run-scheduler.test.ts`（10 条）；`packages/harness-agent/test/long-task.test.ts`（估算两臂＋退化 ×3＋组合臂＋预检）；新 `packages/harness-agent/test/long-task-tools.test.ts` 结论校验；`host/tests/main/agent-long-task-ledger.test.ts`／`host/tests/main/agent-long-task-progress.test.ts`／`host/tests/main/workspace-long-task.test.ts`；DOM：`apps/desktop/tests/renderer/long-task-card-dom.test.tsx`、`apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx` 提示位、`apps/desktop/tests/renderer/settings-agent-presets-dom.test.tsx`；退场负向断言 | G1–G7（`check-agent-keywords` 重签、smoke active 32→24，B4a 后 28） | `parentRunId`／`dispatchedByRunId`／`listAgentRunsByParent` 0；`longTaskBudgetProblem(` 2；`AGENTS.md` 五计数 24／29／5／23／24；`agents:list` 15→7；`HARNESS_PLUGIN_IDS` 29；描述符 29（键集 ≡ `HARNESS_PLUGIN_IDS` 29；`agent-preset` 15→7）；`agent-*` 16→8；`agents` bundle 16→8；desktop 31→23；dev 32→24；`KernelHostStatus.services` 15；`SESSION_EVENT_KINDS` 14 不变；`SCHEMA_VERSION` 仍 7 |
| B3 | `apps/desktop/tests/domain/locale-surface-retired.test.ts` 翻正；`host/tests/main/renderer-recovery.test.ts`（窄集断言）／`host/tests/main/startup-notice.test.ts`（仅复核）；新 `host/tests/main/workspace-db-schema.test.ts`（8／列集／索引集／10 表）；旧库隔离重建用例更新 | G1–G7（`contract-snapshot --check`） | `APP_LOCALES` 3；`SCHEMA_VERSION` 8；`parent_run_id`／`idx_agent_runs_parent` 0；`CREATE TABLE` 10；`contract-snapshot --check` 绿；`check:docs` 绿 |
| B4a | 策略查询用例；管道强制点用例；4 枚空槽 ACTIVE 断言；bundle 收编断言（`desktop` 27／`dev` 28／`mcp-only` 16）；条件服务描述符用例（若开） | G1–G6（G7 裁剪） | 声明未实现 5→1；4 槽 ACTIVE；已实现 24→28；`desktop` 23→27／`dev` 24→28／`mcp-only` 13→16；`smoke-desktop` active 24→28；契约快照不变 |
| B4b | 隔离宿主／签名轮换／能力白名单／凭据零暴露／安装审批用例 | G1–G6（G7 裁剪） | 安全契约 5 条逐条绿；声明未实现 1→0 |
| B5 | telemetry 用例；LT-14 证据档；真机走查读数 | G1–G7＋真机证据 | `npm run check:docs`；LT-14 槽位非空 |

### 6.2 红线复算表（每条断言＝计数＋复算命令／口径）

| # | 断言 | 现读（2026-12-18） | 目标 | 复算命令／口径 | 批 |
| --- | --- | --- | --- | --- | --- |
| 1 | `HARNESS_PLUGIN_IDS` 枚数 | 37 | 29 | R2 一行 `node -e` 首列输出 | B2 |
| 2 | 已实现插件枚数 | 32 | 24（B2）→28（B4a） | R2 第二列 | B2／B4a |
| 3 | 已声明未实现 | 5 | 5（B2）→1（B4a）→0（B4b） | R2 第三列 | B2／B4a／B4b |
| 4 | `agent-*` 插件 id | 16 | 8 | R2 末列 | B2 |
| 5 | `agents` bundle 成员 | 16 | 8 | R2 同口径按 `host/src/main/harness-bundles.ts` 子集计 | B2 |
| 6 | desktop profile 展开 | 31 | 23（B2）→27（B4a） | R2 同口径（`PROFILE_BUNDLES` 展开） | B2／B4a |
| 7 | dev profile 展开 | 32 | 24（B2）→28（B4a） | 同上 | B2／B4a |
| 8 | `mcp-only` 展开 | 13 | 13（B2）→16（B4a） | 同上；不含 `agents` bundle | B2／B4a |
| 9 | `agents:list` 预设数 | 15 | 7 | `grep -c "^    id: 'agent-" packages/harness-agent/src/identity.ts`＝15（8 asset＋7 dedicated） | B2 |
| 10 | 资产 `carrier` | 8 | 0 | `grep -c "carrier: 'asset'," packages/harness-agent/src/identity.ts` | B2 |
| 11 | dedicated `carrier` | 7 | 7 | `grep -c "carrier: 'dedicated'," packages/harness-agent/src/identity.ts` | B2 |
| 12 | `skillPackages` 残留 | 23 处／8 文件 | 0 | `grep -rn "skillPackages" --include=*.ts --include=*.tsx --include=*.mjs . \| grep -v node_modules \| grep -v '^./tmp/' \| wc -l` | B1 |
| 13 | `reconcileSkillRoots` 残留 | 4 处／2 文件 | 0 | 同口径换词 | B1 |
| 14 | `ctx.provide(` 三文件（＋含内核合计） | 三文件 9／4／1（共 14）；含内核 14 | 三文件：B1 14 → B2 16 → B4a 17～19 → B5 18～20；含内核 `context.provide('plugins')`：B1 15 → B2 17 → B4a 18～20 → B5 19～21 | `grep -c "ctx.provide(" host/src/main/harness-plugins.ts host/src/main/harness-bindings.ts host/src/main/harness-agent-host.ts`（内核 1 处单列） | B1／B2／B4a／B5 |
| 15 | `KernelHostStatus.services` 布尔 | 12 | 14（B1）→15（B2） | 键集断言用例＋ `grep -c "services" host/src/main/harness-kernel-host.ts` 人工核对 | B1／B2 |
| 16 | `SESSION_EVENT_KINDS` | 14 | 14 | R4 一行 | B2 不回归 |
| 17 | `longTask` 键数 | 4 | 4 | `RESOLVED` 键集断言（`maxTurns`／`unitChars`／`readScope`／`progressMode`） | B2 不回归 |
| 18 | `SCHEMA_VERSION` | 7 | 8（B3） | `grep -n "export const SCHEMA_VERSION" host/src/main/workspace-db.ts` | B3 |
| 19 | `CREATE TABLE` 数 | 10 | 10 | `grep -c "CREATE TABLE IF NOT EXISTS" host/src/main/workspace-db.ts` | B3 |
| 20 | `APP_LOCALES` 值数 | 6 | 3 | `grep -n "export const APP_LOCALES" packages/harness-protocol/src/desktop-ipc.ts` | B3 |
| 21 | `AssemblyIssueCode` 值数 | 7 | 7 | R2 awk 一行 | B1 不回归 |
| 22 | MCP 工具数 | 4 | 4 | `grep -c "^      name: '" packages/harness-runtime/src/mcp.ts`；`contract-snapshot --check` | 全批 |
| 23 | `AGENTS.md` 五计数 | 32／37／5／31／32 | 24／29／5／23／24 | R2 同口径＋ `grep -n "32 个插件实现\|37 个 id" AGENTS.md` 人工核对 | B2 |
| 24 | 旧名 `apps/mobile-android` 文档面 | 全量 6 文件／排他 4 文件 | B0 后：全量 3 文件（蓝图＋本两枚 1119 新文档）／排他 1 文件（仅蓝图，5 处 5 行，待回填） | `grep -rln "apps/mobile-android" AGENTS.md docs`；排他 `… \| grep -v 'docs/design-preview/1119-Agent-Harness-垂类DSH-AI应用目标态重塑-'` | B0 |
| 25 | `check-agent-keywords` | 未复核（落码前跑；本文未跑任何门禁） | B2 重签后绿 | `node scripts/check-agent-keywords.mjs` | B2 |
| 26 | 冒烟 active 插件 | 32 | 24（B2）→28（B4a） | `node scripts/smoke-desktop.mjs` 输出 | B2／B4a |

> 红线判据的推导数（一级槽、签字候选、夹具等，蓝图 §3.3 行 1 所列）未附复算命令，本文不复述其绝对值（《细化设计》§11 BH-04）；以 1117 五件套重签后的实测为准。

## §7 提交与回滚总则

| # | 总则 |
| --- | --- |
| 1 | **默认不推**：任何批的提交、推送、发布、部署只凭用户明示授权；B0 起每批开工前取得用户对「提交范围」的确认。 |
| 2 | **批内小提交**：按 §2 的任务编号各自成小提交（T 号进提交信息或正文）；Q-05／Q-08a（B2）与 Q-07／Q-08b／Q-10（B3）相关改动各自独立提交，便于单独审计与回滚。 |
| 3 | **不改写历史**：回滚一律 `git revert` 对应提交，不 rebase 已有提交、不 `reset --hard`。 |
| 4 | **不可逆清单**：B2 的 Q-08a 字段删减（协议载荷键）与 1117 面（插件身份摘除）；B3 的 `AppLocale` 窄化与 `SCHEMA_VERSION` 7→8 去列（旧库命中即隔离重建）。不可逆项落码前须具备用户对该项的单独授权记录。 |
| 5 | **每批必跑复算**：出口门禁之外，逐条复算 §6.2 对应行；复算命令随批留档（提交信息或验收清单）。 |
| 6 | **排他**：`.qoder/`（如有）、本地构建残留（`apps/mobile-android/`）不入仓、不提交、不擅改 `.gitignore`。 |
| 7 | **文档先行**：每批开工前按 §4 取五件套号（除 B0 外）；本两枚 L5 文档不替代五件套。 |

## §8 风险登记册

| 编号 | 风险 | 触发 | 缓释 |
| --- | --- | --- | --- |
| R-01 | 在飞面跨多批，收口错序打红判据 | B0 提交 | 按现盘分组核对；B0 后每批重跑自身判据（继承蓝图 R-01） |
| R-02 | 计数漂移（37／16／15／117 等写死） | B1–B3 | 每条断言附复算命令（§6.2）；落码批重取读数（继承 R-02） |
| R-03 | 摘除 8 枚插件身份连带硬断（冒烟 32→24、词表闸门、按 id 写死的用例等式） | B2 | 1117 同批重签，留「改前→改后」对照（继承 R-03） |
| R-04 | 红线变更或契约字段删减未授权先动 | B2 前置／B3 | §3 未答不落码；逐项授权；独立提交（继承 R-04） |
| R-05 | 新描述符契约令契约面扩张 | B1 | 只增不改 id 形制；`check-package-boundaries` 与 `check:ai` 守门；单测锁 37 键集（B2 摘除后重签 29 键） |
| R-06 | 目录包跨工作区续跑语义超范围 | B2 | 续跑仍以单工作区为界（蓝图 R-06 默认），不实现跨工作区 |
| R-07 | 第三方可执行插件包信任面 | B4b | 默认不加载；Q-03 选 B 且单独授权；安全契约 5 条用例逐条绿（继承 R-07） |
| R-08 | `?? apps/mobile-android/` 本地构建残留误入仓 | B0 | 提交前列出排除清单；只 `git add` 具体路径，不用 `git add -A` |
| R-09 | 改名漏改消费者（`inject` 名单、`IpcServices`）⇒ `plugin_failed` 或整批红 | B1 | 全仓检索 0 残留判据；类型检查＋既有套件；「迁移不改义」逐条对照 |
| R-10 | 新桌面 IPC 通道不在 `contract-snapshot` 覆盖面（快照只比 `packages/harness-runtime/src/mcp.ts` 与 `HARNESS_SKILL_DESCRIPTOR_FIELDS`） | B2 | 新通道各自补单测与类型契约；按需评估是否扩展快照脚本（另走五件套，不擅改） |
| R-11 | `ctx.runs` 拆层回归（队列位次、awaiting-confirmation 占槽、取消级联） | B2 | 迁移对照 10 条（《细化设计》§4.5）＋旧 executor 用例保留 |
| R-12 | `conclusion` 挤占 `session_events` 单事件 64 KiB 预算 | B2 | `MAX_UNIT_CONCLUSION_CHARS = 200` 常量＋超长拒绝用例；仍远小于 `SESSION_EVENT_MAX_BYTES`（64 KiB） |
| R-13 | 旧库隔离重建致用户数据可见性变化（B3 去列／抬版） | B3 | 沿用现约定并在 `docs/CONTRACTS.md` 现态句写明；单测覆盖旧版本库隔离路径 |
| R-14 | 真机／真模型臂长期未执行（LT-14 等） | B5 | 如实记「未执行／未核验」；Q-11 提供端点前不伪造证据（继承蓝图未执行面口径） |
| R-15 | 五计数句写错或与 1117 重签口径漂移 | B2 | `AGENTS.md` 计数句以 §6.2 第 23 行复算为准；1117 重签结果并入后复跑 |

## §9 待用户拍板事项清单

### 9.1 必答 Q（未答之前不落码）

| Q | 一句话 | 推荐默认 | 单独授权 |
| --- | --- | --- | --- |
| Q-01 | 插件描述符统一？ | B | 否 |
| Q-02 | 目录包统一＋改名为主批完成？ | B | 否 |
| Q-03 | 第三方可执行插件包？ | B（默认不加载，B4b 才开） | **是** |
| Q-04 | 长任务调度升格 `ctx.runs`？ | B | 否 |
| Q-05 | `report_unit` 只增 `conclusion`？ | B | **是** |
| Q-06 | 启动前预算估算只提示？ | B | 否 |
| Q-07 | `AppLocale` 收窄为三值？ | A | **是** |
| Q-08a | 父字段／`dispatchedByRunId`／`listAgentRunsByParent` 退场？ | A | **是** |
| Q-08b | `SCHEMA_VERSION` 7→8 去列？ | A | **是** |
| Q-09 | 资产→Skill 按 1117 形制？ | A | 否 |
| Q-10 | `contract-snapshot --write` 与 `AGENTS.md` 新红线句随 B3？ | A | **是** |
| Q-11 | LT-14 端点与密钥？ | A | 否（端点由用户提供） |
| Q-12 | Web／CLI／移动多形态进本轮？ | A（不进，只立边界） | 否 |
| Q-13 | 12 秒 `UNRESPONSIVE_GRACE_MS` 签？ | A（签 12 秒） | 否（随 B0） |

### 9.2 需用户拍板的非 Q 事项

| # | 事项 | 建议 |
| --- | --- | --- |
| P-01 | 审阅本文与《细化设计》两枚文档（L5 design-preview）后是否转入五件套取号（B1 起 1120…） | 先审两枚文档，再按 Q 答复逐批取号 |
| P-02 | 《细化设计》§11 待蓝图回填 BH-01…BH-05 是否授权回填蓝图 v4 | 建议授权回填；未授权前本文口径为准（不擅改蓝图） |
| P-03 | 盘面-01（`apps/phone` 文档面对齐）放 B0 或另议 | 建议放 B0（§2 B0-T3） |
| P-04 | B0 提交范围与是否推送 | 提交需用户明示；推送默认不做；`apps/mobile-android/` 残留排除 |
| P-05 | 是否同意 §7 的独立提交粒度（Q-05／Q-08a／B3 各项分别提交） | 建议同意 |
| P-06 | 是否接受「`ctx.packages` 状态文件合一份（`<userData>/packages.json`）＋旧文件只读保留」的设计建议（《细化设计》§3.2） | 建议接受；也可只合一逻辑、不合物理文件 |
| P-07 | B4a／B4b／B5 是否纳入本轮（首版只承诺 B0＋B1＋B2＋B3） | 建议首版只承诺 B0＋B1＋B2，B3 随授权批，B4a／B4b／B5 后议 |

**未答之前不落码**：§9.1 任一 Q 未答，其阻塞批次不得开工；即使答复「是」，Q-03／Q-05／Q-07／Q-08a／Q-08b／Q-10 亦须按 `AGENTS.md` §6 的单独授权口径逐项放行。

## §10 文档自检记录

- **A-01**（已复核）：本文为两枚新增文件之一（另一枚为《细化设计》）；未修改蓝图、`AGENTS.md`、`docs/README.md`、`docs/REQUIREMENTS.md`、`docs/CONTRACTS.md` 或任何既有／在飞文件；未提交、未推送、未动暂存区。
- **A-02**（已复核）：源码引用均为「仓内相对路径＋符号名」，无 `文件:行号` 写法；裸 basename 仅格式 token。
- **A-03**（已复核）：计数附复算命令（《细化设计》§12.2 R1–R4）或推导口径；未把推导值写成实测；未跑任何构建／测试／门禁命令（仅只读复算）。
- **A-04**（待复核，独立复评）：WBS 覆盖 B0／B1／B2／B3／B4a／B4b／B5；每批含目标、文件级落点、前置依赖、测试、出口门禁、提交与回滚边界、风险；Q-01…Q-13（含 Q-08a／Q-08b）全数入表；「未答之前不落码」复述；最小可用首发＝B0＋B1＋B2。
- **A-05**（待复核，独立复评）：B0 反映现盘（HEAD `7c48daf`、porcelain 199／写两枚后 201、`git diff HEAD --shortstat` 154／5015／8913、暂存区 6 条 `D `）；`apps/mobile-android` 旧名文档面对齐只列一条（盘面-01 归 B0）；与《细化设计》相互引用一致。

**写完两枚后的期望盘面（复核用）**：

| 命令 | 期望 | 说明 |
| --- | --- | --- |
| `git status --porcelain \| wc -l` | **201**（现 199＋两枚 `??`） | 若实测与此不符，以实测为准并如实报告 |
| `git status --porcelain \| grep '^?? docs/design-preview/1119-' \| wc -l` | 3（蓝图＋《细化设计》＋本文） | |
| `git diff HEAD --shortstat` | 154 files changed, 5015 insertions(+), 8913 deletions(-) | 两枚为未跟踪文件，不进 `git diff HEAD`；**预期不变** |
| `git diff --cached --shortstat` | 6 files changed, 4758 deletions(-) | 暂存区未动 |
| `git diff --shortstat` | 148 files changed, 5015 insertions(+), 4155 deletions(-) | 142 ` M`＋6 ` D` 未动 |
| `find docs -name '*.md' \| wc -l` | 117 | 115＋2 |
| `ls docs/design-preview/*.md \| wc -l` | 10 | 8 md＋2 新（目录共 15 项＝10 md＋5 html） |
| `wc -l` / `wc -c` 两枚 | 行／字节数以最终实测为准 | 写入后实测并列最终回复 |
