# 领域预设规范

> 本规范定义 SoForge Harness 里**领域预设（domain preset）**这一类资产应如何声明、装载、执行与验收。
> 术语对齐：产品文案与设置中心现称该概念为「Agent 预设」（说明性名词＝专项能力智能体，见
> [DESIGN-AGENTS-SKILLS](DESIGN-AGENTS-SKILLS.md) 的术语提示），本规范用「领域预设」指同一事物，
> 用「目录技能」指 1117 之后承接原「子智能体」语义的技能包形态（**［2026-12-17 第三轮按 D-19 补充］** 该词自此不再是一级名词：那批对象规范称**资产智能体**，塌成技能后称**角色技能**，对照表见[需求清单](02-需求/1117-子智能体维度退场与预设目录化/1117-子智能体维度退场与预设目录化-需求清单.md) §9；本文其余各节沿用此轴）。
> 与代码冲突时以代码为准，并同批修正本文；字段与契约的事实源仍是 [CONTRACTS](CONTRACTS.md) 与
> `packages/harness-protocol`。
> **本规范的定位是一次反转**：自 1087 I-09 起，`packages/harness-agent/agents/*/AGENT.md` 被定位为
> 「代码的镜像，不是事实源」（见 [AI-CONSTRAINTS](AI-CONSTRAINTS.md) 引言）。1117 之后，预设的**声明面**
> 回到目录包，镜像定位仅对历史批次文档成立。本批需求与裁定见
> [1117 需求清单](02-需求/1117-子智能体维度退场与预设目录化/1117-子智能体维度退场与预设目录化-需求清单.md)。

## 1. 效力与射程

| 项 | 口径 |
| --- | --- |
| 效力层级 | L4 专项规范，与 [AI-CONSTRAINTS](AI-CONSTRAINTS.md) 并列；与 [ARCHITECTURE](ARCHITECTURE.md) 的分层描述冲突时，分层归后者、预设形状归本文 |
| 适用于 | 预设目录包（`AGENT.md` ＋ 派生声明）、目录技能包中被用作角色说明的那批、以及所有「一次一个角色完成一项交付」的运行链 |
| 不适用于 | 编码代理用的 `.agents/skills/**`（另一套东西）、图像工具与 ComfyUI 工作流**自身的实现契约**（本文只在 §17 规定预设与技能如何**引用**工具，不定义工具怎么实现）、纯 UI 组件规范（[DESIGN](DESIGN.md)） |
| 与门禁的关系 | 本文的每条「必须」都要有一个机检或判据承接；无承接的一律标「人工核」并在 §14 登记，不得默默当作已强制 |
| 变更纪律 | 新增必填面＝需同步改装载器与门禁；删除字段＝本规范只对 1117 的互调族开过一次减项例外（[方案评估](02-需求/1117-子智能体维度退场与预设目录化/1117-子智能体维度退场与预设目录化-方案评估.md) 的 E-01），此后仍按「只增」执行 |

## 2. 预设组成

一枚预设由四类信息构成，**只有前两类写在包内**，后两类是派生量：

| 类别 | 内容 | 声明位置 | 可否手写 |
| --- | --- | --- | --- |
| 身份 | `id`／`name`／`version`／`package`／`plugin` | 包 frontmatter（沿用 `packages/harness-skill/src/skill-fs.ts :: SKILL_FRONTMATTER_KEYS` 的标量形制） | 可，且必填 |
| 控制流 | `steps`（每步 `key`／`kind`／`skill?`／`responsibility?`／`optional?`）、`longTask` 覆写位、`readScope`、`progressMode` | 包内正文的「执行计划」节 ＋ frontmatter 标量 | 可，且是**唯一**控制流声明面 |
| 派生：能力面 | `skillScope`、`skillBindings`、`toolWhitelist`、`responsibilities` | 由装载器按 `steps` 算出（旧路径是 `packages/harness-agent/src/preset.ts :: composePreset`） | **禁**（写即红） |
| 派生：展示面 | 卡片计数、座位列表项、会话形态徽标 | 从描述符读出 | **禁**（写即红） |

被 1117 删除的组成项（不得在新包里以任何别名复活）：可调集覆写、族禁集、分组归属、`dispatch` 类工具绑定。

## 3. 装载与信任（运行期真读盘）

预设不再是编译期清单的一部分，而是**继技能之后第二个运行期装载例外**。装载形制照抄技能层已验证的那套：

| 项 | 口径 |
| --- | --- |
| 三根布局 | `project`（随仓库／资源目录）／`custom`（工作项目录内）／`user`（用户级），键名与语义同 `packages/harness-skill/src/skill-fs.ts :: SKILL_ROOT_NAMES`；每根下一枚预设一个目录，目录内一份声明件 |
| 根解析 | **必须**随应用资源目录解析，不得取 `process.cwd()`（现状缺陷：`host/src/main/harness-plugins.ts` 的 skill 根三支都建在 `process.cwd()` 上，`scanSkillRoot` 在缺根时静默返回空数组）。这是打包态「装了但什么都没读到」的根因，见[方案评估](02-需求/1117-子智能体维度退场与预设目录化/1117-子智能体维度退场与预设目录化-方案评估.md) §2 的 C-5 与 [实施方案](02-需求/1117-子智能体维度退场与预设目录化/1117-子智能体维度退场与预设目录化-实施方案.md) I-13（§16 只写形态局限，不写这条根因） |
| 扫描与哈希 | 目录级 `sha256` 包哈希（同 `hashPackage` 形制）；符号链接条目拒绝（同 `isSymlinkEntry`） |
| 内置包默认态 | 随产品发布的那批默认启用、默认受信 |
| 用户自带包默认态 | **默认停用**；首次启用需信任确认；启停与信任态落 `userData` 侧的状态文件，不进数据库（沿用 `packages/harness-skill/src/skill-provider.ts :: LoadedSkillPackage` 那条链的形状：状态文件损坏时回落默认＝fail closed） |
| 断件行为 | **已裁定丙**（2026-12-17 收口修订，[需求清单](02-需求/1117-子智能体维度退场与预设目录化/1117-子智能体维度退场与预设目录化-需求清单.md) §5.1 的 D-13；选项原文见同文件 §5.2 的 OPEN-01）。口径与本规范原先暂写的一致并已定稿：包缺失／解析失败**不**导致整应用不可用，而是仅该预设不可用 ＋ **启动对账日志**逐条点名（扫到几枚、缺哪枚、失败原因），并在座位面把不可用原因显式呈现（承载位＝`packages/harness-protocol/src/index.ts :: AgentPresetDescriptor` 的 `unavailableReason`，该键此前有键无生产者）。要求「硬失败」的理由（装载失败不该被静默吞掉）由对账日志承担，而非由启动中断承担 |
| 解析失败面 | 未知 frontmatter 键、重复键、非 `key: value` 行 ⇒ 该包判为无效（与技能层同一判据），无效包不进入在册集合，不「部分生效」 |

