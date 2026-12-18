# 新版本（vNext）待执行与未完成功能总表

> 本文是**新版本口径的单一归口页**：只列当前版本（2026-12-18，1127 后）仍需继续执行、尚未落码或尚未验证的事项。
> 已落码的 B1（插件描述符／目录包统一）、B2（长任务脊柱、结论、预算、资产→Skill、目录预设管理、父字段退场）、
> B3（三语与 schema 8）与文档清理见 [1127 方案验收](02-需求/1127-AI-Harness目标态重塑与桌面落地/1127-AI-Harness目标态重塑与桌面落地-方案验收.md)（该件逐轮现读，未执行臂不计入通过面）；
> 本文不再复述已完成项。冲突时以 `docs/REQUIREMENTS.md`、`docs/CONTRACTS.md`、`docs/DESIGN-LONG-TASK-SPEC.md`、`docs/DESIGN-PRESET-SPEC.md` 与代码为准。

## 1. 当前状态（2026-12-18）

| 项 | 事实 |
| --- | --- |
| 版本目标 | 垂类 Super Agent 的 AI Harness 软件；所有预设 Agent 支持 Agent Long Task Spec；桌面端为唯一在册形态 |
| 在册 Agent 预设 | 7 枚 dedicated（`agent-script`／`agent-storyboard`／`agent-artist`／`agent-retail-ops`／`agent-video-blogger`／`agent-ad-creative`／`agent-novelist`） |
| 在册 Skill | 3 枚内置图像技能＋8 枚角色 Skill（character／scene／monster／weapon／vehicle／ecommerce／food／furniture） |
| 插件编制 | 29 id＝24 实现＋5 空槽；desktop 23／dev 24／mcp-only 13；`ctx.plugins`／`ctx.packages`／`ctx.runs`／`ctx.checkpoints` 已落 |
| 长任务 | `report_unit.conclusion`、终态摘要、启动前预算提示、预算预检、确认门、台账、只读工作区、`ctx.runs` 调度已落 |
| 契约／存储 | `AppLocale` 三值；`SCHEMA_VERSION=8`、10 表、无 `parent_run_id`；MCP 四工具不变 |
| 文档 | 现行文档集 46 份（1127 落码前计数；新增/改写后以 `docs/README.md` 为准）；旧代文档 310 件已归档 |

## 2. 后继批次（未授权不扩围）

### B4a 空槽补齐与策略服务

| 事项 | 现状 | 目标／判据 |
| --- | --- | --- |
| `tool-llm-text` 空槽 | 声明未实现、未入 bundle | 实现文本工具并收编进 `llm` bundle；更新描述符 source／计数 |
| `skill-provider-extension` 空槽 | 声明未实现 | 与 B4b 第三方可执行插件一同评估；默认仍不加载 |
| `policy-approval`／`policy-quota`／`policy-egress` | 声明未实现 | 实现 `ctx.policy` 服务，接 `ToolExecutionPipeline` 策略／审批段与 `ctx.runs` 预算读取；仍不得绕过管道 |
| 可选 `ctx.workflows`／`ctx.modelAdapters` | 未立项 | 仅在需求成立时评估；新增服务须五件套与授权 |
| `AGENTS.md` 计数 | 当前 24／29／5／23／24 | B4a 后复算并同批更新；先五件套取号 |

### B4b 第三方可执行插件包（需单独授权）

| 事项 | 现状 | 目标／约束 |
| --- | --- | --- |
| 子进程隔离宿主／`signed-executable` 信任档 | 未实现，默认不加载 | 需用户明确授权进程模型／可能新依赖；安全契约五条：签名与轮换、能力白名单、凭据零暴露、资源与崩溃隔离、安装审计 |
| 第三方可执行技能包 | 当前只支持声明式目录包 | 未授权前不加载；不改变现有目录包信任语义 |

### B5 观测、真机与真模型验证

| 事项 | 现状 | 目标／判据 |
| --- | --- | --- |
| `ctx.telemetry`（REQ-O） | 未落码 | 评估 no-op 默认、attributes 清洗（无凭据／绝对路径）、span 生命周期；新增服务需授权 |
| LT-14 真模型长任务 E2E | **未执行**（本机无模型端点／密钥） | 用户提供桌面模型连接后跑：多章续写、`report_unit` 调用序列、`read_workspace` 白名单、截断恢复、取消／续跑与进度事件回放；证据落 1127／规范 §14 |
| 真机双视口全臂 | **未执行** | 1320×860／1024×700：长任务紧凑条／终态摘要／空态、预算提示三态、目录预设管理、座位 7 项与技能 8 项；记录几何与截图 |
| 在线 ComfyUI 出图／安装态 | **未执行** | 真实引擎像素、打包后签名／升级／资源路径（含 `resources/presets` 分发）；不以预置投影或 DOM 用例替代 |

