# 1119 Agent Harness 垂类 DSH AI 应用目标态重塑 —— 细化设计

| 项 | 值 |
| --- | --- |
| 编号 | 1119 |
| 名称 | Agent Harness 垂类 DSH AI 应用目标态重塑 · 细化设计 |
| 层 | L5 `docs/design-preview/`（裁定与设计层；不走五件套门禁，不新建 `docs/02-需求/` 目录） |
| 作者阶段 | Agent「需求分析」（Researcher） |
| 日期 | 2026-12-18 |
| 修订 | v1（2026-12-18）：首版；基于蓝图 v3（`docs/design-preview/1119-Agent-Harness-垂类DSH-AI应用目标态重塑蓝图.md`）细化。v1.1（2026-12-18）：第三轮评审修订（B-01…B-11／S-01…S-11／P-1…P-4 一次修完；只改本枚与《实施方案》）。v1.2（2026-12-18）：第四轮评审修订（C-01…C-03／N-01…N-07／P-5／P-6 一次修完；只改本枚与《实施方案》）。v1.3（2026-12-18）：收尾润色轮（R3-01…R3-04 同步；只改本枚与《实施方案》） |
| 状态 | **细化设计 v1（基于蓝图 v3）**；与姊妹篇《实施方案》（`docs/design-preview/1119-Agent-Harness-垂类DSH-AI应用目标态重塑-实施方案.md`）配套审阅；§5 Q 未答之前不落码 |
| 效力 | **目标态细化设计，非现状描述**。不重开蓝图已定 D-01…D-08；与现行规范／代码冲突处以现行代码与契约为准；不直接覆盖 `docs/DESIGN-LONG-TASK-SPEC.md`、`docs/REQUIREMENTS.md`、`docs/CONTRACTS.md` 等现行规范，落地按五件套另取号 |
| 事实基线 | 2026-12-18 现盘（HEAD `7c48daf`）：`git status --porcelain` **199** 条（` M` 142／` D` 6／`D ` 6／`??` 45，含本蓝图；写入本文与《实施方案》两枚后为 **201**）；`git diff HEAD --shortstat`＝154 files changed, 5015 insertions(+), 8913 deletions(-)；`git diff --cached --shortstat`＝6 files changed, 4758 deletions(-)；`git diff --shortstat`＝148 files changed, 5015 insertions(+), 4155 deletions(-)；`docs` 下 md 115 篇（写入两枚后 117）。**蓝图 §3.1 是上午时点快照（HEAD `1c1b229`、porcelain 198 基线），本文以现盘为准**（差异见 §1.2） |
| 计数约定 | 计数即断言：每个数字附复算命令（编号 R1…R4，见 §12.2）或推导口径；「现读」＝2026-12-18 现盘；「目标」＝目标态推导值（未落码，不写成实测） |
| 引用约定 | 源码引用一律「仓内相对路径＋符号名」，不写行号；路径均为仓内相对路径（格式 token：`SKILL.md`／`AGENT.md`／`AGENTS.md`／`soforge.package.json` 不按路径判）；**逐字引文**内的裸 basename 为显式例外（引文不改字，引后须附全路径，见 §8.5） |
| 关联 | 蓝图 v3 · 实施方案 v1 · `docs/DESIGN-LONG-TASK-SPEC.md` · `docs/VERSION-NEXT-BACKLOG.md` · `docs/02-需求/1117-子智能体维度退场与预设目录化/1117-子智能体维度退场与预设目录化-需求清单.md` · `docs/02-需求/1118-三语适配收敛/1118-三语适配收敛-需求清单.md` |

**怎么读**：想先看口径与现盘差异 → §1；逐项细化（对应任务清单 a–i）→ §2 插件描述符与装配（a）→ §3 目录包（b）→ §4 `ctx.runs`（c）→ §5 `ctx.checkpoints`（d）→ §6 D-04 逐单元结论（e）→ §7 D-05 启动前预算估算（f）→ §8 契约增量与退场（g）→ §9 `ctx.*` 接缝总表（h）→ §10 边界、不变量与验收（i）；蓝图内部需回填处 → §11；本文自检 → §12。《实施方案》负责批次（B0…B5）、Q 映射、门禁与回滚，本文只回答「做成什么样、判据是什么」。

> **1126 现态注记（2026-12-18）**：`agent-artist` 已并链（`sessionShape: 'plan'`＋`longTask: {}`），15/15 内置预设全部声明 `longTask` 并走 `runAgentLoop`；本文 §R9「双链调度」等两条链叙述为 1119 设计时点的目标态，`free-create` 链保留休眠、无在册预设命中（整面退役／协议枚举收窄待授权），现态以 1126 落码为准。

> **1131 现态注记（2026-12-19）**：上一条的「保留休眠／待授权」已被 1131 批执行掉，本文这些设计时点口径不再对现盘成立——§4 的 `RUN_OCCUPIED_STATUSES = ['running','awaiting-confirmation']` 与 R2／R6／R9、§4.5 迁移对照里「awaiting-confirmation 仍占槽」「双链」那几条不再落地：`packages/harness-agent/src/free-create-chain.ts` 整件删除、`sessionShape` 轴连同协议类型 `AgentPresetSessionShape` 除名（故 §3.1 表里 `PRESET_FRONTMATTER_KEYS` 写的 11 键现读为 10 键）、确认门挂起态随链退场；§9 `budgetPolicyOf` 返回型里 `progressMode` 的 `'off' | 'step' | 'unit'` 现读为两值闭集且 `off` 已在宿主调用边界真不写事件。上述改动已随 `3b058bc` 入库（复算＝`git grep -n free-create-chain HEAD -- packages` 现读 0 命中）；〔原句「代码只在工作树、尚未入库（写作时现读 HEAD＝`4ffabd9`）」是该 commit 之前的时点值，保留供对照〕；预设枚数现读 7/7 而非 15/15（复算见 [DESIGN-LONG-TASK-SPEC.md](../DESIGN-LONG-TASK-SPEC.md) §2）。

## §0 一页纸

1. **不重开蓝图已定 D**：D-01 统一 `PluginDescriptor`＋三档装载；D-02 目录包共用 `PackageDescriptor` 脊柱＋一份 `PackageTrustStore`；D-03 长任务调度升格 `ctx.runs`；D-04 `report_unit` 只增可选 `conclusion`＋投影只增字段＋摘要卡；D-05 启动前估算仅提示＋提交前预检唯一 fail-closed、不加第五键；D-06 红线分授权点；D-07 接缝按批增量；D-08 协议不动、只立边界。
2. **未答 Q 一律按蓝图「推荐默认」展开**，逐处标注 `〔Q-xx〕`；标「**需单独授权**」者（Q-03／Q-05／Q-07／Q-08a／Q-08b／Q-10）未获授权前只写设计、不落码。
3. **接缝算术**：现读 14 条 `ctx.*` → B1 15（+`ctx.plugins`；`ctx.skillPackages` 改名 `ctx.packages` 并名、不净增）→ B2 17（+`ctx.runs`、`ctx.checkpoints`）→ B4a 18～20（+`ctx.policy`，条件 +`ctx.workflows`／`ctx.modelAdapters`）→ B5 19～21（+`ctx.telemetry`）。`KernelHostStatus.services` 12 布尔 → B1 14（+`plugins`、`packages`）→ B2 15（+`runs`），其余新缝不强制投影。
4. **现盘基线**：HEAD `7c48daf` 已把 `apps/mobile-android` 更名为 `apps/phone`（181 文件）；porcelain 199；`git diff HEAD --shortstat`＝154／5015／8913 与蓝图 §3.1 一致；暂存区只剩 6 条已暂存删除；`?? apps/mobile-android/` 为本地构建残留不入仓。**`apps/phone` 更名文档面统一对齐记一条（盘面-01，归 B0）**。
5. **零新增插件 id**：B1／B2 不新增 `HARNESS_PLUGIN_IDS` 成员——`ctx.plugins` 由内核根上下文 `provide`；`ctx.packages` 由 `skill-provider-custom` 改名提供；`ctx.runs`／`ctx.checkpoints` 由 `agent-runtime` 提供。清单口径仍 37 枚，摘除 8 枚资产插件身份后 37→29 不被本细化破坏。
6. **不变量守住**：`SESSION_EVENT_KINDS` 14 不变、`AssemblyIssueCode` 7 值不变、`longTask` 4 键不变、台账 v1／256 KiB／5 状态不变、MCP 4 工具形状不变（`contract-snapshot --check` 保持）、盘格式（`SKILL.md`／`AGENT.md` 三根）不变。

## §1 口径与基线

### 1.1 与蓝图的关系及标注记号

| 记号 | 含义 |
| --- | --- |
| 〔Q-xx〕 | 该设计依赖蓝图 §5 某 Q 的答复；未答时按蓝图「推荐默认」展开（括号内写明默认档） |
| 〔需单独授权〕 | 触及红线或已入库契约删减，按 `AGENTS.md` §6 与蓝图 D-06 逐项单独授权；未授权不落码 |
| 现读 | 2026-12-18 现盘（含未提交在飞改动）实测；附复算命令或口径 |
| 目标 | 目标态推导值；附推导口径，**不写成实测** |
| 未执行 | 本两枚文档未跑任何构建／测试／门禁命令（只读复算除外），见 §12 |

**决策与章节对照**：D-01 → §2；D-02 → §3；D-03 → §4／§5；D-04 → §6；D-05 → §7；D-06（红线分授权点）→ 各节「需单独授权」标注＋§8；D-07（接缝按批增量）→ §9；D-08 → §10。Q-01…Q-10（含 Q-08a／Q-08b）在对应节的表内或行内标注推荐默认；**Q-11（LT-14 真机端点）、Q-12（多形态，见 §10.1）、Q-13（B0 签 12 秒）不改变本细化的契约与判据**，批次归属与推荐默认见《实施方案》§3。

### 1.2 事实基线（现盘 vs 蓝图 §3.1 上午时点快照）

**蓝图 §3.1 是上午时点快照，本文以现盘为准。** 现盘与快照的差额全部来自一次已入库的更名提交与一条本地残留：

| 项 | 蓝图 §3.1（上午快照） | 现盘 2026-12-18（本文基线） | 差额原因（复算：R1） |
| --- | --- | --- | --- |
| HEAD | `1c1b229` | `7c48daf` `refactor(phone): 移动端工程目录 apps/mobile-android 改名为 apps/phone` | 更名已入库（181 files changed, 46 insertions(+), 11 deletions(-)） |
| porcelain 总数 | 198 基线（含蓝图 199） | 199（不含本文与《实施方案》） | 180 条 `R ` 随提交入库；暂存区只剩 `D ` 6；新增本地残留 `?? apps/mobile-android/` 1 行 |
| ` M`／` D`／`D `／`??` | 142／6／6／44 | 142／6／6／45 | `??` +1（`apps/mobile-android/`；蓝图 1 行仍在其中） |
| `git diff HEAD --shortstat` | 154／5015／8913 | 154／5015／8913 | 不变 |
| `git diff --cached --shortstat` | 快照未列（180 R＋6 D 推得） | 6 files, 4758 deletions | 180 条已暂存更名离开暂存区 |
| `git diff --shortstat` | （快照未列） | 148／5015／4155 | 142 ` M`＋6 ` D` 的工作区差额 |
| `docs` 下 md | 114（写蓝图后 115） | 115（写两枚后 117） | 同 |
| `apps/mobile-android` 路径 | 在盘 | 代码目录已改 `apps/phone`；`apps/mobile-android/` 仅剩未跟踪构建残留（不入仓）；文档面写旧名：**全量口径 6 文件**（`AGENTS.md`、`docs/README.md`、`docs/VERSION-NEXT-BACKLOG.md`、蓝图、本细化设计、实施方案；B0 改三份既有文档后 3 文件），**排他口径（排除本两枚 1119 新文档）4 文件**（`AGENTS.md`、`docs/README.md`、`docs/VERSION-NEXT-BACKLOG.md`、蓝图；B0 后 1 文件＝仅蓝图） | 见 1.3 盘面-01 |

```bash
# R1 现盘面（写入本文与《实施方案》后复跑：porcelain 201、docs md 117；其余不变）
git log --oneline -1
git status --porcelain | wc -l
git status --porcelain | cut -c1-3 | sort | uniq -c
git diff HEAD --shortstat
git diff --cached --shortstat
git diff --shortstat
find docs -name '*.md' | wc -l
grep -rln "apps/mobile-android" AGENTS.md docs   # 全量 6 文件（现，含本两枚 1119 文档）→ B0 后 3 文件（蓝图＋本两枚）
grep -rln "apps/mobile-android" AGENTS.md docs | grep -v 'docs/design-preview/1119-Agent-Harness-垂类DSH-AI应用目标态重塑-'   # 排他 4 文件（现：AGENTS.md、docs/README.md、docs/VERSION-NEXT-BACKLOG.md、本蓝图）→ B0 后 1 文件（仅本蓝图）
grep -rln "apps/mobile-android" AGENTS.md docs/README.md docs/VERSION-NEXT-BACKLOG.md   # B0 待改三件：现 3 文件 → B0 后 0
```

### 1.3 基线对齐项（只列一条）

**盘面-01 `apps/phone` 更名文档面对齐**：代码目录与 Git 历史已随提交 `7c48daf` 完成更名（`apps/mobile-android` → `apps/phone`，181 文件）；**文档面仍写旧名**（复算：全量 `grep -rln "apps/mobile-android" AGENTS.md docs` → 6 文件：`AGENTS.md`、`docs/README.md`、`docs/VERSION-NEXT-BACKLOG.md`、本蓝图、本细化设计、实施方案；排他 `… | grep -v 'docs/design-preview/1119-Agent-Harness-垂类DSH-AI应用目标态重塑-'` → 4 文件：`AGENTS.md`、本蓝图、`docs/README.md`、`docs/VERSION-NEXT-BACKLOG.md`；分处数：`AGENTS.md` 6 处 3 行、`docs/README.md` 1 处 1 行、`docs/VERSION-NEXT-BACKLOG.md` 2 处 2 行、本蓝图 5 处 5 行；本两枚 1119 新文档自身处数随修订变动、不自报，以命令复算为准）。处置：**归 B0 收口批一项**——B0 改 `AGENTS.md`／`docs/README.md`／`docs/VERSION-NEXT-BACKLOG.md` 的旧路径字样为新目录名（纯事实更名对齐，不改语义）；本蓝图 5 处旧名（5 行）由用户授权后另回填（§11 BH-01），不随 B0 擅改。`apps/mobile-android/` 本地残留（`.gradle` 等构建缓存）不入仓、不提交、不擅改 `.gitignore`。

### 1.4 待蓝图回填（不在本文擅改，见 §11）

本文在细化中发现蓝图 v3 有 5 处内部需回填／措辞收紧（BH-01…BH-05），**一律列 §11，不擅自改蓝图**；凡涉及口径处本文按「现盘／现行代码」写明并标注「与蓝图措辞的差异」。

## §2 （a）插件描述符、kind／trustTier 闭集与装配（D-01／Q-01）

> 依赖：〔Q-01 推荐默认 B〕。归档：B1。不新增插件 id；不改 37 枚现 id 形制。

### 2.1 `PluginDescriptor` 字段闭集（7 字段，只增不改义，走五件套取号）

| 字段 | 目标类型 | 必填 | 语义与判定口径 | 现读锚点 | 约束 |
| --- | --- | --- | --- | --- | --- |
| `id` | `string`（内置＝`HarnessPluginId`） | 是 | 唯一标识；**沿用现 37 枚 id 形制不改** | `HARNESS_PLUGIN_IDS` | 同 id 不覆盖；目录包与内置／保留 id 撞名＝丢弃并记 `unavailableReason`（`PresetPackageProvider` 的 `reserved` 集已如此） |
| `kind` | `PluginKind`（10 值闭集，见 2.3） | 是 | 能力类别；装配查询与 UI 分组维度 | 现仅「可执行组件」一种，无 `kind` 轴 | 新 kind 需五件套只增；每枚内置 id 恰 1 个 kind |
| `version` | `string`（semver） | 是 | 描述符版本；目录包取 frontmatter `version` | `SKILL_FRONTMATTER_KEYS`／`PRESET_FRONTMATTER_KEYS` 均含 `version` | 同 id 高版本不自动替换，须重新信任；哈希一变旧信任失效 |
| `capabilities` | `{ provides: readonly string[]; inject: readonly string[] }` | 是 | `provides`＝该插件 `ctx.provide` 的服务名；`inject`＝Cordis `inject` 名单 | 现读 14 处 `ctx.provide`（`host/src/main/harness-plugins.ts` 9／`host/src/main/harness-bindings.ts` 4／`host/src/main/harness-agent-host.ts` 1）；各插件 `inject` 数组 | `provides` 只能取服务名白名单（B4b 强制点，见 2.8）；单测断言 37 枚描述符的 `provides`＋`inject` ⊆ 现读服务名∪目标新增服务名 |
| `configSchema` | `{ fields: readonly ConfigFieldSpec[] }` | 是（可为空数组） | 配置字段闭集；`resolveAssembly` 打补丁按此校验 | `resolveAssembly` 的 patch 段；`PluginEntry.config` | `ConfigFieldSpec = { key: string; type: 'string' ｜ 'number' ｜ 'boolean' ｜ 'enum'; optional?: boolean; enumValues?: readonly string[] }`；未知 patch 键→issue（2.6） |
| `trustTier` | `PluginTrustTier`（4 值闭集，见 2.4） | 是 | 信任档；决定可否装载与是否须逐包确认 | 目录包哈希信任 `trustedHash` | 内置一律 `builtin`；目录包 `trusted-directory`；第三档 `signed-executable`；`untrusted` 不可装载 |
| `source` | `PluginSource`（三形） | 是 | 来源定位 | `PROFILE_BUNDLES`；`SKILL_ROOT_NAMES`／`PRESET_ROOT_NAMES` | `bundle:<name>` ｜ `dir:<root>:<path>` ｜ `package:<name>@<version>`；**内置 `source` 显式写入编译期描述符表**（`HARNESS_PLUGIN_DESCRIPTORS`）：已入 bundle 的写 `bundle:<bundleId>`（一 id 多 bundle 时按 `HARNESS_BUNDLES` 定义序取首现，如 `store-workspace-db`→`bundle:desktop-core`、`transport-mcp`→`bundle:transport-desktop`）；5 枚「已声明未实现、未入任何 bundle」的空槽写**预期归属**——`tool-llm-text`→`bundle:llm`；`policy-approval`／`policy-quota`／`policy-egress`→`bundle:desktop-core`；`skill-provider-extension`→`bundle:desktop-core`（暂记，B4b 入 bundle 时按实际归属改）；物化时对已装配项以实际首现 `bundle:<bundleId>` 覆盖校验（不一致→单测红）；单测锁 5 枚空槽的期望 `source` 值 |