## 4. 技能绑定与计数

预设不绑工具，预设**绑技能**；工具只经技能或显式步骤进入。由此推出两条可数判据：

| 判据 | 定义 |
| --- | --- |
| 技能数 | `skillScope` 去重后的条目数，等于卡片第三计数轴的显示值（[前端对接文档](02-需求/1117-子智能体维度退场与预设目录化/1117-子智能体维度退场与预设目录化-前端对接文档.md) FE-03） |
| 绑定一致性 | `skillBindings` 的每个条目都必须在 `steps` 里被点名至少一次；出现「绑定了但计划里没有」或「计划里有但没绑」都判红 |

## 5. 声明唯一性与词表分工

一枚预设的每一项语义**只有一处声明**；派生量禁止二次声明（§2 第三行）。唯一的例外是领域词表：

| 载体 | 用途 | 约束 |
| --- | --- | --- |
| 代码常量（`packages/harness-agent/src/identity.ts` 的 `*_FIELDS` 一族） | 结构化产出校验、路由关键词、字段顺序 | 真值源；不随目录化搬走（本批裁定：词表不目录化，因为 frontmatter 是标量闭集且刻意不引入 YAML 解析） |
| 包内正文的字段清单 | 给模型与人读的散文说明 | 必须与常量条目数一致（对账锁，见 §14），条目名可近义但不得少项。**该锁只比条数**：条目名写错、同义改写、取值口径缺失都不会让它红——运行期目录包不过内置技能那道闸，盖不到的四类缺口逐条见[方案评估](02-需求/1117-子智能体维度退场与预设目录化/1117-子智能体维度退场与预设目录化-方案评估.md) §3.4 末「S-A 的无机检面」表 |

一句话：**常量是给机器用的，正文是给人读的**，二者同义不同用。任何第三处声明（卡片副标题里再抄一遍字段、界面语文案里再列一遍）都按缺陷处理。〔本句原写作「六语文案」：界面词条自 1118 批起只有 `zh-CN`／`en-US`／`ko-KR` 三语，「六语」于 2026-12-19 是过期口径，原字面保留供对照〕

## 6. 协同：目录技能接力，不是角色互调

1117 之后系统里**不存在**「角色 A 在运行中调起角色 B」。协同只有两种合法形态：

| 形态 | 做法 | 适用 |
| --- | --- | --- |
| 用户换座位接力 | 上一角色把产物写进工作区约定路径（§10）→ 用户切换预设 → 下一角色用工作区读工具（§8 的 `readScope`）读回 | 需要独立上下文、结构化产出、独立授权的跨角色工作 |
| 目录技能承担角色知识 | 原「资产型角色」以技能包形式提供字段语义与写法约束，由在场角色在自己的一次运行内产出 | 不需要独立运行的知识、风格、字段约定 |

协同**不留运行痕迹**：没有父子运行归因、没有级联取消、没有子运行终态。审计面只能回答「哪个在场角色、在哪次会话、写了哪些文件」，不能回答「这张图最初由哪个角色构思」。这是本模型的定义性特征，不是待补的缺口（[方案评估](02-需求/1117-子智能体维度退场与预设目录化/1117-子智能体维度退场与预设目录化-方案评估.md) §6 已把它记为已接受代价）。

## 7. 骨架选型

历史上 15 枚预设由 6 个工厂造出（`createVisualPreset`／`createCommercePreset`／`createMenuPreset`／`createFurniturePreset`／`createOrchestrationPreset`／`createArtistPreset`，见 `packages/harness-agent/src/presets/` 的薄转发与 `identity.ts` 记录的 `skeleton` 字段）。目录化后骨架的选型规则：

| 判定 | 选择 |
| --- | --- |
| 产出是「一次一个稳定字段形状的条目」 | 视觉族骨架（分比例、重提示词，轻落盘） |
| 产出是「成套结构化清单」（详情／卖点／菜单／空间方案） | 对应领域的结构化骨架（电商／菜单／空间） |
| 产出是「多步推进且要落盘的正文」 | 编排族骨架（带 `longTask` 覆写位与交付单元） |
| 产出是「先给计划、等确认再执行」 | 创作族骨架（自由创建链 ＋ 确认门） |
| 以上都不合 | **不要新造骨架**：先用现有骨架 ＋ 技能组合表达；确需新骨架时另立需求，并同批改门禁的骨架闭集与用例 |

被 8 枚资产智能体塌掉后，`createVisualPreset` 的实例数下降、入参面收窄——这是目录化的顺带收益，不得反向以「保留工厂以便复用」为由留住已退场的预设身份。

## 8. 预算与上限

`longTask` 是预设级结构化覆写位，形制为 `{ maxTurns, unitChars, readScope, progressMode }`（四键皆闭集枚举／正整数／路径白名单／开关枚举；1126 立「在册预设全部声明」这条要求时的在册枚数是 15，1127 塌角色后**现读为 7 枚**：6 枚写 `{}`、`agent-novelist` 写满四键——复算命令见 [DESIGN-LONG-TASK-SPEC.md](DESIGN-LONG-TASK-SPEC.md) §2；四键闭集、默认值与上下限不变）：

| 键 | 语义 | 缺省 | 覆写规则 |
| --- | --- | --- | --- |
| `maxTurns` | 本预设单次运行的回合上限 | `24`（`DEFAULT_LONG_TASK_MAX_TURNS`，范围 1–500） | 允许**放宽与收紧**，但两个读点必须同改（同一常量／同一投影），否则出现「一处放行一处截断」 |
| `unitChars` | 单个交付单元的目标体量，用于切分与进度台账分母 | `1200`（`DEFAULT_LONG_TASK_UNIT_CHARS`，范围 1–200000） | 与 `maxTurns` 联算：`ceil(预计总量 / unitChars) ≤ maxTurns`，不满足时启动即给出「预算不足」提示而非中途截断 |
| `readScope` | 本预设可读的工作区目录白名单 | 空集 `[]`（不可读） | 只允许工作区相对路径；越界与仓外／绝对路径形制在调用边界拒（§11） |
| `progressMode` | 进度回喂开关（两值闭集 `off`／`unit`，工作树与入库态同值——复算＝`git grep -n AGENT_LONG_TASK_PROGRESS_MODES HEAD -- packages`；〔原句含第三值 `step`，随 1131 批 `R-05` 除档并随 `3b058bc` 入库，原句于 2026-12-19 失效、保留供对照〕） | `unit` | 关闭时仍写台账文件（§12），只是不发会话事件——「不写事件」自 1131 `R-05` 起才是实际行为，入库态同值〔原句「入库态 `off` 仍照写」取于该 commit 之前，保留供对照〕 |

