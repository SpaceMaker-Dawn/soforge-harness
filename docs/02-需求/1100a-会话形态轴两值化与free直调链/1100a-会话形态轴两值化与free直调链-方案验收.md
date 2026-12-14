# 1100a 会话形态轴两值化与free直调链 — 方案验收

| 项 | 值 |
| --- | --- |
| 需求号 | 1100a |
| 状态 | 已执行（2026-12-14；本批范围内检查全绿，未执行项见 §5） |
| 关联文档 | [需求清单](1100a-会话形态轴两值化与free直调链-需求清单.md) · [方案评估](1100a-会话形态轴两值化与free直调链-方案评估.md) · [实施方案](1100a-会话形态轴两值化与free直调链-实施方案.md) · [前端对接文档](1100a-会话形态轴两值化与free直调链-前端对接文档.md) |
| 判据出处 | [1099 终版开发规划](../../design-preview/1099-四模式与自由会话形态-方案细化与开发规划.md) §1.4 的 T1／T2 与 §5 判据归属总表 |

## 1. 验收范围和环境

范围：需求清单 R-01…R-07 的落码结果、T1 死名锁、T2 表自检、六语词条变化、五件套与索引、门禁脚本。环境为 2026-12-14 当前工作树（共享工作树，带其他成员未提交改动；本批未 commit／stage／push），仓根为命令工作目录，Node 版本 v24.22.1。桌面工作区的测试已含 `node` 与 `dom` 两个 project，全量测试从仓根以 `npm test --workspaces --if-present` 执行。

不在本范围：1102 身份单源与描述符投影、1101′ 座位／芯片与引用直通交互、1100b 契约与入账文本；真机登录门后与 ComfyUI 引擎的交互重排验收；真实模型端到端出图验收。本批是源码闭集、改名、提示位与既有测试锁的迁移，不新增可见交互流程。

## 2. 判据映射表

