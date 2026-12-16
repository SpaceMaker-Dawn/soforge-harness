# SoForge Harness 文档索引

> 文档集两次收口：2026-12-11 清掉 1069–1097 的过程材料并按当前状态重建；2026-12-14 把清理后**又在工作区重新长出来的未跟踪台账**（`docs/test-report.md`、`docs/test-evidence/` 的 1076/1088 取证面、`docs/需求设计.md` 残桩、`docs/design-preview/1076-*.html`）移出仓外归档 `D:/code/_docs-archive-2026-12-14/`（逐文件 md5 已核，非库内版本）。
> 本文只描述**当前盘上在场**的文档；链路本身（一条需求从进场到收口要走哪几站）见 [design-preview/1103-文档链路重建与旧版清理登记.md](design-preview/1103-文档链路重建与旧版清理登记.md) §2。
> 需要 2026-12-11 之前的历史原文时按提交回溯：`git log --oneline --stat -- docs/`（`docs/test-report.md` 在库内有 8 次提交（末次 `787a28e`）、`docs/test-evidence` 13 次（末次 `7026922`）；复算 `git log --oneline -- docs/test-report.md | wc -l`）。
> 文档与代码冲突时以代码为准；本文各行的计数与状态均按当前 checkout 复算。
> **术语映射（2026-12-16 更名批）**：本文与 `02-需求/` 各批、`design-preview/1110-*` 里出现的「会话模式」是当时的用词，
> 该概念现称「**Agent 预设**」（说明性名词＝专项能力智能体）；旧需求目录名与历史原文按当批用词照录、不批量改名，
> 逐面对照（界面词六语、导航 id、词条段、分组键、组件、纯函数模块、测试 id、定向套件文件）与不随更名的邻近概念
> （会话态／会话链／模型层会话选择）只以 [REQUIREMENTS.md](REQUIREMENTS.md) §10 第 7 条为唯一承载，本文不复述。

## 1. 阅读顺序

1. [../README.md](../README.md) —— 项目入口：架构总览、多形态接入路径、工程命令。
2. [../AGENTS.md](../AGENTS.md) —— 在仓工作的判断顺序、红线与验收口径。
3. [REQUIREMENTS.md](REQUIREMENTS.md) —— **当前完整项目需求**：终极需求、分层归属、`REQ-*` 清单、`GAP-*` 缺口、`OPEN-*` 待拍板、验收基线。
4. [ARCHITECTURE.md](ARCHITECTURE.md) —— 现行架构：分层、Cordis 插件清单与服务、宿主投影、客户端核心、数据与引擎、门禁。
5. [CONTRACTS.md](CONTRACTS.md) —— 契约事实源：MCP 四工具、错误分类、方法与事件、IPC 投影、隔离与安全。
6. 按任务再加：[DESIGN.md](DESIGN.md)（UI 规范）、[AI-CONSTRAINTS.md](AI-CONSTRAINTS.md)（约束文档规范）、[DESIGN-AGENTS-SKILLS.md](DESIGN-AGENTS-SKILLS.md)（智能体与技能职责）。
7. 开工前定位站点：一条需求从进场到收口的八站链路（S1 需求进场 → S8 收口清理）见 [design-preview/1103-文档链路重建与旧版清理登记.md](design-preview/1103-文档链路重建与旧版清理登记.md) §2；本文 §2 的「层」列即该链路的产物落点。

## 2. 文档面

**分层与唯一承载**（一份事实一个所有者；其他位置只引用、不复述）：

