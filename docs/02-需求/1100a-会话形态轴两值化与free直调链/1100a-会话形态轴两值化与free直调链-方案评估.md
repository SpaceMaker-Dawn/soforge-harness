# 1100a 会话形态轴两值化与free直调链 — 方案评估

| 项 | 值 |
| --- | --- |
| 需求号 | 1100a |
| 状态 | 已定稿并落码（2026-12-14） |
| 关联文档 | [需求清单](1100a-会话形态轴两值化与free直调链-需求清单.md) · [实施方案](1100a-会话形态轴两值化与free直调链-实施方案.md) · [方案验收](1100a-会话形态轴两值化与free直调链-方案验收.md) · [前端对接文档](1100a-会话形态轴两值化与free直调链-前端对接文档.md) |
| 上游依据 | [1099 语义裁定](../../design-preview/1099-四模式与自由会话形态-语义裁定.md) 的 1099 D-09／1099 D-18 · [1099 终版开发规划](../../design-preview/1099-四模式与自由会话形态-方案细化与开发规划.md) §1 |

## 1. 要解决的问题

把会话形态轴从历史三值收敛为两值（`analyze`／`create`），让 `extract` 作为形态别名与提示位退场，让渲染层无智能体直调标记由 `minimal` 更名为 `free` 且只保留内部语义，同时同步六语称谓、注册表自检与死名锁（需求清单 R-01…R-07）。本评估不扩展到 1102 身份单源、1101′ 交互签样或 1100b 文档整改。

## 2. 现状与约束

现状证据（开工前现读，复算方式见[需求清单](1100a-会话形态轴两值化与free直调链-需求清单.md) §3）：

1. `packages/harness-protocol/src/index.ts` 的 `AGENT_RUN_MODES` 为三值，`AgentInputHints` 带 `extractLabel`／`extractPlaceholder`／`extractEmptyError`。
2. `packages/harness-agent/src/run-modes.ts` 的 `AGENT_RUN_MODE_SPECS` 含 `mode: 'extract'` 行；`host/src/main/bindings/ipc/agent-ipc.ts` 有 `normalizeRunInput` 的 `extract → analyze` 归一腿；`packages/harness-domain/src/types/workspace.ts` 的 `WorkspaceAgentMessageDoc.mode` 联合含 `extract`。
3. `apps/desktop/src/renderer/src/workspace/composerModes.ts` 有 `extract` 行与 `minimal` 直调行、`InternalComposerMode = 'minimal'`、`normalizesTo` 字段与别名分支；`composerMode.ts` 以 `MINIMAL_*`／`composeMinimal*` 命名直调链 helper；`agent-context-prefs.ts` 的 `resolveEffectiveMode` 含 `extract → analyze` 别名。
4. 六语 `desktop.json` 有 `agents.minimal.*`（含 `organizeTitle`）；zh-CN／zh-TW 的 `workspace.json` 路由三键使用「纯生成」措辞。
5. `apps/desktop/src/renderer/src/workspace/promptDraft.ts` 的 `CHAIN_MODES` 由 `chainableComposerModeIds()` 派生，值域不手抄；测试 `minimal-mode-gate.test.ts` 与若干注入／顺序断言锁依赖旧称谓与旧形态臂。
6. 工作树带有其他成员未提交改动；`docs/02-需求/` 现有 1098 五件套；`scripts/check-five-piece.mjs` 的需求号匹配只认 4 位纯数字。

约束：

- 1099 D-09：最新裁定优先，不留兼容层、不做别名归一、不做双读双写或过渡期；历史值查表 miss 即走既有拒绝或降级。
- 1099 D-18：`free` 不进协议、不发 `agents:run`、不可选不可默认、无 `emptyErrorKey`；空正向由既有 `runStartBlocker` 的 `emptyPrompt` 拦。
- 不新增六语键；不抬 `SCHEMA_VERSION`；不改凭据面、审计闭键、MCP 四工具语义；不动 1100b 与其他成员负责的文档面。
- 测试面必须保留注册表派生型／注入型断言与 seed／replay 禁令牌锁，不得改成点名数组。

## 3. 候选方案