### 2.2 契约草案（新文件 `packages/harness-core/src/plugin-descriptor.ts`，B1）

```ts
export type PluginKind =
  | 'service-provider' | 'tool' | 'skill-package' | 'agent-preset' | 'workflow-template'
  | 'model-adapter' | 'transport' | 'policy' | 'host-binding' | 'engine'

export type PluginTrustTier = 'builtin' | 'trusted-directory' | 'signed-executable' | 'untrusted'

export type PluginSource =
  | `bundle:${string}` | `dir:${string}:${string}` | `package:${string}@${string}`

export interface ConfigFieldSpec {
  key: string
  type: 'string' | 'number' | 'boolean' | 'enum'
  optional?: boolean
  enumValues?: readonly string[]
}

export interface PluginCapabilities {
  provides: readonly string[]
  inject: readonly string[]
}

export interface PluginDescriptor {
  id: string
  kind: PluginKind
  version: string
  capabilities: PluginCapabilities
  configSchema: { fields: readonly ConfigFieldSpec[] }
  trustTier: PluginTrustTier
  source: PluginSource
}

/** 物化后的描述符（装配结果用）：描述符 ＋ 运行态只读投影 */
export interface ResolvedPluginDescriptor extends PluginDescriptor {
  enabled: boolean
  config?: Readonly<Record<string, unknown>>
}

/** 编译期描述符目录：键集 ≡ `HARNESS_PLUGIN_IDS`（`import type { HarnessPluginId } from './assembly.ts'` ＋ 单测锁 37 键；B2 摘除 8 枚资产 `agent-*` 后随 `HARNESS_PLUGIN_IDS` 同步为 29 键、`agent-preset` 15→7，见 §8.5） */
export declare const HARNESS_PLUGIN_DESCRIPTORS: Readonly<Record<HarnessPluginId, PluginDescriptor>>
```

口径：`HARNESS_PLUGIN_IDS` 仍 37 枚（复算：R2）；描述符表 37 键（`Object.keys(HARNESS_PLUGIN_DESCRIPTORS).length` 单测断言 37；B2 摘除 8 枚资产插件后键集 37→29、`agent-preset` 15→7，同批重签面见 §8.5）；**表内不含运行时可变字段**（`enabled`／fiber 状态属运行态投影，见 2.7）。

### 2.3 `kind` 闭集（10 值）与内置 37 枚归属草案（单测锁全覆盖）

| kind | 语义 | 内置 id（草案） | 枚数（目标推导） |
| --- | --- | --- | --- |
| `service-provider` | 提供 `ctx.*` 服务 | `runtime-core`、`llm-gateway`、`comfy-gateway`、`skill-registry`、`tool-registry`、`agent-runtime`、`dev-hmr` | 7 |
| `host-binding` | 把宿主基础设施端口绑成 `ctx.*` 服务 | `store-workspace-db`、`auth-bridge`、`audit-jsonl`、`confirm-native` | 4 |
| `engine` | 重能力引擎绑定 | `engine-comfyui` | 1 |
| `tool` | 注册工具 | `tool-comfy-image`、`tool-llm-text` | 2 |
| `skill-package` | 技能包来源插件 | `skill-provider-builtin`、`skill-provider-custom`、`skill-provider-extension` | 3 |
| `agent-preset` | 预设 Agent 插件 | `agent-character`…`agent-novelist`（15 枚 `agent-*` 预设插件；口径：`grep -c "^    id: 'agent-" packages/harness-agent/src/identity.ts`＝15） | 15 |
| `policy` | 策略／配额／出网规则 | `policy-approval`、`policy-quota`、`policy-egress` | 3 |
| `transport` | 传输形态 | `transport-mcp`、`transport-ipc` | 2 |
| `workflow-template` | 工作流模板声明 | （内置 0 枚；B4a 随 `ctx.workflows` 只增） | 0 |
| `model-adapter` | 模型协议适配 | （内置 0 枚；B4a 随 `ctx.modelAdapters` 只增） | 0 |
| **合计** | | | **37**（＝7＋4＋1＋2＋3＋15＋3＋2＋0＋0；＝R2 的 `HARNESS_PLUGIN_IDS` 37） |

验收（单测）：`HARNESS_PLUGIN_IDS` 每枚恰 1 个 kind；kind 值 ⊆ 10 值闭集；`agent-preset` 恰 15 枚且与 `AGENT_IDENTITY_RECORDS` 的 `id` 集逐一相等（B2 摘除后 15→7，见 §8.5）。

### 2.4 `trustTier` 闭集（4 值）与取用规则

| 取值 | 含义 | 装载规则 | 批 |
| --- | --- | --- | --- |
| `builtin` | 随代码的内置 bundle（编译期信任根） | 免逐包确认；装配失败按 `createHarnessKernelHost` 的 `failed`／`degraded` fail-closed | B1（37 枚内置描述符全为此值） |
| `trusted-directory` | 受控声明式目录包（`SKILL.md`／`AGENT.md` 三根） | 哈希信任：`trustedHash === hash` 且包启用且根启用；内容一变旧信任失效（fail closed） | B1（`PackageTrustStore`，§3.2） |
| `signed-executable` | 第三档第三方可执行插件包 | 验签通过＋用户显式启用；**默认保持不加载** | B4b（〔Q-03 推荐默认 B〕，**需单独授权**） |
| `untrusted` | 未受信任的目录包／未签名包 | 不可装载；仅可列入观察面并带 `unavailableReason` | B1 起（语义） |

### 2.5 与 `HARNESS_PLUGIN_IDS`／`HARNESS_BUNDLES`／`HARNESS_PROFILES` 的关系（编译期信任根不变）

| 常量／表 | 现读 | 目标态 | 是否改 |
| --- | --- | --- | --- |
| `HARNESS_PLUGIN_IDS`（`packages/harness-core/src/assembly.ts`） | 37 枚 `as const` | **保持编译期闭集，仍是唯一信任根**；不做用户可编辑清单 | 不改（B2 摘除 8 枚资产 id：37→29） |
| `HARNESS_BUNDLES`（`host/src/main/harness-bundles.ts`） | 8 个 bundle（`plugins: entries(...)` ×8）；**5 枚空槽不在任何 bundle**（只在 `HARNESS_PLUGIN_IDS`；`packages/harness-core/src/kernel.ts :: createHarnessKernel` 只遍历 `enabledPlugins(assembly)` 并以 `options.plugins[entry.id]` 取实现，未入 bundle 的 id 既不装配也不报错） | 保持编译期成员表；**bundle 成员关系在物化时派生 `source: bundle:<name>`**（一 id 多 bundle 取定义序首现） | 不改形制；B2 `agents` 16→8；**B4a 把 4 枚空槽 id 加入目标 bundle**：`tool-llm-text`→`llm`（+1），`policy-approval`／`policy-quota`／`policy-egress`→`desktop-core`＋`mcp-core`（各 +3）；`agents` 不动；连带复算见 §8.5 与《实施方案》B4a-T1 |
| `HARNESS_PROFILES`／`PROFILE_BUNDLES`（`packages/harness-core/src/assembly.ts`） | 3 个 profile（desktop 5／mcp-only 3／dev 6 个 bundle）；展开 31／13／32 | 不变；**不做用户可编辑 profile 文件**；B2 后展开 23／13／24，B4a 后 27／16／28（见 §8.5） | 不改 |
| `HARNESS_PLUGIN_DESCRIPTORS`（新） | — | 37 枚内置描述符（键集 ≡ `HARNESS_PLUGIN_IDS`）；5 枚未入 bundle 空槽的 `source` 为显式预期归属值（§2.1 `source` 行） | 新增（B1） |
| 第三档可执行包 | 无 | 只进**运行时外部目录**（不进 `HARNESS_PLUGIN_IDS`）；`trustTier` 必为 `signed-executable` | B4b |

不变量：**编译期常量是唯一信任根**——任何运行时输入（patch、目录、插件包）都不得扩充 profile／bundle 的闭集；目录包与第三档描述符只读，不可反写内置表。

### 2.6 `resolveAssembly` 消费描述符（`AssemblyIssueCode` 语义不变）

- 入参：`resolveAssembly(profile, bundles, patch = { entries: [] }, descriptors = HARNESS_PLUGIN_DESCRIPTORS)`（第 4 参可选、默认编译期目录；测试可注入）。
- 出参：`AssemblyResult` **只增** `descriptors: readonly ResolvedPluginDescriptor[]`（类型见 §2.2 显式声明的 `ResolvedPluginDescriptor`；`source` 取该 id 在 `HARNESS_BUNDLES` 定义序的首现 `bundle:<bundleId>`；`descriptors` 只含已装配插件——未入任何 bundle 的 5 枚空槽不在序列内，其目录值仍由 `HARNESS_PLUGIN_DESCRIPTORS` 提供）；`profile`／`plugins`／`issues`／`ok` 形状不变。
- 问题映射（**不新增 `AssemblyIssueCode` 值**；7 值复算：`awk '/^export type AssemblyIssueCode =/,/^  \| .plugin_pending./' packages/harness-core/src/assembly.ts | grep -c "^  | '"`＝7）：

| 条件 | issue code | 行为 |
| --- | --- | --- |
| profile 的 bundle 未提供 | `unknown_bundle` | 不回归（现行为） |
| 同插件跨 bundle 重复 | `duplicate_plugin` | 不回归（保留先出现者） |
| patch 指向未装配插件 | `unknown_patch_target` | 不回归 |
| 已装配插件在描述符目录里查无描述符 | `plugin_missing` | 记 issue 并跳过该插件（`message` 前缀「描述符缺失」）；不新增 code |
| 描述符形制非法（`kind`／`trustTier` 越闭集、`version` 非 semver、`id` 与键不符、内置描述符 `trustTier ≠ builtin`、`configSchema` 键重复） | `plugin_failed` | 装配 fail-closed（宿主 `failed`）；`message` 带可读原因 |
| patch 的 `config` 键不在该插件 `configSchema.fields` 闭集 | `plugin_failed` | 装配 fail-closed；`message` 点名 `id.key` |
| `patch_id_mismatch` | —（保持保留值，语义不变） | B1 不新增发射点；值集 7 个不变 |

- `packages/harness-core/src/kernel.ts :: createHarnessKernel`：沿用 `resolveAssembly` 的 `descriptors`；装配后由内核根上下文 `context.provide('plugins', catalog)` 提供 `ctx.plugins`（见 2.7）；既有 `plugin_missing`（未提供实现）／`plugin_failed`／`plugin_pending` 发射条件逐字不变。

### 2.7 `ctx.plugins` API 与 `KernelHostStatus.services` +3 布尔

```ts
export type PluginFiberStateView = 'pending' | 'loading' | 'active' | 'failed' | 'disposed' | 'unloading' | 'absent'

export interface PluginDescriptorView {
  descriptor: PluginDescriptor          // source 已派生为 bundle:<name>（或 dir:/package:）
  enabled: boolean
  state: PluginFiberStateView           // 来自 fiber 状态（0 pending／1 loading／2 active／3 failed／4 disposed／5 unloading；未装配＝absent）
  configKeys: readonly string[]         // 只投影键名，不投影配置值（配置可能含敏感值）
}

export interface HarnessPluginCatalog {  // ctx.plugins
  list(): readonly PluginDescriptorView[]          // 装配序（profile 展开序）
  get(id: string): PluginDescriptorView | undefined
  byKind(kind: PluginKind): readonly PluginDescriptorView[]
  kinds(): readonly PluginKind[]
  issues(): readonly AssemblyIssue[]
}
```

- **提供者**：内核根上下文（`createHarnessKernel` 装配后 `context.provide('plugins', catalog)`）——描述符目录与 fiber 状态只有内核持有；**不新增插件 id**；不依赖宿主绑定（`core/` 形态无关约束仍守）。
- **投影**：`host/src/main/harness-kernel-host.ts :: KernelHostStatus.services` 现读 12 布尔（store／auth／audit／confirm／skills／harness／tools／llm／comfy／engine／mcp／agents）；目标只增 3 枚：

| 布尔 | 批 | 判据 |
| --- | --- | --- |
| `plugins` | B1 | `Boolean(current.context.plugins)` |
| `packages` | B1 | `Boolean(current.context.packages)`（取代 `skillPackages` 的投影位；现读 services 无 `skillPackages` 布尔） |
| `runs` | B2 | `Boolean(current.context.runs)` |

  `models` 布尔不补（守「只增三枚」）；其余新缝不强制投影。`IDLE` 常量同步 12→14（B1）→15（B2）。`pluginStates()` 保持记录 fiber 数值状态；descriptor 只读投影由 `ctx.plugins` 与 `KernelHostStatus` 承担。

### 2.8 三档装载与可执行插件安全契约五条

| 档 | 来源 | 信任档 | 装载时机与失败语义 | 现状（现读） | 批 |
| --- | --- | --- | --- | --- | --- |
| ① 内置 bundle | 编译期 `HARNESS_BUNDLES`＋`PROFILE_BUNDLES` | `builtin` | 进程启动；失败即 fail-closed（`createHarnessKernelHost` 的 `failed`／`degraded`） | 已实现（32 实现／37 声明） | B1 补描述符与目录（行为不变） |
| ② 受控声明式目录包 | 三根 `project`／`custom`／`user`（技能包 `SKILL.md`／扁平 `.md`、预设包 `AGENT.md`） | `trusted-directory` | 启动对账＋变更侦听；坏包＝`unavailableReason`，不炸内核 | 部分（装载器在飞；缺统一 descriptor 与管理面） | B1 统一 `ctx.packages`；B2 管理面 |
| ③ 可执行插件包（第三方） | 独立包；子进程隔离，stdio／JSON-RPC 提供声明能力 | `signed-executable` | 显式启用后按需拉起；崩溃不影响宿主；**默认保持不加载** | 未实现（`skill-provider-extension` 空槽） | B4b（〔Q-03 推荐默认 B〕，**需单独授权**） |

不变量：装载序＝内置 → 目录包 → 可执行包；**同 id 不覆盖**；目录包与内置／保留 id 撞名＝丢弃并记 `unavailableReason`；目录包根必须绝对路径、禁 `process.cwd()`。

**可执行插件安全契约（仅 B4b 且 〔Q-03 推荐默认 B〕 获单独授权才开；逐条配验收臂）**：

| # | 契约 | 强制点（目标） | 验收臂（B4b） |
| --- | --- | --- | --- |
| 1 | **签名信任根与轮换**：信任根公钥随编译期内置；根轮换＝旧根签新根并留 `ctx.audit` 审计行；验签失败即拒装、不降级装载 | 隔离宿主装载器（B4b 新） | 单测：坏签名拒装；旧根签新根成功＋审计行；轮换后旧签名包拒装 |
| 2 | **能力声明→强制点映射**：`capabilities.provides` 只能经白名单映射到允许的 `ctx.*` 服务；`inject` 只能声明允许的服务；插件发起的工具调用仍必须过 `ToolExecutionPipeline`（`policy → approval → guard → exec → post-execute`）与 `ctx.policy`／审批强制点，不得自带旁路 | 宿主代理 + `ToolExecutionPipeline` | 单测：越白名单的 `provides`／`inject` 拒装；插件代理发起的工具调用必须命中管线（断言 `tool/call`／`tool/result` 与审批事件落账） |
| 3 | **凭据零暴露**：`secrets` 不进执行面、不进工具（`AGENTS.md` 密钥红线）；子进程不得获得 API Key／令牌／DB 句柄，只能经宿主代理调用受限 `ctx` 服务 | 宿主代理（隔离进程不注入任何 `secrets`） | 单测：子进程环境与消息面零凭据；尝试直读 DB／密钥路径失败 |
| 4 | **子进程资源与崩溃隔离**：单插件内存／超时／调用配额上限；插件崩溃只把自身能力标 degraded、依赖者 PENDING，不波及宿主内核 | 隔离宿主 + 内核 fiber | 单测：杀掉子进程后宿主 `KernelHostStatus.state` 不进入 `failed`；依赖插件 PENDING；配额超限拒绝 |
| 5 | **安装与依赖审批**：安装＝显式用户确认＋依赖清单审阅＋`ctx.audit` 审计行；未签名或未确认一律不加载 | 安装面 + `ctx.audit` | 单测：缺确认不装载；审计行存在；依赖清单展示与安装记录一致 |

## §3 （b）目录包：`PackageDescriptor` 脊柱、`PackageTrustStore`、`ctx.packages`（D-02／Q-02）

> 依赖：〔Q-02 推荐默认 B〕。归档：B1（同批完成 `ctx.skillPackages`→`ctx.packages` 改名与全部消费者迁移，**不建别名**）。盘格式不变：`SKILL.md`／`AGENT.md` 三根不变，`SKILL_FRONTMATTER_KEYS` 9 键与 `PRESET_FRONTMATTER_KEYS` 11 键一字不改。