## 3. 既有残留（不阻塞当前版本）

| 项 | 登记 | 去向 |
| --- | --- | --- |
| 自动产物识别、跨运行共键显式映射 | 1119 遗留；当前仅 `artifactPath` 显式校验与台账对账 | 后批需求；不改台账 v1 |
| 摘要卡显示 `artifactPath` | 当前摘要只显示状态／标题／`conclusion`；`artifactPath` 未进摘要 | 若需要，先评估是否只增字段与三语词条 |
| 打包态 `resources/presets` 实装 | 管理 UI／IPC 已落，资源随包分发未验证 | B5／打包批 |
| 旧归档件的引用清理 | `docs/README.md` 只列现存文档；旧稿不再作为现行链接目标 | 归档见 `docs/ARCHIVE-REGISTER.md` |
| 「子智能体」词形残留到文件名／符号名 | 1117 已把「子智能体」逐出一级名词，但 `apps/desktop/src/renderer/src/components/settings/SettingsSubagentsPanel.tsx` 的文件名与导出符号 `SettingsSubagentsPanel` 仍是旧词形，`SettingsScreen.tsx` 的 import／挂载与 `SettingsSkillsPanel.tsx` 的注释同面（复算＝`git grep -c ubagent -- "apps/desktop/src" "host/src" "packages/*/src"` 现读 3 件 8 处；testid 已是 `skills-panel`／`skills-signin-required`，不含旧词） | 更名批：改名须同批扫预设装载断言与夹具字面锁并移动被引 `路径:行` 锚（1127 B3 刻意不改名，免抛锚） |
| 预设信任审计行的包归因缺口 | 1127 收口 N-3（验收 D-3）：`PresetPackageProvider.confirmTrust`／`revokeTrust` 实发 `presetId`（包层断言见 `packages/harness-agent/test/preset-fs.test.ts:239`），但宿主适配器 `host/src/main/harness-agent-host.ts` 只转写 `time`／`client`／`tool`／`confirmation` 四键——`HarnessAuditEntry` 是闭集、无 `presetId`——故 `presets.trust` 行落审计后指不回具体包。现态由 `host/tests/main/preset-packages-host.test.ts` 的转写键集锁钉住 | 扩闭键需用户授权（新增可选 `presetId?` 要同步 `packages/harness-core/src/services.ts` 与 `packages/harness-runtime/src/contracts.ts` 两处声明，并按 `AGENTS.md` §3 红线「审计闭键」口径评估），授权后同批把适配器改成逐键转写并撤该锁；本批不扩 |
| 「跨子系统告警撞宽断言」无闸防再犯 | 1114／1127 两轮都撞到同一形制：某子系统新增／改窄一条告警或提示，把另一子系统既有的宽断言（如「无告警」总数断言、`toHaveLength(1)`、按 key 前缀计数）挤红，而机检面只在被改子系统里有锁——`check:docs`／`check:ai`／`contract-snapshot --check` 都不响，只有全量 `npm test` 才暴露 | 后批评估专机检：跨面板告警计数改按「桶具名」断言＋全目录 `unexplained=0` 不变量，或加一条扫描宽断言（`toHaveLength(N)`／`length === 0`）与新增告警面的配对检查；先落 `docs/README.md` §4 的纪律条目再写脚本 |

## 4. 执行约束

- 后继批次先按 `docs/02-需求/` 五件套取号（下一个空闲号），再落码；不得把本文当需求五件套。
- 红线授权项（删字段、收窄枚举、schema 抬版、批量删预设身份）需用户当次明确授权；不在未授权时顺手改。
- 真实模型／在线引擎／安装态未执行前写「未执行」，不计入通过面；不把 mock、预置投影或 DOM 用例写成真模型链通过。
- 任何插件／服务新增先复算 `HARNESS_PLUGIN_IDS`／`HARNESS_PLUGIN_DESCRIPTORS`／bundle／profile／smoke 计数并同批更新 `AGENTS.md`、`docs/ARCHITECTURE.md`、`docs/README.md`。