| 选项 | 做法 | 业务一致性 | 数据与用户影响 | 改造成本 | 结论 |
| --- | --- | --- | --- | --- | --- |
| 形态轴·甲 | 保留 `extract` 为 `analyze` 别名，协议、宿主、渲染层继续接受并归一 | 违背 1099 D-09「不留兼容层」；旧值长期成为第二形态 | 历史会话继续静默改写语义，排障难 | 中（保留并扩散别名） | 否决 |
| 形态轴·乙 | 协议、宿主的白名单、声明表、领域联合整体收成两值，删归一腿，历史值按未知形态拒或降级 | 与 1099 D-09／1099 D-18 完全一致 | 存过旧形态的会话丢一次形态记忆，回落生效默认值；不迁移、不改写 | 小到中（删多于增） | **采用（D-01）** |
| 直调标记·甲 | 保留 `minimal` 名字，只删 `extract` | 名字与已退役「极简档位」混淆 | 后续批与文档继续混用旧称 | 小 | 否决 |
| 直调标记·乙 | `minimal` 改名 `free`，保留 `runsAgent: false`／`selectable: false`／`defaultable: false`／`requiresPayload: false` 与唯一非智能体行地位 | 与 1099 D-18 一致，称谓与「自由模式」统一 | 无可见交互变化；工具位键名随六语改名 | 中（类型／helper 改名与所有调用点同步） | **采用（D-02）** |
| 直调标记·丙 | 删除直调行，让 `create` 承担直调 | 破坏无智能体直调链与 1099 D-18；需重做决策链 | 直调用户流程回归 | 大 | 否决 |
| 六语·甲 | 按 1099 规划字面删除 `agents.minimal.*` 整节 | 会连 `organize`／`toolTitle` 一起删，工具位无词条可读 | 直调链按钮／工具标题失效 | 中 | 否决（已被最新裁定替代） |
| 六语·乙 | `agents.minimal.*` 改名 `agents.free.*`，留 `organize`／`toolTitle`、删 `organizeTitle`；路由三键只改 zh-CN／zh-TW | 与用户 A9 最新裁定一致；零新键 | 六语改名与中文两语改文案；其他语言已是直接口径 | 小 | **采用（D-04）** |
| 六语·丙 | 新增 `agents.direct.*` 等新键承载新称谓 | 违背「不新增六语键」 | 六语键面膨胀 | 中 | 否决 |
| 旧数据·甲 | 读侧归一、迁移盘上偏好，或抬 `SCHEMA_VERSION` | 违背 1099 D-09 与不抬 schema 约束 | 迁移风险与不可逆写盘 | 大 | 否决 |
| 旧数据·乙 | 旧偏好与工作区默认值查表 miss 走既有 `stale` 降级链；读取不改写；`WorkspaceAgentMessageDoc` 旧行保持不透明历史值 | 与 1099 D-09 一致，保留历史可回溯性 | 旧会话回落 `create` 并在设置面给既有 `stale` 提示 | 小 | **采用（D-05）** |
| 测试·甲 | 把注册表枚数断言改成点名数组，删掉旧名测试 | 失去注入灵敏度，违反 1099 规划约束 | 表增行测试不再自动跟随 | 小但有害 | 否决 |
| 测试·乙 | 保留派生／注入与 seed／replay 禁令牌锁，按新名同步，新增 T1／T2 死名锁与表自检 | 与 1099 规划 §1.4 一致 | 无 | 中 | **采用（D-06）** |

## 4. 推荐与取舍

| 编号 | 决策 | 依据 | 放弃项与代价 |
| --- | --- | --- | --- |
| D-01 | 形态轴两值闭集：协议 `AGENT_RUN_MODES = ['analyze', 'create']`，声明表、宿主白名单、领域联合跟随；删 `normalizeRunInput`；不做别名归一 | 1099 D-09／1099 D-18；协议是唯一单源 | 放弃对旧 `extract` 请求的兼容读取；旧值请求被拒、旧偏好回落默认，登记为已知代价 |
| D-02 | `free` 是渲染层内部直调标记：`InternalComposerMode = 'free'`，`minimal` 行改名 `free` 且 flags 不变，`PROTOCOL_MODE_IDS = [...AGENT_RUN_MODES, 'free']`；helper 改 `FREE_SKILL_IDS`／`composeFreePrompt`／`composeFreeNegative`／`isFreeSkillId`；`requiresPayload: false` 且无 `emptyErrorKey` | 1099 D-18；空正向走 `runStartBlocker` 的 `emptyPrompt` | 放弃 `minimal` 旧名与旧 helper 名；调用点需同步改名 |
| D-03 | `extract` 三类同名物分流：形态别名删、`extract*` 提示位删、工作流计划步骤键保留 | 1099 规划 §1.2；计划步骤与形态轴正交 | 保留的 `key: 'extract'` 在源码全量 grep 中仍有命中，须在死名锁中显式豁免并逐条点名 |
| D-04 | 六语只改名／改文案：`agents.free.*` 留 `organize`／`toolTitle`、删 `organizeTitle`；zh-CN／zh-TW 路由三键改「直接生成／直接產生」；`composer.agentSeat.generate`／`generateHint` 不动 | 用户 A9 最新裁定；零新键 | 与 1099 规划「删整节」字面不同，偏差登记在需求清单 §7；其他语言路由原文已是直接口径，不制造无谓改动 |
| D-05 | 旧数据不迁移：读侧旧偏好按 `stale` 走链、不改写盘上值；`WorkspaceAgentMessageDoc.mode` 联合收为两值，旧文档行按不透明历史值读出但不改写；不抬 `SCHEMA_VERSION` | 1099 D-09；1099 规划 §1.3 | 放弃自动修复旧值；用户重新选择后会正常写入新值 |
| D-06 | 测试面保留既有锁语义并按新名迁移，新增 T1 死名锁（生产源码旧名零残留，豁免计划步骤键）与 T2 表自检（`COMPOSER_MODE_MIN_COUNT = 2`、可选 ≥2、唯一非智能体直调行、表自检通过） | 1099 规划 §1.4；防止点名数组使注入判据失效 | 不新增独立命令或依赖；测试仍随既有 workspace vitest 运行 |