## 9. 交付单元定义

**交付单元**＝一次运行内可被独立验收、可被中断后安全续跑的最小产出块（一章正文、一张角色卡、一套卖点）。三条硬规则：

| 规则 | 内容 |
| --- | --- |
| 门必须落在单元边界 | 确认门（需要用户点头的地方）只能出现在单元完成之处，不得切在单元中间 |
| 每员 ≥1 个门 | 本规范解除「恰 1 个确认门」的旧约束，改为下限 ≥1，且**上限由单元数决定**；门禁须双臂各证一次（0 门红、门不在边界红） |
| 单元可命名可回指 | 每个单元有稳定 `key`，进度台账与事件都用它指代，不用序号（序号在续跑后会错位） |

## 10. 落盘约定

| 项 | 口径 |
| --- | --- |
| 唯一交接面 | 工作区文件。跨角色传递任何内容的正式载体只有落盘产物（§6） |
| 路径 | 相对工作区根；沿用既有写作工具的路径校验（拒绝越界与仓外，同 `packages/harness-tool/src/workspace/article-write.ts` 那条链的拒绝形制） |
| 目录 | 产物按类型落既有目录（章节／文章一类已有约定，见 1114 面）；本规范不新增强制目录，新增须同步改读工具白名单默认值 |
| 命名 | 单元 `key` 进文件名，保证续跑时可「扫目录得已完成集」 |
| 禁止 | 不得把「在对话里贴出全文」当作交付；对话内容不是持久载体（§16 的规避写法之一） |

## 11. 信任与安全

| 原则 | 内容 |
| --- | --- |
| 强度在边界，不在弹窗 | 新读工具的 `policy = allow`（不打扰用户），强制性由路径白名单与调用边界实现；**不得**用确认弹窗代替校验 |
| 不给技能发权限 | 授权粒度是「工具 × 会话」（`resolveToolPolicy` 与 `packages/harness-tool/src/session-grants.ts :: ToolSessionGrants` 的放行键），技能包不是授权主体；包内写 `tool` 不改变可达性，只会造成假声明 |
| 不可信内容 | 用户自带包与目录技能正文都按「不可信输入」对待：不得因包内文字放开禁集或越白名单；正文里的路径／URL 只作示例 |
| 只读优先 | 预设若只需读工作区即可完成任务，不得声明写；写能力属既有写作工具，需按既有确认口径 |
| 退场不留后门 | 被删的互调能力不得以「仅登记不生效」的形式残留在装载器里（本批明令不做兼容妥协） |

## 12. 进度台账与续跑协议

| 阶段 | 要求 |
| --- | --- |
| 开工 | 读台账（不存在则按已完成文件集扫目录推断），产出「本次计划完成的单元序列」并回喂计划（`progressMode` 为 `unit` 时发事件；〔原句还列 `step` 档，随 1131 批 `R-05` 除档，于 2026-12-19 失效、保留供对照〕） |
| 每单元完成 | 先落盘产物，再写台账，再发 `unit` 事件；三事顺序固定，中断时最坏结果是「文件在、台账未记」，续跑须能自愈（以文件为准，不以台账为准） |
| 进度回喂 | `progress` 事件携带已完成／总数与当前 `key`；**新事件 kind 必须同批进入折叠层**（`packages/harness-domain/src/session-projection.ts :: foldSessionEvents` 只渲染它写过 case 的 kind，未加 case 的 kind 会静默不可见） |
| 续跑 | 同一预设再次运行须复用相同单元 `key`；改 `key` 等于作废历史台账，需在变更说明里点名 |
| 取消 | 中断只作用本会话在途运行，不存在父子级联（§6） |

## 13. 失败与降级

| 失败 | 处理 | 禁止 |
| --- | --- | --- |
| 包缺失／损坏 | 该预设不可用 ＋ 对账日志点名 ＋ 座位面呈现原因（§3） | 不得让整个列表消失或退化成「空态＝没有预设」 |
| 根不可达 | 错误态并打印解析出的根路径读数 | 不得静默按 0 枚继续（与 §3 的根解析条目配对） |
| 预算不足（§8 联算不成立） | 启动即提示，建议拆单元或调 `maxTurns` | 不得中途截断已开始的单元 |
| 读越白名单 | 调用边界拒，回执写明被拒路径与允许范围 | 不得降级成「只读一半」 |
| 写产物失败 | 该单元判未完成，台账不记，重试同一 `key` | 不得先记台账再写文件 |
| 模型未按单元产出 | 计为单元未完成，进入重试；连续失败按既有终态规则收口 | 不得把「贴了半段正文」当作完成 |

## 14. 交付清单形状与闸门验收

一次交付对外呈现为**清单**而非长篇正文，形状固定为：

```
交付清单 = [ { unitKey, 产物路径, 状态, 一句话结论 } ]
```

| 项 | 口径 |
| --- | --- |
| 状态枚举 | `done`／`skipped`／`failed`（可加原因字段），不得出现「进行中」混进终态清单 |
| 一句话结论 | 面向人的摘要，不复述产物内容（§16） |
| 承接门禁 | 包枚数与清单的等式、派生槽禁手写、`MAX_LINES` 上限、字段清单条目数对账（§5）、门上下限双臂、事件折叠 case 在场性 |
| 人工核项 | 断件行为的用户体验、用户自带包的信任确认文案、骨架选型是否被绕过——本规范**不**假装这三条有机检。**另加一条**：运行期目录包的**内容级**检查（分节齐全、正文行数、`id`↔目录名、正文清单的语义正确性）在 §14「新门禁的接线」那条落码之前一律属人工核，缺口逐条见[方案评估](02-需求/1117-子智能体维度退场与预设目录化/1117-子智能体维度退场与预设目录化-方案评估.md) §3.4 末「S-A 的无机检面」表；不得把「内置技能那道闸」当作它们的承接 |
| 新门禁的接线 | 本文任何新增判据都必须接到既有最少门禁组并被跑到一次红证，未接线的判据视作未存在（不得只写进文档） |

## 15. 模板与示例

以下为最小可用示例。本规范**不提供物理模板目录**：仓内门禁按「清单 ↔ 目录互为全集」判定，多出一个模板目录会当场红，因此示例只以文内一节存在。