### 3.1 `PackageDescriptor` 共用脊柱（新文件 `packages/harness-skill/src/package-descriptor.ts`）

| 脊柱字段 | 类型 | 语义 | 现读来源 |
| --- | --- | --- | --- |
| `kind` | `'skill' ｜ 'agent-preset'`（＋B4a 只增 `'workflow-template'`） | 包类别 | 现读两套 provider 各自独立 |
| `id` | `string` | 包标识（目录包与内置／保留 id 撞名→丢弃＋`unavailableReason`） | `SkillPackageView.id`；`PresetPackageView.id` |
| `name`／`description` | `string` | 展示名与说明 | 两视图同名字段 |
| `version` | `string`（可选） | frontmatter `version`；退出内置描述符时必填 | 两视图 `version`（技能视图现无，只增） |
| `hash` | `string` | 内容哈希（信任键之一） | 两视图 `hash` |
| `enabled` | `boolean` | 包级启停热生效 | 两视图 `enabled` |
| `trusted` | `boolean` | 是否满足信任（内置或 `trustedHash === hash`） | 两视图 `trusted` |
| `executable` | `boolean` | 是否可执行目录包（须信任） | 两视图 `executable` |
| `source` | `'builtin' ｜ SkillPackageSource ｜ PresetPackageSource`（统一 `PackageRootName ｜ 'builtin'`） | 来源根或内置 | 两视图 `source` |
| `path` | `string` | 包路径 | 两视图 `path` |
| `resourceCount` | `number` | 资源计数 | 两视图 `resourceCount` |
| `editable` | `boolean` | 是否可编辑 | 两视图 `editable` |
| `error` | `string`（可选） | 坏包：声明／形状错误 | 两视图 `error` |
| `unavailableReason` | `string`（可选） | **统一不可用原因**：坏包／根未启用／未启用／可执行未信任（闭集文案以现读 `PresetPackageView.unavailableReason` 语义四类为准，单测锁）；**技能面只增此字段** | 现仅 `PresetPackageView.unavailableReason` |

**类别扩展键（R3-04 澄清）**：脊柱表之外，`PackageDescriptor` 按类别保留扩展键——`agent-preset` 含 `longTask?: AgentLongTaskPolicy`（来源即现读 `PresetPackageView.longTask`；`packages/harness-skill/src/package-descriptor.ts` 以 `import type` 自 `@soforge/harness-protocol` 引用该类型，`packages/harness-skill/package.json` 同批增 `@soforge/harness-protocol` 依赖；`harness-skill` 不 import `harness-agent`）。`host/src/main/bindings/ipc/preset-ipc.ts` 经 `services.packages()` 取列表后投影为 15 键 `PresetPackageDescriptor`（＝脊柱 15 键去 `kind`＋`longTask`，与 `PresetPackageView` 15 键逐键一致）。

层序：`packages/harness-skill`（秩 4）← `packages/harness-agent`（秩 6）允许（`scripts/check-package-boundaries.mjs` 的 `ALLOWED_LAYER_EDGES` 已含 agent→skill），**不改边界矩阵**；增 `harness-skill → harness-protocol` 的 `import type` 边后仍不改矩阵（规则 7 的 `INFRA_PACKAGES` 白名单只约束 infra 包出边，业务包→infra 的通用边不入 `ALLOWED_LAYER_EDGES` 判定、亦不成环）。

**扩展键（两套 frontmatter 一字不改）**：

| 类别 | 键集常量 | 键（复算口径） | 盘格式（不变） |
| --- | --- | --- | --- |
| `skill` | `SKILL_FRONTMATTER_KEYS`（9 键） | `kind`、`id`、`name`、`description`、`tool`、`acceptsReference`、`maxCount`、`agentCallable`、`version` | 三根（`SKILL_ROOT_NAMES` 3 值：`project`／`custom`／`user`）下目录 `SKILL.md` 或扁平 `.md` |
| `agent-preset` | `PRESET_FRONTMATTER_KEYS`（11 键） | `kind`、`id`、`name`、`description`、`version`、`sessionShape`、`payloadRequired`、`carrier`、`skills`、`tools`、`longTask` | 三根（`PRESET_ROOT_NAMES` 3 值，同集）下 `AGENT.md` |

口径（复算）：`awk '/^export const SKILL_FRONTMATTER_KEYS = \[/,/^\] as const/' packages/harness-skill/src/skill-fs.ts | grep -c "^  '"`＝9；`awk '/^export const PRESET_FRONTMATTER_KEYS = \[/,/^\] as const/' packages/harness-agent/src/preset-fs.ts | grep -c "^  '"`＝11；`grep -n "ROOT_NAMES" packages/harness-skill/src/skill-fs.ts packages/harness-agent/src/preset-fs.ts` 两处均为 `['project', 'custom', 'user']`。**授权边界**：删改任一 frontmatter 现有键＝**需用户单独授权**（蓝图 D-02）；B1 只做只读投影与共用类型，不改键集与解析规则。

### 3.2 `PackageTrustStore`（一份信任库）

```ts
export interface PackageTrustRecord {
  kind: PackageKind
  id: string
  hash: string
  trustedAt: string
}
export interface PackageTrustStore {
  isTrusted(kind: PackageKind, id: string, hash: string): boolean
  confirm(kind: PackageKind, id: string, hash: string, at?: Date): PackageTrustRecord
  revoke(kind: PackageKind, id: string): void
  snapshot(): readonly PackageTrustRecord[]
}
```

- 键＝`kind + id + hash`；`trustedHash !== hash`（内容变化）即旧信任失效（fail closed，与现读一致）；`confirmTrust`／`revokeTrust` 的审计动作不变（技能面 `skills.trust`、预设面 `presets.trust` 落 `ctx.audit`，`HarnessAuditEntry` 闭键不变）。
- 启停：根级与包级启停在统一服务上暴露（`setRootEnabled`／`setPackageEnabled` 语义沿两套现实现），热生效（下一次 `list()` 即反映）。
- 状态持久化（设计建议，可裁）：逻辑合一后落一份宿主状态 JSON（userData 下 `<userData>/packages.json`）；首次启动若该文件缺失而旧 `<userData>/skill-packages.json`／`<userData>/preset-packages.json` 在盘，读旧合并写出新文件（旧文件只读保留、不删除、不写回）。若审阅认为保留两份物理文件更稳，可只合一逻辑、不合物理文件——不影响契约与用例。

### 3.3 `ctx.packages` API（统一对账、哈希信任、`unavailableReason`、热重载）

```ts
export interface PackageRootInfo {
  kind: PackageKind
  source: PackageRootName
  path: string
  enabled: boolean
  editable: boolean
  exists: boolean
  packageCount: number
}
export interface PackageReconcileLine {
  kind: PackageKind
  id: string
  status: 'available' | 'unavailable'
  reason?: string           // unavailableReason；available 时缺席
}
export interface PackageKindProvider {         // 两类 provider 的结构化端口（skill 包不 import agent 包）
  kind: PackageKind
  list(): readonly PackageDescriptor[]
  roots(): readonly PackageRootInfo[]
  reconcileLog(): readonly string[]
  setRootEnabled(root: PackageRootName, enabled: boolean): readonly PackageRootInfo[]
  setRootPath(root: PackageRootName, path: string): readonly PackageRootInfo[]
  setPackageEnabled(id: string, enabled: boolean): readonly PackageDescriptor[]
  confirmTrust(id: string, hash: string): readonly PackageDescriptor[]
  revokeTrust(id: string): readonly PackageDescriptor[]
}

export interface HarnessPackagesService {       // ctx.packages（B1 由 skill-provider-custom provide）
  list(kind?: PackageKind): readonly PackageDescriptor[]
  get(kind: PackageKind, id: string): PackageDescriptor | undefined
  roots(kind: PackageKind): readonly PackageRootInfo[]
  reconcileAll(): readonly PackageReconcileLine[]     // 启动逐包一行「可用／不可用原因」
  setRootEnabled(kind: PackageKind, root: PackageRootName, enabled: boolean): readonly PackageRootInfo[]
  setRootPath(kind: PackageKind, root: PackageRootName, path: string): readonly PackageRootInfo[]
  setPackageEnabled(kind: PackageKind, id: string, enabled: boolean): readonly PackageDescriptor[]
  confirmTrust(kind: PackageKind, id: string, hash: string): readonly PackageDescriptor[]
  revokeTrust(kind: PackageKind, id: string): readonly PackageDescriptor[]
  loadSkill(id: string): LoadedSkillPackage            // 取代 SkillPackageProvider.load（运行时唯一读者：skill_load）
  attach(kindProvider: PackageKindProvider): () => void // B1 过渡：agent-runtime 把预设面挂入同一服务；返回 detach
}
```

- **对账**：`reconcileAll()` 合并技能面 `reconcileSkillRoots`（`host/src/main/harness-plugins.ts`）与预设面 `PresetPackageProvider.reconcileLog()`（`host/src/main/harness-agent-host.ts :: createAgentHostPlugins` 现读 `console.log` 逐行）为一份「逐包一行」清单；宿主启动时调一次并打印；`reconcileSkillRoots` 函数退出。
- **热重载**：技能目录监听（`packages/harness-skill/src/skill-watch.ts`）→ `onChange` → 宿主广播 `skill:changed` 不变；预设立项变更在 B2 管理面按需重新 `list()` 读取，不新造事件总线；`dev-hmr` 仍只在 dev bundle。
- **失败隔离**：坏包只进 `unavailableReason`，不抛、不炸内核；`attach` 后任一面 `reconcile` 失败不影响另一面。
- **`setRootPath`（现读有、两端必须保留）**：现 `SkillPackageProvider` 与 `PresetPackageProvider` 均有 `setRootPath(root, path)`（`host/src/main/bindings/ipc/skill-ipc.ts :: registerSkillIpc` 的 `IPC.skillSetRoot` path 分支调 `packages().setRootPath(root, candidate.path.trim())`）；统一后两接口各补 `setRootPath`（签名见上），`host/src/main/bindings/ipc/skill-ipc.ts` 调用同步迁移为 `services.packages().setRootPath('skill', root, candidate.path.trim())` 并补测试（合法路径→`roots()` 读回；非法路径仍按现错误形状拒）。
- **`ctx.packages` 提供者**：`host/src/main/harness-plugins.ts :: createHarnessPlugins` 的 `skill-provider-custom` 插件（id 不改）apply 内 `ctx.provide('packages', packages)`。两套 provider 适配为 `PackageKindProvider`（结构赋值满足，不改 id）：`SkillPackageProvider`（`kind: 'skill'`；须补 `reconcileLog(): readonly string[]`——现读为函数版 `reconcileSkillRoots(provider)`；`roots()` 返回项增 `kind` 与 `packageCount`；`list()` 视图增 `kind`）；`PresetPackageProvider`（`kind: 'agent-preset'`；`roots()` 增 `kind` 与 `packageCount`；`list()` 视图增 `kind`）。`agent-runtime` 的 `inject` 增加 `'packages'`；**现读 `createAgentHostPlugins` 仅在 `deps.presetRoots` 存在时才构造 `PresetPackageProvider`——无 `presetRoots` 时跳过 `attach`**（不构造、不挂载，行为同现读），有则 `ctx.packages!.attach(presetProvider)`（返回 detach 挂 `ctx.effect`）。
- **B1 契约边界（`skill:*` 通道 DTO 零变更）**：统一服务 `list()`／`roots()` 返回的 `PackageDescriptor`／`PackageRootInfo` 比既有 `SkillPackageDescriptor`（12 键：`id`／`name`／`description`／`source`／`path`／`enabled`／`executable`／`trusted`／`hash`／`resourceCount`／`editable`／`error?`）／`SkillRootDescriptor`（5 键：`source`／`path`／`enabled`／`editable`／`exists`）多出 `kind`／`unavailableReason`／`version`／`packageCount` 等键。**处置：`host/src/main/bindings/ipc/skill-ipc.ts :: registerSkillIpc` 返回前把视图投影裁回既有 12 键／5 键 DTO**（不把新键透进 `skill:list-packages`／`skill:roots`／`skill:set-root`／启停／信任通道载荷；协议契约 B1 零变更），单测断言返回对象键集（12 键／5 键）；新字段只进 B2 的 `preset:*` DTO（§8.1 第 16 行）。

### 3.4 B1 同批改名迁移清单（`ctx.skillPackages`→`ctx.packages`，生产面／测试面 0 残留，不建别名）

现读 `skillPackages` 出现 23 处／8 文件（复算：`grep -rn "skillPackages" --include=*.ts --include=*.tsx --include=*.mjs . | grep -v node_modules | grep -v '^./tmp/' | wc -l`＝23；按文件：`host/src/main/bindings/ipc/skill-ipc.ts` 1、`host/src/main/bindings/ipc/transport.ts` 2、`host/src/main/harness-plugins.ts` 4、`host/tests/main/agent-load-skill-tier.test.ts` 1、`host/tests/main/agent-loop-session-events.test.ts` 1、`host/tests/main/agent-plan-mode.test.ts` 1、`host/tests/main/harness-runtime.test.ts` 7、`packages/harness-runtime/src/runtime.ts` 6）；`reconcileSkillRoots` 4 处／2 文件（`host/src/main/harness-plugins.ts` 2、`host/tests/main/skill-roots-reconcile.test.ts` 2）。

| # | 面 | 文件（路径）与符号 | 现读 → 迁移后 | 备注 |
| --- | --- | --- | --- | --- |
| 1 | ctx 声明 | `host/src/main/harness-plugins.ts` 的 `declare module 'cordis'` | `skillPackages?: SkillPackageProvider` → `packages?: HarnessPackagesService` | 不保留旧键 |
| 2 | 服务提供 | `host/src/main/harness-plugins.ts :: createHarnessPlugins` 的 `skill-provider-custom` | `ctx.provide('skillPackages', provider)` → `ctx.provide('packages', packages)` | provider 实例并入统一服务 |
| 3 | 消费者注入 | `host/src/main/harness-plugins.ts :: createHarnessPlugins` 的 `runtime-core` | `inject: [..., 'skillPackages']` → `'packages'`；构造实参 `skillPackages: ctx.skillPackages!` → `packages: ctx.packages!` | 漏改 inject＝整枚 `plugin_failed`（POOL-1 前例） |
| 4 | 启动对账 | `host/src/main/harness-plugins.ts :: reconcileSkillRoots` | 函数退出；调用点 `reconcileSkillRoots(provider)` → `ctx.packages.reconcileAll()`（在 `skill-provider-custom` 提供后执行） | 行为＝逐包一行日志，日志格式对齐现 `reconcileLog()` |
| 5 | 运行时选项 | `packages/harness-runtime/src/runtime.ts :: HarnessRuntimeOptions`／`HarnessRuntime` | 选项 `skillPackages?` → `packages?`；私有字段与方法 `packages.load(...)` → `packages.loadSkill(...)`；缺失时 `skill_load` 仍以环境不可用拒绝 | 3 处类型／6 处标识符同批改 |
| 6 | IPC 服务访问器 | `host/src/main/bindings/ipc/transport.ts :: IpcServices` | `skillPackages(): SkillPackageProvider` → `packages(): HarnessPackagesService`；`requireService<SkillPackageProvider>('skillPackages', '技能包服务')` → `requireService<HarnessPackagesService>('packages', '目录包服务')` | `IpcServices` 其余成员不动 |
| 7 | IPC 技能处理器 | `host/src/main/bindings/ipc/skill-ipc.ts :: registerSkillIpc` | `services.skillPackages()` → `services.packages()`（读技能面：`list`／`loadSkill`／启停／信任／`setRootPath`）；返回前**投影裁回**既有 DTO | **通道名与 `SkillPackageDescriptor`（12 键）／`SkillRootDescriptor`（5 键）DTO 不改**（`skill:list-packages` 等；服务视图多出的 `kind`／`unavailableReason`／`version`／`packageCount` 不透进 B1 载荷；新字段只进 B2 `preset:*` DTO；协议契约本批零变更，单测断言返回键集） |
| 8 | 内核状态投影 | `host/src/main/harness-kernel-host.ts :: KernelHostStatus．services`／`IDLE`／`describe` | 12 布尔 → 14（+`plugins`、`packages`；判据 `Boolean(current.context.packages)`） | 见 §2.7 |
| 9 | 测试面 | 含 `skillPackages` 的 4 枚：`host/tests/main/harness-runtime.test.ts`（7 处）、`host/tests/main/agent-load-skill-tier.test.ts`、`host/tests/main/agent-loop-session-events.test.ts`、`host/tests/main/agent-plan-mode.test.ts`（各 1 处）；`host/tests/main/skill-roots-reconcile.test.ts`（`reconcileSkillRoots` 2 处）；另 `host/tests/main/skill-packages.test.ts`、`host/tests/main/skill-symlink-escape.test.ts`（**无 `skillPackages` 字样**，不在 23 处／8 文件清单：两文件直接 `new SkillPackageProvider(...)` 构造） | 4 枚假 provider 键 `skillPackages:` → `packages:`（方法名随 `loadSkill`）；`reconcileSkillRoots(...)` → 经统一服务 `reconcileAll()`；后两枚仅复核构造／方法面（`kind`／`packageCount`／`reconcileLog()` 适配断言），不改既有断言期望 | 断言期望不改，只改形制（迁移不改义） |
| 10 | 设置 UI（投影消费者） | `apps/desktop/src/renderer/src/components/settings/SkillPackagesSection.tsx`、`apps/desktop/src/renderer/src/components/settings/SettingsSubagentsPanel.tsx`、`apps/desktop/src/renderer/src/components/settings/SettingsAgentPresetsPanel.tsx`；`apps/desktop/src/preload/index.ts`；`apps/desktop/src/renderer/src/services/desktop.ts` | **B1 不改**（IPC 通道与 DTO 不变，渲染层无感）；B2 新增目录预设管理走新 `preset:*` 通道（《实施方案》B2-T7） | 1109 入口改指在 B2 |
| 11 | 文档面（非 ts/mjs，不计入 23 处／8 文件） | `.agents/skills/harness-agent-architecture/SKILL.md` 的符号清单 | `skillPackages` → `packages`（**本轮不改** `.agents/` skill 文档；B1 落码时经用户授权同步，或出口登记为显式排除的残留项） | 不在 `--include=*.ts --include=*.tsx --include=*.mjs` 复算口径内，不与 23 处／8 文件混计 |