| 层 | 落点 | 唯一承载 | 是否入闸 |
| - | - | - | - |
| L0 仓规 | `AGENTS.md`（仓根） | 判断顺序、红线、验收基线、门禁清单 | 否（第 3 段复算它**描述的**包边界不变量，不复算文字） |
| L1 入口 | `README.md`（仓根） | 项目定位、多形态接入、工程命令 | 否 |
| L2 索引 | `docs/README.md`（本文） | 文档链路总图、各文档一句话、门禁五段射程 | 第 1 段复算本文 `.md` 链接存在性与五件套链接重复度 ≤2 |
| L3 需求台账 | `docs/REQUIREMENTS.md` | `REQ-*`／`GAP-*`／`OPEN-*` 与验收基线 | 第 1、2 段 |
| L4 现行专项 | `docs/ARCHITECTURE.md`／`CONTRACTS.md`／`DESIGN.md`／`AI-CONSTRAINTS.md`／`DESIGN-AGENTS-SKILLS.md`／`UI-UPSTREAM-BACKLOG.md` | 依次：分层与装配现状／协议与错误闭集／UI 规范／约束文档规范／能力归属判定／对 `soforge-design` 的上游扩展清单 | 否（`check:docs` 五段都不扫它们；新增的 `UI-UPSTREAM-BACKLOG.md` 按自身写作纪律只写 `文件:符号` 锚、无行号；`AI-CONSTRAINTS.md` 描述的 `AGENT.md`／`SKILL.md` 由**段外**的 `npm run check:ai` 复算。这些面的行锚多为历史快照，见 §3 末段） |
| L5 裁定与设计 | `docs/design-preview/*.md`＋签样件 `*.html` | 决策与交互形制的**当批定稿**；被取代的一枚随批删除或改写 | 否（`1094` 线框是第 4 段词表 C-09a–d 的口径出处文本） |
| L6 需求过程 | `docs/02-需求/{需求号}/`（五件套）＋`docs/test-evidence/` 当批取证件 | 当批需求的施工与验收依据；收口后按 §4 第 1 条出仓 | 第 1、2 段 |
| L7 对外 | `docs/news/*.md` | 产品身份、变现口径、可直发文案 | 第 2、5 段 |

**逐文档**（当前 checkout 有 69 份 md：根 8＋design-preview 5＋news 9＋02-需求 45＋test-evidence 2；求和自证 8＋5＋9＋45＋2＝69，其中 `02-需求` 是 9 个在册需求目录 × 五件套＝45（1107 目录的五件含该批补的方案验收、1109 目录五件由 2026-12-16 收口批登记），`test-evidence` 是 1098 与 1104 两枚当批报告；复算 `find docs -name '*.md' | wc -l` 与逐目录 `find docs/<目录> -name '*.md' | wc -l`）：