```markdown
---
kind: preset
id: agent-<short>
name: <显示名>
version: 1
package: agent-<short>
plugin: agent-<short>
skills: [<skill-id>]        # 派生量，装载时以 steps 为准；手写不一致即红
tools: []                   # 派生量，禁手写
responsibilities: []        # 派生量，禁手写
longTask:
  maxTurns: 18
  unitChars: 1200
  readScope: [outputs/articles]
  progressMode: unit
---

## 1. 角色与目标
## 2. 职责
## 3. 边界
## 4. 输入
## 5. 执行计划        # 唯一控制流声明面：每步 key / kind / skill? / responsibility? / optional?
## 6. 领域词表与比例   # 与代码常量条目数一致（本规范 §5 声明唯一性与词表分工）
## 7. 产出与失败       # 交付单元 key、落盘路径、失败口径（本规范 §13 失败与降级）
## 8. 系统提示词
## 9. 不变量
## 10. 不在本文件定义
```

写作规则：分节标题沿用既有门禁的必填节名（改动需同步改门禁）；正文不写「尽量／酌情／视情况／适当」一类弱约束词；示例数据必须能被 §8 的联算验算。

## 16. 已知局限（承不住的能力与规避写法）

目录技能**装不下**三件事，这不是实现待补，而是形态边界（证据见 [方案评估](02-需求/1117-子智能体维度退场与预设目录化/1117-子智能体维度退场与预设目录化-方案评估.md) §2 与 §6）：

| 承不住 | 原因 | 规范层面的规避写法 |
| --- | --- | --- |
| 独立上下文 | 装载产物只有正文文本，正文注入**在场角色**的会话，没有自己的 messages／模型／系统提示 | 需要独立上下文的工作必须做成在册预设，由用户换座位接力（§6）；不得指望技能「另开一炉」 |
| 结构化产出 | 技能没有输出模式与字段声明处，结构化字段只存在于预设（§2、§5） | 需要稳定字段形状的交付由在场预设执行；技能只提供语义与写法 |
| 独立授权 | 放行键是「工具 × 会话」，技能包不是授权主体（§11） | 一切强度落调用边界与 `readScope` 白名单；不给技能发权限，只让它使用宿主已有的权限 |

三条通用规避写法（写在任何一份预设与技能文档里都成立）：

| 编号 | 写法 |
| --- | --- |
| L-1 | **一次一个角色**：单次运行只服务一个在场预设；需要别的角色视角时，把该视角写成本轮的一个交付单元，而不是调起别人 |
| L-2 | **产物落盘**：跨轮与跨角色的信息一律走工作区文件（§10），对话不是载体 |
| L-3 | **不在对话里复述**：产物全文落盘后，对话只给交付清单与一句话结论（§14）；复述会同时造成上下文吃穿与「到底哪份是准」的双写问题 |

## 17. 工具与工作流（第三轮按 D-20 新增）

> 用户原话（逐字，[需求清单](02-需求/1117-子智能体维度退场与预设目录化/1117-子智能体维度退场与预设目录化-需求清单.md) §1.1 表内序号 19 那条，登记为 D-20）：「工具是ComfyUI作为API服务调用时的工作流json，这是绘图/生图的基础工具能力（这里后期需要拓展，需要留足扩展空间，目前的生图全部使用Qwen，后期需要支持z-image等更多的基础生图工作流，工具管理页和工作流页联动。）」本节把这句话变成可执行、可判的口径；其中「工具管理页和工作流页联动」**不属本批**（→ §17.4）。

### 17.1 定义与两条轴的分工

| 术语 | 定义（本规范的口径） | 不是什么 |
| --- | --- | --- |
| **工具**（生图／绘图能力工具） | **一次对 ComfyUI 作为 API 服务的调用**：入参注入一份工作流 JSON，POST 给 ComfyUI，取回产物。工具 id 是**稳定契约面**（授权、绑定表、界面回显都以它为准） | 不是一个 UI 分组词；不是模型名；不是文件名 |
| **工作流**（工作流 JSON） | 工具的**实现体形状**＝那份被编译／被填充的 ComfyUI 图。它可以整张替换、可以有多个后端变体，替换它**不改变工具 id 的含义** | 不是用户可寻址的第二套「能力」；不与工具并列成两轴 |
| **模板标识** | 仓内对「编译到哪张图」的**闭集**别名（`packages/harness-workflow/src/workflows.ts :: WorkflowTemplateId`） | 不是文件名；渲染层不得硬编码它（既有纪律：1092 规则 8，见 `apps/desktop/src/renderer/src/components/settings/SettingsWorkflowsPanel.tsx` 引言注） |
| **后端**（Qwen / z-image 一类） | 承载工作流 JSON 的**出图引擎与其模型版本**，属实现细节 | 不是工具；不是预设声明字段可引用的对象 |

一句话：**工具是名字，工作流是形状，后端是实现。** 三者各自可替换，本批之后仍然只有「工具 id」允许出现在预设与技能的声明面。

### 17.2 现盘证据（我 2026-12-18 现读，落码批须按新 HEAD 复算）

| 面 | 实物 |
| --- | --- |
| 工具 id 闭集 | `packages/harness-tool/src/tool-ids.ts :: IMAGE_TOOL_IDS` 四枚：`image.t2i`／`image.edit`／`image.archive`／`image.custom` |
| 模板 id 闭集 | `packages/harness-workflow/src/workflows.ts :: WorkflowTemplateId` ＝ `'t2i' \| 'edit' \| 'archive'`（三枚），另有 `SingleStageTemplateId = Exclude<WorkflowTemplateId, 'archive'>` |
| 绑定表 | 同文件 `TOOL_WORKFLOW_TEMPLATES: Record<ImageToolId, WorkflowTemplateId \| null>` ＝ t2i→`t2i`、edit→`edit`、archive→`archive`、**custom→显式 `null`**。该表上方注释逐字为「AC-21：**全仓唯一定义处**，四条键必须齐备、不允许缺键」与「`image.custom` 的值是 `null`，含义是**显式「无静态模板」**」；渲染侧同义注释见 `SettingsWorkflowsPanel.tsx` 的「image.custom 的值是显式 null，不是漏配」 |
| 模板实物 | `packages/harness-workflow/templates/` 恰三份：`qwen-image-2.1-t2i.json`／`qwen-image-2.1-edit.json`／`qwen-image-2.1-character.json`，经 `import … with { type: 'json' }` 静态内联 |
| 取键链 | 同文件 `resolveWorkflowTemplate(toolId, variantKey)` 与其注：**「现状把两者当一根轴用」**，取键链固定为「技能 → 工具（`packages/harness-skill/src/skill-specs.ts :: skillToolId`，唯一映射）→ 模板」；缺键与变体键错配都是 `throw`（fail closed），「按变体分叉取模板属批次 5 的入参化」 |
| 内置技能条数 | `packages/harness-skill/src/skill-specs.ts :: BUILTIN_SKILL_SPECS` 我现读**三条**（`t2i`／`edit`／`archive`，`BuiltinSkillId` 是同三枚的闭集），每条各带一枚 `toolId`（`IMAGE_TOOL_IDS.t2i`／`.edit`／`.archive`）⇒「技能→工具」这张表就是内置技能词表本身；反向读法在同文件 `skillIdOfTool`（其注释逐字：「`skillToolId` 同一张声明表的反向读法」）。**`image.custom` 没有对应内置技能**（`custom-*` 是一族，注释自证反查返回 `undefined` 由调用方 fail closed） |
| 设置页两面 | `SettingsToolsPanel.tsx`（我现读 24 行，是 1109 之后转挂 `SettingsSkillsPanel` 的薄壳）与 `SettingsWorkflowsPanel.tsx`（我现读 82 行，只读两列表：`IMAGE_TOOL_IDS` × `TOOL_WORKFLOW_TEMPLATES`，**零写入口、零上传控件**） |
| ComfyUI 服务面 | 端点经配置下发：`apps/desktop/src/renderer/src/runtime/services/app-config.ts` 的 `sfConfig()?.comfy` 分支给出 `attachEndpoint`／`managedPort`（键形制 `comfy.endpoint`），另有 `comfyViewUrl` 一类只读回显键——工具调用走的是**远端／本机 ComfyUI 服务**，不是本地模型权重 |