| AC 编号 | 关联需求 | 场景／前置 | 操作或命令 | 预期结果 | 实际结果 | 证据 | 状态 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| AC-01 | R-01 | 协议与包声明表现读 | 跑 `free-mode-gate.test.ts`、`packages/harness-agent/test/run-modes.test.ts` | `AGENT_RUN_MODES` 恰为 `['analyze', 'create']`；`AGENT_RUN_MODE_SPECS` 无 `extract` 行且与元组同集；`agentRunModeTableProblem()` 为 `undefined` | 成立；相关用例随全量测试通过 | 全量测试 RC=0；`free-mode-gate.test.ts` 的 T1 协议用例与 `run-modes.test.ts` 通过 | 已通过 |
| AC-02 | R-01 | 宿主白名单边界 | 跑 `host/tests/main/harness-agent-run-mode.test.ts` 与静态断言 | `extract`／`minimal`／`free`／未知形态均抛「运行输入形态不合法」且执行器运行数 0；无 `normalizeRunInput` 归一腿 | 成立；宿主用例与静态断言通过 | 全量测试 RC=0；`free-mode-gate.test.ts` 的 Q-01 静态断言与宿主用例通过 | 已通过 |
| AC-03 | R-02 | 渲染层注册表现读 | 跑 `free-mode-gate.test.ts` 的 T1／T2 与 `composer-mode.test.ts` | `COMPOSER_MODES` 无 `extract`／`minimal` 行；`free` 是唯一非智能体直调行；`PROTOCOL_MODE_IDS` 为 `['analyze', 'create', 'free']`；`composerModeOf('extract'｜'minimal')` 为 `null`；`selectable`／`defaultable` 不含 `free`，`chainableComposerModeIds()` 含 `free` | 成立；两文件用例随全量测试通过 | 全量测试 RC=0；`free-mode-gate.test.ts`、`composer-mode.test.ts` | 已通过 |
| AC-04 | R-01／R-02 | 生产源码旧名扫描 | 跑 `free-mode-gate.test.ts` 的 T1 生产源码死名锁 | 生产源码面 `normalizesTo`／`normalizeRunInput`／`extractLabel`／`extractPlaceholder`／`extractEmptyError`／`MINIMAL_SKILL_IDS`／`MinimalSkillId`／`isMinimalSkillId`／`composeMinimalPrompt`／`composeMinimalNegative`／`minimalTool`／`agents.minimal` 与旧形态值字面量零命中；仅豁免 `packages/harness-agent/src/preset-kit.ts` 的计划步骤键 `key: 'extract'` | 成立；T1 用例通过；另人工复核仅余计划步骤键、无关 `extractJsonObject` 与测试历史夹具 | 全量测试 RC=0；T1 用例；需求清单 §7 允许残留清单 | 已通过 |
| AC-05 | R-05 | 表自检与计数 | 跑 `free-mode-gate.test.ts` 的 T2 | `COMPOSER_MODE_MIN_COUNT = 2`；`selectableComposerModes()` 至少 2 枚；非智能体直调行恰 1 枚；`composerModeTableProblem()` 为 `undefined`；内置默认形态可默认 | 成立；T2 用例通过 | 全量测试 RC=0；T2 用例 | 已通过 |
| AC-06 | R-06 | 旧偏好与旧文档值 | 跑 `agent-context-prefs.test.ts`、`composer-mode.test.ts`、`core/tests/domain.test.ts` 与 `workspace-db-session-lock.test.ts` | 旧 `extract`／`minimal` 会话记忆与工作区默认值查表 miss 走 `stale` 降级链，读取不改写盘上值；写侧拒绝表外值且零副作用；旧消息 `mode` 读出保持历史值且不改写；`SCHEMA_VERSION` 未改 | 成立；相关用例随全量测试通过；`git diff` 未含 schema 版本变更 | 全量测试 RC=0；`agent-context-prefs.test.ts` 20 项通过；`core` 12 项通过 | 已通过 |
| AC-07 | R-03 | 预设与渲染层输入提示 | 跑 `composer-mode.test.ts`、`host/tests/main/harness-agent-{commerce,food,furniture}.test.ts` 与 `free-mode-gate.test.ts` | `AgentInputHints` 无 `extract*`；`analyze*` 提示位与预设同步；渲染层 `placeholderHints`／`emptyErrorHints` 无 `extract*` 回退链；`free` 行无 `emptyErrorKey`，空正向走 `runStartBlocker` 的 `emptyPrompt`／`workspace.draft.emptyBlocked` | 成立；相关用例随全量测试通过 | 全量测试 RC=0；预设与组件层用例 | 已通过 |
| AC-08 | R-04 | 六语词条与路由文案 | 跑 `locale-mode-terms.test.ts` | 六语 `desktop.json` 无 `agents.minimal`，有 `agents.free.organize` 与 `agents.free.toolTitle` 字符串且无 `agents.free.organizeTitle`；zh-CN／zh-TW 路由三键为直接生成口径；未新增键；`composer.agentSeat.generate`／`generateHint` 未改 | 成立；用例通过；词条计数断言合计 102 且 ≥100 | 全量测试 RC=0；`locale-mode-terms.test.ts` | 已通过 |
| AC-09 | R-01／R-02／R-05 | 渲染层行为回归 | 跑 `apps/desktop/tests/renderer` 全部用例（含 `workspace-view-seat-dom`、`workspace-view-hydrate-send-dom`、`composer-mode-menu-dom`、`settings-default-mode-dom`、`composer-mode-inject-dom`） | 欢迎态座位不误锁；命中词触发自动分派投影；`+` 菜单仍只呈现两枚可选形态；资料位切换与撤销保留正文（N1）；隐藏行注入仍表自检转绿且不入用户面；注册表枚数断言保持派生型 | 成立；桌面工作区 123 个测试文件全部通过 | 全量测试 RC=0；桌面工作区 123 files／1199 passed＋1 skipped（1200） | 已通过 |
| AC-10 | R-07 | 全仓门禁与构建冒烟 | 依次跑 `npm run typecheck`、`npm test --workspaces --if-present`、`node scripts/check-package-boundaries.mjs`、`node scripts/contract-snapshot.mjs --check`、`npm run check:docs`、`npm run build`、`npm run smoke:desktop` | 各命令 RC=0；契约快照一致；构建成功；桌面冒烟通过 | `typecheck` RC=0；`test` RC=0（desktop 123 files／1199 passed＋1 skipped，agent 43，core 12，llm 16，react-ui 9 files／76 passed）；`check-package-boundaries` RC=0；`contract-snapshot --check` RC=0（4 工具、skills.list 字段 11）；`check:docs` RC=0（五段：五件套 2 目录×5 份通过、doc-refs 19 份文档／10 强断言 0 弱断言、包边界通过、智能体词表门禁通过、news 禁语检查通过）；`build` RC=0；`smoke:desktop` RC=0（plugins 29、active 29、issues []，尾行 PASS） | 命令输出汇总与尾行；未落长日志 | 已通过 |
| AC-11 | R-07 | 五件套与索引 | 运行 `node scripts/check-five-piece.mjs`、`node scripts/check-doc-refs.mjs` 并人工核对 README 行与计数 | 五件套命名、H1、文档头、章节序、五路互链、编号闭环与相对链接通过；README 登记本目录且总 md 计数与 `find docs -name '*.md' \| wc -l` 一致 | `check-five-piece` RC=0（2 个需求目录 × 5 份文档通过）；`check-doc-refs` RC=0；README 登记本目录一行；`find docs -name '*.md' \| wc -l` 得 30，与 README §2 的 30 份及 02-需求 10 分项一致；`git diff --check` RC=0 | `node scripts/check-five-piece.mjs`、`node scripts/check-doc-refs.mjs`、`git diff --check` 现读 | 已通过 |

