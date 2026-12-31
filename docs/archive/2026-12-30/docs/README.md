# SoForge Harness 文档索引

> 本页是当前盘面的文档索引（2026-12-18 重建）：只列**现存**文档，不复述历史轮次与旧计数。
> 旧设计稿、1098–1113 旧五件套、`docs/news` 对外营销稿与旧桌面设计稿已归档到仓外，登记见 [ARCHIVE-REGISTER.md](ARCHIVE-REGISTER.md)。**移动端代码不在其中**：`apps/phone` 仍在仓、仍被改动（实测面与复算命令见本页 §6 与 `REQUIREMENTS.md` §8 尾注），归档登记≠已删除。
> 本文档集的枚数不在本页钉死（每落一批就漂）：不变量是「`docs/` 根级专项文档 ＋ `design-preview/` ＋ `02-需求/` 每目录固定 5 份 ＋ `test-evidence/` 当批取证」这一分层形状，现读复算用 `find docs -name '*.md' | wc -l`（Git Bash）或 `(Get-ChildItem docs -Recurse -Filter *.md).Count`，目录数用 `ls -d docs/02-需求/*/ | wc -l`。
> 文档与代码冲突时以代码与 [CONTRACTS.md](CONTRACTS.md) 为准；更新文档时同批复算计数与链接。
> **本地化现态只有三语**：`apps/desktop/src/renderer/src/locales/` 下现读为 `zh-CN`／`en-US`／`ko-KR` 三个目录（复算＝`ls apps/desktop/src/renderer/src/locales`，1118 批由六值收窄）。本仓文档里残留的「六语／六份 locale」凡指 1118 之前的口径或该批自己的历史取证句，**不得当作现态**写进新文档；新写的现在时句子按三语表述。

## 1. 阅读顺序

1. [../README.md](../README.md) —— 项目入口与工程命令。
2. [../AGENTS.md](../AGENTS.md) —— 仓规、判断顺序、红线与验收口径。
3. [REQUIREMENTS.md](REQUIREMENTS.md) —— 当前完整项目需求：终极需求、分层归属、`REQ-*`、`GAP-*`／`OPEN-*`、验收基线。
4. [DESIGN-LONG-TASK-SPEC.md](DESIGN-LONG-TASK-SPEC.md) —— **Agent Long Task Spec 唯一规范**（唯一 Agent 类目与 Skill 归类、交付单元、`longTask` 四键、事件与投影、台账、确认门、UI 契约）。
5. [DESIGN-PRESET-SPEC.md](DESIGN-PRESET-SPEC.md) —— Agent 预设规范（目录包、声明唯一性、装载与信任、预算与协作）。
6. [ARCHITECTURE.md](ARCHITECTURE.md) —— 现行架构（分层、插件装配、宿主投影、客户端核心、门禁）。
7. [CONTRACTS.md](CONTRACTS.md) —— 契约事实源（MCP 四工具、错误闭集、IPC 投影、授权档位与安全）。
8. [VERSION-NEXT-BACKLOG.md](VERSION-NEXT-BACKLOG.md) —— vNext 待执行与未完成总表（`NX-*`）。
9. 按任务再加：[DESIGN.md](DESIGN.md)（UI 规范要点）、[AI-CONSTRAINTS.md](AI-CONSTRAINTS.md)（`AGENT.md`／`SKILL.md` 约束与 `check:ai` 复算）、[ARCHIVE-REGISTER.md](ARCHIVE-REGISTER.md)（归档与恢复）。

## 2. 现行根级文档（含本页与归档登记；枚数不在标题里钉死，现读复算＝`ls docs/*.md | wc -l`，与下表行数同口径）

