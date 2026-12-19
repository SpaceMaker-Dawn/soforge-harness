# SoForge Harness 现行架构

> 本文描述 checkout 的**当前真实状态**（2026-12-18，1127 目标态重塑落码后）。
> 目标态依据：`docs/design-preview/1119-Agent-Harness-垂类DSH-AI应用目标态重塑蓝图.md` 与 1127 五件套。
> 旧设计稿、旧需求过程件与旧移动端已归档，见 [ARCHIVE-REGISTER.md](ARCHIVE-REGISTER.md)；与代码冲突时以代码为准。

## 1. 分层总览

依赖单向：**形态层 → core → 协议栈；宿主 ↔ 形态层只经协议交互**。
判据由 `node scripts/check-package-boundaries.mjs` 复算（8 条）：

1. `packages/*` 零 electron 引用；包之间只经入口导入，无深路径（包在 exports 公开的子路径除外）；
2. `core/` 零 `@desktop/*`、零 `apps/*`、零 `host/*` 引用（自包含）；
3. `host/src` 零 core、零 apps、零 `@desktop/*`/渲染层别名引用；
4. `apps/desktop` 的 electron 代码只在产品装配与 `host/`；
5. Harness 包全部 `private` 且 `type: module`，单一入口；
6. `harness-protocol` 对 `harness-domain` 零值导入（只允许 `import type`）；
7. 六层依赖矩阵与秩：infra（`harness-core`/`harness-protocol`/`harness-llm`）只允许 `protocol → domain` 的 `import type`；全图无环；合法边 `rank(from) > rank(to)`（domain 2 / tool 3 / skill 4 / workflow 5 / agent 6 / runtime 7）；
8. 工作流模板隔离：渲染层与 `core/` 不直接导入 qwen-image-2.1 模板 JSON，不硬编码模板 id。

```
形态层    apps/desktop（唯一在册客户端：Electron UI + 产品装配）＋ soforge-design（npm 展示组件库）
客户端核心 core/  领域(domain) / 端口(ports) / 应用服务(application) / BFF(api) / 协议数据层 / 词表
宿主层    host/src/main  内核装配(harness-kernel-host/plugins/bindings) + 系统绑定 + bindings/ipc/*
协议栈    packages/harness-{core,protocol,runtime,llm}（infra）+ harness-{agent,skill,tool,workflow}（能力层）+ harness-domain
```

## 2. 运行时（Cordis）

内核＝`packages/harness-core`（`cordis@4.0.0-rc.14` 精确锁定）。Harness 是内核，不是应用：
产品能力以插件形式装配，注册走 `ctx.effect`/`ctx.on`，卸载自动撤销；依赖用 `inject` 声明，
未就绪保持 `PENDING`，提供方消失时依赖方自动卸载、恢复后重载。

### 2.1 插件描述符与装配

- **编译期目录**：`HARNESS_PLUGIN_IDS` 29 枚＝24 枚实现＋5 枚空槽（`tool-llm-text`、`skill-provider-extension`、`policy-approval`、`policy-quota`、`policy-egress`）；`HARNESS_PLUGIN_DESCRIPTORS` 逐枚给 7 字段（`id`／`kind`／`version`／`capabilities`／`configSchema`／`trustTier`／`source`），`kind` 10 值、`trustTier` 4 值、`source` 三形。
- **Bundle／Profile**：`HARNESS_BUNDLES` 8 个；`PROFILE_BUNDLES` 3 个 profile——desktop 展开 23 枚、dev 24 枚（含 `dev-hmr`）、mcp-only 13 枚。`agents` bundle＝`agent-runtime`＋7 枚 dedicated 预设（`agent-script`／`agent-storyboard`／`agent-artist`／`agent-retail-ops`／`agent-video-blogger`／`agent-ad-creative`／`agent-novelist`）。
- **装配校验**：`resolveAssembly` 消费描述符目录；描述符缺失→`plugin_missing`；描述符非法／未知 config 键→`plugin_failed` 并跳过；`AssemblyIssueCode` 7 值不变；物化描述符的 `source` 以实际首现 bundle 派生。
- **只读投影**：内核根 `context.provide('plugins', catalog)`（`ctx.plugins`）给 `list()`／`get(id)`／`byKind(kind)`／`kinds()`／`issues()`；`PluginDescriptorView` 只暴露描述符与 `configKeys`（键名，不含配置值）＋fiber `state`（pending/loading/active/failed/disposed/unloading/absent）。
- **受控目录包**：技能与预设 provider 仍按 `project`/`custom`/`user` 三类根与各自 frontmatter 闭集装载，统一经 `ctx.packages`（`UnifiedPackagesService`，`packages/harness-skill/src/package-descriptor.ts`）聚合、对账、启停与信任；`skillPackages` 旧名不保留别名。含可执行内容须显式信任（`skills.trust`／`presets.trust` 审计行）。

### 2.2 根服务（17）