**「目前的生图全部使用 Qwen」的现盘含义与限度**：三枚模板文件名皆以 `qwen-image-2.1-` 起头，故"全部"在**模板层**成立；但 `qwen` 同时是 LLM 会话模型轴的词形（`apps/desktop/src/shared/model-presets.ts`／`model-brand.ts`），两条轴**不得混称**——本节的后端轴只指出图引擎侧。「后期需要支持 z-image」我现扫为**尚未存在**：全仓 `.ts/.tsx/.mjs/.json/.md` 自扫中 `z-?image` 只命中本批自己写的两份文档（需求清单与本件），代码与界面语词条 0 命中（该 0 命中是 1117 批的现扫读数、非本轮复算；本句原写作「代码与六语」＝当时的本地化面，1118 起只有 `zh-CN`／`en-US`／`ko-KR` 三语，字面于 2026-12-19 更正），故它是待支持项而非现盘事实（登记为外延，见 §17.4）。

### 17.3 留足扩展空间的形制规定（规范性，可判）

新增一枚出图后端（z-image 及以后）时，**允许改动**与**禁止改动**的清单如下。这条是本节的全部目的一：把「以后还要加后端」写成一条不需要回头改预设的通路。

| 允许改（后端扩展的正常落点） | 禁止改（改到这里即说明形制被破坏） |
| --- | --- |
| 新增模板 JSON（`packages/harness-workflow/templates/`） | 预设目录包的 frontmatter／声明节（本文 §2、§5、§15）——**不得为换后端而新增或修改任何预设声明字段** |
| `WorkflowTemplateId` 扩一枚闭集取值 | 角色技能包的 `skillScope`／正文清单条目（§5 的语义与后端无关） |
| `TOOL_WORKFLOW_TEMPLATES` 改为「后端 × 工具 → 模板」的二维表，或与之等价的解析函数 | 工具 id 本身与 `IMAGE_TOOL_IDS` 的四枚语义（`image.t2i` 等是契约名，不是 Qwen 的别名） |
| `staticWorkflowOf` 的模板索引与 `prepareWorkflow` 的取图腿（「把声明变成图」的唯一入口，1087 I-05 不变量） | 渲染层写死的模板名／文件名（1092 规则 8；`SettingsWorkflowsPanel.tsx` 的单元格只回显绑定表的值） |
| 授权与配额面按「工具 × 会话」粒度补充（§11） | 界面语里"工具"一类词条的语义（工具 id 回显走 `settings-mono`，不随后端更名；〔原字面「六语」＝1118 前口径，现只有三语〕） |

因此预设与技能引用工具／工作流的**唯一允许形制**是：**出现工具 id，且只出现工具 id**。三条（本节不给它们另立编号集——`P-`／`W-` 等前缀在本仓其它文档已各有他轴，另立会让跨文指代含糊；引用请用「规范 §17.3 第 n 条」）：

| 序 | 规定 | 现盘依据与判据 |
| --- | --- | --- |
| ① | 预设声明面若要指明出图能力，写 `tool: image.<name>`（内置技能词表那枚 `toolId` 的取值域），**不写**后端名、模型名、模板文件名、模板 id | §5 声明唯一性与词表分工；`skillToolId` 是「技能→工具」唯一映射处 |
| ② | 1117 塌下来的 8 枚**角色技能刻意省略 `tool`**（已裁定 D-15 甲），因此它们**不声称**任何出图能力 | 证据与射程差见 §17.5；判据见[方案验收](02-需求/1117-子智能体维度退场与预设目录化/1117-子智能体维度退场与预设目录化-方案验收.md) AC-08 |
| ③ | 后端的选择属**运行期与配置面**（ComfyUI 端点、模型池），不属预设内容面；用户自带预设**无权**指定后端 | §11 授权粒度是工具 × 会话；§3 装载与信任 |

**本节不新增任何门禁**，且必须写清缺口：「预设声明里出现后端名／模板文件名」目前**没有任何闸门拦截**（`checkSkillDocs` 只扫内置技能目录，见[方案评估](02-需求/1117-子智能体维度退场与预设目录化/1117-子智能体维度退场与预设目录化-方案评估.md) §2 的 C-4 与 §3.4 的无机检面）。故 §17.3 的三条一律属**人工核项**，已按 §14 的「新门禁的接线」登记：要升为机检，须先立一条能跑到红的接线判据并回登[实施方案](02-需求/1117-子智能体维度退场与预设目录化/1117-子智能体维度退场与预设目录化-实施方案.md) §5，不得只在本节声明。

### 17.4 工具管理页 ↔ 工作流页的联动（本批不做，外延登记）

用户原话里「工具管理页和工作流页联动」这一诉求，本批**只定义、不实现**，理由全部是现读事实：

