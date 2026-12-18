# 新版本（vNext）待执行与未完成功能总表

> 本文是**新版本口径的单一归口页**：把所有需要继续执行、尚未落码或尚未验证的功能收在一处，避免散落在各批五件套与旧计划里。
> 冲突时以 `docs/REQUIREMENTS.md`、`docs/CONTRACTS.md` 与当前代码为准；本文只做汇总与指向，不复述契约字段。
> 状态词沿用 `docs/REQUIREMENTS.md` 文档头：`已实现`／`部分实现`／`未接线`／`未实现`／`待拍板`；**未执行**的验证臂单独标注，不计入通过面。
> 新版本口径：项目中只有 **Agent 预设** 可以称为 Agent；其他能力一律作为 **Skill** 加载并显式归入 Skill 类目；旧版本兼容一律不做。规范见 [DESIGN-LONG-TASK-SPEC.md](DESIGN-LONG-TASK-SPEC.md) 与 [DESIGN-PRESET-SPEC.md](DESIGN-PRESET-SPEC.md)。

## 1. 本批已落码（Agent Long Task 强化，2026-12-18）

| 事项 | 状态 | 落点 |
| --- | --- | --- |
| 预设级 `longTask` 结构化覆写位（`maxTurns`／`unitChars`／`readScope`／`progressMode`）与默认值单源 | 已实现 | `packages/harness-protocol/src/index.ts` 的 `AgentLongTaskPolicy`／`AgentPresetDescriptor.longTask`；`packages/harness-agent/src/long-task.ts`；`packages/harness-agent/src/identity.ts` 的 `agent-novelist` 声明与描述符投影 |
| 循环回合上限与超限文案取同一解析值；系统提示词注入预算、单元体量、读取白名单与进度档位 | 已实现 | `packages/harness-agent/src/loop.ts` 的 `runAgentLoop`／`systemPromptOf`；`packages/harness-agent/src/long-task.ts` 的 `resolveLongTaskPolicy`／`longTaskRulesOf` |
| 工作区只读工具 `read_workspace`（能力面只在非空 `readScope` 暴露；`policy: allow`；路径白名单 + 宿主真实根/符号链接/体积断言） | 已实现 | `packages/harness-tool/src/workspace/read.ts`；`packages/harness-runtime/src/runtime.ts` 的 `readWorkspaceFile`；`host/src/main/workspace-read.ts` 的 `createWorkspaceReadPort`；`host/src/main/harness-agent-host.ts` 的 `callTool` 分支 |
| 会话事件 `unit`／`progress` 词表与 `SessionProjection.longTask` 折叠（终态不回退、done/total 现算、乱序/重放幂等） | 已实现 | `packages/harness-domain/src/session-projection.ts` 的 `SESSION_EVENT_KINDS`／`foldSessionEvents` |
| 交付单元事件写侧：`exit_plan_mode` 计划清单播种（`[x]`→done／`[ ]`→pending）＋ `progress` 当前单元；`report_unit` 工具（`{key,status,title?}`）更新单元并经折叠返回 `done/total`；`unitTracking` 边界与非法入参零写入 | 已实现（细化批） | `packages/harness-agent/src/tools/long-task-tools.ts`；`host/src/main/harness-agent-host.ts` 的 `callTool` 两支；`packages/harness-agent/src/loop.ts` 的 `capabilitySurfaceOf`/token/规则注入；`host/tests/main/agent-long-task-progress.test.ts` |
| 长任务用户可见反馈：会话流顶部 `SessionLongTaskCard`（计数/当前单元/进度条/单元状态/终态 chip）+ 在途 `WorkspaceAgentCard` 内紧凑进度条；三语 `workspace.longTask.*`；空/未知态不伪造、投影刷新即重渲染 | 已实现（UI 细化批，DOM 用例） | `apps/desktop/src/renderer/src/components/workspace/SessionLongTaskCard.tsx`；`WorkspaceView.tsx`／`WorkspaceThread.tsx`／`WorkspaceAgentCard.tsx`；`workspace.css`；三语 `workspace.json`；`apps/desktop/tests/renderer/long-task-card-dom.test.tsx` |
| `longTask` 声明门禁与运行期身份校验 | 已实现 | `packages/harness-agent/scripts/check.mjs` 判据 12；`packages/harness-agent/src/identity-runtime.ts` 的 `validateRuntimeIdentity` |
| 进度台账落盘与续跑自愈（台账形制/同 key 去重/产物核验/跨运行对账恢复投影） | 已实现（2026-12-18 细化批 2） | `host/src/main/workspace-long-task.ts`；`host/src/main/harness-agent-host.ts` 的 `report_unit`/`exit_plan_mode`/`persistRun` 支路；`packages/harness-agent/src/tools/long-task-tools.ts` 的 `artifactPath`；`host/tests/main/workspace-long-task.test.ts`、`agent-long-task-ledger.test.ts` |
| 计划提交前预算预检（`exit_plan_mode` 清单单元数 > `maxTurns` 零写入拒绝） | 已实现（2026-12-18 细化批 2） | `packages/harness-agent/src/loop.ts` token 带 `longTaskMaxTurns`/`longTaskUnitChars`；`host/src/main/harness-agent-host.ts` 的 `exit_plan_mode` 支路；`agent-long-task-ledger.test.ts` |
| 确认门落单元边界判据（声明面 0 门/中间门拒绝；运行面活动单元仅产物工具完成后 `ask` 放行且每单元一次、非产物 `ask` 落中间拒） | 已实现（2026-12-18 细化批 3） | `packages/harness-agent/src/long-task-gates.ts`；`packages/harness-agent/src/loop.ts` 的循环水位与规则注入；`packages/harness-agent/src/index.ts` 导出；`packages/harness-agent/test/long-task-gates.test.ts`、`loop.test.ts` 三用例 |
| 目录化预设包装载器（三根扫描、frontmatter 闭集、包哈希/符号链接拒绝、信任/启停状态落盘、启动对账日志、`longTask` 读取校验、根禁 `process.cwd()`、宿主注册目录包） | 已实现（2026-12-18 细化批 4） | `packages/harness-agent/src/preset-fs.ts`；`host/src/main/harness-agent-host.ts`/`harness-plugins.ts`/`index.ts` 的 `presetRoots`/`presetStatePath` 接线；`packages/harness-agent/test/preset-fs.test.ts`、`host/tests/main/preset-packages-host.test.ts` |
| `unavailableReason` 经 IPC 透出（`agents:list` 含不可用目录包条目 `available:false + unavailableReason`；`agents:run` 会话锁前拒绝、Executor run/排队入口 `plugin_unavailable` 拒绝） | 已实现（2026-12-18 补充） | `preset-fs.ts` 的 `catalogPresets()`；`host/src/main/harness-agent-host.ts` 注册全量目录源；`packages/harness-agent/src/executor.ts`；`host/src/main/bindings/ipc/agent-ipc.ts`；`host/tests/main/preset-packages-host.test.ts`（IPC handler 直测） |
| 规范文档与用户自定义专项预设指南 | 已实现（文档） | [DESIGN-LONG-TASK-SPEC.md](DESIGN-LONG-TASK-SPEC.md) |
| **全预设长任务声明与原画并链（1126）**：15/15 内置预设全部声明 `longTask` 并走 `runAgentLoop`；`agent-artist` 改 `sessionShape: 'plan'`＋`longTask: {}`、`analyze` 按 loop 调用协议重写；目录包只收 `sessionShape: plan`（拒 `free-create`）；判据 12 就地扩展＋`AGENT.md` `longTask` 镜像比对 | 已实现（2026-12-18 1126） | `packages/harness-agent/src/identity.ts`；`packages/harness-agent/src/artist-preset-kit.ts`；`packages/harness-agent/src/preset-fs.ts`；`packages/harness-agent/scripts/check.mjs` 判据 12；`scripts/lib/ai-doc-checks.mjs`；15 份 `packages/harness-agent/agents/*/AGENT.md`；`packages/harness-agent/test/long-task-coverage.test.ts`；free-create 链／UI 支路／协议枚举保留休眠不提权（`Q-01` 待授权） |