`store`、`auth`、`audit`、`confirm`、`skills`、`tools`、`packages`、`harness`、`llm`、`models`、`comfy`、`engine`、`mcp`、`agents`、`plugins`、`runs`、`checkpoints`。
`KernelHostStatus.services` 投影 15 枚布尔（不含 `models`、`checkpoints`）。后继 B4a 才评估 `ctx.policy`／`ctx.workflows`／`ctx.modelAdapters`，B5 才评估 `ctx.telemetry`。

- **`ctx.packages`**：`list(kind?)`／`get(kind,id)`／`roots(kind)`／`reconcileAll()`／`setRootEnabled`／`setRootPath`／`setPackageEnabled`／`confirmTrust`／`revokeTrust`／`loadSkill(id)`／`attach(kindProvider)`；技能面由 `skill-provider-custom` 提供，预设面由 `agent-runtime` attach。
- **`ctx.runs`**：`RunSchedulerService`（`packages/harness-agent/src/run-scheduler.ts`）提供账号粒度队列、占用槽、`RunLimits`（默认 1 占用／3 等待，范围 1–4／0–16）、提交校验次序、FIFO 出队、取消／账号切换／退出级联与 `estimateBudget`（〔原句在此列有「确认等待」：调度器侧的确认门挂起腿随 1131 `R-02` 整面退场，原句于 2026-12-19 失效，保留供对照；该面代码已随 `3b058bc` 入库，复算＝对 `run-scheduler.ts` 现扫 `confirm`／`gate`／`pending` 三个词形均 0 命中〕）。`AgentExecutor` 退为单 run 执行体（注册表 + 执行）；`agents:run-limits` 与 `agents:budget-estimate` 是只读桌面通道。
- **`ctx.checkpoints`**：`agent-runtime` 提供与 `createAgentGateway` 同一 `LongTaskCheckpointStore`（`host/src/main/workspace-long-task.ts` 的 `WorkspaceLongTaskPort` 别名），台账 v1／256 KiB／原子写不变。

### 2.3 Agent 预设、Skill 与长任务

- **Agent 预设**：`AGENT_IDENTITY_RECORDS` 7 枚 dedicated 身份记录是唯一声明点；`agent-novelist` 声明四键 `longTask`，其余 6 枚 `longTask: {}`；7 枚全部走 `runAgentLoop`（〔原句写作「全部 `sessionShape: 'plan'` 并走 `runAgentLoop`」：该轴随 1131 `R-06` 整面除名——类型与字段都不再存在、描述符只剩 `routingKeywords`／`carrier`，原句于 2026-12-19 失效，保留供对照；该面已随 `3b058bc` 入库〕）。预设插件由 `AGENT_PRESET_MANIFEST` 派生；`src/presets/*.ts` 只留语料出处／薄转发；`AGENT.md` 与代码镜像由 `npm run check:ai` 复算（份数现读＝`ls packages/harness-agent/agents | wc -l`）。装机态下预设装载根另有随包只读根一层（1131 `R-07` 两态装载根，随包目录与映射已随 `3b058bc` 入库（复算＝`git ls-files -- apps/desktop/resources/presets` 现读 1 行）；装机实物未证，见 1131 方案验收 §7：仓内 `packages/harness-agent/agents/` 为开发态根，随包 `resources/presets/` 为装机态根，映射在 `electron-builder.yml`）。
- **Skill**：3 枚内置图像技能（`t2i`／`edit`／`archive`，绑定 `IMAGE_TOOL_IDS`）＋8 枚角色 Skill（`character`／`scene`／`monster`／`weapon`／`vehicle`／`ecommerce`／`food`／`furniture`，`packages/harness-skill/skills/<角色>/SKILL.md`，`kind: skill`、无 `tool` 键、不占 Agent 座位）；历史「子智能体／资产智能体」维度已退场，全仓无 `dispatch_agent`／`carrier:'asset'` 记录。
- **长任务脊柱**：`report_unit`（仅声明 `longTask` 时暴露，宿主 `callTool` 支路写 `unit`／`progress`；`conclusion?` ≤200 字）；`read_workspace`（仅 `readScope` 非空，宿主真实根／符号链接／UTF-8／64 KiB 双层断言）；`exit_plan_mode` 预算预检 fail-closed；`longTask` 四键默认 24／1200／[]／unit；确认门只在 `before-unit`/`after-unit`；`foldSessionEvents` 折叠 `SessionProjection.longTask`（含单元 `conclusion?`）。启动前 `estimateLongTaskBudget` 仅提示不阻断。
- **UI 单一真值**：`SessionLongTaskCard` 只读 `SessionProjection.longTask`；终态出摘要区（`long-task-summary`／`long-task-unit-conclusion`）、非终态／compact／无结论不占位；`WorkspaceComposer` 预算提示只读 `agents:budget-estimate`，不写第二份进度或预算真值。

### 2.4 工作流执行与调度