| 文档 | 内容 | 谁消费 |
| --- | --- | --- |
| [REQUIREMENTS.md](REQUIREMENTS.md) | 当前完整项目需求：终极需求、五层链路、需求清单、红线判据、缺口与待拍板、验收基线 | 所有人；新需求开工前必读 |
| [ARCHITECTURE.md](ARCHITECTURE.md) | 内核／能力包／宿主／客户端的分层与装配现状 | 改代码前定位层次归属 |
| [DESIGN-LONG-TASK-SPEC.md](DESIGN-LONG-TASK-SPEC.md) | Agent 长任务规划与执行规范（唯一承载） | 改预设长任务能力、读取白名单、进度与确认门面前 |
| [DESIGN-PRESET-SPEC.md](DESIGN-PRESET-SPEC.md) | 领域预设规范：目录包、声明契约、装载与信任、能力面 | 新增或修改 Agent 预设／目录包前 |
| [CONTRACTS.md](CONTRACTS.md) | 协议与契约：MCP 四工具、错误分类、IPC 投影、授权与安全 | 改方法、字段或错误分类前 |
| [DESIGN.md](DESIGN.md) | UI 设计规范要点（主题、令牌、组件宿主、视口验收） | 界面改动 |
| [AI-CONSTRAINTS.md](AI-CONSTRAINTS.md) | `AGENT.md`／`SKILL.md` 的位置、frontmatter、章节、写作规则与门禁 | 新增或修改 Agent／技能 |
| [VERSION-NEXT-BACKLOG.md](VERSION-NEXT-BACKLOG.md) | vNext 待执行与未完成总表 | 开工下一批前定位剩余工作 |
| [ARCHIVE-REGISTER.md](ARCHIVE-REGISTER.md) | 仓外归档根、清单、分组计数、恢复命令与门禁调整 | 查旧稿／回滚 |
| [README.md](README.md) | 本索引 | 文档入口 |

## 3. 裁定与设计预览（`design-preview/` 4 份）

| 文档 | 内容 | 谁消费 |
| --- | --- | --- |
| [design-preview/1119-Agent-Harness-垂类DSH-AI应用目标态重塑蓝图.md](design-preview/1119-Agent-Harness-垂类DSH-AI应用目标态重塑蓝图.md) | 1119 目标态重塑蓝图：定位、目标态架构、差距与路线 | 目标态施工与验收 |
| [design-preview/1119-Agent-Harness-垂类DSH-AI应用目标态重塑-细化设计.md](design-preview/1119-Agent-Harness-垂类DSH-AI应用目标态重塑-细化设计.md) | 1119 细化设计：插件描述符、目录包、`ctx.runs`／`ctx.checkpoints`、契约增量 | 目标态施工与验收 |
| [design-preview/1119-Agent-Harness-垂类DSH-AI应用目标态重塑-实施方案.md](design-preview/1119-Agent-Harness-垂类DSH-AI应用目标态重塑-实施方案.md) | 1119 实施方案：WBS、依赖、验收矩阵与待拍板映射 | 目标态施工与验收 |
| [design-preview/1076b-enabled-可选池与每会话模型-语义裁定.md](design-preview/1076b-enabled-可选池与每会话模型-语义裁定.md) | 1076b 模型可选池与每会话模型语义裁定（历史裁定；`CONTRACTS.md` 仍引用其条款） | 改模型可选池／会话模型轴前 |

## 4. 近批需求五件套（`02-需求/` 每目录固定 5 份；目录数现读 `ls -d docs/02-需求/*/ | wc -l`）

每目录固定 5 份：需求清单、方案评估、实施方案、方案验收、前端对接文档；本表只链**需求清单**，其余四件从需求清单内互链进入。这些是**当批过程与验收记录**，现态口径以现行规范与 `REQUIREMENTS.md` 为准。本表除 1129 外每行都对应一个目录，**1129 是唯一无目录的行**＝测试面取证批（不建目录的理由见 `REQUIREMENTS.md` §2 的 1129 行）；另有 1119 也不建五件套目录，它走的是上节 `design-preview/` 的三份设计件，与本表不同形制——故本表行数是唯一需要现读的数：`ls -d docs/02-需求/*/ | wc -l`（每目录恒为 5 份由 `scripts/check-five-piece.mjs` 机检保证，不在本文写乘积）。