**改名完成判据（B1 出口）**：`grep -rn "skillPackages" --include=*.ts --include=*.tsx --include=*.mjs . | grep -v node_modules | grep -v '^./tmp/' | wc -l` → **0**；`grep -rn "reconcileSkillRoots" --include=*.ts --include=*.mjs . | grep -v node_modules | grep -v '^./tmp/' | wc -l` → **0**；`grep -n "skillPackages" host/src/main/harness-plugins.ts` → 0。全仓不出现兼容别名（`AGENTS.md` 红线：不因迁移保留旧字段别名）。**口径边界**：判据只扫 `*.ts`／`*.tsx`／`*.mjs`，**显式排除 `.agents/` 文档面**（第 11 行残留项，B1 经授权同步或出口登记排除），23 处／8 文件口径不受其影响。

## §4 （c）`ctx.runs` 调度模型（D-03／Q-04）

> 依赖：〔Q-04 推荐默认 B〕。归档：B2。默认配置等价现 `AgentExecutor` 语义；`AgentExecutor` 退为「执行单 run」的执行体，`ctx.agents` 接缝保留。

### 4.1 词表与默认值

```ts
// packages/harness-protocol/src/index.ts（线 DTO，与 AgentLongTaskPolicy 同位；protocol 不 import harness-agent）
export interface RunLimits {
  maxOccupiedPerAccount: number   // 活跃槽上限（每账号）；默认 1（＝现 #hasOccupied 每账号一活跃槽）
  maxQueuedPerAccount: number     // 等待队列上限（每账号，不含占用槽）；默认 3（＝现 AGENT_QUEUE_LIMIT）
}

// packages/harness-agent/src/run-scheduler.ts（常量留 agent；类型 import type 自协议，不另立第二份）
import type { RunLimits } from '@soforge/harness-protocol'
export const RUN_OCCUPIED_STATUSES = ['running', 'awaiting-confirmation'] as const
export type RunOccupiedStatus = (typeof RUN_OCCUPIED_STATUSES)[number]
export const RUN_LIMIT_RANGES = { maxOccupiedPerAccount: [1, 4], maxQueuedPerAccount: [0, 16] } as const
export const DEFAULT_RUN_LIMITS: RunLimits = { maxOccupiedPerAccount: 1, maxQueuedPerAccount: 3 }
```

口径：`RUN_OCCUPIED_STATUSES` 2 值闭集（蓝图 D-03「活跃槽闭集＝{running, awaiting-confirmation}」）；默认 1／3 与现读常量等价（`AGENT_QUEUE_LIMIT` 注释：每账号可排队运行上限、不含正在执行的那个）；`RUN_LIMIT_RANGES` 为闭集可配的有限整数域（越界／非整数／未知键 → `AgentError('invalid_arguments')`），范围值可审阅调整但必须是闭集常量。**`maxQueuedPerAccount = 0` 合法**：0＝不允许排队、仍允许占用槽内 1 个（`maxOccupiedPerAccount`）运行启动——队列上限只在「该次提交确实需要入队」时判（R3／R4），故下限写 0 与用例 10（§4.5）一致。**线 DTO 归属（C-01）**：`RunLimits` 是协议线 DTO——声明在 `packages/harness-protocol/src/index.ts`（与 `AgentLongTaskPolicy` 同位），`packages/harness-protocol/src/desktop-ipc.ts` 的 `DesktopBridge.agentsRunLimits` 与 `packages/harness-agent/src/run-scheduler.ts` 都以 `import type` 复用同一类型，不另立第二份；**`harness-protocol` 不得 import `harness-agent`**（`scripts/check-package-boundaries.mjs :: checkLayerGraph` 规则 7：`INFRA_PACKAGES` 含 `@soforge/harness-protocol`，只允许 `protocol→domain` 的 type-only 出边；`protocol→harness-agent` 即使 `import type` 也违规，并会被 `findCyclePath` 判成 `agent→protocol→agent` 环）。`RUN_OCCUPIED_STATUSES`／`RUN_LIMIT_RANGES`／`DEFAULT_RUN_LIMITS` 常量留 `packages/harness-agent/src/run-scheduler.ts`。

### 4.2 调度规则（R1…R9，全部可测）

| # | 规则 | 现读对照 |
| --- | --- | --- |
| R1 | **队列粒度＝账号**：每账号独立等待队列，队内 FIFO（按提交序）；账号间互不占槽、互不阻塞 | 现 `#queue: string[]` 跨账号混排但 `#queuedCount(userId)`／`#pump(userId)` 按账号计数与出队，语义等价 |
| R2 | **占用槽**：状态 ∈ `RUN_OCCUPIED_STATUSES`（＋出队后到首帧 running 前的瞬态「启动中占位」，等价现 `#starting` 集合）计为占用；每账号上限 `maxOccupiedPerAccount`（默认 1） | 现 `#hasOccupied(userId)` 判据＝`#starting`∨running∨awaiting-confirmation |
| R3 | **等待队列上限**：仅当提交**确实需要入队**（该账号占用槽已满或有等待者）且该账号等待数 ≥ `maxQueuedPerAccount`（默认 3）时拒绝 `run_limit`，文案与现读一致（`队列已满（最多 ${limit} 个等待运行）`）；`maxQueuedPerAccount = 0` 合法＝不允许排队、仍允许占用槽内 1 个运行启动 | 现 `executor.run` 的 `run_limit` 分支在占用判定之前无条件查（`waiting >= AGENT_QUEUE_LIMIT`）；默认 3 时两写法等价（有等待者必已占槽），0 值口径下须改成「需入队才判」 |
| R4 | **提交校验次序**：disposing→`execution_failed`；预设不可用→`plugin_unavailable`（带 `unavailableReason`）；无登录→`forbidden`；`validateInput`→`invalid_arguments`；`policy.assertCanRun`→`forbidden`／`access_denied`；**后置队列判定**：占用槽已满或有等待者→（等待数 ≥ `maxQueuedPerAccount` → `run_limit`；否则入队并赋 `queuePosition`，1 起，该账号队内序）；否则立即占位启动 | 现 `executor.run` 前五支同序；队列上限支由「占用判定前」移入「需入队」分支（默认 3 行为等价，0 值可用） |
| R5 | **出队**：占用槽释放（终态或取消）→ 按该账号 FIFO 出队下一位→再次校验预设可用性（不可用→该 run `failed`＋`plugin_unavailable`＋`unavailableReason`）→ 占位启动 | 现 `#pump(userId)` |
| R6 | **取消级联**：queued→移出队列并置 `cancelled`；running→`AbortController.abort()`；awaiting-confirmation→解除确认等待并置 `cancelled`；取消后触发 R5 | 现 `cancelRun`／`#cancelRecord`／`#awaitGate` 的 abort 支 |
| R7 | **账号切换级联**：`auth/account-changed(previousUserId)` → `ctx.runs.cancelOwner(previousUserId)`：取消该账号全部 live runs（queued／starting／running／awaiting-confirmation），action `account.change`；宿主在 `agent-runtime` apply 订阅（现读 `ctx.on('auth/account-changed', prev => executor.cancelOwner(prev))` 改为 `scheduler.cancelOwner(prev)`） | 现 `cancelOwner(userId)` |
| R8 | **limits 查询与配置**：`ctx.runs.limits()` 返回 `RunLimits`；`configureLimits(partial)` 按 `RUN_LIMIT_RANGES` 校验后生效并返回新值；不改常量默认值 | 现无查询面（G-11）；新增只增 |
| R9 | **双链调度**：执行体按 `preset.descriptor.sessionShape === 'free-create'` 分流 `runFreeCreateChain`（`packages/harness-agent/src/free-create-chain.ts`，固定步骤表不改），否则 `runAgentLoop`（`packages/harness-agent/src/loop.ts`）；`ctx.runs` 不 import 两条链的实现，链选择留在执行体 | 现 `packages/harness-agent/src/executor.ts :: #execute` 分支 |

### 4.3 `ctx.runs` 接口草案（新文件 `packages/harness-agent/src/run-scheduler.ts`）

```ts
export interface RunSchedulerDeps {               // 调度器构造依赖（宿主 agent-runtime 注入；执行腿仍走 runner 侧 gateway）
  currentUser(): string                           // 当前登录用户；与现 gateway.currentUser() 同源（宿主网关）
  presetOf(presetId: string): AgentPreset                  // packages/harness-agent/src/preset.ts :: AgentPreset；未知 → AgentError('invalid_arguments')
  assertCanRun(userId: string, preset: AgentPreset): void   // 现 executor policy（许可＋停用检查）
  persistRun(record: Pick<AgentRunRecord, 'snapshot' | 'userId' | 'input'>): Promise<void>
  audit(entry: { client: string; action: string; agentId: string; agentRunId?: string; status?: string; errorCode?: HarnessErrorCode }): void
}

export interface RunSchedulerService {          // ctx.runs（B2 由 agent-runtime provide）
  limits(): RunLimits
  configureLimits(next: Partial<RunLimits>): RunLimits
  liveRuns(userId: string): AgentRunSnapshot[]                   // 仅本进程内存 live／排队快照投影（含 queued，带 queuePosition）；非历史源、非 executor.list 等价物
  get(userId: string, agentRunId: string): AgentRunSnapshot      // 无记录 → run_not_found；归属不符 → forbidden
  submit(params: { presetId: string; input: AgentRunInput }, client: string, policy?: AgentRunPolicy): AgentRunSnapshot
  cancel(userId: string, agentRunId: string): AgentRunSnapshot
  confirm(userId: string, agentRunId: string, decision: GateDecision): AgentRunSnapshot
  resume(userId: string, agentRunId: string): never               // 按现序校验（disposing→execution_failed；归属→run_not_found／forbidden）后以 invalid_arguments 拒绝
  estimateBudget(presetId: string, input: AgentRunInput): LongTaskBudgetEstimate   // 只读；签名与退化见下
  cancelOwner(userId: string): void                                // 账号切换级联（R7）
  dispose(): void                                                  // app.quit：取消全部 live runs，action 'app.quit'
}
```

- **账号来源与归属校验（通道签名不改）**：现 `DesktopBridge.agentsRunGet`／`agentsRunCancel`／`agentsRunConfirm`／`agentsRunResume` 只收 `agentRunId`（confirm 另收 `decision`），`submit` 亦不带 userId；归属校验现读在 `packages/harness-agent/src/executor.ts :: #owned` 用网关 `currentUser()`。目标：`host/src/main/bindings/ipc/agent-ipc.ts` 的 handler 以 `services.authStore.currentUserId() ?? ''` 取当前用户（`AuthStore.currentUserId(): string | null`，**未登录折空串哨兵**——与现网关 `auth.currentUserId() ?? ''`、执行器空串哨兵同口径）后作首参传入；`submit` 内用注入的 `currentUser()`（同源，未登录亦为空串 `''`）；归属语义保持现读（无记录→`run_not_found`；`record.userId !== userId`——未登录空串 `''` 对已有记录→`forbidden`；`submit` 时 `currentUser()` 为空串→`forbidden`，与 R4「无登录→`forbidden`」一致）。`host/src/main/bindings/ipc/transport.ts :: IpcServices` 增 `runs(): RunSchedulerService`，`createIpcTransportPlugin` 增 `requireService<RunSchedulerService>('runs', '运行调度服务')`；`agents()` 的返回类型随 `AgentExecutor` 瘦身为 runner 调整。
- **历史列表与目录来源不迁**：`agents:runs-list` 仍走 `db.listAgentRuns(owner)`（`limit=50` 的 `AgentRunRecordSummary[]`；渲染层 `apps/desktop/src/renderer/src/services/agents.ts :: loadAgentHistory` 依赖它；`AgentRunSnapshot` 无 createdAt／updatedAt／input，不能替代）；`agents:list` 与 `host/src/main/bindings/ipc/agent-ipc.ts :: unavailableReasonOf` 仍读 runner 的 `list(): { agents }` 目录（原 `executor.list()` 返回 `{ agents: registry.descriptors() }`，**不是**运行列表）；`ctx.runs.liveRuns(userId)` 只承诺「本进程 live／排队快照投影」，不承诺历史、不等于 `executor.list()`。
- **`estimateBudget` 错误与退化形状（优先级：先 `presetOf`，再读描述符）**：① 先调 `presetOf(presetId)`——`catch` 到 `AgentError` 且 `code === 'invalid_arguments'`（未知 `presetId`）→ **原样重抛**（不折成退化；经 IPC `handle` 结构化回 `invalid_arguments`）；② `presetOf`／描述符读取的**其他**异常（非 `AgentError('invalid_arguments')`）→ 传 `policyReadFailure: true` 调 `estimateLongTaskBudget` → `degraded: 'estimate-unavailable'`（不抛）；③ 读到描述符而 `descriptor.longTask` 未声明 → `policy: null` → `degraded: 'no-long-task'`；④ 其余正常估算。返回**裸** `LongTaskBudgetEstimate`（`IpcResult<LongTaskBudgetEstimate>` 的包装由 IPC `handle` 统一做，同 `agents:run-limits` 等只读通道）。

### 4.4 `AgentExecutor`→runner 拆分（职责归属）

| 职责 | 现归属（`packages/harness-agent/src/executor.ts :: AgentExecutor`） | 目标归属 |
| --- | --- | --- |
| 队列、占用槽、`#starting` 占位、`queuePosition`、出队与限流拒绝 | 执行器 | `ctx.runs`（RunScheduler） |
| 提交前校验（disposing／预设可用／登录／`validateInput`／`policy.assertCanRun`） | 执行器 | `ctx.runs`（runner 只做执行期校验） |
| 确认门等待与决议（`#pendingGates`、`confirmGate`、`#awaitGate` 状态翻转） | 执行器 | `ctx.runs` 持有；runner 经回调 `awaitGate(step) => Promise<GateDecision>` 挂起等待 |
| 执行单 run：组装 `chainOptions`（`history`／`emitStep`／`emitToken`／`persistStep`／`awaitGate`）、按 `sessionShape` 选链、终态归并、`buildOutputs`、`agents.run.settled` 审计、快照持久化回调 | 执行器 | `ctx.agents`（执行体 Runner：`execute(record, preset)`）；持久化经宿主端口回调，不变 |
| 账号切换级联 `cancelOwner`／`dispose` | 执行器 | `ctx.runs` 统一入口 → 调 runner 的取消令牌 |
| `isActive`／`isLive`／`payloadTextOf`／`validateInput`／`resolvePath`／`renderTemplate`／`buildOutputs` 纯函数导出 | `packages/harness-agent/src/executor.ts` | 保留原导出与语义（供调度器与用例复用） |

- **构造依赖与账号口径**：调度器由 `host/src/main/harness-agent-host.ts :: createAgentHostPlugins` 的 `agent-runtime` 构造并 `ctx.provide('runs', scheduler)`；构造依赖 `RunSchedulerDeps`（§4.3：`currentUser`／`presetOf`／`assertCanRun`／`persistRun`／`audit`）；`completeText`／`callTool`／`invokeSkill`／`onStep`／`onToken`／`persistStep` 等执行腿仍属 runner 侧 `AgentGateway`，不进调度器。宿主 IPC handler 用 `services.authStore.currentUserId() ?? ''` 取当前用户（未登录折空串哨兵，见 §4.3）传给 `get`／`cancel`／`confirm`／`resume`（通道签名不变）；`agents:list`／`unavailableReasonOf` 仍走 runner 的 `list(): { agents }` 目录（见 §4.3 第二条）。

### 4.5 迁移对照用例（新 `packages/harness-agent/test/run-scheduler.test.ts`，逐条对照现行为）

| # | 用例 | 现行为锚点 | 新断言（默认 limits 1／3） |
| --- | --- | --- | --- |
| 1 | 每账号 1 活跃＋3 等待占满后第 5 次提交 | `executor.run` 的 `run_limit` | 拒绝且 message 同现文案 |
| 2 | 排队位次 | 快照 `queuePosition` 1／2／3 | 同 |
| 3 | 跨账号隔离 | `#queuedCount`／`#hasOccupied` 按账号 | A 账号满槽不影响 B 账号立即启动 |
| 4 | awaiting-confirmation 仍占槽 | `#hasOccupied` 含 awaiting-confirmation | 第二个提交入队而非并行 |
| 5 | 取消 queued | `cancelRun` 移出队列后 `#pump` | 下一位出队启动 |
| 6 | 取消 running／awaiting | abort／解除等待 | 终态 `cancelled`＋出队 |
| 7 | 账号切换 | `cancelOwner(prev)`＋action `account.change` | 该账号 live runs 全取消、队列清空 |
| 8 | 预设不可用（提交时／出队时） | `plugin_unavailable`＋`unavailableReason` | 同 |
| 9 | 双链 | `free-create`→`runFreeCreateChain`；其余→`runAgentLoop` | 用桩断言所选链；`runFreeCreateChain` 固定步骤表零改 |
| 10 | limits 配置（含 0 值语义） | 现无 | 默认 1／3 下第 5 次提交（1 占用＋3 等待）→`run_limit`；`configureLimits({maxQueuedPerAccount: 0})` 后第 1 次提交启动、第 2 次提交即 `run_limit`（0＝不允许排队、仍允许占用槽 1 个）；`configureLimits({maxQueuedPerAccount: 1})` 后第 2 次入队、第 3 次 `run_limit`；越界／非整数／未知键→`invalid_arguments`；`limits()` 读回 |