- 步骤级 `retries`/`backoffMs`/`timeoutMs` 仅对可重试错误生效；审批在工具管道的 `tool/approval` 事件内完成。
- 调度默认：每账号 1 个占用槽（`running` 加出队到首帧之间的瞬态 `#starting`）＋最多 3 个等待（FIFO）；同一账号串行、跨账号互不阻塞；`maxQueuedPerAccount=0` 合法（不允许排队）。〔原句把占用槽写作「`running`／`awaiting-confirmation` 及启动中」：挂起态随 1131 `R-02`／`R-06` 整面退场，占用槽不再有那枚两值闭集，原句于 2026-12-19 失效，保留供对照；该面已随 `3b058bc` 入库〕。排队快照带 `queuePosition`；取消／切账号级联见 `ctx.runs`。
- 重载：`reloadPlugin(id)`／`disposePlugin(id)` 串行化；卸载触发 cordis 依赖级联；启动关键依赖 PENDING → fail closed；停止后不复活。

## 3. 宿主（host/）

- **装配根**：`host/src/main/index.ts` 构造 WorkspaceDb／EngineManager／ComfyBridge／AuthStore／License 等 → 组装插件表 → `kernelHost.start()`；退出链 `kernelHost.stop() → engine.dispose()`；冒烟断言 dev profile 24 插件 ACTIVE（生产 desktop 23）、窗口加载、退出无残留。
- **IPC 投影**：按域拆在 `bindings/ipc/*`（含 1127 新增 `preset-ipc.ts`），由 `transport-ipc` 在 effect 内注册／卸载；`skill:*` 12＋5 键 DTO 不变；新增 `agents:run-limits`、`agents:budget-estimate` 与 6 条 `preset:*` 通道；MCP 四工具面不动。
- **确认语义**：`client === 'desktop'` 工作台 UI 起源豁免原生确认；MCP 外部来源逐次原生确认，外部免应答位与回收腿见 [CONTRACTS.md](CONTRACTS.md)。
- **媒体协议**：`sf-media://` 宿主投影，每请求现查账号。

## 4. 客户端（core/ + apps/desktop）

- `core/` 自包含：领域、端口、应用服务、BFF 客户端、协议数据层（`workspace/data/harnessRun.ts` 等）与词表；桌面复用该层，不直连模型／引擎／数据库。
- `apps/desktop`：renderer（components/layouts/locales/styles）、preload 桌面桥、`src/shared` 协议 re-export；IPC channel 与 DTO 事实源在协议包。三语词条 `zh-CN`／`en-US`／`ko-KR`（协议 `AppLocale` 同集）。
- 会话消息三类 `kind`：`user`／`generation`／`agent`；`agent` 卡片承载步骤、状态、产物图引用与结构化信息；运行生命周期由常驻 `services/agent-run-bridge.ts` 持有。座位按工作区与会话记忆；无形态轴／无 `callablePresets`／无子智能体分派维度。

## 5. 数据与引擎

- **WorkspaceDb**：`:memory:` SQLite ＋ AES-256-GCM 整库加密快照；低频写 `persist()` 同步落盘，会话事件 `markDirty()` 微任务合并，退出 `close()` → `flushWrites()`。结构版本 **v8**（1127 Q-08b）：由 v7 单向抬到 v8，去 `agent_runs.parent_run_id` 列／`idx_agent_runs_parent` 索引，表数量仍 10；旧库不逐级迁移、命中即隔离重建（`workspace.db.quarantine-<stamp>[-N].enc`）。
- **会话投影**：`session_events` 记录 `turn/user`／`turn/assistant`、`unit`／`progress` 等；`foldSessionEvents` 产出 `SessionProjection`（含 `turns`、`plan`、`todo`、`longTask`）；模型可见 ⟺ 已记录。
- **长任务台账**：`host/src/main/workspace-long-task.ts` 工作区文件 `.soforge/long-task/<sessionHash>/<runHash>.json`，v1、256 KiB、原子写、产物为准；经 `ctx.checkpoints` 注入；`conclusion` 不入台账。
- **ComfyUI 引擎**：`EngineManager` 托管／外接；`ctx.engine` 暴露生命周期与 `endpoint()`；探活走 `bindings/comfy-probe.ts`。
- **模型网关**：`ctx.llm` 委派路由；用户连接（`ctx.models`，safeStorage 加密 `models.bin`）优先，否则回落 `SOFORGE_LLM_*` 与 `config/`；未配置时 `configured=false` 且调用抛 `not_configured`。

## 6. 门禁

```bash
npm run typecheck            # 各 workspace 类型检查（desktop 含 web/node 双配置）
npm test                     # desktop（vitest，含 host/tests 与 core/tests）+ agent/core/llm 等 workspace 测试
npm run build                # 各 workspace 构建（桌面 electron-vite）
npm run smoke:desktop        # 桌面冒烟：dev profile 24 插件 ACTIVE、窗口加载、退出无残留
node scripts/check-package-boundaries.mjs   # 分层门禁（判据 1–8）
npm run check:ai             # AI 约束文档聚合门禁（7 份 AGENT.md + 11 枚 SKILL.md + 分辨率词表）
npm run check:docs           # 四段：check-five-piece → check-doc-refs → check-package-boundaries → check-agent-keywords
node scripts/contract-snapshot.mjs --check  # MCP 四工具与 skills.list 返回体字段集快照
```

真实模型端到端（LT-14）、在线 ComfyUI 出图、安装态与完整真机臂未执行时必须在验收中写明，不计入通过面。