## 5. 风险与缓解

| 风险 | 触发条件 | 影响 | 检测方式 | 缓解／恢复 |
| --- | --- | --- | --- | --- |
| 旧会话形态记忆丢失一次 | 会话偏好或工作区默认值存过 `extract`／`minimal` | 该会话形态回落 `BUILTIN_DEFAULT_MODE`（`create`），设置面出现既有 `stale` 提示 | 单元测试覆盖 `resolveEffectiveMode` 与 `readWorkspaceDefaultMode` 的旧值分支；读侧无写盘断言 | 按 1099 D-09 明确接受；不迁移、不改写；用户改选后落新值 |
| 保留的计划步骤 `extract` 被误判为死名残留 | 后续扫描用宽泛 grep 或未豁免计划步骤键 | 死名锁假红或误删工作流步骤 | T1 死名锁按生产源码扫描并仅豁免 `packages/harness-agent/src/preset-kit.ts` 的 `key: 'extract'`；需求清单 §7 点名允许残留 | 保留步骤键与模板；评审时按 T1 口径核对 |
| `free` 改名漂移 | 后续批新增 `minimal` 或旧 helper 名回流 | 内部标记与协议边界再次混乱 | T1 死名锁 + `composerModeTableProblem()` 唯一非智能体行检查 | 由 `composerModes.ts` 单源表派生；表自检失败即红 |
| `create` 载荷要求分裂 | 服务端 `AGENT_RUN_MODE_SPECS` 的 `create.requiresPayload` 为 `false`，渲染层 `create` 行为 `true` | 空载荷边界的报错层不一致（非本批引入） | 既有测试表；1099 规划风险 R-2 已登记 | 本批不顺手改，另登缺陷；`free` 行保持 `requiresPayload: false` 不触发表自检红 |
| 六语改动用错键面 | 误改 `composer.agentSeat.generate` 或新增键 | 工具位口径或键面契约漂移 | `locale-mode-terms.test.ts` 键存在性与计数断言；`git diff` 复核 | 只改既定改名／文案面；不新增键 |
| 共享工作树串改 | 其他成员并行编辑同一文件或文档 | 覆盖既有改动或引入非本批 hunk | 改前 `git diff` 与改后 `git status --short` 逐路径核对 | 只改目标段落，保留既有 hunk；不 commit／stage |
| 带后缀需求号被门禁误拒 | `check-five-piece.mjs` 以 4 位数字匹配需求号，目录为 `1100a-…` | 五件套门禁假红 | `node scripts/check-five-piece.mjs` 与 `npm run check:docs` | 最小扩展需求号匹配允许 4 位数字加一位小写后缀（I-13） |

## 6. 未决事项

1. `create` 服务端与渲染层 `requiresPayload` 分裂（1099 规划 R-2）：不阻塞本批，另登缺陷，归后续执行面处理。
2. P-7「默认进自由模式」不做：归 1101′ 之后的独立需求，本批不新增 prefs 默认座位键或第二枚设置下拉。
3. 1102 身份单源与描述符投影、1101′ 座位／芯片与引用直通、1100b 契约与入账文本：依赖本批落地但不阻塞 1100a 收口；本批不提前施工。
4. 真机登录门与引擎实点：本批只换形态值、id 与文案，不做可见交互重排；全链真机验收归 1101′，本批只跑构建、测试与桌面冒烟。
