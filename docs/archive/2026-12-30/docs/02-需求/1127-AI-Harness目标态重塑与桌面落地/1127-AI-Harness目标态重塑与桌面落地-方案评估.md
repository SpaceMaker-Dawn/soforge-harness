# 1127 AI-Harness目标态重塑与桌面落地 — 方案评估

| 项 | 值 |
| --- | --- |
| 需求号 | 1127 |
| 名称 | AI-Harness目标态重塑与桌面落地 |
| 状态 | **已评估**（2026-12-18：按用户「全面落地」指令采纳 1119 推荐默认，评估结论进入实施） |
| 关联文档 | [需求清单](1127-AI-Harness目标态重塑与桌面落地-需求清单.md) · [实施方案](1127-AI-Harness目标态重塑与桌面落地-实施方案.md) · [方案验收](1127-AI-Harness目标态重塑与桌面落地-方案验收.md) · [前端对接文档](1127-AI-Harness目标态重塑与桌面落地-前端对接文档.md) |
| 上游依据 | [需求清单](1127-AI-Harness目标态重塑与桌面落地-需求清单.md) §4 的 `R-01`…`R-13` · `docs/design-preview/1119-*` 三份 · `docs/VERSION-NEXT-BACKLOG.md` §2／§3 · `AGENTS.md` §2／§3 |

## 1. 要解决的问题

1. **目标与内容相悖**：现行文档仍保留旧代设计稿、旧四身份／形态轴／子智能体／六语／移动端主次与营销定价内容，且 `docs/README.md`、1119 三份稿仍写「待用户拍板／未落码」。用户已要求清除相悖内容并全面落地，文档必须同批收口，不能继续让旧口径充当现行目标。
2. **「一切皆插件」停在文档**：37 枚插件 id、8 个 bundle、3 个 profile 只有裸常量，无统一描述符、无 `kind`／`trustTier`／`source` 目录；技能包与预设包各写一套扫描／信任／对账，服务名 `ctx.skillPackages` 与目标 `ctx.packages` 分裂。
3. **长任务脊柱缺服务面与交付闭环**：队列／确认等待仍在 `AgentExecutor`，台账仍只是工作区函数；`report_unit` 无逐单元结论、终态无交付摘要；启动前没有预算提示；目录预设缺管理 IPC／UI。
4. **旧身份未退场**：8 枚 `carrier:'asset'` 仍占 Agent 座位、插件 id、`agents` bundle 与词表闸；与「仅 Agent 预设可称 Agent，其余能力归 Skill」直接冲突。
5. **红线残面与基线红**：`parentRunId`／`dispatchedByRunId`／`listAgentRunsByParent`、`parent_run_id` 列与索引、`AppLocale` 六值残留；基线测试有 3 项红（其中 1 项是本批前置批遗留的规则文本门控缺陷）。

## 2. 现状与约束

| 约束 | 证据 |
| --- | --- |
| 单一协议：桌面 IPC 是唯一新增能力出口，MCP 四工具形状不变 | `docs/CONTRACTS.md`；`packages/harness-runtime/src/mcp.ts`；`node scripts/contract-snapshot.mjs --check` 基线通过 |
| 分层：`packages/*` 不 import electron；`core/` 自包含；`host/src` 不引用客户端；包间不深路径 | `scripts/check-package-boundaries.mjs` 基线通过；`packages/harness-core` 只能依赖服务定义，不 import 实现包 |
| 真实模型／在线出图不可得 | 本机无模型端点与密钥；LT-14 与在线 ComfyUI 仍只能标未执行 |
| 历史归档在先例在仓外 | `docs/README.md` 记录 2026-12-14 归档 `D:/code/_docs-archive-2026-12-14/`；本次沿用「仓外归档＋仓内清单可追溯」 |
| 编译期信任根不能被运行时输入扩张 | `HARNESS_PLUGIN_IDS`／`HARNESS_BUNDLES`／`PROFILE_BUNDLES` 为唯一闭集；目录包只经受控 provider |
| 基线非全绿 | 基线 `npm test` desktop 3 failed／1697 passed；`tmp/baseline-test.log` |

## 3. 候选方案