## 2. Agent Long Task 仍待执行

| 事项 | 状态 | 待办落点／说明 |
| --- | --- | --- |
| `unit`／`progress` 事件写侧扩展至自动产物识别（例如从 `write_article` 产物推导单元完成） | 未实现／暂不需要 | 当前由 `report_unit` 显式回报 + 计划清单播种；若后续要求工具级自动推进，须先定义稳定单元 key 与产物路径的映射，不按文件名猜配 |
| 进度台账持久化与续跑自愈（以工作区文件为准，台账只作进度镜像） | 已实现（细化批 2） | 规范 §7.1：`.soforge/long-task/<sessionHash>/<runHash>.json` 形制、原子替换、同 key 去重、`report_unit(done)` 产物核验、首次持久化对账恢复投影；残留：自动产物识别（从 `write_article` 推导）、`artifact-missing` 下调只落台账/告警（投影终态不回退）、跨运行共键显式映射 |
| 交付单元与确认门边界契约（每单元 ≥1 门、门必须落单元边界；0 门/门不在边界两臂拒绝） | 已实现（细化批 3） | `longTask-gates.ts`：声明面 `longTaskGatePlanProblems`（0 门红/非法边界红/同单元同边界 >1 红/≥1 合法）；运行面 `classifyLongTaskGate` + `loop.ts` 水位：活动单元中仅 `write_article`/图像等产物工具 `ask` 视为 `after-unit` 且每单元一次，非产物 `ask` 判落单元中间拒，`policyOverride=allow/deny` 豁免；与 `write_article` 逐文件 ask 的兼容口径见规范 §7.2；残留：跨进程/逐单元 `before-unit` 计数（声明面承担） |
| 预算不足启动前提示（`longTaskBudgetProblem` 接入运行入口/界面） | 部分实现（细化批 2） | 计划提交预检已落码：`exit_plan_mode` 在写任何计划/单元事件前按 `maxTurns` 拒绝超预算清单并给出单元数/体量/预算/建议（等值通过）；残留：输入框/运行入口的启动前总量估算与界面提示位未接线 |
| 目录化预设装载器从包声明读取 `longTask` | 已实现（细化批 4；1126 起目录包 `sessionShape` 只收 `plan`、声明 `free-create` 整包无效） | `preset-fs.ts` 的 `parsePresetMarkdown`/`PresetPackageProvider`：frontmatter `longTask` 块或 JSON 流式声明经 `longTaskPolicyProblems` 校验并投影至描述符；宿主 `presetRoots`/`presetStatePath` 注册已启用且可信目录包；残留：座位面 `unavailableReason` 呈现接入、打包 `resources/presets` 内容、热更新推送 |
| 工作区 `read_workspace` 在设置/调试面的可见性与工具管理页展示 | 未实现 | 工具当前只在模型能力面与宿主链生效；管理界面未列只读工具说明 |
| 独立交付清单摘要卡（每单元一句话结论）与单元 conclusion 字段 | 未实现 | 当前 `SessionLongTaskCard` 终态只显示「全部单元已收口」+ 单元标题/状态，`report_unit` 与 `unit` 事件无 conclusion；补字段需增选事件 payload 并同步三语与 UI（见 §7 NX-07） |
| 长任务进度卡真机两视口走查 | 已执行（2026-12-18：正式构建 + 临时 `userData` 预置投影 + CDP 真鼠标点会话；`1320×860` 卡片 `[346,398,910,139]`／`1024×700` `[287,398,692,139]`，均视口内、命中、无横向溢出，进度条 50%、4 行单元状态与投影一致；截图与读数留 `tmp/longtask-walk/`，读数入规范 §16.3） | 残留真机臂：运行中 `WorkspaceAgentCard` 紧凑条（需真实在途运行）、终态「全部单元已收口」、空态（DOM 已覆盖）；验证的是真实渲染层+预置折叠投影，不是真模型运行链 |
| 真模型长任务端到端验证（多章连写、截断恢复、读取白名单、进度事件回放） | 未执行 | 本机无真实模型端点；需模型服务的环境验证，不计入机检通过面 |