| 文档 | 内容 | 谁消费 |
| --- | --- | --- |
| [REQUIREMENTS.md](REQUIREMENTS.md) | 终极需求（智能体驾驭 ComfyUI 的 Harness）、五层链路真值、13 域需求清单、红线判据映射、10 条缺口（`GAP-01`…`GAP-10`，现读）与 §8 的 10 行 `OPEN-01`…`OPEN-10`（未裁的是 `OPEN-01`…`OPEN-03`；`OPEN-04` 已裁定取 B，`OPEN-05`…`OPEN-08` 已裁定，不计入待拍板；`OPEN-09` 是锚漂移登记、`OPEN-10` 待用户授权）、验收基线 | 所有人；新需求开工前必读 |
| [ARCHITECTURE.md](ARCHITECTURE.md) | 内核 / 能力包 / 宿主 / 客户端的分层现状与装配事实 | 改代码前先定位层次归属 |
| [CONTRACTS.md](CONTRACTS.md) | 协议与契约：MCP 四工具形状、`skills.list` 字段集、授权档位生效边界、错误闭集 | 改方法、字段或错误分类前对齐 |
| [DESIGN.md](DESIGN.md) | UI 设计规范要点：三主题、语义令牌、组件宿主、视口验收基线 | 界面改动 |
| [AI-CONSTRAINTS.md](AI-CONSTRAINTS.md) | `AGENT.md` / `SKILL.md` 的位置、frontmatter、固定章节、写作规则与门禁 | 新增或修改智能体、技能 |
| [DESIGN-AGENTS-SKILLS.md](DESIGN-AGENTS-SKILLS.md) | 十五个内置智能体与技能职责划分、横切关注点归属、新增能力判定规则 | 决定「这个能力放哪一层」 |
| [UI-UPSTREAM-BACKLOG.md](UI-UPSTREAM-BACKLOG.md) | 1104 交付的 tier③ 上游扩展清单：`soforge-design@0.3.0` 的 18 条框架债 `U-01`…`U-18`（阻塞 4／观感 4／无障碍 3／能力缺口 7），逐条给包内证据、本仓兜底与代价、建议 API 形制、破坏面与迁移路径；§6 是与 1104 `E-xx` 的映射，§8 点名被剔除的五个候选；1104 第四轮（文档面同步轮）从取证稿定稿入库，包侧读数以 `npm pack soforge-design@0.3.0` 解包件为事实源；**第五轮（收口轮）只更新本仓侧读数**——U-04 的主题测试用例数、U-12／U-13 的 `SF_TOKEN_PINS` 枚数（19 条声明 / 12 枚唯一，摘掉 nexus 死钉，该改动随第五轮提交入库）与 §7 的第三处点名更正，另点名更正两处旧值：U-04 的 `theme-config.js` 里 `throw new Error` 枚数（原记 7 处，收口轮同口径字面重扫得 9 处）与 §8 剔除表 `--so-control-height` 的「7 处声明」补口径（前缀口径，精确名 5 处），包侧读数除这两处外未复取（依赖版本未变） | 向上游提需求的人；本仓判定「这条缺口等包还是自己补」时回查 |
| [../packages/harness-domain/RESOLUTION.md](../packages/harness-domain/RESOLUTION.md) | 分辨率阶梯：按短边定级、横竖屏尺寸、设备映射；**已定义未接线**（experimental） | 出图尺寸相关改动 |
| [design-preview/1076b-enabled-可选池与每会话模型-语义裁定.md](design-preview/1076b-enabled-可选池与每会话模型-语义裁定.md) | 1076 批的模型可选池与每会话模型裁定；`docs/CONTRACTS.md` 现读 7 处把它当契约条款引用（复算 `grep -c 1076 docs/CONTRACTS.md`），条款落码态逐条核对**未开始** | 改模型可选池／会话模型轴前必读 |
| [design-preview/1094-会话输入区交互重构-设计预览.html](design-preview/1094-会话输入区交互重构-设计预览.html) | 会话输入区重构的可打开灰阶线框（无对应五件套）；同时是第 4 段 `check-agent-keywords.mjs` 里 C-09a–d 的判据出处文本，删它需先给那四条找新口径落点 | 界面批对照；词表门禁溯源 |
| [design-preview/1097-授权控制交互-设计预览.html](design-preview/1097-授权控制交互-设计预览.html) | 授权档位芯片 / 菜单 / 设置区块的线框（档位语义现值见 `REQUIREMENTS.md` REQ-P） | 界面批对照 |
| [design-preview/1101-四身份交互与会话链-设计预览.html](design-preview/1101-四身份交互与会话链-设计预览.html) | 1101′ 的可打开设计预览（**已签样 2026-12-14：Q-01…Q-09 全采用推荐默认 · 已落码（2026-12-14，界面已接线）**；五件套见 1101a 目录）：座位下拉 14 项与锁定态、形态芯片条件（`forms.length > 1`）、角色③会话链（分析→建议卡→确认门→t2i→可选 edit→archive）、引用两行回填与直通发送、规则建议卡、失败可见性与空正向拦截、确认词整句语义、catalog 水合可见态；依据 1099 D-14…D-22 与 1102 现文，新可见文案六语已补（1101a），含已签样问题 Q-01…Q-09（全采用推荐默认） | 用户签样；1101′ 施工与测试对照 |
| [design-preview/1099-四模式与自由会话形态-语义裁定.md](design-preview/1099-四模式与自由会话形态-语义裁定.md) | 终版架构与产品形态定位：四身份模式全部由内置预设承载（③=`agent-artist`，会话链重做为分析→确认门→t2i→可选 edit→archive，D-06／D-12）；条款 D-01…D-22（1099 D-11 已撤回，仅留一行）；引用两段形制与直通、身份单源 `identity.ts` 与描述符投影/水合、冲突登记与已裁 Q／P／M／B 落点、判据摘要；**未落码**，现行形态轴现值仍以 `CONTRACTS.md` 与本目录为准 | 改模式/形态轴前必读；1100a／1102／1101′ 施工依据 |
| [design-preview/1099-四模式与自由会话形态-方案细化与开发规划.md](design-preview/1099-四模式与自由会话形态-方案细化与开发规划.md) | 上一条的终版开发规划：业务审查页归档处置（仓外归档路径＋md5）、批次 1100a／1100b／1102／1101′ 的写点表与依赖、判据 T1–T8、风险与未执行项；**未落码** | 实施批施工与验收对照 |
| [design-preview/1103-文档链路重建与旧版清理登记.md](design-preview/1103-文档链路重建与旧版清理登记.md) | 文档链路八站、旧版本逐路径处置登记、连带改写清单与收口判据；清理**已于 2026-12-14 执行**，执行结果、残项与未执行项点名见该页 §9（拍板落地见 §9.1，判据实测见 §9.4） | 文档治理批 |
| [design-preview/1110-会话模式对齐DSH-Agent预设-语义裁定.md](design-preview/1110-会话模式对齐DSH-Agent预设-语义裁定.md) | 1110 的语义裁定与签样基线（随提交 `0f5acaf` 入库）：§1 截图现读 S-1…S-10、§2 HEAD-floor 现读基线（一律按符号名锚）、§3 逐元素差异表 E-1…E-14、§4 数据源判定、§5 交互语义映射、§6 设计方向 D-01…D-10、§7 落码影响面（含新类名「CSS 两侧读数」判据与四闸射程＝1110 改动面四道门禁一道都不响）、§8 与 1109 的先后关系、§9 Phase 1…3、§10 八条待拍板 Q-01…Q-08（**逐条状态以该页现文为准**）、§11 冲突与更正登记、§12 未执行项；**不在 `check:docs` 任何一段扫描面内**，文中读数不作现态 |
| [design-preview/1110-会话模式对齐DSH-Agent预设-设计预览.html](design-preview/1110-会话模式对齐DSH-Agent预设-设计预览.html) | 1110 的可打开签样稿（DSH「Agent 预设」分区卡网格的复刻）；与同目录语义裁定页配套，**未起真机、未截图**，视觉判据由落码批按 1107 口径做几何读数 |
| [news/README.md](news/README.md) | 对外稿目录索引：9 份 md 的用途划分（口径面 `01/02/10/40` 与可直发面 `20/21/30`，另有规划基线 `03-项目全新规划与需求版本迭代.md`，按可直发面扫描）、禁语口径与发布前抽查项 | 撰写或改写对外文案前 |
| [02-需求/1098-四角色预设与调度执行面/1098-四角色预设与调度执行面-需求清单.md](02-需求/1098-四角色预设与调度执行面/1098-四角色预设与调度执行面-需求清单.md) | 1098 五件套（需求清单／方案评估／实施方案／方案验收／前端对接文档），当批现行过程件，2026-12-14 已入库（`7026922`） | 1098 施工与验收对照 |
| [02-需求/1100a-会话形态轴两值化与free直调链/1100a-会话形态轴两值化与free直调链-需求清单.md](02-需求/1100a-会话形态轴两值化与free直调链/1100a-会话形态轴两值化与free直调链-需求清单.md) | 1100a 五件套（需求清单／方案评估／实施方案／方案验收／前端对接文档）：形态轴两值化、`extract` 退场、`minimal→free` 与六语称谓改口；2026-12-14 落码 | 1100a 施工与验收对照 |
| [02-需求/1102-身份单源与描述符投影水合/1102-身份单源与描述符投影水合-需求清单.md](02-需求/1102-身份单源与描述符投影水合/1102-身份单源与描述符投影水合-需求清单.md) | 1102 五件套（需求清单／方案评估／实施方案／方案验收／前端对接文档）：身份单源 `identity.ts`、描述符可选投影 `forms`／`sessionShape`／`routingKeywords`、渲染层读投影与水合门禁、词表门禁与夹具迁移；2026-12-14 落码 | 1102 施工与验收对照 |
| [02-需求/1101a-四身份交互与会话链/1101a-四身份交互与会话链-需求清单.md](02-需求/1101a-四身份交互与会话链/1101a-四身份交互与会话链-需求清单.md) | 1101a（即 1101′）五件套（需求清单／方案评估／实施方案／方案验收／前端对接文档）：Q-01…Q-09 全签样默认、角色③会话链（分析→建议卡→确认门→t2i→可选 edit→archive）、引用两行回填与直通发送、可见反馈与六语键、判据 T3–T6／T8；已落码（2026-12-14 独立复验 AC-01…AC-11、AC-13、AC-14 通过；AC-12 T6 真机走查未执行） | 1101′ 施工与验收对照 |
| [02-需求/1105-会话模式落地/1105-会话模式落地-需求清单.md](02-需求/1105-会话模式落地/1105-会话模式落地-需求清单.md) | 1105 五件套（需求清单／方案评估／实施方案／方案验收／前端对接文档）：会话模式落地——设置中心只读「会话模式」页（目录派生两层分组：会话模式（角色）／资产子智能体，不写死条数，展示 forms／sessionShape／callablePresets）＋运行期身份记录校验与装配纯函数（`validateRuntimeIdentity`／`extendIdentityRecords`，fail-closed；不落盘不接 IPC）；2026-12-15 落码；**该页已于 2026-12-16 更名批改称「Agent 预设」**（目录名与本行其余表述按当批用词照录，映射见 `REQUIREMENTS.md` §10 第 7 条） | 1105 施工与验收对照 |
| [02-需求/1106-调度持久化与授权收口/1106-调度持久化与授权收口-需求清单.md](02-需求/1106-调度持久化与授权收口/1106-调度持久化与授权收口-需求清单.md) | 1106 五件套（需求清单／方案评估／实施方案／方案验收／前端对接文档）：调度持久化与授权收口——DISPATCH-P（`agent_runs.parent_run_id` 与 `SCHEMA_VERSION` 6→7、运行链父键透传）／DISPATCH-C（`resolveDeliverableConflicts` 纯函数）／AUTH-1（外部确认策略只读读回、`resetAuthTierMemory` 对账一次重推 `ask`、只读徽标）／AUTH-2（预设粒度 `payloadRequired?` 空载荷同源）／AUTH-3（`SettingsAgentsPanel` 只读可调子智能体段）；2026-12-15 需求分析落文档、编码实现落码、独立验收通过（五卡实现＋新增测试／定向回归／门禁实跑；AC-01…AC-10 逐条实跑全部通过，读数见其方案验收；未执行项：真机两视口走查、ComfyUI 8188 在线、真模型链路、登录态、视觉签样，不计入通过面） | 1106 施工与验收对照 |
| [02-需求/1107-会话模式角色扩展/1107-会话模式角色扩展-需求清单.md](02-需求/1107-会话模式角色扩展/1107-会话模式角色扩展-需求清单.md) | 1107 五件套（需求清单／方案评估／实施方案／方案验收／前端对接文档）：在用户面会话模式集尾追加三枚角色（视频博主／广告创意／小说创作）——四工作包：WP-DATA（已落码并验收＝三条身份记录＋词表＋投影，目录现读 15 条，随提交 `f4a2c00` 入库）、WP-UI（已落码并独立验收（2026-12-16 真机走查 C4-b）＝座位下拉条目带 `description` 副行 ＋ 两行截断 ＋ `title` 兜底）、WP-DEFAULT（已落码并独立验收（2026-12-16 走查 C4-a ＋ 回归 G1／G2）＝工作区默认座位链 `resolveEffectiveSeat`／`hydratedAgentSeat`，复用既有默认概念、不开第二套）、WP-SEC-FORM（已落码并独立验收（2026-12-16 走查 C4-c）＝档位下拉与档位菜单的说明位取注册表 `descKey`；不新增档位，两枚作用域安全档仍只登记）；2026-12-16 本行按盘面把后三卡由「未落码」改「已落码待收口」（该轮状态句，保留）；**同日终态验收轮判 PASS 并已收口**——全量单测、四条静态闸、冒烟＋装配条数、真机走查 a／b／c／d 全过（逐条判定与未证清单见 1107 方案验收 §5 末新增的「终态验收轮」表），改动随提交 `1358647`（代码一批）与 `7412695`（文档一批）入库；**三条未证随批保留**＝退役／目录里没有该 id 的过期文案分支未构造、端到端生成链（登录态卡片与真模型＋ComfyUI 出图）未执行、`docs/ARCHITECTURE.drawio` 的渲染视觉未核；另登记一枚附带缺陷移交 1109：`.settings-agents-callable*` 一族在**入库面（HEAD）**全仓 CSS 零规则，设置页「可调用的子智能体」的名称↔id、条目↔条目零水平间距连排——本棒现读工作树里该族已由 1109 编码棒补上未提交样式（复算 `git diff --numstat HEAD -- apps/desktop/src/renderer/src/styles/desktop.css`），故移交项已被后续批吸收、不计入本批验收面。四条后续用户裁定与六件同批收口项见实施方案 §6；本行的「会话模式」是当批用词，该概念与设置中心对应页已于 2026-12-16 更名批改称「Agent 预设」（映射见 `REQUIREMENTS.md` §10 第 7 条） | 1107 施工与验收对照 |
| [02-需求/1109-设置面子智能体归位/1109-设置面子智能体归位-需求清单.md](02-需求/1109-设置面子智能体归位/1109-设置面子智能体归位-需求清单.md) | 1109 五件套（需求清单／方案评估／实施方案／方案验收／前端对接文档）：设置面子智能体归位——技能管理**整页内容**转挂「工具管理」槽（默认参数由该页可写，推翻 1091 C-03／Q-02 的「只读回显」口径）、腾空后的「技能管理」页承载资产子智能体只读页（新建 `SettingsSubagentsPanel.tsx`，移动非复制）、「会话模式」页只列角色层（该页已于 2026-12-16 更名批改称「Agent 预设」，映射见 `REQUIREMENTS.md` §10 第 7 条）、1106 的「智能体管理」只读可调段原地保留并补 `.settings-agents-callable*` 样式（承接 1107 移交的零间距缺陷）、六语 `settings.skills.paramsMoved*` 三键按「从未落码」撤销、ko-KR／de-DE 的 `callable{Title,Empty,Hint}` 术语翻形；八条裁定 D-01…D-08 与十条判据 R-01…R-10 见该页；**2026-12-16 代码批随 `37a9c76` 入库**，终态 `npm test`／`typecheck`／`check:docs`／`build`／`smoke:desktop` 五项 RC=0（读数见方案验收 §1 末行），真机可见性与间距视觉**仍未执行**＝结构收口／视觉未证 |
| [test-evidence/1098-acceptance-REPORT.md](test-evidence/1098-acceptance-REPORT.md) | 1098 的验收报告，连同目录内探针脚本 `1098-acceptance-probe.test.ts`（不在任何测试 glob 内，需手工 `node --test` 跑）；这是 `docs/test-evidence/` 目前唯一在场的一批 | 验收取证 |