## §5 （d）`ctx.checkpoints` 台账与续跑（D-03 配套）

> 归档：B2。台账格式与常量**全部不变**：`LONG_TASK_LEDGER_VERSION` 1、`LONG_TASK_LEDGER_MAX_BYTES` 256 KiB、`LONG_TASK_LEDGER_STATUSES` 5 值、`LONG_TASK_LEDGER_DIR` `.soforge/long-task`、原子替换（临时文件＋rename）、符号链接 fail closed、按会话绑定工作区根落盘。

### 5.1 接口（`host/src/main/workspace-long-task.ts` 出别名；`ctx.checkpoints` 声明在 `host/src/main/harness-plugins.ts` 的 `declare module 'cordis'`）

```ts
export type LongTaskCheckpointStore = WorkspaceLongTaskPort   // 结构零改：read／write／resume／checkArtifact
// ctx.checkpoints?: LongTaskCheckpointStore
```

- **提供者**：`host/src/main/harness-agent-host.ts :: createAgentHostPlugins` 的 `agent-runtime` 插件 apply 内 `ctx.provide('checkpoints', store)`；`store` ＝ `deps.longTaskLedger ?? createWorkspaceLongTaskPort(deps.db)`（沿用现 `createAgentGateway` 内同一判据：假库没有 `sessionWorkspaceId`／`workspacePath` 时不挂、**不 provide**，既有事件谱逐字不变）；`createAgentGateway` 改为经注入的同一 `store` 使用，不再自建第二份。
- **规格**：`read`／`write`／`resume`／`checkArtifact` 的返回联合类型、错误文案口径（不回传绝对路径）与 `reconcileLongTaskLedger`「产物即真值」规则逐字沿用；`WorkspaceLongTaskPort` 类型名保留（导出 `LongTaskCheckpointStore` 别名），`WorkspaceLongTaskPort` 即它在本机工作区的实现。
- **权限边界**：只按 `sessions.workspace_id` → `workspaces.path` 落盘，不接受调用方自报工作区；不 import electron。

### 5.2 续跑语义与重启恢复流程

| 步 | 行为 | 现读承载（不变） |
| --- | --- | --- |
| 1 | 启动：`deps.db.interruptActiveAgentRuns()` 把在途运行统一落 `interrupted`（保留 outputs） | `createAgentHostPlugins` |
| 2 | 新运行首次持久化时 `resumeLedgerForRun(userId, resumeSessionId, agentRunId)` 经 `ctx.checkpoints.resume` 读本会话最近有效台账（按 `updatedAt`，平局取 `runId` 大者） | `createAgentGateway` 内 `resumeLedgerForRun` |
| 3 | 产物对账：台账未记 done 而产物在→补记 done（`artifact-present`）；台账记 done 而产物缺失→下调 pending（`artifact-missing`）；`changed` 即原子回写 | `reconcileLongTaskLedger` |
| 4 | 投影回填：事件面缺失（新进程／事件被裁剪）→ 按对账后台账整表恢复 `unit`＋`progress` 投影；事件面仍在→仅补记「产物补齐」的 `unit done`（终态不回退；下调只落台账与告警） | `resumeLedgerForRun` |
| 5 | 回填的 `unit` 事件**不带 `conclusion`**（台账 v1 无该字段；不伪造，摘要卡该单元不显示结论） | 本细化新增约束 |

- 界：续跑仍以**单工作区**为界（跨工作区不可续；蓝图 R-06 默认）；「跨进程续跑从台账读回」通过上述步 2–4 达成，不新增格式字段。
- 不变量：`unit`／`progress` 折叠（`packages/harness-domain/src/session-projection.ts :: foldSessionEvents`）折叠幂等、乱序按 `seq` 排序不变、终态不回退——B2 不改折叠规则（`conclusion` 只增，见 §6）。

## §6 （e）D-04 交付清单与逐单元结论（Q-05，**需单独授权**）

> 依赖：〔Q-05 推荐默认 B〕，**B2 前置放行**；未授权不落码。只增不改：`SESSION_EVENT_KINDS` 14 不变、`report_unit` 工具 id 与 required 不变、台账 v1 不变。

### 6.1 契约增量（字段级）

| 面 | 位置（路径＋符号） | 增量 | 类型与约束 | 可选 |
| --- | --- | --- | --- | --- |
| 工具输入 schema | `packages/harness-agent/src/tools/long-task-tools.ts :: REPORT_LONG_TASK_UNIT_TOOL`（`inputSchema`） | `properties.conclusion` | `{ type: 'string', maxLength: 200 }`；`required` 仍 `['key','status']`；`additionalProperties:false` 不变 | 是 |
| 工具输入类型与校验 | 同上 `ReportLongTaskUnitInput`／`isReportLongTaskUnitInput` | `conclusion?: string`；新常量 `MAX_UNIT_CONCLUSION_CHARS = 200` | 非字符串／超长→拒绝（文案沿用现有 report_unit 风格，点名 `conclusion` ≤200）；空串或纯空白→视为未提供（不写键） | 是 |
| 会话事件 | `unit` 事件 payload（宿主 `report_unit` 分支写 `session_events`） | `payload.conclusion?: string` | 只在非空时出现键；既有事件流无该键时折叠结果与现读逐字相同 | 是 |
| 投影单元 | `packages/harness-domain/src/session-projection.ts :: SessionLongTaskUnit` | `conclusion?: string` | 折叠 `case 'unit'`：payload 有非空 `conclusion` → 写入该单元；缺键／空→保留旧值；状态终态不回退规则不变 | 是 |
| UI | `apps/desktop/src/renderer/src/components/workspace/SessionLongTaskCard.tsx` | 终态摘要区（NX-07） | 见 6.2；`longTaskPercentOf` 复用；compact 形制不变 | — |
| 不增 | 台账 `LongTaskLedgerRecord`／`LongTaskLedgerUnit`（`host/src/main/workspace-long-task.ts`） | 无 | 台账 v1 闭集与 256 KiB 不变；结论只入会话事件（事件是唯一权威） | — |
| 不增 | `SESSION_EVENT_KINDS`（`packages/harness-domain/src/session-projection.ts`） | 无 | 仍 14 枚（`unit` 载荷扩键不新增 kind） | — |

### 6.2 摘要卡（NX-07）要求

- 终态判据沿用现读：`total > 0` 且全部单元 `TERMINAL_STATUSES`（done／skipped／failed）→ `settled === true`；**只有终态**渲染摘要区（`data-testid="long-task-summary"`，类名建议 `ws-long-task-summary`）。
- 摘要区每单元一行：状态（既有 `workspace.longTask.status.<status>` 词条）＋单元标题（`title || key`）＋结论（`conclusion` 存在才渲染该 span，`data-testid="long-task-unit-conclusion"`；缺省不渲染、不占位、不伪造）。
- 百分比继续复用 `longTaskPercentOf(done, total)`，不另算第二份进度；摘要区不新设计数真值（计数仍读 `longTask.done`／`longTask.total`）。
- `compact === true` 不渲染摘要区与单元清单（保持只显计数、进度条、当前单元——同一卡片的稳态读数不变）。
- 词条：新增键只落终态摘要（建议 1–2 枚，如 `workspace.longTask.summaryTitle`）到三语目录 `apps/desktop/src/renderer/src/locales/zh-CN/workspace.json`、`apps/desktop/src/renderer/src/locales/en-US/workspace.json`、`apps/desktop/src/renderer/src/locales/ko-KR/workspace.json`；每语叶数（现读 972／393，蓝图表口径）落码批用复算命令重取后写入；`apps/desktop/tests/domain/locale-surface-retired.test.ts` 的三语断言保持绿。
- DOM 用例：`apps/desktop/tests/renderer/long-task-card-dom.test.tsx` 增「终态出摘要区、逐单元结论命中、无结论不占位、compact 不出摘要、非终态不出摘要」。
- **不做的**：产物路径展示不在本契约增量内（`artifactPath` 现只入台账、不入 `unit` 事件；要展示需另增投影字段＝另一次授权／五件套；见 §11 BH-05）。

## §7 （f）D-05 启动前预算估算与提交前预检（Q-06）

> 依赖：〔Q-06 推荐默认 B〕。归档：B2。**不加第五键**：`longTask` 仍 4 键（`maxTurns`／`unitChars`／`readScope`／`progressMode`）。**仅提示不阻断启动**；**唯一 fail-closed 强制点仍是 `exit_plan_mode` 提交前预检**。

### 7.1 启动前估算（纯函数，`packages/harness-agent/src/long-task.ts` 只增）

```ts
// packages/harness-protocol/src/index.ts（线 DTO，与 AgentLongTaskPolicy 同位；protocol 不 import harness-agent）
export type LongTaskEstimateDegradedReason = 'no-long-task' | 'empty-input' | 'estimate-unavailable'

export interface LongTaskBudgetEstimate {
  estimatedTotalChars: number | null   // 可估算时＝用户输入字符数（口径见下）；退化时 null
  maxTurns: number                     // 策略上限（resolveLongTaskPolicy 的字段级回落结果）
  unitChars: number
  budgetLimitChars: number             // maxTurns * unitChars（展示用策略上限）
  estimatedUnits: number | null        // ceil(estimatedTotalChars / unitChars)；退化时 null
  problem: string | null               // longTaskBudgetProblem(estimatedTotalChars, resolved) 的返回；退化时 null
  degraded: LongTaskEstimateDegradedReason | null
}

// packages/harness-agent/src/long-task.ts（只增纯函数＋常量；类型 import type 自协议，不另立第二份）
import type { LongTaskBudgetEstimate } from '@soforge/harness-protocol'
export const LONG_TASK_ESTIMATE_DEGRADED_REASONS = ['no-long-task', 'empty-input', 'estimate-unavailable'] as const   // 与协议闭集 3 值同集（单测锁）

export function estimateLongTaskBudget(input: {
  policy: AgentLongTaskPolicy | null   // null＝预设未声明 longTask；读取失败走 policyReadFailure，不用本字段表达
  inputText: string | null             // null＝估算不可得；非 null 按 trim 后判空与计长
  policyReadFailure?: boolean          // true＝policy 读取失败（估算不可得）
}): LongTaskBudgetEstimate              // 判别顺序（先命中先返回）：policyReadFailure === true || inputText === null → estimate-unavailable；policy === null → no-long-task；trim 后空 → empty-input；其余正常估算
```

- **线 DTO 归属（C-01）**：`LongTaskBudgetEstimate`／`LongTaskEstimateDegradedReason` 声明在 `packages/harness-protocol/src/index.ts`（与 `AgentLongTaskPolicy` 同位，`packages/harness-protocol/src/desktop-ipc.ts` 再导出供 `DesktopBridge.agentsBudgetEstimate` 引用）；`packages/harness-agent/src/long-task.ts` 以 `import type` 复用，不另立第二份；**`harness-protocol` 不得 import `harness-agent`**；`LONG_TASK_ESTIMATE_DEGRADED_REASONS` 常量留 `packages/harness-agent/src/long-task.ts`，与协议 3 值闭集等值由单测锁。
- **输入与公式**：`estimatedTotalChars := 用户输入字符数`（口径：`payloadTextOf(input)` 同源的文本——`instruction.trim() || chapterText.trim()`——之 `string.length`（UTF-16 码元数）；与 `longTaskBudgetProblem` 现有入参同为字符数）；`estimatedUnits := Math.ceil(estimatedTotalChars / unitChars)`；`problem := longTaskBudgetProblem(estimatedTotalChars, resolved)`——**同一公式函数，不另写一份**；`budgetLimitChars := resolved.maxTurns * resolved.unitChars`。
- **退化臂（闭集 3 值，可判定）与判别顺序（纯函数内明示，先命中先返回）**：① `policyReadFailure === true || inputText === null` → `estimate-unavailable`；② 否则 `policy === null`（预设未声明 `longTask`）→ `no-long-task`；③ 否则 `inputText` trim 后长度 0 → `empty-input`；④ 其余正常估算。组合输入（`policyReadFailure: true`＋`policy: null`，或 `inputText: null`＋`policy: null`）一律命中 `estimate-unavailable`（与 §7.2 宿主层「`policyReadFailure`→`estimate-unavailable` 优先」一致）。退化时 → `estimatedTotalChars`／`estimatedUnits`／`problem` 全为 `null`，`degraded` 为对应值，**仍展示策略上限** `maxTurns × unitChars`（由 `resolveLongTaskPolicy(policy)` 字段级回落给出：未声明时默认 24／1200 ⇒ 上限 28800 字符——推导口径：24×1200；`longTask` 四键默认值现读常量 `DEFAULT_LONG_TASK_MAX_TURNS`／`DEFAULT_LONG_TASK_UNIT_CHARS`）。
- **提示不阻断**：`problem` 非空只作为提示文案（复用 `longTaskBudgetProblem` 返回的句子），调度器 `submit` **不读取、不据此拒绝**；`exit_plan_mode` 预检（`host/src/main/harness-agent-host.ts` 的 `exit_plan_mode` 分支：`longTaskBudgetProblem(parsedPlan.todos.length * policy.unitChars, policy)` 非空即抛）不改条件、不迁移、不降级。
- **唯一 fail-closed 调用点口径**：`longTaskBudgetProblem(` 调用点由 1 变 2——① 估算（只提示）② `exit_plan_mode`（fail-closed，唯一强制点）；落码批以 `grep -rn "longTaskBudgetProblem(" packages host` 复算 2 处并逐个归类。

### 7.2 暴露面（只增）

- 协议只增：`packages/harness-protocol/src/desktop-ipc.ts` 增 IPC 通道 `agents:budget-estimate`（`IPC` 映射只增；`DesktopBridge.agentsBudgetEstimate(params: AgentBudgetEstimateParams): Promise<IpcResult<LongTaskBudgetEstimate>>`；`AgentBudgetEstimateParams`＝`{ presetId: string; input: AgentRunInput }` 声明在 `packages/harness-protocol/src/index.ts`，`LongTaskBudgetEstimate`／`LongTaskEstimateDegradedReason` 与 `AgentLongTaskPolicy` 同声明在 index 并由 `packages/harness-protocol/src/desktop-ipc.ts` 再导出；**`harness-protocol` 不 import `harness-agent`**）；宿主 `host/src/main/bindings/ipc/agent-ipc.ts` 处理器调 `services.runs().estimateBudget(presetId, input)`（返回裸 `LongTaskBudgetEstimate`，`IpcResult` 由 `handle` 统一包装）——`ctx.runs` 上暴露的只读方法，内部读 `presetOf(presetId).descriptor.longTask` 并调 `estimateLongTaskBudget`；错误与退化优先级（同 §4.3）：先 `presetOf`——未知 `presetId`（`AgentError('invalid_arguments')`）**原样重抛**；`presetOf`／描述符读取的其他异常→入参 `policyReadFailure: true`→`degraded: 'estimate-unavailable'`（不抛）；读到描述符而未声明 `longTask`→`degraded: 'no-long-task'`。
- 渲染层：`apps/desktop/src/preload/index.ts` 增桥接、`apps/desktop/src/renderer/src/services/desktop.ts` 增客户端方法；`apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx` 在运行前提示位展示：可估算→「预计 N 字符 ≈ U 个交付单元（本预设预算 M 轮 × K 字/单元＝L 字符）」；`problem` 非空→追加越界提示文案（仍可点运行）；退化→只展示策略上限。
- 不触 MCP（4 工具形状不变）；`contract-snapshot --check` 保持（脚本快照面＝`packages/harness-runtime/src/mcp.ts` 工具面＋`HARNESS_SKILL_DESCRIPTOR_FIELDS`，不含桌面 IPC）。

### 7.3 单测两臂（`packages/harness-agent/test/long-task.test.ts` 增）

| 臂 | 输入 | 期望 |
| --- | --- | --- |
| 估算臂（通过） | `policy {maxTurns: 2, unitChars: 100}`，`inputText` 150 字符 | `estimatedTotalChars` 150、`estimatedUnits` 2、`budgetLimitChars` 200、`problem === null`、`degraded === null` |
| 估算臂（越界提示） | 同上，`inputText` 250 字符 | `estimatedUnits` 3、`problem === longTaskBudgetProblem(250, resolved)`（非空）、`degraded === null` |
| 退化臂 ×3 | ① `policy: null`；② `inputText: '   '`；③ `inputText: null` 或 `policyReadFailure: true` | `degraded` 分别为 `no-long-task`／`empty-input`／`estimate-unavailable`；`estimatedTotalChars`／`estimatedUnits`／`problem` 均 `null`；`budgetLimitChars === maxTurns * unitChars` |
| 退化臂（组合输入·优先序） | `policyReadFailure: true`＋`policy: null`；`inputText: null`＋`policy: null` | 均为 `degraded === 'estimate-unavailable'`（`estimate-unavailable` 先于 `no-long-task`）；`estimatedTotalChars`／`estimatedUnits`／`problem` 均 `null`；`budgetLimitChars === maxTurns * unitChars` |
| 预检不回归 | 既有 `exit_plan_mode` 预算用例 | 仍为唯一 fail-closed：超限抛、等值过；`longTaskPolicyProblems` 仍拒未知键（含假想第五键 `estimatedTotalChars`） |

## §8 （g）契约增量清单、SCHEMA 7→8、退场生产点、`AppLocale`、`AGENTS.md` 五计数

### 8.1 契约增量清单（字段级汇总；只增不改义）