## 3. 术语、类目与预设目录化（1117 剩余面）

| 事项 | 状态 | 待办落点／说明 |
| --- | --- | --- |
| Agent 预设是唯一 Agent 类目；其他能力作为 Skill 加载并归入 Skill 类目 | 部分实现 | 规范与文档口径已定（[DESIGN-LONG-TASK-SPEC.md](DESIGN-LONG-TASK-SPEC.md) §2）；代码仍保留 15 条预设记录与 `carrier: 'asset'` 8 枚，资产智能体尚未实际塌成 Skill 包 |
| 8 枚资产智能体（character／scene／monster／weapon／vehicle／ecommerce／food／furniture）塌成目录技能包（`kind: skill`，省略 `tool` 键） | 未实现 | 1117 I-06／I-07／I-15；需新建角色技能 `SKILL.md` 包、保留字段词表常量并加条目数对账锁，文案不得声称出图能力 |
| 资产 8 枚的插件身份从装配清单摘除（37→29、agent- 16→8、desktop 31→23）并重签用例/词表闸门 | 未实现 | 1117 I-25…I-29；`packages/harness-core/src/assembly.ts`、`host/src/main/harness-bundles.ts`、`scripts/check-agent-keywords.mjs`、按 id 写死用例 |
| 预设目录化运行期装载（project／custom／user 三根、信任与启停状态 `userData`、启动对账日志、`unavailableReason`） | 部分实现（细化批 4 + IPC 补充） | 已落：`preset-fs.ts` 三根装载/信任/启停/状态 JSON/对账日志/视图与描述符/根禁 cwd；宿主 `presetRoots`/`presetStatePath` 注册全量目录包（可用+不可用）；`agents:list` 透出 `available:false + unavailableReason`，`agents:run` 会话锁前拒不可用预设；残留：管理 UI 显示原因与信任/启停操作、打包根内容、热更新；1126 起目录包只收 `sessionShape: plan`（拒 `free-create`），free-create 链／UI 支路整面退役与协议枚举收窄待 `Q-01` 授权 |
| 设置中心「Agent 预设」与「技能管理」按新类目收敛（资产条目归 Skill 页；目录技能段整段搬页） | 部分实现 | 分区字段 `carrier` 已落工作树；1117 I-17…I-19 的页面承载与三语词条退场按 1117 五件套剩余步骤收口 |
| `parent_run_id` 读写腿与父子归因载荷退场（`listAgentRunsByParent`、`interruptActiveAgentRuns` 级联、`agentRunsList` 的 `parentRunId` 键） | 未实现 | 1117 I-05；当前 `host/src/main/workspace-db.ts` 与 `host/src/main/harness-agent-host.ts`、`host/src/main/bindings/ipc/agent-ipc.ts` 仍有在场点 |
| 存储抬版 `SCHEMA_VERSION` 7→8、去 `parent_run_id` 列与 `idx_agent_runs_parent` 索引、旧存档处置 | 待拍板（挂起） | 1117 D-12／D-23／I-21；需用户单独放行后另批执行，不得顺手改 |