**本表与盘面的关系**：上表逐枚点名了 `docs/design-preview/` 的 9 件（5 md ＋ 4 html，2026-12-16 收口批按盘面复算，新增 1110 两件；该句旧读数为 7 件／4 md ＋ 3 html）、`docs/` 根级 8 份现行文档（含 1104 第四轮入库的 `UI-UPSTREAM-BACKLOG.md`；1104 五件套与 `UI-UPSTREAM-BACKLOG.md` 均已跟踪，第五轮（收口轮）的后续修订随同批提交），以及 `docs/02-需求/` 与 `docs/news/` 两个已入闸面；`docs/test-report.md`、`docs/需求设计.md`、`docs/test-evidence/` 的 1076/1088 取证面与 `docs/design-preview/1076-*.html` 已不在盘上。四者的处置分两类——`test-report.md`（库内 8 次提交）与 `docs/test-evidence`（13 次）的**库内版本**按提交回溯（`git log --oneline --stat -- docs/test-report.md`），它们被删的**工作树副本从未入库**，只存在于仓外归档 `D:/code/_docs-archive-2026-12-14/`（515 件、49 MB，逐文件 md5 已核；515 为四类清理面口径，归档目录另含本轮 1099 审查页 1 件，合计 516 件）；`docs/需求设计.md` 与 `1076-*.html` 在库内**零提交**，除归档外无第二副本（复算：`git log --oneline -- docs/需求设计.md | wc -l` 为 0）。§2 首段的总数句已于 2026-12-15 文档收口批按当树复算（63 份／根 8，含本批补的 1107 方案验收件与本索引自身的两处计数）；**2026-12-16 收口批按当树再复算为 69 份／根 8**（增量＝1109 五件＋1110 的 1 份 md，复算 `find docs -name '*.md' | wc -l`），63 自此只是 2026-12-15 时点读数；本表逐枚点名面为 `docs/design-preview/` 9 件、`docs/` 根级 8 份现行文档（含 `UI-UPSTREAM-BACKLOG.md`）。