| 缺口 | 现盘证据 | 联动批要做的事 |
| --- | --- | --- |
| 工作流页是只读回显，没有可联动的写侧 | `SettingsWorkflowsPanel.tsx` 全页零写入口（其引言注原句「全页零写入口、零上传控件」）；`settings.workflows.keyError` 那枚词条**零读者**（该注自证） | 需要自己的工作流定义／编辑面与校验，这是新能力，不是给现有只读表加一列 |
| 工具页现只是薄壳 | `SettingsToolsPanel.tsx` 我现读 24 行，只转挂 `SettingsSkillsPanel`（1109 之后形制） | 「工具详情」「后端」一类列在三语无对应键（同注原写作「三列在六语里没有对应键」＝1117 时点的本地化面，1118 起只有三语；键的在册性属该批现扫、本行不作本轮复算） |
| 取键链是一根轴 | `resolveWorkflowTemplate` 的注自陈「现状把两者当一根轴用」，且「按变体分叉取模板属批次 5 的入参化」 | 后端轴入参化是**前置**，否则联动页会把「Qwen」钉进界面 |
| 与 1117 的作用面冲突 | 1109／1117 已把「技能管理」「工具管理」两槽职责钉死（本批还要把目录包段整段搬页，→ FE-05、D-14）；同批再改面板归属会把窗口期叠成不可归因 | 应在 1117 收口、面板归属稳定之后再动 |

登记去处：另立需求号执行。**该行的时点与现态要分开读**——我 2026-12-17 写本句时现扫 `docs/02-需求/` 最大号是 1117、1118 在目录面与台账面 0 命中，那只是取数那一刻；2026-12-18 现读 **1118 已建成五件套目录**（`docs/02-需求/1118-三语适配收敛/`，当时仍是未跟踪态），故「1118 在目录面 0 命中」自此不可照抄。**下一号的取法**：编号每轮现扫，别沿用任何写在本行的数——复算＝对 `docs/02-需求/` 目录名与 `docs/REQUIREMENTS.md` 台账取四位数编号（本仓门禁接受的形制是 `\d{4}[a-z]?`）的最大值再 +1，并逐候选跑 `git ls-files`／目录存在性两问确认空置。本批（1117）仍**只登记、不建目录、不写五件套**（→ 需求清单 §6.2 的非目标行与实施方案 §7.1 的偏差-8）；该「不建目录」约束由用户派工面重申，取新号须先回报候选号与算式。

### 17.5 与 D-15 的口径调和（两条同时成立）

D-15 裁定「8 枚角色技能的 frontmatter **省略 `tool`**」，D-20 说「工具是绘图／生图的基础工具能力」。二者射程不同，不冲突：

| 说法 | 射程 | 为什么不构成矛盾 |
| --- | --- | --- |
| 「角色技能不指工具」（D-15 甲） | 只约束 1117 塌成技能的那 8 枚**资产智能体**说明书 | 它们承接的是**写法与领域口径**（角色卡怎么写、字段有哪些），不是执行能力；`skill-fs.ts :: validateFrontmatter` 里 `tool` 既不必填也不比对注册表（→ C-3），省略它零破面，写上它反而造出一条无人校验的假声明 |
| 「工具是生图的基础能力」（D-20） | 指**在册预设经内置技能词表**走的那条执行链（`BUILTIN_SKILL_SPECS` 带 `toolId` 的条目 → `skillToolId` → `TOOL_WORKFLOW_TEMPLATES` → ComfyUI） | 这条链的载体始终是**在场预设 ＋ 内置技能**，与被塌掉的 8 枚无关；塌掉它们不会移走任何出图能力 |
| 合起来读 | 1117 之后，「想要出图」的正确写法是：坐到持有出图链的在册预设上，让角色技能只提供领域口径；**不是**给角色技能补一个 `tool: image.t2i` | 这也正是[方案评估](02-需求/1117-子智能体维度退场与预设目录化/1117-子智能体维度退场与预设目录化-方案评估.md) §3.4 否决 S-B 的理由：写 `tool: image.t2i` 不改变可达性，只制造绿而假的声明（→ §16 的「独立授权」行仍然成立，技能不是授权主体） |

因此界面上不得给角色技能画出「可出图」的暗示（图标、副标题、按钮文案），该禁忌与判据见[前端对接文档](02-需求/1117-子智能体维度退场与预设目录化/1117-子智能体维度退场与预设目录化-前端对接文档.md) §6 的 FE-T-1。

## 18. 名词轴与目录包形制（第五轮按 1117 D-19 收口为现行标准）

本节把 1117 期间由用户裁定的两条**长期标准**从需求文档抬进规范正文：① 名词轴（需求清单 D-19）；② 预设目录化包的最小形制（§2 预设组成 ＋ §3 装载与信任 ＋ §5 声明唯一性的收束读法）。本节**不改写** §1…§17 的任何口径，只做两件事：把「智能体」这个词钉死，把「一枚目录包必须有什么」收成一份可复算清单。**效力说明**：§18.2 的形制里凡落码未齐者已逐行标「未落码」，标了的那行是**目标标准**，不得被读成现状；现状一律按当轮现读取数。

### 18.1 一级名词表（现行标准，冲突时以本表为准）

| 术语 | 在本仓指代 | 不得指代 | 盘上实名（我 2026-12-18 现读） |
| --- | --- | --- | --- |
| **智能体** / **Agent 预设** | 在册的**专家智能体**：可坐到座位、当轮唯一角色那一层 | 目录技能包；历史上的那 8 枚资产对象 | 词条与面板域已写「Agent 预设」（1110 更名批），共享类型 `AgentPresetDescriptor` 定义在 `apps/desktop/src/shared/ipc.ts`，座位侧派生件 `apps/desktop/src/shared/agentPresets.ts :: isRolePresetDescriptor` |
| **资产智能体** | 1117 之前那 8 枚「只出产出、从不调起他人」的对象——**历史叙述用词** | 现役任何可寻址 Agent | 词条与代码的旧名 `资产子智能体`／`subagents-*`／`settings.skills.subagent*` 仍在盘（语言档集合按 1118 收敛后的现扫目录为准，我 2026-12-18 现读三档；退场登记在需求清单 T-15／T-16，本批只登记不擅改） |
| **角色技能** / **目录技能** | 上述对象在 1117 之后的存在形态：一枚目录技能包，只给领域口径不给执行能力 | 一个可调起、可寻址的 Agent 维度 | 装载链 `packages/harness-skill/src/skill-fs.ts` ＋ 工具 `packages/harness-tool/src/skills/skill-load.ts :: SKILL_LOAD_TOOL`（运行期 id 是 `skill_load`，本规范其余处与 1117 文档面写的「`loadSkill`」指同一枚） |
| **子智能体** | **自此不是一级名词。** 只允许出现在四类位置：批次名／路径／文件名、逐字引述（带「原话／旧称／词形」标签）、术语对照行、代码标识符与词条键的字面引用 | 正文叙述、新写的界面文案、新取的标识符 | 分流判据与复算探针见[需求清单](02-需求/1117-子智能体维度退场与预设目录化/1117-子智能体维度退场与预设目录化-需求清单.md) §9 末的活探针 |