| 需求 | 需求清单 | 范围 |
| --- | --- | --- |
| 1114 | [1114-预设Agent对话链与章节落盘-需求清单.md](02-需求/1114-预设Agent对话链与章节落盘/1114-预设Agent对话链与章节落盘-需求清单.md) | 预设 Agent 对话链、流式与章节落盘 |
| 1115 | [1115-桌面骨架存续与崩溃兜底-需求清单.md](02-需求/1115-桌面骨架存续与崩溃兜底/1115-桌面骨架存续与崩溃兜底-需求清单.md) | 桌面骨架存续与崩溃兜底 |
| 1117 | [1117-子智能体维度退场与预设目录化-需求清单.md](02-需求/1117-子智能体维度退场与预设目录化/1117-子智能体维度退场与预设目录化-需求清单.md) | 子智能体维度退场、预设目录化与资产→Skill 归类 |
| 1118 | [1118-三语适配收敛-需求清单.md](02-需求/1118-三语适配收敛/1118-三语适配收敛-需求清单.md) | 界面词条六语→中英韩三语 |
| 1126 | [1126-目标定位修订与全预设长任务对齐-需求清单.md](02-需求/1126-目标定位修订与全预设长任务对齐/1126-目标定位修订与全预设长任务对齐-需求清单.md) | 目标定位修订与全预设长任务对齐（该批时点 15/15；1127 塌角色后内置预设为 7 枚，复算命令见 [DESIGN-LONG-TASK-SPEC.md](DESIGN-LONG-TASK-SPEC.md) §2） |
| 1127 | [1127-AI-Harness目标态重塑与桌面落地-需求清单.md](02-需求/1127-AI-Harness目标态重塑与桌面落地/1127-AI-Harness目标态重塑与桌面落地-需求清单.md) | AI-Harness 目标态重塑与桌面落地（代码＋文档已入库 `25b572c`／`eddd900`） |
| 1128 | [1128-ComfyUI产出工作区边界与越界例外-需求清单.md](02-需求/1128-ComfyUI产出工作区边界与越界例外/1128-ComfyUI产出工作区边界与越界例外-需求清单.md) | ComfyUI 产出工作区边界与越界例外（**已拍板、已落码已入库、第二轮独立验收＝部分验收**：Q-01…Q-10 全裁定、无待决项；代码 `f78d8a2`、测试 `7499dae`、文档 `2e83662`／`07fd481`／`cbde05e`；15 条 AC＝通过 4／部分通过 9／未执行 2，未执行面实名＝在线出图／真机两跳例外／装机态（现盘无含 `app.asar` 的包件）／文件级真符号链接臂，目录级 `junction` 已取真证据）。〔原句「2026-12-18 已落码待收口：AC 取证与装机态臂未执行」的现在时于 2026-12-19 两轮独立复算后失效，保留供对照〕 |
| 1129 | 无五件套目录（测试面取证批，刻意不建） | 轻② dom 用例负载相关时序脆弱修因＋符号链接逃逸面由 `realpathSync` 替身升级到本机真 `junction`；生产面零改动；判据与取证归口 1128 方案验收第二轮（代码 `7499dae`、文档 `cbde05e`／`d90c0fa`） |
| 1130 | [1130-跨端工作区手机落码与PC登记-需求清单.md](02-需求/1130-跨端工作区手机落码与PC登记/1130-跨端工作区手机落码与PC登记-需求清单.md) | 跨端工作区：`apps/phone` 手机侧四板块落码（真盘对账／确认门接审批链／环境·预设按端真实化／续跑接档）＋「PC 作为工作区」与桌面侧**只登记未落码**。**部分验收**＝编译臂 RC=0 与十条不变量的代码级判据已过，真机全臂与单元层未执行（该工程现读无测试源集）；本批代码与文档随 2026-12-19 的收口提交入库，同轮 `apps/phone` 经用户授权正式在册（判定行见 `VERSION-NEXT-BACKLOG.md` 的 `NX-08`） |
| 1131 | [1131-长任务贯通与不兼容面退场-需求清单.md](02-需求/1131-长任务贯通与不兼容面退场/1131-长任务贯通与不兼容面退场-需求清单.md) | 长任务贯通（一次运行到交付清单、`progressMode` 收为两档并真生效）与工作区边界真实化＋死面整条退场（两条决策通道、运行期身份扩展件、`free-create` 链与确认门腿、`sessionShape` 轴）＋预设装载根落地。**代码已入库 `3b058bc`**（复算＝`git cat-file -e HEAD:packages/harness-agent/src/free-create-chain.ts` 退出码非 0，且 `git grep -n AGENT_LONG_TASK_PROGRESS_MODES HEAD -- packages/harness-agent/src/long-task.ts` 读回两值闭集）。〔原句「**代码已在工作树落码、未入库**……唯一未落项＝台账**读腿**的真实落点判定；验收待现跑，判定不预填」取于该 commit 之前，于 2026-12-19 失效，保留供对照——读腿与 `resume()` 扫描腿同批入库〕独立验收已现跑＝**部分通过（PASS with named gaps）**：八条闸＋五条子闸 RC 全 0、16 条 AC 中 12 条通过／2 条部分通过／2 条有未执行臂，逐条判定与未执行臂实名见该目录的 `…-方案验收.md` §2／§7 |
| 1133 | [1133-小说文件附件与长任务拆解分析-需求清单.md](02-需求/1133-小说文件附件与长任务拆解分析/1133-小说文件附件与长任务拆解分析-需求清单.md) | 输入框导入小说文件改为编码感知解码（BOM→UTF-8→GB18030）并以附件卡呈现、不再灌入文本域；图片/文件随用户消息显示缩略卡并持久化；协议只增 `AgentRunInput.documents` 与 `read_document` 分页工具；“剧本统筹智能体”按章节拆单元、提交计划、逐单元 `report_unit` 的长任务分析（`longTask {maxTurns:120, unitChars:4000}`）。**已落码并验收通过**（2026-12-22；真模型端到端等未执行臂见验收 §6） |