## 4. 三语适配收敛（1118 剩余面）

| 事项 | 状态 | 待办落点／说明 |
| --- | --- | --- |
| 协议 `AppLocale`／`isAppLocale` 从六值收窄为三值（zh-CN／en-US／ko-KR） | 待拍板 | 收窄改枚举触红线，需单独授权；当前由 `apps/desktop/tests/domain/locale-surface-retired.test.ts` 锁住缺口 |
| `apps/mobile-android` 英文 `strings.xml` 注释仍写「六语」现在时假话 | 未实现 | 手机侧禁写面，另册处置 |
| 真机三臂（切档一致／首帧与写回／后备页）与全量 `npm test`／`build`／`smoke:desktop` 终盘读数 | 未执行 | 见 `docs/02-需求/1118-三语适配收敛/` 方案验收 |

## 5. 桌面骨架、会话链与既有批次尚未验证的面

| 批次 | 事项 | 状态 | 说明 |
| --- | --- | --- | --- |
| 1114 | 写盘相对路径在回答卡片的回显、取消态已写路径清单的渲染消费 | 未实现 | 写盘工具结果只进步骤 `content`，渲染层无消费位 |
| 1114 | 历史轮数/字符上限数值冻结（`OPEN-13`） | 待拍板 | 暂取 6 轮／8000 字符；真模型两轮问答与流式臂未执行 |
| 1115 | 后备页出口/原生弹框人工点选、`AC-11` 界面可见性、`AC-12` 降级解除时机；`UNRESPONSIVE_GRACE_MS` 12s 值签样冻结 | 部分未执行／待签样 | 见 `docs/02-需求/1115-桌面骨架存续与崩溃兜底/` 方案验收 |
| 1107／1108／1109｜1111｜1112｜1113 | 真机视觉走查、DOM 间距视觉、在线 ComfyUI 出图像素比对、部分有作用域态/老档案复现臂 | 未执行（按各批方案验收点名） | 依赖登录态、真机视口、在线引擎或真实模型；不计入通过面 |
| 工具与工作流 | 工具管理页 ↔ 工作流页联动（写入口/校验/后端轴入参化）与 z-image 等新出图后端扩展 | 未实现（外延登记） | 见 [DESIGN-PRESET-SPEC.md](DESIGN-PRESET-SPEC.md) §17.4；需另立需求号，不在本批 |