与名词轴连带的动作面：「调起」自此**不可表达**（没有那枚工具就没有那条路径，→ §6「协同：目录技能接力，不是角色互调」）。该句在代码面的时点读数：我 2026-12-18 现读工作树 `git grep -n dispatch_agent -- packages host core scripts apps/desktop/src` **0 命中**（复算即跑该命令看退出码：无命中时为 1）；改判前的历史叙述留在 HEAD，取证形如 `git show HEAD:packages/harness-agent/src/tools/dispatch-tools.ts`。

### 18.2 预设目录包的最小形制（逐面可复算）

| 面 | 标准（必须） | 怎么复算 | 1117 落码进度（2026-12-18 现读） |
| --- | --- | --- | --- |
| 目录形状 | 一枚预设在盘上是一个目录，内含 `AGENT.md` 与它引用的技能／资源；根集与解析口径归 §3，安装态与 dev 态不同根归 §10 | 对装载器实际扫描的根跑目录枚数读数（`packages/harness-agent/agents/` 的枚数不写入本文；复算＝`ls packages/harness-agent/agents \| wc -l`） | 目录**自 1087 起就在盘**，本批改的是**声明面效力**（I-05…I-13 未落码）〔本列原写作「现读 15 枚目录」＝1117 落码前口径，1127 塌角色后为 7 枚，于 2026-12-19 更正、原句保留供对照〕 |
| 声明唯一性 | `steps` 是唯一控制流声明面；派生集（工具、技能、可调范围）不得在包内重述；`inputModes` 一类旧键出现即缺陷 | §5 的等式锁 ＋ AC-10／AC-11（[方案验收](02-需求/1117-子智能体维度退场与预设目录化/1117-子智能体维度退场与预设目录化-方案验收.md) §2） | **未落码**：装载器仍与编译期清单并存，本节写的是终态判据 |
| 字段清单对账 | 正文「领域词表与比例」条目数 == 对应 `*_FIELDS` 常量条目数 | `scripts/check-agent-keywords.mjs` 与该批对账锁（→ AC-09）。**该锁只比条数不比字面**，能力边界见方案评估 §3.4 末表 | 锁在盘，语义未扩（I-07 未落码） |
| 与技能的绑定 | 预设只**引用**技能 id 与工具 id，不写后端名／模板名 | §17.3 三条引用形制 ＋ AC-36 ④（人工对读，无机检承接，已在 §17.3 末行按 §14 登记） | 规范面已闭（§17），机检面**永久属人工核**除非另立门禁 |
| 身份归属 | 预设的**插件身份**与它的座位身份是两件事；摘除身份不改在册枚数的叙述须逐面写 | 装配面逐枚现读（`packages/harness-core/src/assembly.ts`、`host/src/main/harness-bundles.ts`），判据 AC-38／AC-41 | **未落码**（D-22 属第四轮新增射程，本批未动装配清单） |
| 失败与降级 | 断包／坏包只让该员不可用，不阻断启动，且界面给不可用原因 | §13 ＋ AC-14 四臂（注入臂＋真机） | **未落码**，四臂无读数 |

本节**没有**新增任何一条「必须」到 §14 之外：上表每行的承接者都已在上表第三列点名（机检件或 AC 判据），无承接的两行已明写「人工核／未落码」，与本规范 §1「与门禁的关系」条同规。

## 19. 长任务规范衔接与 vNext 归类口径（2026-12-18 新增，冲突以本节与新规范为准）

### 19.1 现行长任务规范

预设的长任务规划与执行**以 [DESIGN-LONG-TASK-SPEC.md](DESIGN-LONG-TASK-SPEC.md) 为唯一现行规范**：交付单元、预算联算、`AgentPresetDescriptor.longTask` 四键（`maxTurns`／`unitChars`／`readScope`／`progressMode`）、`read_workspace` 读取边界、`unit`／`progress` 事件与折叠、用户自定义专项预设指南与验收判据均以该文为准。本文 §8–§14 与旧 1116 的静态 `LONG_TASK_RULES` 描述与之冲突时，按新规范执行，不做老版本兼容。

现行代码落点（2026-12-18 本批）：