## 5. 验收证据（`test-evidence/` 当批取证件）

- [test-evidence/1098-acceptance-REPORT.md](test-evidence/1098-acceptance-REPORT.md) —— 1098 当批验收报告（连同目录内探针脚本）。
- [test-evidence/1104-acceptance-report.md](test-evidence/1104-acceptance-report.md) —— 1104 当批验收报告（连同目录内探针／读数）。

两批均为**历史当批取证**，保留作审计证据，不代表当前文档或当前验收状态。其余批次的取证件按纪律留在仓外 `tmp/`，不入仓。本仓**不设全局测试报告页**：现读 `docs/test-report.md` 不存在，也不新建——验收取证一律逐批归各批的 `…-方案验收.md`（1129 测试面取证批即归口 1128 方案验收第二轮）。

## 6. 归档与门禁

- **仓外归档**：`D:/code/_docs-archive-2026-12-18/`；清单 `MANIFEST.tsv` 记 310 个已跟踪文件的 `relpath | reason | bytes | sha256 | md5 | last commit`，`MANIFEST.sha256` 为 sha256 复核清单。逐组数量、原因、恢复命令见 [ARCHIVE-REGISTER.md](ARCHIVE-REGISTER.md)。
- **已归档出仓的现行面**：`docs/news/**`、旧 `docs/design-preview/`（1094／1097／1099／1101／1103／1110／1111）、1098–1113 旧五件套（13 目录）、`design/mobile*`、`design/desktop`、`docs/UI-UPSTREAM-BACKLOG.md`、`docs/DESIGN-AGENTS-SKILLS.md`、`docs/ARCHITECTURE.drawio`、旧版 `docs/README.md`。它们不再作为现行文档链接目标（逐项实测 `git ls-files <path>` = 0）。
- **`apps/phone` 未归档出仓，且自 2026-12-19 经用户授权正式在册**：在场性判据取形不变式而非枚数——`git ls-files apps/phone` **非 0** ＋ 目录在盘 ＋ `git log --diff-filter=D -- apps/phone` 无删除提交（`1f7ca90` 还向其补入 Gradle wrapper）。收口轮入库前现读为 184 件已跟踪＋9 件未跟踪（`git ls-files --others --exclude-standard apps/phone | wc -l`）；枚数随任何一批提交就变，不在本页钉死。被删除的是 `design/*`（`git ls-files design` = 0，见 `eddd900`／`174b75d`）。归档登记 `ARCHIVE-REGISTER.md` 的「移动端 202 件（含 `apps/phone/` 180 已跟踪）」行是**归档根清单数**、不是出仓结果，该件已随本批追加文末 §6「后续更正（2026-12-19）」段点名这一差异。判定行见 [VERSION-NEXT-BACKLOG.md](VERSION-NEXT-BACKLOG.md) 的 `NX-08`；**在册＝路线地位，不等于已验收**（手机侧真机臂与单元层未执行，见 `apps/phone/README.md` §13）。
- **门禁（`npm run check:docs`，当前 4 段）**：`check-five-piece`（`02-需求/**` 五件套形式、互链、编号闭环、索引断链）→ `check-doc-refs`（`REQUIREMENTS.md` ＋ `02-需求/**` 引用对齐与路径存在）→ `check-package-boundaries`（包边界）→ `check-agent-keywords`（智能体分派词表）。另有独立门禁不并入本命令：`npm run check:fsd`（渲染层 FSD 判据 R-FSD-01…09，基线只缩不增，P3 收口后才并入 `check:docs` 第五段）、`npm run lint`（oxlint，0 errors 阻塞、warnings 不阻塞）。
- 对外稿禁语门禁 `check-news-copy` 随 `docs/news` 归档退场；脚本快照在归档清单 `scripts/check-news-copy.mjs`，`docs/news` 不再在扫描面内。
- 新需求仍按 [.agents/skills/new-requirement-five-piece/SKILL.md](../.agents/skills/new-requirement-five-piece/SKILL.md) 走五件套，收口后按归档纪律清理。