## 3. 工程门禁
```bash
npm run typecheck                 # 各 workspace tsc
npm run build                     # 各 workspace 构建（桌面含 electron-vite）
npm test --workspaces --if-present
npm run check:docs                # 五段串联，见下
npm run check:ai                  # 段外门禁：AGENT.md / SKILL.md 与代码一致（scripts/check-ai-constraints.mjs）
node scripts/smoke-desktop.mjs    # 桌面启动/装配/退出冒烟（先 build 桌面包）
```

`npm run check:docs` 的五段与各段射程：

| 段 | 脚本 | 复算内容 | 扫描面 |
| --- | --- | --- | --- |
| 1 | `scripts/check-five-piece.mjs` | 五件套形式：恰好 5 份、命名、H1、文档头、章节序、五路互链、编号闭环、断链、历史规划引用溯源 | `docs/02-需求/**`（2026-12-11 起允许暂时无需求目录）+ `docs/README.md` 与 `docs/REQUIREMENTS.md` 的链接 |
| 2 | `scripts/check-doc-refs.mjs` | 文档引用与代码是否对齐：区间内确现符号名、书写路径存在、不得只写 basename、弱断言占比 ≤45% | `docs/REQUIREMENTS.md` + `docs/02-需求/**`（现存需求**子目录**内的 md）+ `docs/news/*.md`（目录内平铺 md，2026-12-13 扩围入闸；该目录不写行号，故本轮它贡献的判定引用数＝0） |
| 3 | `scripts/check-package-boundaries.mjs` | 包边界与渲染层硬编码 | `packages/*`、`core/`、`host/` |
| 4 | `scripts/check-agent-keywords.mjs` | 智能体分派词表：键集、独占归属、溯源下限、夹具零误派 | 渲染层源码 + `packages/harness-agent` |
| 5 | `scripts/check-news-copy.mjs` | 对外稿禁语闭集：脚本内 `FORBIDDEN` 现文（条数与词形复算 `grep -c "    label:" scripts/check-news-copy.mjs`；营销面一键／必爆／免费额度／svip 解锁／过审／不限张数，计费与权益面按次收费／免费会员／编排深度解锁／词表单卖／全额退款／承诺兑付。2026-12-13 第 7 批只加不依赖语境的硬词形：`必爆` 收 保底效果／保底播放，`按次收费` 收 按次算／按张计费／按张买，`词表单卖` 收 单独售卖／拆开卖，退款条改收短形 全额退／无条件退）全量匹配，命中逐条打印「文件:行 + 规则名 + 命中词形 + 该行片段」；四类豁免照样打印——同行**闭合**引号「」『』“”或 `""`（未闭合不豁免）仅对**口径层** `01-`／`02-`／`10-`／`40-`／`README` 生效，可直发面 `20-`／`21-`／`30-` 引号内命中仍红；三反引号围栏、节级 `<!-- news-copy:section-ignore 原因 -->`（止于下一个标题行）、同行点名 `<!-- news-copy:ignore 原因 -->` 三类两面对用，标记缺原因即判失败。`re` 只认本条列出的词形（口径 `key` 是「为何禁」的出处关键词、不是匹配模式），10 §0.3 里要靠否定词或语境才能判定的条目明确**不机检**（清单见脚本 `MANUAL_FORMS` 现文，项数由输出的口径提示行自报），仍属发布前人工抽查项；无总闸、无目录白名单、无 `--force`，汇总行给命中／判失败／引用豁免／围栏豁免／节级豁免／点名豁免六个数。取数别只 `tail -1`：通过时汇总行走 stdout 且排在通过句上一行，失败时走 stderr 且排在收尾提示之上，统一跑 `node scripts/check-news-copy.mjs 2>&1` 再取含「禁语闭集」的那一行 | `docs/news/*.md`（2026-12-13 接入；含 01／02 与 README 共 9 份，复算 `find docs/news -maxdepth 1 -name '*.md' \| wc -l`） |