| # | 面 | 位置（路径＋符号） | 名称／字段 | 类型 | 可选 | 性质 | 依赖 Q／授权 | 批 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 内核契约 | `packages/harness-core/src/plugin-descriptor.ts`（新） | `PluginDescriptor`（7 字段）／`PluginKind`（10）／`PluginTrustTier`（4）／`PluginSource`（3 形）／`ConfigFieldSpec`／`HARNESS_PLUGIN_DESCRIPTORS` | 新类型＋表 | — | 只增 | 〔Q-01〕不需单独授权 | B1 |
| 2 | 内核契约 | `packages/harness-core/src/services.ts`（或同文件） | `HarnessPluginCatalog`（`ctx.plugins`）＋`declare module 'cordis'` 的 `plugins` | 新接口 | — | 只增 | 〔Q-01〕 | B1 |
| 3 | 内核装配 | `packages/harness-core/src/assembly.ts :: AssemblyResult` | `descriptors: readonly ResolvedPluginDescriptor[]` | 只增字段 | 否（恒有，可为空数组） | 只增 | 〔Q-01〕 | B1 |
| 4 | 内核宿主 | `host/src/main/harness-kernel-host.ts :: KernelHostStatus.services` | `plugins: boolean`、`packages: boolean` | 只增布尔 | 否 | 只增 | — | B1 |
| 5 | 目录包契约 | `packages/harness-skill/src/package-descriptor.ts`（新） | `PackageDescriptor`／`PackageTrustRecord`／`PackageTrustStore`／`HarnessPackagesService`／`PackageKindProvider`／`PackageRootInfo`／`PackageReconcileLine` | 新类型 | — | 只增 | 〔Q-02〕 | B1 |
| 6 | ctx 改名 | `host/src/main/harness-plugins.ts` `declare module 'cordis'` | `skillPackages` → `packages` | 改键 | — | 并名（不建别名） | 〔Q-02〕 | B1 |
| 7 | 技能视图 | `PackageDescriptor.unavailableReason?`（技能面补齐） | `unavailableReason?: string` | 可选字段 | 是 | 只增 | 〔Q-02〕 | B1 |
| 8 | 内核宿主 | `KernelHostStatus.services.runs` | boolean | 只增布尔 | 否 | 只增 | 〔Q-04〕 | B2 |
| 9 | 运行契约 | `packages/harness-protocol/src/index.ts`（线 DTO）＋`packages/harness-agent/src/run-scheduler.ts`（新） | `RunLimits`（协议线 DTO，`packages/harness-agent/src/run-scheduler.ts` 以 `import type` 复用）／`RUN_OCCUPIED_STATUSES`／`RUN_LIMIT_RANGES`／`DEFAULT_RUN_LIMITS`／`RunSchedulerService`（`ctx.runs`） | 新类型＋服务 | — | 只增 | 〔Q-04〕 | B2 |
| 10 | 台账契约 | `host/src/main/workspace-long-task.ts` | `LongTaskCheckpointStore`（＝`WorkspaceLongTaskPort` 别名）＋ctx `checkpoints` | 别名＋服务 | — | 只增 | 〔Q-04〕 | B2 |
| 11 | 工具输入 | `packages/harness-agent/src/tools/long-task-tools.ts` | `conclusion?: string`（`ReportLongTaskUnitInput`、`inputSchema`、`MAX_UNIT_CONCLUSION_CHARS` 200） | 可选字段 | 是 | 只增 | 〔Q-05〕**需单独授权** | B2 |
| 12 | 事件载荷 | `unit` 事件 payload | `conclusion?: string` | 可选字段 | 是 | 只增 | 〔Q-05〕同授权 | B2 |
| 13 | 投影 | `packages/harness-domain/src/session-projection.ts :: SessionLongTaskUnit` | `conclusion?: string` | 可选字段 | 是 | 只增 | 〔Q-05〕同授权 | B2 |
| 14 | 预算估算 | `packages/harness-protocol/src/index.ts`（线 DTO）＋`packages/harness-agent/src/long-task.ts` | `LongTaskBudgetEstimate`／`LongTaskEstimateDegradedReason`（协议线 DTO，3 值闭集 `'no-long-task'｜'empty-input'｜'estimate-unavailable'`）；`estimateLongTaskBudget`／`LONG_TASK_ESTIMATE_DEGRADED_REASONS`（`import type` 自协议，常量留 agent） | 新类型＋函数 | — | 只增 | 〔Q-06〕 | B2 |
| 15 | 协议 IPC | `packages/harness-protocol/src/index.ts`＋`packages/harness-protocol/src/desktop-ipc.ts` ＋`host/src/main/bindings/ipc/agent-ipc.ts` | 协议线 DTO `AgentBudgetEstimateParams`（`{ presetId: string; input: AgentRunInput }`）＋ `packages/harness-protocol/src/desktop-ipc.ts` 再导出 `LongTaskBudgetEstimate`／`LongTaskEstimateDegradedReason`；新通道 `agents:budget-estimate`（`DesktopBridge.agentsBudgetEstimate`）；`ctx.runs.estimateBudget(presetId, input): LongTaskBudgetEstimate`（只读；未知预设→`invalid_arguments` 原样重抛，其他读失败→`degraded: 'estimate-unavailable'`） | 新方法 | — | 只增 | 〔Q-06〕 | B2 |
| 16 | 协议 IPC | `packages/harness-protocol/src/desktop-ipc.ts`（线 DTO 与 `SkillPackageDescriptor`／`SkillRootDescriptor` 同位）＋ 新 `host/src/main/bindings/ipc/preset-ipc.ts` | 协议线 DTO：`PresetPackageSource`（`'builtin'｜'project'｜'custom'｜'user'`）／`PresetRootSource`（`'project'｜'custom'｜'user'`）／`PresetRootPatch`（`{ enabled?: boolean; path?: string }`）／`PresetPackageDescriptor`（15 键：`id`／`name`／`description`／`version`／`source`／`path`／`enabled`／`executable`／`trusted`／`hash`／`resourceCount`／`editable`／`longTask?: AgentLongTaskPolicy`／`unavailableReason?: string`／`error?: string`）／`PresetRootDescriptor`（6 键：`source`／`path`／`enabled`／`editable`／`exists`／`packageCount`）；新通道 6 枚：`preset:list-packages`（出参 `IpcResult<PresetPackageDescriptor[]>`）／`preset:roots`（出参 `IpcResult<PresetRootDescriptor[]>`）／`preset:set-root`（入参 `source`＋`PresetRootPatch`，出参 `IpcResult<PresetRootDescriptor[]>`）／`preset:set-package-enabled`（入参 `id`＋`enabled`，出参 `IpcResult<PresetPackageDescriptor[]>`）／`preset:trust-confirm`（入参 `id`＋`hash`，出参 `IpcResult<PresetPackageDescriptor[]>`）／`preset:trust-revoke`（入参 `id`，出参 `IpcResult<PresetPackageDescriptor[]>`）；`DesktopBridge` 只增 `presetListPackages(userId)`／`presetRoots(userId)`／`presetSetRoot(userId, source, patch)`／`presetSetPackageEnabled(userId, id, enabled)`／`presetConfirmTrust(userId, id, hash)`／`presetRevokeTrust(userId, id)`（首参 `userId: string`，同 `skill:*` 通道） | 新通道＋DTO | — | 只增 | 〔Q-02〕 | B2 |
| 17 | 协议 IPC | `packages/harness-protocol/src/index.ts`＋`packages/harness-protocol/src/desktop-ipc.ts` ＋`host/src/main/bindings/ipc/agent-ipc.ts` | 协议线 DTO `RunLimits`（见第 9 行）；新通道 `agents:run-limits`（`DesktopBridge.agentsRunLimits(): Promise<IpcResult<RunLimits>>`，`ctx.runs.limits()` 只读投影） | 新通道 | — | 只增 | 〔Q-04〕 | B2 |
| 18 | 策略服务 | 新 `ctx.policy`（`policy-approval` 提供） | `HarnessPolicyService`（§9.3） | 新服务 | — | 只增 | B4a | B4a |
| 19 | 条件接缝 | `ctx.workflows`／`ctx.modelAdapters` | 注册表接口（§9.3） | 新服务 | — | 条件只增 | B4a | B4a |
| 20 | 遥测 | `ctx.telemetry` | `HarnessTelemetryService`（§9.3） | 新服务 | — | 只增 | B5＋新依赖授权 | B5 |

**线 DTO 归属（C-01）**：上表第 9／14／15／16／17 行的协议线 DTO 全声明在 `packages/harness-protocol`——`RunLimits`／`LongTaskBudgetEstimate`／`LongTaskEstimateDegradedReason`／`AgentBudgetEstimateParams` 在 `packages/harness-protocol/src/index.ts`（与 `AgentLongTaskPolicy` 同位），`PresetPackageSource`／`PresetRootSource`／`PresetRootPatch`／`PresetPackageDescriptor`／`PresetRootDescriptor` 在 `packages/harness-protocol/src/desktop-ipc.ts`（与 `SkillPackageDescriptor`／`SkillRootDescriptor` 同位）；`packages/harness-agent/src/long-task.ts`／`packages/harness-agent/src/run-scheduler.ts` 以 `import type` 自 `@soforge/harness-protocol` 复用、不另立第二份。**`harness-protocol` 不得 import `harness-agent`**（`scripts/check-package-boundaries.mjs :: checkLayerGraph` 规则 7：`INFRA_PACKAGES` 含 `@soforge/harness-protocol`，只允许 `protocol→domain` 的 type-only 出边；`protocol→harness-agent` 即使 `import type` 也违规，并构成 `agent→protocol→agent` 环）。

### 8.2 `SCHEMA_VERSION` 7→8 与去列（Q-08b，**需单独授权**，B3）

- 现读：`host/src/main/workspace-db.ts :: SCHEMA_VERSION = 7`（复算：`grep -n "export const SCHEMA_VERSION" host/src/main/workspace-db.ts`）；`CREATE TABLE IF NOT EXISTS` 10 张（复算：`grep -c "CREATE TABLE IF NOT EXISTS" host/src/main/workspace-db.ts`）；`agent_runs` 现含 `parent_run_id TEXT` 列与 `CREATE INDEX IF NOT EXISTS idx_agent_runs_parent ON agent_runs(parent_run_id)`。
- 抬版约定：现注释「旧库不逐级迁移，命中即隔离重建」——7→8 沿用该约定：不写 `ALTER TABLE` 迁移；版本不匹配的旧库按现行隔离重建路径处置。
- DDL 草图（B3 落码形态）：

```sql
-- SCHEMA_VERSION: 7 → 8
CREATE TABLE IF NOT EXISTS agent_runs (
  agent_run_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  status TEXT NOT NULL,
  input_json TEXT NOT NULL DEFAULT '{}',
  outputs_json TEXT,
  error_json TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
  -- 删除：parent_run_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_agent_runs_user ON agent_runs(user_id, updated_at DESC);
-- 删除：CREATE INDEX IF NOT EXISTS idx_agent_runs_parent ON agent_runs(parent_run_id);
```

- 表数仍 10（只去列／索引，不增删表）；B3 同步测试：`agent_runs` 列集断言不含 `parent_run_id`、索引集断言不含 `idx_agent_runs_parent`、`SCHEMA_VERSION === 8`。
- 前置：B2 的 Q-08a 代码面退场已落（做到 B2 后 SQL 已不引用 `parent_run_id`，B3 才可安全去列）。

### 8.3 `parentRunId`／`dispatchedByRunId`／`listAgentRunsByParent` 读写腿退场（Q-08a，**需单独授权**，B2；**不改 `SCHEMA_VERSION`**）

| 面 | 生产点（路径＋符号） | 退场内容 |
| --- | --- | --- |
| 协议 | `packages/harness-protocol/src/index.ts :: AgentRunSnapshot.parentRunId` | 删字段（含其注释） |
| 协议 | `packages/harness-protocol/src/desktop-ipc.ts :: AgentRunRecordSummary.parentRunId` | 删字段；`AgentRunParams`（`packages/harness-protocol/src/index.ts`）若含该键同删（现读 `agentsRun` 入参不收 `dispatchedByRunId`） |
| 宿主 IPC | `host/src/main/bindings/ipc/agent-ipc.ts :: registerAgentIpc`（`agents:runs-list` 映射） | 停止透出 `parentRunId` |
| 宿主 | `host/src/main/harness-agent-host.ts :: persistRun`（`persistRun(record)` 的 `snapshot.parentRunId` 映射）与 `createAgentGateway`（token 读取／落库） | 不再产出／消费 `parentRunId` |
| 存储 | `host/src/main/workspace-db.ts`：`putAgentRun` 入参 `parentRunId?` 与 INSERT 列；`getAgentRun` 的 SELECT／映射；`listAgentRuns` 的 SELECT／映射；`listAgentRunsByParent` | 读写腿退场（SQL 不再出现 `parent_run_id`；**列与索引留到 B3**）；`listAgentRunsByParent` 删除 |
| 执行器 | `packages/harness-agent/src/executor.ts`：`run(params.dispatchedByRunId?)`、快照 `parentRunId` 写入、`AgentRunRecord.dispatchedByRunId`、链选项 `dispatchedByRunId` | 删参数与透传 |
| 执行器记录 | `packages/harness-agent/src/preset.ts :: AgentRunRecord`（`snapshot.parentRunId?`、`dispatchedByRunId?`）与 `AgentGateway` token 类型（`dispatchedByRunId?`） | 删字段；`AgentRunRecord.snapshot` 其余字段不变 |
| 循环 | `packages/harness-agent/src/loop.ts :: AgentLoopOptions.dispatchedByRunId` 及 token 组包处 `dispatchedByRunId` | 删字段与透传 |
| 固定链 | `packages/harness-agent/src/free-create-chain.ts :: FreeCreateChainOptions.dispatchedByRunId` 及 token 组包处 | 删字段与透传 |
| 测试面 | `host/tests/main/harness-agent-dispatch.test.ts`、`host/tests/main/workspace-db-parent.test.ts`、`packages/harness-agent/test/executor.test.ts`、`packages/harness-agent/test/free-create-chain.test.ts` | 父字段相关断言删／改为「键不存在」负向断言；`docs/test-evidence/1098-acceptance-probe.test.ts` 若为活动用例一并改，若属历史证据由用户确认后保留 |

退场完成判据（B2 出口）：`grep -rn "parentRunId\|dispatchedByRunId\|listAgentRunsByParent" host/src packages/harness-agent/src packages/harness-protocol/src host/src/main/bindings | grep -v "tmp"` → 0（`parent_run_id` 仅剩 `host/src/main/workspace-db.ts` DDL 列与索引两处，等 B3 删）。`SCHEMA_VERSION` 仍 7。

### 8.4 `AppLocale` 6→3（Q-07，**需单独授权**，B3）

- 现读：`packages/harness-protocol/src/desktop-ipc.ts :: APP_LOCALES` 6 值（`zh-CN`／`zh-TW`／`en-US`／`ja-JP`／`ko-KR`／`de-DE`；复算：`grep -n "export const APP_LOCALES" packages/harness-protocol/src/desktop-ipc.ts`）；UI locale 目录 3（`apps/desktop/src/renderer/src/locales` 下 `zh-CN`／`en-US`／`ko-KR`）。
- 目标：`APP_LOCALES` 3 值（同 UI 三语）；`AppLocale` 联合随窄化；`isAppLocale` 同步；缺口锁 `apps/desktop/tests/domain/locale-surface-retired.test.ts` 的「协议闭集是唯一仍列退场档的地方」断言翻正为「协议闭集亦无退场档」。
- 消费面（命令范围含 `host/tests`：`grep -rln "APP_LOCALES\|AppLocale" host/src host/tests packages/harness-protocol/src apps/desktop/src apps/desktop/tests` → 11 文件，2026-12-18 实测；落码前复跑重取）：**需改（5 文件）**——`packages/harness-protocol/src/desktop-ipc.ts`（定义源：`APP_LOCALES` 6→3、`AppLocale` 窄化、`isAppLocale` 同步）、`host/src/main/locale.ts`（注释 2 处「协议侧 AppLocale 仍是六值闭集」旧口径改写；`hostLocaleOf`／`setAppLocale` 签名随窄化复核）、`apps/desktop/src/renderer/src/runtime/services/i18n.ts`（注释 2 处旧口径改写）、`apps/desktop/tests/domain/locale-surface-retired.test.ts`（断言翻正：协议闭集亦无退场档）、`host/tests/main/renderer-recovery.test.ts`（注释改「协议 AppLocale 三值」；`NATIVE_LOCALES` 断言不变）；**仅复核、不改（6 文件）**——`host/src/main/confirm-prefs.ts`（仅注释提及 `setAppLocale` 名字）、`host/src/main/index.ts`（仅 `setAppLocale(systemLocale(...))` 调用）、`host/src/main/bindings/ipc/app-ipc.ts`（仅 `isAppLocale` 守卫调用，随三值自动收窄）、`apps/desktop/src/renderer/src/runtime/services/platform.ts`（仅 `type AppLocale` 导入＋`setLocale(locale: AppLocale)` 签名，随窄化自动生效）、`apps/desktop/tests/renderer/skeleton-survivability.test.tsx`（仅 1 行 `import type { AppLocale }`）、`host/tests/main/startup-notice.test.ts`（不 import `AppLocale`／`APP_LOCALES`，只调 `setAppLocale`；仅一句注释提及旧六值，可选随批改注释；**移出「逐文件改窄集类型断言」清单**）。
- 不可逆：枚举窄化后不再接受旧值（请求旧 locale → 按非法值拒绝／回落现有错误路径）。

### 8.5 `AGENTS.md` 引言五枚计数句（1117 D-21 已授权，随 B2 同批）