## 7. 新版本需求文档（`new-version/`）

- 入口：[new-version/README.md](new-version/README.md)（先读 [00-总览与阅读路径.md](new-version/00-总览与阅读路径.md)）；目录内共 43 份内容文档 + 索引，分五层：源起与需求、核心机制最佳实践、25 个专项、工程实践、参考手册。
- 这组文档由分享讨论整理（2026-12-30 落盘并收口），不是本仓现行规范：与代码或 `DESIGN-LONG-TASK-SPEC.md`／`CONTRACTS.md` 冲突时以后者为准；`05` 附录 A 的「本仓现状」为 2026-12-30 现读，随代码演进会漂移。

## 8. Monorepo 与前端工程规范（`monorepo/`）

- 入口：[monorepo/README.md](monorepo/README.md)（一页结论 + 6 份文档：`01` 方案评估与决策、`02` 渲染层 FSD 规范、`03` 边界判据与门禁接入、`04` 迁移路线与验收、`05` npm workspace 规范、`06` 依赖版本审查）。
- 定位：分享讨论《前端 React 工程实施规范（Turborepo + FSD）》**对照本仓现盘逐项裁定后的落地结论**（2026-12-30 落盘并落码可机检面）。核心裁定：维持 npm workspaces 不引入 Turborepo/pnpm；**只集成工程规范不绑库——lint 用 oxlint 替代 ESLint**，架构边界走零依赖脚本；FSD 六层落到 `apps/desktop/src/renderer/src/`；补本仓红线 `@core` 只经 `shared/api` 与 slice `api/` 段进入；依赖全部升到最新（TS 7 / Vite 8 / Vitest 5 / Electron 45.8 / cordis rc.16 等）。
- 已落码：`scripts/check-renderer-fsd.mjs`（R-FSD-01…09）+ 基线 `scripts/renderer-fsd-baseline.json`（78 条，只缩不增）、`.oxlintrc.json`、根脚本 `check:fsd`/`lint`/`lint:renderer`、`.agents/skills/` 下 3 个技能件（`frontend-monorepo-standards`、`renderer-fsd-standards`、`dependency-version-governance`）。**未执行**：P2/P3 渲染层目录迁移（现盘仍平铺），未执行面实名见 `04` §3。与代码或 [../AGENTS.md](../AGENTS.md) 冲突时以后者为准。