仍不入闸的现存面（已知局限，不是遗漏）：`docs/ARCHITECTURE.md`、`docs/CONTRACTS.md`、`docs/DESIGN-AGENTS-SKILLS.md`、`docs/AI-CONSTRAINTS.md`、`docs/UI-UPSTREAM-BACKLOG.md`（该文只写 `文件:符号` 锚、无行号）、`docs/design-preview/**`（L5 裁定与设计页，含本页索引引用的 7 件）与 `AGENTS.md` 里的行锚——它们的锚密度高且多为历史取证快照，纳入即需整批转符号锚。**后果**：design-preview 的引用准确性只由写它的那一批自行 `grep` 复核，闸门不会替你把死路径变红。

## 4. 文档纪律

1. **不写轮次台账**：批次过程、逐轮判定、命令输出与截图不进 `docs/`；结论落 `REQUIREMENTS.md`，过程留在提交信息里。需要留原件时归档到仓外目录（本轮为 `D:/code/_docs-archive-2026-12-14/`）并在索引里点名归档点与「库内零提交」的面，别把归档写成「已清理出仓」——那句话只在原件真不在盘上时才为真。
2. **引用给符号不给行号**：新写入的源码引用一律「路径 + 符号名」（`harness-agent-host.ts` 的 `policyOverride`），带行号的写法会被第 2 段判失败或降级为弱断言。
3. **计数即断言**：文档里的包数、插件数、预设数、表数、通道数在改动同批必须复算并就地更新。
4. **不引用不存在的文档**：`docs/90-支撑/`、`docs/01-流程`、`docs/03-功能`、`docs/04-架构全景/ARC-*`、`STD-*` 均不在本 checkout；确需溯源写成纯文字 + 复算命令（如 `git log --oneline -- docs/`）。
5. **新需求走五件套**：见 `.agents/skills/new-requirement-five-piece/SKILL.md`；收口后按第 1 条清理，不在仓内堆积。
6. **一份文档只有一个所有者**：同一事实出现在两处即两个真值，改一处漏一处。裁定写 `design-preview`、契约写 `CONTRACTS.md`、台账状态写 `REQUIREMENTS.md`、对外口径写 `news/`，其余位置只引用编号或节名。删除/合并旧版走八站的 S8，处置登记与收口判据见 [design-preview/1103-文档链路重建与旧版清理登记.md](design-preview/1103-文档链路重建与旧版清理登记.md) §4/§6。