| 计数 | 现读 | 目标（B2 后） | 推导口径 |
| --- | --- | --- | --- |
| 已实现插件 | 32 | 24 | 32−8（8 枚资产插件身份摘除） |
| 编译期 id | 37 | 29 | 37−8（`HARNESS_PLUGIN_IDS`，复算 R2） |
| 已声明未实现 | 5 | 5 | 不变（`skill-provider-extension`／`tool-llm-text`／`policy-approval`／`policy-quota`／`policy-egress`） |
| 生产 desktop profile 展开 | 31 | 23 | 31−8（desktop＝desktop-core 9＋comfy 3＋llm 1＋agents 16＋transport-desktop 2；agents 16→8） |
| dev profile 展开 | 32 | 24 | 32−8（dev＝desktop＋`dev-tools` bundle 1（`dev-hmr`）） |

- 同批重签面：`agents` bundle 16→8（agents bundle＝`agent-runtime`＋15 枚 `agent-*` 预设插件，推导 1＋15−8＝8）；`agent-*` 插件 id 16→8（现读 `HARNESS_PLUGIN_IDS` 中 `agent-*` 计 16：`agent-runtime`＋15 枚预设）；`agents:list` 15→7（口径：`AGENT_IDENTITY_RECORDS` 15＝8 asset＋7 dedicated，复算：`grep -c "^    id: 'agent-" packages/harness-agent/src/identity.ts`＝15、`grep -c "carrier: 'asset'," ...`＝8、`grep -c "carrier: 'dedicated'," ...`＝7）；`mcp-only` 展开 13 不变（不含 `agents` bundle）；`packages/harness-core/src/plugin-descriptor.ts` 的 `HARNESS_PLUGIN_DESCRIPTORS` 删 8 枚资产 `agent-*` 条目（键集 37→29，与 `HARNESS_PLUGIN_IDS` 同步；`agent-preset` kind 15→7）；`packages/harness-core/test/plugin-descriptor.test.ts` 同批重签（键集断言 37→29、`agent-preset` 15→7、与 `AGENT_IDENTITY_RECORDS` 的 `id` 集等式保持、kind 10 值闭集与每枚恰 1 kind 保持、5 枚空槽 `source` 锁值不变）；**描述符计数**：B1 出口的「描述符 37」仅 B1 阶段成立，B2 摘除后为 29（≡ `HARNESS_PLUGIN_IDS` 29）。
- `AGENTS.md` 目录包受控例外句两处原文（分节引）：§2「思维模型·装配分层」写「**受控例外是两类目录包**：技能目录包（…）与预设目录包（…）」；§3「红线」（插件与依赖行）写「**受控例外是技能目录包（W-18）与预设目录包（`preset-fs.ts`）**——…」（引文内的 `preset-fs.ts` 系 `AGENTS.md` 原文，全路径 `packages/harness-agent/src/preset-fs.ts`）；两处均为在飞已改、B0 入库后仅复核；§2／§3 其余红线句（含存储行 v7→v8）归 B3（Q-10，**需单独授权**）。
- 口径：蓝图 §3.3 行 1 另列的推导计数（一级槽、签字候选、夹具等）未附复算命令，本文不复述；落码批以 1117 五件套重签结果实测为准（§11 BH-04）。
- **B4a 连带复算（4 枚空槽落地后；源自《实施方案》B4a-T1）**：B4a 把 4 枚空槽 id 加入目标 bundle——`tool-llm-text`→`llm`（+1）；`policy-approval`／`policy-quota`／`policy-egress`→`desktop-core`＋`mcp-core`（各 +3）；`agents` 不动。连带计数：`HARNESS_PLUGIN_IDS` 仍 29 不变；已实现 24→28（+4）；已声明未实现 5→1（仅 `skill-provider-extension`）；desktop profile 展开 23→27（+4）；dev profile 展开 24→28（+4）；`mcp-only` 展开 13→16（+3）；`smoke-desktop` active 24→28（dev 展开口径）。`AGENTS.md` 五计数句届时再变一轮（已实现 24→28、已声明未实现 5→1、desktop／dev 展开各 +4）——这一改动**不在 1117 D-21 已授权范围**，是否落在 Q-10 授权范围须用户确认；未授权前 B4a 只改代码／测试面计数，`AGENTS.md` 计数改句列为「待授权／回填项」。

## §9 （h）`ctx.*` 接缝总表与 `ctx.policy`／`ctx.telemetry` 轮廓

### 9.1 接缝总表（14 → 19～21）

| # | 服务 | 现状 | 批 | 提供者与 `ctx.provide` 位置 | 主要 inject 消费者 | 投影 | 备注 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `store` | 保留 | — | `store-workspace-db`（`host/src/main/harness-bindings.ts`） | 多处 | 既有布尔 | 不动 |
| 2 | `auth` | 保留 | — | `auth-bridge`（`host/src/main/harness-bindings.ts`） | 多处 | 既有布尔 | 不动 |
| 3 | `audit` | 保留 | — | `audit-jsonl`（`host/src/main/harness-bindings.ts`） | 多处 | 既有布尔 | 不动 |
| 4 | `confirm` | 保留 | — | `confirm-native`（`host/src/main/harness-bindings.ts`） | `runtime-core`、`transport-mcp` | 既有布尔 | 不动 |
| 5 | `tools` | 保留 | — | `tool-registry`（`host/src/main/harness-plugins.ts`） | `runtime-core`、`transport-mcp` | 既有布尔 | 不动 |
| 6 | `skills` | 保留 | — | `skill-registry`（`host/src/main/harness-plugins.ts`） | 多处 | 既有布尔 | 不动 |
| 7 | `skillPackages` → **`packages`** | **并名** | B1 | `skill-provider-custom`（`host/src/main/harness-plugins.ts`：`ctx.provide('packages', packages)`） | `runtime-core`（inject 改 `'packages'`）、`agent-runtime`（B1 挂预设面） | **新增布尔 `packages`** | 不建别名；迁移清单 §3.4 |
| 8 | `harness` | 保留 | — | `runtime-core`（`host/src/main/harness-plugins.ts`） | `transport-mcp`、`agent-runtime` | 既有布尔 | 不动 |
| 9 | `llm` | 保留 | — | `llm-gateway`（`host/src/main/harness-plugins.ts`） | `runtime-core` 等 | 既有布尔 | 不动 |
| 10 | `models` | 保留 | — | `llm-gateway`（同上） | `agent-runtime` | 未投影（不补布尔） | 守「只增三枚」 |
| 11 | `mcp` | 保留 | — | `transport-mcp`（`host/src/main/harness-plugins.ts`） | — | 既有布尔 | 不动 |
| 12 | `comfy` | 保留 | — | `comfy-gateway`（`host/src/main/harness-plugins.ts`） | `runtime-core`、`tool-comfy-image` | 既有布尔 | 不动 |
| 13 | `engine` | 保留 | — | `engine-comfyui`（`host/src/main/harness-plugins.ts`） | `runtime-core`、`tool-comfy-image` | 既有布尔 | 不动 |
| 14 | `agents` | 保留（瘦身） | B2 退为执行体 | `agent-runtime`（`host/src/main/harness-agent-host.ts`） | 7 枚预设插件（`inject: ['agents']`） | 既有布尔 | 调度面迁 `ctx.runs`；`AgentExecutor` 为执行体 |
| 15 | **`plugins`** | 新增 | B1 | 内核根上下文（`packages/harness-core/src/kernel.ts :: createHarnessKernel` 装配后 `context.provide('plugins', catalog)`） | 管理／检查面可选 | **新增布尔 `plugins`** | 不新增插件 id |
| 16 | **`runs`** | 新增 | B2 | `agent-runtime`（`host/src/main/harness-agent-host.ts :: createAgentHostPlugins`：`ctx.provide('runs', scheduler)`） | `agent-ipc` 处理器等 | **新增布尔 `runs`** | §4 |
| 17 | **`checkpoints`** | 新增 | B2 | `agent-runtime`（同文件：`ctx.provide('checkpoints', store)`） | `createAgentGateway` 同实例 | 不强制投影 | §5 |
| 18 | **`policy`** | 新增 | B4a | `policy-approval` 插件（空槽补齐后） | `ToolExecutionPipeline` policy／approval 段、`policy-quota`、`policy-egress`、`ctx.runs` 预算读取迁移 | 不强制投影 | §9.3 |
| 19 | **`telemetry`** | 新增 | B5 | B5 新遥测插件（五件套取号新增 id） | 各服务（可选） | 不强制投影 | §9.3 |
| 20 | `workflows`（条件） | 条件新增 | B4a | 新 `workflow-template` 类插件（五件套取号） | `runtime-core`／工具面 | 不强制投影 | 条件：〔Q-01 已答〕即可评估 |
| 21 | `modelAdapters`（条件） | 条件新增 | B4a | 新 `model-adapter` 类插件（五件套取号） | `llm-gateway`／`ctx.llm` | 不强制投影 | 条件：同上 |

**算术（两栏分列一一对应）**：`ctx.provide(` 三文件口径现读 9／4／1＝14 → B1 14（净增 0：`skillPackages`→`packages` 同文件改名，处数不变）→ B2 16（+2：`runs`、`checkpoints`）→ B4a 17～19（+1 `policy`＋0～2 条件）→ B5 18～20（+1 `telemetry`）。含内核根 `context.provide('plugins')`（`packages/harness-core/src/kernel.ts :: createHarnessKernel`，B1 1 处）的合计口径：现读 14 → B1 15 → B2 17 → B4a 18～20 → B5 **19～21**。三文件口径复算：`grep -c "ctx.provide(" host/src/main/harness-plugins.ts host/src/main/harness-bindings.ts host/src/main/harness-agent-host.ts`（R3）＝9／4／1；内核 1 处单列、不计入三文件口径；落码批把新增处计入后重算并写入对照。

### 9.2 每缝批次／所有者／位置规则

1. **一缝一提供者**：每个 `ctx.*` 只被一个插件 `provide`；提供者必在 `bundle` 中且 `inject` 声明齐（漏声明＝整枚 `plugin_failed` 连带依赖者 PENDING，`agent-runtime` 的 POOL-1 注释为先例）。
2. **`ctx.provide` 位置**：仅宿主 `host/src/main/harness-plugins.ts`／`host/src/main/harness-bindings.ts`／`host/src/main/harness-agent-host.ts` 三处插件表（＋内核根 `packages/harness-core/src/kernel.ts` 的 `plugins`；＋指针声明集中在 `host/src/main/harness-plugins.ts` 的 `declare module 'cordis'`，`ctx.plugins` 类型在 `packages/harness-core/src/plugin-descriptor.ts`／`packages/harness-core/src/services.ts`）。
3. **投影规则**：`KernelHostStatus.services` 只增 `plugins`／`packages`／`runs` 三枚布尔；其余新缝不强制投影；`models` 布尔不补。
4. **批内落位**：B1＝`plugins`＋`packages`（并名）；B2＝`runs`＋`checkpoints`；B4a＝`policy`（＋条件 2）；B5＝`telemetry`。

### 9.3 `ctx.policy` 与 `ctx.telemetry` 接口轮廓及迁移路径

**`ctx.policy`（B4a，`policy-approval` 提供；只增不改强制点）**

```ts
export interface HarnessPolicyRule {
  id: string
  kind: 'approval' | 'quota' | 'egress'
  source: string                                  // 提供插件 id
  evaluate(input: { toolId: string; client?: string; userId?: string; argsDigest?: string }): { outcome: 'allow' | 'ask' | 'deny'; reason: string }
}
export interface HarnessPolicyService {           // ctx.policy
  toolPolicyOf(toolId: string): 'allow' | 'ask' | 'deny'
  budgetPolicyOf(presetId: string): { maxTurns: number; unitChars: number; readScope: readonly string[]; progressMode: 'off' | 'step' | 'unit' } | null
  confirmPolicyOf(client: string): 'per-call' | 'session-allow'
  listRules(): readonly { id: string; kind: 'approval' | 'quota' | 'egress'; source: string }[]
  registerRule(rule: HarnessPolicyRule): () => void
}
```

- 迁移路径：B4a 之前——`ctx.runs` 提供预算策略读取（`budgetPolicyOf` 的临时落点，B2 落）；审批强制点＝`ToolExecutionPipeline`（`policy → approval → guard → exec → post-execute`）与 `ctx.confirm`、`externalConfirmPolicy` 进程级单值；`write_article` 的 policy `ask` 走现管道。B4a 后——`toolPolicyOf`／`budgetPolicyOf`／`confirmPolicyOf` 收口到 `ctx.policy`；`policy-approval`／`policy-quota`／`policy-egress` 三枚空槽把规则 `registerRule` 进服务，**仍不得绕过 `ToolExecutionPipeline` 与审批强制点**（安全契约 #2 同源）；`ctx.runs` 的预算读取改调 `ctx.policy.budgetPolicyOf`（`estimateLongTaskBudget` 与 `exit_plan_mode` 预检的公式与调用点不变）。
- 验收：策略查询用例（`toolPolicyOf`／`budgetPolicyOf`／`confirmPolicyOf` 读回与现行为逐条一致）；管道强制点用例（deny／ask 必落审批事件）；4 枚空槽 ACTIVE（`skill-provider-extension` 除外）。

**`ctx.telemetry`（B5；默认 no-op 实现；新增依赖如 OTel 另行单独授权）**

```ts
export interface HarnessTelemetrySpan {
  name: string
  traceId: string
  spanId: string
  parentSpanId?: string
  attributes?: Readonly<Record<string, string | number | boolean>>
  status?: 'ok' | 'error'
}
export interface HarnessTelemetryService {        // ctx.telemetry
  record(span: HarnessTelemetrySpan): void
  startSpan(name: string, attributes?: Readonly<Record<string, string | number | boolean>>): { end(status?: 'ok' | 'error', attributes?: Readonly<Record<string, string | number | boolean>>): void; spanId: string }
  enabled(): boolean                              // 未配置导出后端时为 false
}
```

- 约束：telemetry 只增观测，不成为强制点；`record`／`end` 失败只记日志、不阻断主流程（fail-open）；attributes 禁含凭据／密钥／文件绝对路径（`AGENTS.md` 密钥红线）；`SESSION_EVENT_KINDS` 不变（trace 不进会话事件）；默认 no-op 实现保证无后端时零副作用。
- 迁移路径：B5 前只有 `ctx.audit`（`audit-jsonl`，`HarnessAuditEntry` 现 9 枚字段闭集：`time`／`client`／`tool`／`skillId`／`presetId`／`runId`／`confirmation`／`status`／`errorCode`；其中 `presetId` 是 1127 C 档 2026-12-18 点名授权新增的可选包归因位，生产写链三处逐键转写均已列出）与会话事件；B5 增 `ctx.telemetry` 后，执行链／工具管线／长任务可注入 span；REQ-O-01…04 归 B5 验收。

## §10 （i）D-08 边界不变量、分层、IPC 投影面、UI 面与自检判据

### 10.1 D-08 边界不变量（纯边界声明，不排首版批次）

| 不变量 | 内容 | 可跑判据 |
| --- | --- | --- |
| 协议不动 | `packages/harness-protocol` 与 `packages/harness-runtime/src/mcp.ts` 的 4 枚 MCP 工具形状不变；新形态走宿主适配，不开第二协议 | `node scripts/contract-snapshot.mjs --check` |
| 宿主先通用化 | 唯一潜在施工项＝`transport-ipc` 的 Electron 依赖剥成可替换宿主适配——不排首版，最早 B5 后独立评估，若做另走五件套 | 本文不落码；`npm run check:ai` 守密钥红线 |
| 形态可换、协议不换 | `apps/desktop`（Electron）与 `apps/phone`（Android，目录已随 `7c48daf` 更名）为同协议客户端；Web／CLI 进不进本轮＝〔Q-12 推荐默认 A：不进，只立边界〕 | `node scripts/check-package-boundaries.mjs`（8 条规则） |
| 文档面更名对齐 | 盘面-01：`apps/phone` 旧名文档面对齐归 B0；蓝图内旧名回填归用户授权（§11 BH-01） | `grep -rln "apps/mobile-android" AGENTS.md docs` 全量 6→3 文件；加 `\| grep -v 'docs/design-preview/1119-Agent-Harness-垂类DSH-AI应用目标态重塑-'` 排他 4→1 文件（复算） |

### 10.2 宿主／协议／客户端分层（不动既有边界）

| 层 | 承载 | 目标态边界（本细化不越界） | 判据 |
| --- | --- | --- | --- |
| 客户端（渲染层） | `apps/desktop/src/renderer`（+`apps/desktop/src/preload`） | 只消费 IPC 投影与 `SessionProjection`；不直读 DB、不持密钥；本细化新增对 `agents:budget-estimate`／`preset:*`／`agents:run-limits` 的只读调用 | 包边界规则 4；渲染层零 `@soforge/harness-agent` 值导入（新增 UI 只吃 DTO） |
| 协议 | `packages/harness-protocol` | 只增通道／DTO；对 `harness-domain` 只 `import type`（规则 6） | `node scripts/check-package-boundaries.mjs`；`node scripts/contract-snapshot.mjs --check` |
| 宿主 | `host/src/main`（插件表、`bindings/ipc/*`） | 本机能力（DB／密钥／ComfyUI／原生确认）只在宿主；`ctx.*` 服务在此 `provide` | `npm run check:ai`；包边界规则 5 |
| 内核 | `packages/harness-core` | 只依赖 Cordis 与服务定义；`ctx.plugins` 由内核提供但不 import 实现包 | 包边界规则 7（六层矩阵：domain 2／tool 3／skill 4／workflow 5／agent 6／runtime 7） |

### 10.3 IPC 投影面（本细化触达的只读投影与计数）