| 能力 | 落点 | 状态 |
| --- | --- | --- |
| 策略类型与默认值 | `packages/harness-protocol/src/index.ts` 的 `AgentLongTaskPolicy`／`AgentPresetDescriptor.longTask`；`packages/harness-agent/src/long-task.ts` 的 `resolveLongTaskPolicy`（默认 `maxTurns=24`／`unitChars=1200`／`readScope=[]`／`progressMode='unit'`） | 已实现 |
| 循环与提示词 | `packages/harness-agent/src/loop.ts` 的 `runAgentLoop`／`systemPromptOf`；回合上界与超限文案共用解析值；`longTaskRulesOf` 注入预算/读取/进度纪律 | 已实现 |
| 只读工作区工具 | `packages/harness-tool/src/workspace/read.ts` 的 `WORKSPACE_READ_TOOL`／`resolveWorkspaceReadPath`；`packages/harness-runtime/src/runtime.ts` 的 `readWorkspaceFile`；`host/src/main/workspace-read.ts` 的 `createWorkspaceReadPort`；`host/src/main/harness-agent-host.ts` 的 `callTool` 分支 | 已实现（`readScope` 为空不暴露、`policy: allow`、双层路径断言） |
| 进度事件折叠 | `packages/harness-domain/src/session-projection.ts` 的 `SESSION_EVENT_KINDS` 增 `unit`／`progress`，`SessionProjection.longTask` | 已实现 |
| 交付单元回报与写侧 | `packages/harness-agent/src/tools/long-task-tools.ts` 的 `REPORT_LONG_TASK_UNIT_TOOL`（`artifactPath` 可选）；`host/src/main/harness-agent-host.ts` 的 `callTool` 两支（`exit_plan_mode` 播种清单 + `report_unit` 更新）与 `persistRun` 续跑对账；`packages/harness-agent/src/loop.ts` 的 `unitTracking`/`longTaskMaxTurns`/`longTaskUnitChars` token 与规则注入 | 已实现（细化批 2：含计划提交预算预检）；残留自动产物识别、独立交付清单结论与输入框启动提示位**未实现**，见 [VERSION-NEXT-BACKLOG.md](VERSION-NEXT-BACKLOG.md) §2／§7 |
| 进度台账与续跑 | `host/src/main/workspace-long-task.ts` 的 `createWorkspaceLongTaskPort`（`.soforge/long-task/...`、产物核验、对账回写） | 已实现（细化批 2：`host/tests/main/workspace-long-task.test.ts`、`agent-long-task-ledger.test.ts`）；`artifact-missing` 下调只落台账/告警 |
| 确认门落单元边界 | `packages/harness-agent/src/long-task-gates.ts` 的 `longTaskGatePlanProblems`／`classifyLongTaskGate`；`packages/harness-agent/src/loop.ts` 水位与规则注入 | 已实现（细化批 3：`packages/harness-agent/test/long-task-gates.test.ts`、`loop.test.ts`）；与 `write_article` 逐文件 `ask` 兼容口径见规范 §7.2 |
| 目录化预设包装载 | `packages/harness-agent/src/preset-fs.ts` 的 `parsePresetMarkdown`／`scanPresetRoot`／`PresetPackageProvider`；`host/src/main/harness-agent-host.ts` 的 `presetRoots`/`presetStatePath` 支路 | 部分实现（细化批 4 + IPC 补充：三根/信任/启停/对账/`longTask`/根禁 cwd、`agents:list` 透出 `available:false + unavailableReason`、`agents:run` 会话锁前预拒已测，`preset-fs.test.ts`、`preset-packages-host.test.ts`；**1126 起 `sessionShape` 只收 `plan`、声明 `free-create` 整包拒收**——该轴已随 1131 批 `R-06` 从 `PRESET_FRONTMATTER_KEYS` 整面除名并随 `3b058bc` 入库，加粗那句自该 commit 起对入库态与工作树**都**失效，保留供对照）；残留＝管理 UI 展示与信任/启停操作（〔原句在此还列「资产 8 枚→Skill 迁移」为残留：1117 已完成，现读 `packages/harness-skill/skills` 为 11 枚目录（3 枚图像技能＋8 枚角色技能）、生产面无 `carrier: 'asset'` 记录，于 2026-12-19 失效、保留供对照〕；另 1131 批 `R-07` 只补了装机态那半条：随包资源目录 `apps/desktop/resources/presets/` 与 `apps/desktop/electron-builder.yml` 的 `from: resources/presets → to: presets` 映射在工作树新增并随 `3b058bc` 入库（前者现读一份 README 已在跟踪面，复算＝`git status --porcelain -- apps/desktop/resources` 现读空），而 `app.isPackaged ? join(process.resourcesPath, 'presets')` 这条接线在入库态 `HEAD` 就已存在——故本行不写「装载根已随 1131 才落地」；本批新增的是随包目录与 `extraResources` 映射那一半，已随 `3b058bc` 入库（复算＝`git ls-files -- apps/desktop/resources/presets`），装机实物未证 |
| 用户可见进度反馈 | `apps/desktop/src/renderer/src/components/workspace/SessionLongTaskCard.tsx` 的 `SessionLongTaskCard`（会话流完整卡）+ `WorkspaceAgentCard` 紧凑条；三语 `workspace.longTask.*` | 已实现（DOM 用例＋真机两视口读数）；残留真机臂：紧凑条/终态/空态 |
| 声明面门禁 | `packages/harness-agent/scripts/check.mjs` 判据 12；`scripts/lib/ai-doc-checks.mjs` 的 `checkAgentPackage` 双侧比对 `AGENT.md` `longTask` | 已实现（1126 立判据 12：全部在册预设须声明 `longTask`——立判据时为 15 枚、现读 7 枚；原句还要求「不得声明 `sessionShape: free-create`」并由 `validateRuntimeIdentity` 校验运行期记录：该轴随 1131 批 `R-06` 除名、`identity-runtime.ts` 整件删除，两句随 `3b058bc` 入库后对入库态与工作树**都**失效，保留供对照；`checkAgentPackage` 按缺省 `{}`、键排序规范化比对） |

### 19.2 归类口径（现行标准）

- **Agent 预设是项目中唯一可以称为 Agent 的类目**；其他能力一律作为 **Skill** 加载，遵循通用技能规范（`kind: skill`、frontmatter 标量闭集、三根目录包与信任/启停状态），并在项目中**显式归类到 Skill 类目**。
- 此处的对象明确指先前版本的「子智能体／资产智能体」那 8 枚：它们应作为**角色技能**装入 Skill 类目，不再与 Agent 预设并列为维度，不保留独立运行、授权或调起语义；本文 §18 与 [DESIGN-LONG-TASK-SPEC.md](DESIGN-LONG-TASK-SPEC.md) §2 为现行口径。
- 「一切皆插件」：新增领域能力以预设/技能/工具/工作流/宿主端口各自扩展，内核循环不写领域分支；预设目录包装载器已落码（`preset-fs.ts`，`longTask` 在目录包可选；〔原句在此写作「`sessionShape` 只收 `plan` 并拒 `free-create`」——1131 批 `R-06` 把该键整面除名，声明它即按未知键整包拒收，原句于 2026-12-19 失效、保留供对照；除名已随 `3b058bc` 入库〕），内置预设全部声明 `longTask` 并走 `runAgentLoop`（1126 立这条时为 15/15，1127 塌角色后现读 7/7，复算见 [DESIGN-LONG-TASK-SPEC.md](DESIGN-LONG-TASK-SPEC.md) §2；`agent-artist` 并链）。
## 20. 计划步 `kind` 的两条轴（2026-12-19 随 1131 `R-02` 收口，正文口径以 [DESIGN-LONG-TASK-SPEC.md](DESIGN-LONG-TASK-SPEC.md) §17 为准）

- 本规范管的是**声明轴**：`AGENT.md` 的 `steps` 表逐行声明 `kind`，门禁校验计划形制与确认门步数（复算＝`git grep -n "kindCount(steps" -- packages/harness-agent/scripts/check.mjs`），设置页「智能体管理」按声明渲染计划条（复算＝`git grep -n "agents.kind" -- apps/desktop/src/renderer/src/components/settings/SettingsAgentsPanel.tsx`）。
- 声明不等于执行：运行期步骤快照由内核工厂的调用点闭集决定，确认门／落盘两档只活在声明与界面，不进运行快照（复算＝`git grep -n "recordOf(" -- packages/harness-agent/src/loop.ts` 与那条 kinds 等值锁）。因此**作者声明一枚确认门步，含义是「这一单元边界要人工把关」**，其执行由工具审批链与档位策略承载，而不是「内核会在此处挂起该运行」——后者那套调度器门腿已随 1131 `R-02` 整面退场。
- 词条侧的连带规矩：`agents.kind.*` 的增删按声明轴的实际用量判（本规范 §5 的词表分工），删一枚声明面仍在用的档会让计划条渲染成裸 key；反过来，运行态 kinds 集合的扩大必须连带动那枚闭集锁，见新规范 §17 的不变量 ①。