### 3.1 文档清理（D-02）

| 选项 | 内容 | 代价／效果 |
| --- | --- | --- |
| A | 只改目标句，保留所有旧稿与旧过程件 | 改动小；仓内仍并存互相打架的旧设计／旧营销／旧目标，等于没清 |
| **B（推荐）** | **现行规范重写＋旧代冲突文档仓外归档**：`docs/README.md` 重建为当前索引；旧代 `docs/design-preview`（1119 之前）、`docs/news`、与目标冲突的旧需求目录移出仓外并登记；保留 1114／1115／1117／1118／1126 等仍有效的近批记录并加时点边界 | 仓内不再有旧口径现行稿；代价是清理索引与门禁引用，并需保留归档清单可追溯 |
| C | 删除所有旧文档但不归档 | 仓内最干净；失去审计与回滚依据，不可取 |

**推荐 B**。清理动作与门禁同批：`check-five-piece` 只扫现存需求目录；`check-doc-refs` 自动按现存文件扫描；`check-news-copy` 在 `docs/news` 为空时通过；`check-agent-keywords` 改为不依赖 1094 HTML 注释出处。归档清单位于本需求方案验收 §3。

### 3.2 架构落地（D-03…D-09）

| 决策 | 选项 | 推荐与理由 |
| --- | --- | --- |
| D-03 插件描述符与目录包 | A 保留两套裸表＋两套目录 provider／B 统一 `PluginDescriptor`＋`PackageDescriptor` 脊柱／`ctx.packages` 一份服务与信任逻辑、不改盘格式／C 立即上第三档可执行插件 | **B**：1119 D-01／D-02 推荐默认；第三档留 B4b，本批不加载第三方，不扩信任面 |
| D-04 运行调度与检查点 | A 继续留在 `AgentExecutor`／B 升格 `ctx.runs`＋`ctx.checkpoints`、执行体瘦身、迁移对照 10 条／C 独立持久队列 | **B**：服务可查询、可观测、队列按账号可配；不引入新依赖；持久队列超出桌面单机 |
| D-05 逐单元结论 | A 不加／B `report_unit.conclusion?`＋`unit` 事件＋投影＋终态摘要卡（≤200 字）／C 新工具／新事件 | **B**：只增可选字段，`SESSION_EVENT_KINDS` 14 不变、台账 v1 不变；摘要卡只读投影响应 NX-07 |
| D-06 启动前预算 | A 不做／B 输入字符数走同一 `longTaskBudgetProblem` 公式，只提示不阻断，退化只展示上限／C 加第五键 | **B**：不加 `longTask` 第五键；唯一 fail-closed 仍是 `exit_plan_mode` 提交前预检 |
| D-07 资产→Skill | A 保留 8 枚资产 Agent／B 按 1117 既定形制移为 8 枚角色 Skill、退场 8 条身份记录与插件 id／C 另定形制 | **B**：用户已裁「只作 Skill」；清单 37→29、`agents` 16→8、`agents:list` 15→7，词表闸按 7 枚重签 |
| D-08 目录预设管理 | A 仅后端能力、无 UI／B 六条 `preset:*` 通道＋DTO＋设置页管理（列表／根／启停／信任／不可用原因） | **B**：补齐 G-06；B1 保持 `skill:*` DTO 不变，新增字段只进 `preset:*` |
| D-09 红线收口 | 分项：父字段退场、`SCHEMA_VERSION` 8 去列、`AppLocale` 3 值、`AGENTS.md` 计数 | 用户在关闭审批后明确要求「全面落地」，按 1119 推荐默认视为逐项授权；各自独立可回滚，验收逐项列证据 |
| D-10 基线与测试 | A 跳过既有红／B 区分「代码缺陷」与「过期静态锁」，前者修代码、后者改签并保留改前失败／改后通过读数 | **B**：3 项红中 1 项为规则门控缺陷、1 项为告警断言过严、1 项为静态锁被新参数挤断；不得以全量全绿掩盖基线 |

### 3.3 执行顺序