| 投影／计数 | 现读 | 目标 | 口径与批 |
| --- | --- | --- | --- |
| `agents:list` 预设数 | 15 | 7（B2） | `AGENT_IDENTITY_RECORDS` 15＝8 asset＋7 dedicated（复算：`grep -c "^    id: 'agent-" packages/harness-agent/src/identity.ts`＝15；`carrier: 'asset',` 8、`carrier: 'dedicated',` 7）；资产 8 枚转 Skill 包（NX-05，〔Q-09 推荐默认 A〕）后退场，余 7 dedicated |
| `KernelHostStatus.services` 布尔 | 12 | 14（B1）→15（B2） | §2.7 |
| `SessionProjection.longTask` | `known／units／total／done／currentKey／derivedFromSeq`；单元 `key／title／status` | 单元只增 `conclusion?: string`（B2，〔Q-05 需单独授权〕）；其余六键不变 | `packages/harness-domain/src/session-projection.ts` |
| `skill:*` 通道与 `SkillPackageDescriptor` | 既有 | B1 不变（服务来源换 `ctx.packages`） | §3.4 第 7 项 |
| `preset:*` 管理通道（新） | 无（G-06 缺口） | B2 只增 6 条（§8.1 第 16 行） | §8.1 |
| `agents:budget-estimate`（新） | 无 | B2 只增（§8.1 第 15 行） | §7.2 |
| `agents:run-limits`（新） | 无 | B2 只增（§8.1 第 17 行） | §4.1 |
| `AgentRunSnapshot.parentRunId`／`AgentRunRecordSummary.parentRunId` | 有 | B2 退场（〔Q-08a 需单独授权〕） | §8.3 |
| `AppLocale` | 6 值 | B3 收窄 3 值（〔Q-07 需单独授权〕） | §8.4 |

### 10.4 UI 面清单（本细化触达）

| UI 面（路径） | 变更 | 批 | 验收 |
| --- | --- | --- | --- |
| `apps/desktop/src/renderer/src/components/workspace/SessionLongTaskCard.tsx` | 终态摘要区＋逐单元结论；复用 `longTaskPercentOf`；compact 不变 | B2（Q-05 后） | DOM 用例（`apps/desktop/tests/renderer/long-task-card-dom.test.tsx`）：终态出／非终态不出／无结论不占位／compact 不出 |
| `apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx` | 运行前预算提示位（估算／越界提示／退化只显上限；不阻断提交） | B2（Q-06） | DOM 用例两臂＋退化臂；断言提交按钮不因 `problem` 禁用 |
| `apps/desktop/src/renderer/src/components/settings/SettingsAgentPresetsPanel.tsx` | 目录预设管理（列表／信任／启停／不可用原因）走 `preset:*` | B2（G-06） | DOM 用例：`apps/desktop/tests/renderer/settings-agent-presets-dom.test.tsx` 增；不可用原因展示｜无伪造 |
| `apps/desktop/src/renderer/src/components/settings/SettingsSubagentsPanel.tsx`、`apps/desktop/src/renderer/src/components/settings/SkillPackagesSection.tsx` | B1 无感（通道不变）；B2 入口改指 Skill 包管理（1109） | B1／B2 | 既有 DOM 用例保持绿 |
| `apps/desktop/src/renderer/src/locales/zh-CN/workspace.json`、`en-US`、`ko-KR` | 新增词条（摘要标题、预算提示）；叶数落码批复算 | B2 | 三语键集一致用例；`apps/desktop/tests/domain/locale-surface-retired.test.ts` |
| `apps/desktop/src/preload/index.ts`、`apps/desktop/src/renderer/src/services/desktop.ts` | 新通道桥接（`agents:budget-estimate`／`agents:run-limits`／`preset:*`） | B2 | 类型检查＋IPC 映射用例 |
| `apps/desktop/src/renderer/src/components/SettingsScreen.tsx` | 导航项文案随 1117／1109 词表闸重签 | B2 | 词表闸（`scripts/check-agent-keywords.mjs`） |

### 10.5 非目标与不变量（本细化明确不做）

| 非目标／不变量 | 说明 |
| --- | --- |
| 不做用户可编辑 profile／bundle 文件 | 编译期常量是唯一信任根（§2.5） |
| 不默认装载第三方可执行插件 | 第三档只随 B4b 且〔Q-03〕单独授权；默认保持不加载 |
| 不改盘格式 | `SKILL.md`／`AGENT.md` 三根；台账 v1；DB 10 表到 B3 抬版前不变 |
| 不加 `longTask` 第五键 | 预算只读现有 4 键＋复用 `longTaskBudgetProblem` |
| 不新增 `AssemblyIssueCode` | 7 值不变，新校验归 `plugin_missing`／`plugin_failed`（§2.6） |
| 不新增会话事件 kind | `SESSION_EVENT_KINDS` 14 不变（`conclusion` 只扩 `unit` 载荷） |
| 不改 MCP 工具面 | 4 枚工具形状不变；`contract-snapshot --write` 仅在改 MCP 工具面或 `HARNESS_SKILL_DESCRIPTOR_FIELDS` 时（〔Q-10〕） |
| 不建 `docs/02-需求/` 目录 | 本细化与实施方案都在 `docs/design-preview/` |
| 不重开 D-01…D-08 | 细化只回答「做成什么样、判据是什么」 |
| 不落未授权红线 | Q-03／Q-05／Q-07／Q-08a／Q-08b／Q-10 未授权不落码 |
| 不把计划写成实测 | 本文未跑构建／测试／门禁；目标数为推导 |

### 10.6 分节验收判据（可测）

| 节 | 单元／集成／门禁判据 |
| --- | --- |
| §2（a） | 单测：描述符键集≡`HARNESS_PLUGIN_IDS`（37）；kind／trustTier／source 闭集；`resolveAssembly` 描述符映射表 7 行逐行用例；`ctx.plugins` 只读投影用例（含 `configKeys` 不含值）；`KernelHostStatus.services` 键集 14（B1）断言。门禁：`node scripts/check-package-boundaries.mjs`；`npm run check:ai` |
| §3（b） | 单测：脊柱字段与两类扩展键不变（`SKILL_FRONTMATTER_KEYS` 9、`PRESET_FRONTMATTER_KEYS` 11）；坏目录包不炸内核；`PackageTrustStore` 哈希变失效；`reconcileAll` 逐包一行；改名 0 残留 grep。门禁：`npm run typecheck`；`npm test --workspaces --if-present`；`node scripts/check-package-boundaries.mjs` |
| §4（c） | 单测：迁移对照 10 条；limits 查询／配置闭集；双链分流。门禁：`npm test --workspaces --if-present` |
| §5（d） | 集成：重启恢复步 1–5 逐条（产物补齐补记 done／缺失下调 pending／事件面缺失整表恢复＋无结论不伪造）；既有 `host/tests/main/workspace-long-task.test.ts`、`host/tests/main/agent-long-task-ledger.test.ts`、`host/tests/main/agent-long-task-progress.test.ts` 零回归 |
| §6（e） | 单测：`isReportLongTaskUnitInput` 对 `conclusion` 的接受／拒绝／空串归一；折叠幂等＋终态不回退；DOM 用例；`SESSION_EVENT_KINDS` 14 不变断言 |
| §7（f） | 单测两臂＋退化臂 ×3＋组合臂（`policyReadFailure: true`＋`policy: null` → `estimate-unavailable`）；`exit_plan_mode` 预检不回归；`longTaskBudgetProblem(` 调用点 2 处归类断言；`longTaskPolicyProblems` 仍拒未知键 |
| §8（g） | 门禁：B2 后 `parentRunId` 等 grep 0（除 DDL 两处）；B3 后 `SCHEMA_VERSION` 8、`APP_LOCALES` 3 值；`AGENTS.md` 五计数复算 24／29／5／23／24；`node scripts/contract-snapshot.mjs --check`；`npm run check:docs` |
| §9（h） | 单测／静态：`ctx.provide` 计数与接缝表一致（三文件口径：B1 14、B2 16、B5 后 18～20；含内核 `context.provide('plugins')` 口径：B1 15、B2 17、B5 后 19～21）；`ctx.policy`／`ctx.telemetry` 接口用例（B4a／B5） |
| §10（i） | 门禁：`node scripts/check-package-boundaries.mjs`（8 规则）；`npm run check:ai`；`node scripts/smoke-desktop.mjs`（B2 后 active 32→24 重签） |

## §11 待蓝图回填（不在本文擅改）

以下为细化中发现的蓝图 v3 内部需回填／措辞收紧处（BH-01…BH-05）；本文一律按现盘／现行代码口径写，**不擅改蓝图**，建议蓝图 v4 或授权后回填：

| 编号 | 蓝图位置 | 问题 | 本文处理 |
| --- | --- | --- | --- |
| BH-01 | 蓝图头部事实基线、§3.1 现读计数、§2.5 表、§4 D-08 影响面 | 上午快照已过期：HEAD 已由 `1c1b229` 到 `7c48daf`（`apps/mobile-android`→`apps/phone` 更名入库，181 文件）；180 条已暂存更名已提交、暂存区只剩 6 条 `D `；`?? apps/mobile-android/` 为本地残留；文档面写旧名：全量 6 文件（含本两枚 1119 新文档）、排他 4 文件（三份既有文档＋本蓝图；本蓝图 5 处 5 行）；蓝图 §2.5／D-08 仍写 `apps/mobile-android` | 本文按现盘（§1.2、§1.3 盘面-01）；蓝图内旧名与新事实基线由授权后回填 |
| BH-02 | 蓝图 §2.2(c) 表「`skillPackages` 随改名消失」与 §2.3 汇总 | `KernelHostStatus.services` 现读 12 布尔本无 `skillPackages` 位（亦无 `models` 位）——「消失」措辞易误读为删既有布尔；目标实为：不补 `skillPackages` 位，改为新增 `packages` 布尔（并入只增的 `plugins`／`packages`／`runs` 三枚）；`models` 布尔不补 | §2.7 按现读 12 布尔写清；建议蓝图回填措辞 |
| BH-03 | 蓝图 §4 D-04「影响面」 | 写「`packages/harness-protocol` 的投影类型」；投影类型实定义在 `packages/harness-domain/src/session-projection.ts`（`SessionLongTaskProjection`／`SessionLongTaskUnit`），`packages/harness-protocol/src/desktop-ipc.ts` 只 `import type`／再导出 | §6.1 写到真实定义处；建议蓝图回填为「domain 投影类型＋protocol 引用」 |
| BH-04 | 蓝图 §3.3 行 1「重签项」 | 「一级槽 186→42（下限 168 重定）、签字候选 60→0、夹具 18→4」等推导计数未附复算命令（不属 §3.1 的 C1–C4 覆盖范围） | 本文不复述这些数字（§8.5 口径句注明）；由 1117 五件套重签、落码批实测 |
| BH-05 | 蓝图 §2.4 表「交付清单与逐单元结论」行 | 写「逐单元『结论（done/failed/skipped＋一句理由）＋**产物路径**』」；但 D-04 只授权 `report_unit` 只增 `conclusion`——`artifactPath` 现只入台账、不入 `unit` 事件，投影无产物路径字段；若摘要卡展示产物路径需再增投影字段（第二次契约授权） | §6.2 按 D-04 口径：摘要卡只展示「状态＋标题＋结论」，不展示产物路径；要展示另立授权项 |

## §12 本文自检与复算命令

### 12.1 本文自身验收（待复核项如实标注）

- **A-01**（已复核）：本文与《实施方案》为仅有的两枚新增文件，路径分别为 `docs/design-preview/1119-Agent-Harness-垂类DSH-AI应用目标态重塑-细化设计.md` 与 `docs/design-preview/1119-Agent-Harness-垂类DSH-AI应用目标态重塑-实施方案.md`；未修改蓝图、`AGENTS.md`、`docs/README.md`、`docs/REQUIREMENTS.md`、`docs/CONTRACTS.md` 或任何既有／在飞文件；未提交、未推送、未动暂存区。
- **A-02**（已复核）：全文源码引用均为「仓内相对路径＋符号名」，无 `文件:行号` 写法；裸 basename 仅格式 token（`SKILL.md`／`AGENT.md`／`AGENTS.md`／`soforge.package.json`）＋逐字引文例外（§8.5 引 `AGENTS.md` 原文内一处裸 basename，引后已附全路径 `packages/harness-agent/src/preset-fs.ts`）。
- **A-03**（已复核）：每个计数附复算命令（R1–R4）或推导口径（标「目标」「推导」「口径」）；未把推导值写成实测。
- **A-04**（待复核，独立复评）：D-01…D-08 逐项有对应细化章节（D-06 对应 §8；D-08 对应 §10）；Q-01…Q-13（含 Q-08a／Q-08b）逐项标注依赖与推荐默认；「需单独授权」六项（Q-03／Q-05／Q-07／Q-08a／Q-08b／Q-10）逐处标明。
- **A-05**（待复核，独立复评）：a–i 九项需求逐项有节（§2–§10）；每节有可测验收判据（§10.6）；蓝图需回填处单列 §11，未擅改蓝图。

### 12.2 复算命令块（现读，2026-12-18）

```bash
# R1 现盘面（见 §1.2；写入两枚后 porcelain 201、docs md 117）
git log --oneline -1
git status --porcelain | wc -l
git status --porcelain | cut -c1-3 | sort | uniq -c
git diff HEAD --shortstat
git diff --cached --shortstat
git diff --shortstat
find docs -name '*.md' | wc -l

# R2 插件表 / bundle / profile（与蓝图 §3.1 C2 同口径）
node -e "const fs=require('fs');const a=fs.readFileSync('packages/harness-core/src/assembly.ts','utf8').match(/HARNESS_PLUGIN_IDS\s*=\s*\[([\s\S]*?)\]/)[1].match(/'[^']+'/g).map(x=>x.slice(1,-1));const h=fs.readFileSync('host/src/main/harness-bundles.ts','utf8');const inn=a.filter(i=>h.includes(String.fromCharCode(39)+i+String.fromCharCode(39)));console.log(a.length,inn.length,a.length-inn.length);console.log('agent-*',a.filter(x=>x.startsWith('agent-')).length)"   # 37 32 5 ; agent-* 16
grep -c "plugins: entries(" host/src/main/harness-bundles.ts          # 8
awk '/^export type AssemblyIssueCode =/,/^  \| .plugin_pending./' packages/harness-core/src/assembly.ts | grep -c "^  | '"   # 7

# R3 规则面计数
grep -c "ctx.provide(" host/src/main/harness-plugins.ts host/src/main/harness-bindings.ts host/src/main/harness-agent-host.ts   # 三文件口径 9 / 4 / 1（共 14）；内核 context.provide('plugins') 另计 1（B1 后含内核为 15）
grep -rn "skillPackages" --include=*.ts --include=*.tsx --include=*.mjs . | grep -v node_modules | grep -v '^./tmp/' | wc -l   # 23（8 文件）
grep -rn "reconcileSkillRoots" --include=*.ts --include=*.mjs . | grep -v node_modules | grep -v '^./tmp/' | wc -l             # 4（2 文件）
awk '/^export const SKILL_FRONTMATTER_KEYS = \[/,/^\] as const/' packages/harness-skill/src/skill-fs.ts | grep -c "^  '"     # 9
awk '/^export const PRESET_FRONTMATTER_KEYS = \[/,/^\] as const/' packages/harness-agent/src/preset-fs.ts | grep -c "^  '"   # 11
grep -rn "apps/mobile-android" AGENTS.md docs | cut -d: -f1 | sort -u | wc -l                                                  # 全量 6 文件（含本两枚 1119 文档）
grep -rln "apps/mobile-android" AGENTS.md docs | grep -v 'docs/design-preview/1119-Agent-Harness-垂类DSH-AI应用目标态重塑-' | wc -l   # 排他 4 文件（B0 后 1：仅蓝图）

# R4 预设 / 工具 / 事件 / 存储 / 语言
grep -c "^    id: 'agent-" packages/harness-agent/src/identity.ts       # 15
grep -c "carrier: 'asset'," packages/harness-agent/src/identity.ts     # 8
grep -c "carrier: 'dedicated'," packages/harness-agent/src/identity.ts # 7
grep -c "ctx.provide(" host/src/main/harness-plugins.ts host/src/main/harness-bindings.ts host/src/main/harness-agent-host.ts   # 9 / 4 / 1（三文件口径；内核 1 处另计）
node -e "const s=require('fs').readFileSync('packages/harness-domain/src/session-projection.ts','utf8');console.log(s.match(/SESSION_EVENT_KINDS[^=]*=\s*\[([\s\S]*?)\]/)[1].match(/'[^']+'/g).length)"   # 14
grep -n "export const SCHEMA_VERSION" host/src/main/workspace-db.ts   # = 7
grep -c "CREATE TABLE IF NOT EXISTS" host/src/main/workspace-db.ts    # 10
grep -n "export const APP_LOCALES" packages/harness-protocol/src/desktop-ipc.ts   # 6 值
ls apps/desktop/src/renderer/src/locales                              # en-US ko-KR zh-CN（3）
grep -c "^      name: '" packages/harness-runtime/src/mcp.ts          # 4
```

### 12.3 写完两枚后的期望盘面（复核用，见《实施方案》§10）

| 命令 | 期望 | 说明 |
| --- | --- | --- |
| `git status --porcelain \| wc -l` | **201**（现 199＋两枚 `??`） | 若与预期不符（如实际盘面另有在飞改动变化）以实测为准并如实报告 |
| `git status --porcelain \| grep '^?? docs/design-preview/1119-' \| wc -l` | 3（蓝图＋本文＋实施方案） | |
| `git diff HEAD --shortstat` | 154 files changed, 5015 insertions(+), 8913 deletions(-) | 两枚为未跟踪文件，不进 `git diff HEAD`；**预期不变** |
| `git diff --cached --shortstat` | 6 files changed, 4758 deletions(-) | 暂存区未动 |
| `find docs -name '*.md' \| wc -l` | 117 | 115＋2 |