## 3. 分层结果

| 层 | 覆盖的 AC | 状态与读数 |
| --- | --- | --- |
| 形式层（五件套与文档检查） | AC-11 | `node scripts/check-five-piece.mjs` RC=0；`node scripts/check-doc-refs.mjs` RC=0；`git diff --check` RC=0；README 30 份 md 计数复算一致 |
| 静态与编译层 | AC-01、AC-04、AC-10 | `npm run typecheck` RC=0；`node scripts/check-package-boundaries.mjs` RC=0；`node scripts/contract-snapshot.mjs --check` RC=0 |
| 单元与组件层 | AC-01…AC-09 | `npm test --workspaces --if-present` RC=0；桌面工作区 123 test files（1199 passed＋1 skipped）；agent 43；core 12；llm 16；react-ui 9 files／76 passed |
| 构建层 | AC-10 | `npm run build` RC=0（桌面主进程／预加载／渲染层与 react-ui 均构建完成） |
| 运行冒烟层 | AC-10 | `npm run smoke:desktop` RC=0；内核 `plugins=29 active=29 issues=[]`，桥存在，尾行「PASS：启动、插件装配、界面加载与退出顺序均符合预期。」 |
| 真机交互层 | 不适用 | 本批不做可见交互重排；1101′ 负责设计预览签样与真机两视口验收，未执行，不计入本批通过面 |

## 4. 缺陷与复验

1. 已关闭的测试期望缺陷：`apps/desktop/tests/renderer/agent-context-prefs.test.ts` 的 D-09 历史 `extract` 用例写入后只比对了 `presetId`／`mode`，漏看 `writeAgentContext` 同时落 `source: 'manual'` 的既有存储形制。已将测试期望改为完整存储形状（单测 20 项与全量测试 RC=0）；产品代码未因此改动。
2. 无尚未关闭的产品缺陷。既有 `create` 服务端／渲染层 `requiresPayload` 分裂按 1099 规划风险 R-2 另登，不属本批修复面。
3. 复验规则保留：改判须换独立原语复现；不将预期结果复制为实际结果；不将未执行的真机交互记为本批通过。

## 5. 结论与限制

1. 结论：**本批范围内通过**。R-01…R-07 已落码，T1／T2 与既有锁语义保留并通过，所跑门禁、测试、构建与桌面冒烟均为 RC=0。
2. 限制之一：本批仅做形态闭集、内部标记改名、提示位清理、六语文案与测试迁移，不做座位下拉末项文案、芯片显隐、身份单源与引用直通；这些属于 1102／1101′／1100b，未执行且不声称完成。
3. 限制之二：无真实登录门后的多视口实点、无 ComfyUI 引擎离线／在线实点；这些不是本批判据，留待 1101′ 按其判据执行。
4. 限制之三：按用户约束未 commit／stage／push／publish／deploy；共享工作树的既有未提交改动保留，验收读数取自当前工作树。
5. 未执行项：`STD`／`ARC` 类历史规划检查不适用于本目录（未引用不存在的规范文档）；`npm run check:ai` 未在本批强制命令清单内（本批未改 `AGENT.md`／`SKILL.md` 词表），未作为本批通过证据；真实模型与引擎联调未执行。