`D-01` 采用 1119 的 **B1 → B2 → B3** 顺序：先立 `PluginDescriptor`／`PackageDescriptor`／`ctx.packages`，再把 `ctx.runs`／`ctx.checkpoints`、结论、预算、资产→Skill、预设管理建立在统一服务上，最后做协议三语与存储抬版。理由：B2 的服务提供与预设管理依赖 B1 的 `ctx.packages`；B3 去列依赖 B2 的父字段代码面退场；先做 B3 会让中间态编译面长期失真。

## 4. 推荐与取舍

- **采纳 1119 D-01…D-08 与推荐默认**（`Q-01`…`Q-13`）：统一描述符、目录包共用脊柱、升格运行/检查点、只增结论、预算只提示、三语收窄、父字段退场、存储抬版、资产→Skill、按推荐默认不扩多形态。
- **本批边界**：只做 B1＋B2＋B3 首版；B4a／B4b／B5 不落码。`free-create` 链与 UI 支路按 1126 保持休眠；不删协议枚举 `AgentPresetSessionShape`。
- **放弃项**：不做旧版本兼容别名／双读；不做旧库迁移脚本；不做运行时用户可编辑 profile；不默认加载第三方可执行插件；不以假数据或 DOM 用例冒充真模型／真机读数。
- **代价**：触及多个契约面与基线测试；部分旧文档需仓外归档；父字段与协议枚举删减不可逆，需独立回滚。

## 5. 风险与缓解

| 风险 | 触发 | 影响 | 检测／缓解 |
| --- | --- | --- | --- |
| 服务改名／描述符漏迁移 | `skillPackages` 或 `inject` 漏改 | 插件 `plugin_failed`／PENDING，测试面红 | 全仓 grep 0 残留；真内核装配用例；`check-package-boundaries`；`typecheck` |
| 运行调度拆层回归 | 队列位次、占用槽、确认等待、取消级联 | 既有执行器行为改变 | 迁移对照 10 条＋保留既有 executor 行为测试；`AGENT_QUEUE_LIMIT` 默认 1／3 等价 |
| 资产→Skill 摘除打红硬断 | 硬编码 15／37／32、词表闸门、冒烟计数 | 测试与启动冒烟失败 | 同批重签计数与门禁；逐项改前→改后读数；`npm test`／smoke 复跑 |
| 红线删减不彻底或越界 | 父字段残留／旧库 v7／协议旧语种 | 编译红或残留假实现 | 逐项独立提交边界；grep 断言；schema 列／索引负向断言；旧库隔离重建用例 |
| 文档清理断链／口径漂移 | 删除旧稿后索引、链接、脚本仍指向 | `check:docs` 或 `check:doc-refs` 红 | 重建 `docs/README.md`；归档清单；全量门禁；`check-news-copy` 空目录兼容 |
| 预算提示被误当强制点 | UI 禁用提交或用估算拒运行 | 违反「仅提示」 | 提交按钮断言不禁用；`longTaskBudgetProblem` 只有 2 处调用；`exit_plan_mode` 预检回归 |
| 结论字段挤占事件预算／伪造结论 | 无上限、回填台账时编造 | 事件超限或假摘要 | `MAX_UNIT_CONCLUSION_CHARS = 200`；空串／空白不落键；续跑回填不带 `conclusion`；DOM 无结论不占位 |
| 清理过度误删有效历史 | 归档范围划错 | 失去审计证据 | 只归档旧代冲突稿；保留 1114／1115／1117／1118／1126／1119 与 schema／契约；归档逐件 md5 清单；git 历史可回溯 |

## 6. 未决事项

- 无阻塞本批的设计未决项；`Q-01`…`Q-13` 已按推荐默认进入实施。
- 后续批次：B4a（4 枚空槽、`ctx.policy`、可选 `ctx.workflows`／`ctx.modelAdapters`）与 B4b（第三方可执行插件）仍按 1119 维持「另行取号／单独授权」；B5（telemetry、LT-14、真机全臂）依赖用户提供真实端点，未执行前不写通过。
- 归档路径以本机实测为准，记录在[方案验收](1127-AI-Harness目标态重塑与桌面落地-方案验收.md) §3；若仓外归档目录不可携带，可凭 git 历史＋归档清单重建。