## 6. 建议执行顺序

1. **先收口 1117 目录化与归类**：预设目录装载器（含 `longTask` 读取）**已落（细化批 4）** → 8 枚资产智能体塌成 Skill 包 → 插件身份摘除与门禁用例重签。
2. **补长任务剩余面**：预算启动提示界面位与输入框启动前估算 → 独立交付清单摘要卡与真机补臂（台账/续跑、产物核验、计划提交预算预检、确认门边界判据已落）。
3. **再清 1117 存储残余**：待用户单独放行后做 `SCHEMA_VERSION` 7→8 抬版与旧存档处置。
4. **按批次清验证欠账**：1114／1115／1118 的真机臂与协议枚举收窄授权。
5. **最后做工具/工作流扩展**：后端轴入参化与工具页联动、新出图后端接入。

## 7. 逐项实施细化（NX-01…NX-10）

> 以下把上表高优先级项展开到「落点 → 形制 → 判据 → 风险」。编号只在本页使用，不替代 `docs/02-需求/` 五件套的需求号；开工仍按五件套取号。

| 编号 | 事项 | 落点与形制 | 验收判据 | 风险／阻塞 |
| --- | --- | --- | --- | --- |
| NX-01 | 进度台账落盘与续跑自愈（**已落码，2026-12-18 细化批 2**） | 已落：`host/src/main/workspace-long-task.ts` 端口（`read`/`write`/`resume`/`checkArtifact`），路径 `.soforge/long-task/<sessionHash>/<runHash>.json`，形制 `{version:1, runId, sessionId, units:[{key,title,status,artifactPath?}], updatedAt}`；原子替换；产物为准对账；`persistRun` 首次持久化续跑恢复；`report_unit` 带 `artifactPath` 报 done 先核验 | 四臂已测：`workspace-long-task.test.ts`（产物在台账未记→done、台账 done 产物缺失→pending、同 key 去重、坏文件忽略）+ `agent-long-task-ledger.test.ts`（事件面缺失整表恢复、事件面仍在仅补 done、重复持久化幂等）；LT-11 | 残留：自动产物识别、`artifact-missing` 下调只落台账/告警（投影终态不回退）、跨运行共键显式映射 |
| NX-02 | 单元边界确认门（**已落码，2026-12-18 细化批 3**） | 已落：`packages/harness-agent/src/long-task-gates.ts` 的 `longTaskGatePlanProblems`（声明面）与 `classifyLongTaskGate`（运行面，产物工具集 `write_article`∪`IMAGE_TOOL_IDS`）；`loop.ts` 以成功 `report_unit` 推进 `activeUnitKey`、同活动单元 `afterUnitGateUsed` 限 1 次、`policyOverride=allow/deny` 豁免；`longTaskRulesOf` 注入确认门纪律；未扩协议字段/事件 | 三臂已测：`long-task-gates.test.ts`（0 门红/中间门红/≥1 合法 + 运行面分类）；`loop.test.ts`（每单元一次放行、第二次产物 ask 拒且不触达网关、allow 豁免）；LT-15／LT-16；`write_article` 兼容口径落规范 §7.2 | 残留：跨进程重启不保留本单元已确认计数、`before-unit` 运行期未按单元计数（由声明面承担）、策略覆盖 allow 属无确认门豁免 |
| NX-03 | 预算不足启动前提示（**计划提交预检已落码，2026-12-18 细化批 2**） | 已落：`loop.ts` token 带解析后的 `longTaskMaxTurns`/`longTaskUnitChars`；`exit_plan_mode` 在写任何 `plan/set`/`unit` 事件前按清单单元数预检，超限 `invalid_arguments` 文案经 `longTaskBudgetProblem` 含单元数/每单元体量/预算/建议；残留：输入框与执行器启动前总量估算、界面提示位未接线 | 预算边界等值通过/超出拒绝两臂已测（`agent-long-task-ledger.test.ts`）；残留项待 UI/入口批 | 启动前估算精度依赖模型规划；界面呈现无落点 |
| NX-04 | 目录化预设装载器与 `longTask` 读取（**已落码，2026-12-18 细化批 4 + IPC 补充**） | 已落：`packages/harness-agent/src/preset-fs.ts`（`parsePresetMarkdown`/`scanPresetRoot`/`PresetPackageProvider`/`catalogPresets`）：frontmatter 闭集、重复/未知键整包无效、包哈希、符号链接拒绝、可执行信任/撤销审计 `presets.trust`、状态 JSON 原子写、启动对账日志、`longTask` 块/流式校验、根禁 `process.cwd()`；`host/src/main/harness-agent-host.ts` 加 `presetRoots`/`presetStatePath` 注册全量目录包；`AgentExecutor.run`/排队入口按 `available===false` 以 `plugin_unavailable` 拒；`agent-ipc.ts` 的 `agents:run` 在会话锁写入前预拒；`agents:list` 透出 `available:false + unavailableReason` | LT-13 四臂已测：`packages/harness-agent/test/preset-fs.test.ts` + `host/tests/main/preset-packages-host.test.ts`（宿主注册/撞名过滤/坏包对账日志/`catalogPresets`/不可用条目 `agents:list` 与 `agents:run` 预拒）；`npm test -w @soforge/harness-agent` 106 pass | 残留：管理 UI 显示原因与信任/启停操作 IPC、打包态 `resources/presets` 内容；资产 8 枚→Skill 迁移另批 |
| NX-05 | 8 枚资产智能体塌成 Skill 包 | 在 `packages/harness-skill/skills/<角色>/SKILL.md` 建 `kind: skill` 包（字段词表、写作口径、无 `tool` 键、界面不暗示出图）；字段常量留在 `identity.ts` 供对账；从 `AGENT_IDENTITY_RECORDS`/`AGENT_PRESET_MANIFEST` 移除 8 条 `carrier:'asset'` 记录；设置页面「技能管理」承载 | 15→7 预设、`check:ai`/词表闸/按 id 用例重签；资产条目不出现于 Agent 预设清单；技能列表出现 8 枚角色技能且无 `tool` 声明 | 触碰装配清单（37→29）、`HARNESS_BUNDLES.agents`、词表闸几乎全建在资产 8 枚上（1117 N-12）；需一次性重签，不可留别名 |
| NX-06 | 1117 存储残余 | `host/src/main/workspace-db.ts` 去 `listAgentRunsByParent`/`parent_run_id` 读写腿；`host/src/main/harness-agent-host.ts` 去快照 `parentRunId` 透传；`host/src/main/bindings/ipc/agent-ipc.ts` 与 `packages/harness-protocol/src/desktop-ipc.ts` 去 `parentRunId` 载荷键；`dispatchedByRunId` 入参/内存记录位清除 | 代码内 `parentRunId`/`parent_run_id`/`dispatchedByRunId` 生产面 0 命中；`agent_runs` 读写与用例重签；`SCHEMA_VERSION` 本批不动 | 涉及已入库契约字段删减，须用户授权；抬版 7→8 单独批 |
| NX-07 | 长任务界面呈现（基础已落码＋真机两视口已走查） | 已落码：`SessionLongTaskCard` 会话流进度卡 + `WorkspaceAgentCard` 紧凑条 + 三语词条 + CSS，消费 `SessionProjection.longTask`；真机两视口读数见规范 §16.3。残留：单元 `conclusion` 字段 → `report_unit`/`unit` 事件载荷扩展 → 终态交付清单摘要卡；紧凑条/终态/空态真机臂（DOM 已绿） | DOM 用例已绿（`long-task-card-dom.test.tsx`）；真机主卡两档已取数；残留验收：结论卡、紧凑条/终态/空态真机读数 | 结论字段属事件载荷增量，须同步契约与三语；当前卡片只读、无额外操作入口；真机夹具依赖临时 profile 预置会话/投影，不替代真模型链路 |
| NX-08 | 1118 协议枚举收窄 | `packages/harness-protocol/src/desktop-ipc.ts` 的 `AppLocale`/`isAppLocale` 六值→三值；同步类型与测试；`apps/mobile-android` 注释清理 | 枚举三值 + 退场锁翻正 + 全量门禁 | 枚举收窄触「只增不改义」红线，需单独授权；当前仅由退场锁标缺口 |
| NX-09 | 真实模型端到端验证 | 配真实模型端点，跑多章连播、`report_unit` 调用序列、`read_workspace` 白名单、截断恢复、取消/续跑与进度事件回放；记录报告不进仓 | LT-14 与既有真机臂全部有读数；失败臂可复现 | 本机无模型密钥；耗时；不计入机检通过面 |
| NX-10 | 工具/工作流扩展外延 | 工具管理页 ↔ 工作流页联动；`TOOL_WORKFLOW_TEMPLATES` 升为「后端 × 工具 → 模板」；模板目录纳入 z-image 等新后端（见 DESIGN-PRESET-SPEC §17） | 预设 frontmatter 零改动可换后端；工具 id 语义不变；管理页可读回绑定关系 | 需新需求号与 UI 设计；不得改预设声明面 |

**执行约束**：NX-05／NX-06／NX-08 都涉及迁移或协议枚举收窄，必须按 `AGENTS.md` 取授权并同批更新契约快照/门禁；其余 NX 项先走 `docs/02-需求/` 五件套再落码，不以本文替代需求文档。
