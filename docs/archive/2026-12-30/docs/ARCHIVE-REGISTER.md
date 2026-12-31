# 归档登记（2026-12-18）

> 本文是 2026-12-18 目标态清理的仓外归档登记：记录归档根、清单、分组数量与原因、恢复命令、删除面与门禁调整。
> 归档对象是**旧口径／旧设计／旧营销／旧移动端／旧五件套**；现行文档只保留当前口径，见 [README.md](README.md)。
> 恢复时不要把这些旧稿重新作为现行链接目标；按五件套取号规则另批重做。

## 1. 归档根与清单

| 项 | 值 |
| --- | --- |
| 归档根 | `D:/code/_docs-archive-2026-12-18/`（按仓内相对路径镜像） |
| 清单 | `D:/code/_docs-archive-2026-12-18/MANIFEST.tsv`（列：`relpath | reason | bytes | sha256 | md5 | last commit`） |
| 校验清单 | `D:/code/_docs-archive-2026-12-18/MANIFEST.sha256`（sha256sum 形制）；同目录 `MANIFEST.md` 为摘要 |
| 归档时源 | 工作树 HEAD `bd1ab89`（2026-12-18）；复制**当前工作树内容**（含 4 处未提交修改：`design/desktop/DESIGN.md`、`design/desktop/index.html`、`design/mobile/README.md`、`design/mobile-android/ARCHITECTURE.md`）；`last commit` 列记最后一次触及该路径的提交 |
| 规模 | **310 个已跟踪文件**，19,305,880 字节；310/310 的 sha256、md5、字节数在复制后复验一致（0 不符） |
| 归档快照里的旧 README | 旧 `docs/README.md`（57 KB，114 行；122 md / 18 目录旧计数与历史过程叙述）已作为 `docs/README.md` 存入归档，仓内由新索引取代 |

## 2. 分组、路径与原因

| 组（MANIFEST 的 reason 前缀） | 路径 | 数量 | 原因 |
| --- | --- | --- | --- |
| 旧 design-preview | `docs/design-preview/` 11 份（见下） | 11 | 1119 之前的旧设计／裁定：四模式、形态轴、四身份、六语与旧 UI 线框，已被 1114／1117／1118／1126 取代 |
| 对外稿层 | `docs/news/**`：9 份 md ＋ `evidence/pricing-page-2026-12-13.png` | 10 | 旧产品身份／四角色／子智能体调度／定价与营销漏斗；与“垂类 Super Agent 的 AI Harness 软件＋桌面端聚焦”冲突 |
| 旧五件套 | `docs/02-需求/` 13 个旧目录 × 5 份（见下） | 65 | 1098–1113 已完成批次的旧口径与旧轴线（调度／forms／四身份／六语）；只作历史审计，不作现行依据 |
| 移动端 | `apps/phone/`（180 已跟踪）、`design/mobile/`（21）、`design/mobile-android/`（1） | 202 | 旧移动端演示客户端／设计（9 屏 `DemoRepository`；无 longTask／Agent 预设；15 位专家、子智能体话术）；与桌面端聚焦冲突 |
| 旧桌面设计稿 | `design/desktop/**` | 17 | 2026-11-27 v0.2.0、28 状态、1067 设计稿；非现行设计 |
| 旧根级文档 | `docs/UI-UPSTREAM-BACKLOG.md`、`docs/DESIGN-AGENTS-SKILLS.md`、`docs/ARCHITECTURE.drawio`、旧 `docs/README.md` | 4 | 旧上游扩展清单（六语前提）、旧“十五个智能体／可调子智能体”职责与调度设计、旧 v1.4 四模式架构图、旧索引快照 |
| 退场门禁 | `scripts/check-news-copy.mjs` | 1 | 随 `docs/news` 归档退场；其词表出处依赖旧 `docs/news/10-*.md`，新闻层移除后不再有机检对象 |
| **合计** | | **310** | |

**旧 design-preview 11 份**：`1094-会话输入区交互重构-设计预览.html`、`1097-授权控制交互-设计预览.html`、`1099-四模式与自由会话形态-方案细化与开发规划.md`、`1099-四模式与自由会话形态-语义裁定.md`、`1101-四身份交互与会话链-设计预览.html`、`1103-文档链路重建与旧版清理登记.md`、`1110-会话模式对齐DSH-Agent预设-设计预览.html`、`1110-会话模式对齐DSH-Agent预设-语义裁定.md`、`1110-后续落码面整合与开发规划.md`、`1111-模型连接面板收敛与远端型号选取-设计预览.html`、`1111-模型连接面板收敛与远端型号选取-语义裁定.md`。（保留：`1076b-…md`（CONTRACTS 仍引用其模型条款）＋ `1119-*` 三份目标态稿。）

**旧五件套 13 目录**：`1098-四角色预设与调度执行面`、`1100a-会话形态轴两值化与free直调链`、`1101a-四身份交互与会话链`、`1102-身份单源与描述符投影水合`、`1104-UI框架全面适配为soforge-design`、`1105-会话模式落地`、`1106-调度持久化与授权收口`、`1107-会话模式角色扩展`、`1108-生图高级面板`、`1109-设置面子智能体归位`、`1111-模型连接面板收敛与远端型号选取`、`1112-智能体管理页默认值面收敛`、`1113-档位芯片常驻与草稿档转交`。
**保留的 02-需求 目录**：`1114`、`1115`、`1117`、`1118`、`1126`（各 5 份，已跟踪）＋ `1127`（5 份，当批在飞）。

## 3. 未归档的删除面

- `design/mobile/screenshots/`：**66 个未跟踪截图**，按指令直接删除，不入归档、不入 manifest。
- `apps/phone` 下被 `.gitignore` 忽略的构建产物（`.gradle/`、`app/build/`、`build/`、`local.properties`，共约 1796 个文件）随目录删除；不在 git、不在 manifest；属可重建产物，未归档。
- 其余归档路径均先复制、校验后才从工作树删除；Git 历史保留原提交。

## 4. 恢复

- **从归档恢复**：把 `D:/code/_docs-archive-2026-12-18/<relpath>` 按同名相对路径复制回仓库；用 `MANIFEST.tsv` 的 sha256／md5 复核。
- **从 git 历史恢复**：`git checkout bd1ab89 -- <relpath>`；或 `git show bd1ab89:<relpath>`。前置条件：该内容在 `bd1ab89` 已提交。未提交的 4 处 design 修改只在归档副本中。
- **溯源**：`git log --oneline -1 -- <relpath>`；`git log --oneline --stat -- <relpath>`；`git show bd1ab89 -- <relpath>`。
- 例：`git checkout bd1ab89 -- apps/phone`、`git checkout bd1ab89 -- docs/news`、`git checkout bd1ab89 -- docs/02-需求/1098-四角色预设与调度执行面`。
- 归档根若迁移，以本登记与 `MANIFEST.sha256` 为准；仓内不再保留旧稿副本。

## 5. 同批文档与门禁调整

- `docs/README.md` 已重建为只列现存文档的当前索引（本页亦登记其中）；当前 `docs/` 下 Markdown 共 **46** 份：根级 10（含本页与 README）＋ `design-preview/` 4 ＋ `02-需求/` 6 目录×5＝30 ＋ `test-evidence/` 2。复算 `find docs -name '*.md' | wc -l`。
- **门禁**：`package.json` 的 `check:docs` 去掉末段 `check-news-copy`（现为 4 段：`check-five-piece` → `check-doc-refs` → `check-package-boundaries` → `check-agent-keywords`）；`check:news-copy` 脚本条目删除；`scripts/check-news-copy.mjs` 已归档。
- `scripts/check-doc-refs.mjs`：`FLAT_DIRS = []`，扫描面与输出不再含 `docs/news`；仅扫 `docs/REQUIREMENTS.md` ＋ `docs/02-需求/**`。
- `scripts/check-agent-keywords.mjs`：仅改注释与失败提示的出处（从已归档的 1094 设计预览改为当前 `DESIGN-LONG-TASK-SPEC.md` §2／§11、`DESIGN-PRESET-SPEC.md` §18 与 1117 需求清单）；C-09 判据逻辑未动。
- 链接修复：`1114-…-需求清单.md`（2 处）、1117 三份文档（共 5 处）与 `docs/REQUIREMENTS.md`（18 处：11 个旧 02-需求 链接＋7 个 `DESIGN-AGENTS-SKILLS.md` 链接）中指向归档件的 Markdown 链接已转为纯文本；`docs/README.md` 重建时移除全部旧链接。
- 为让 `check-doc-refs` 的弱断言占比闸门（上限 45%）在旧 02-需求 归档后仍成立：`1115-…-方案验收.md:99` 的日志字面量 `inputPokes:50` 与 `1126-…-方案验收.md:47` 的冒烟输出字面量 `active:32` 原被 `符号:行` 正则误认成两条弱断言（旧文档移除后只剩这两条＝100%）；已在同行补 `<!-- doc-ref:ignore 日志字面量，非行锚 -->` 逐行豁免，正文与日志字面量未改。复跑 `check-doc-refs`：31 份文档、2 条引用均豁免、强 0／弱 0、死路径 0，RC=0。
- **留给 lead 同批处理的残留 Markdown 链接**（未改这些正文）：`docs/ARCHITECTURE.md:12`、`docs/DESIGN-LONG-TASK-SPEC.md:21`、`docs/DESIGN-PRESET-SPEC.md:5` 各自仍链到已归档的 `DESIGN-AGENTS-SKILLS.md`；`AGENTS.md:21,137` 仍链到已归档的 `apps/phone/README.md`，`AGENTS.md:133` 仍链到 `docs/DESIGN-AGENTS-SKILLS.md`；根 `README.md` 与 `docs/REQUIREMENTS.md` 正文的旧路径引用为纯文本（允许，正文更新由 lead 负责）。

## 6. 后续更正（2026-12-19，用户拍板「正式将移动端注册」）

§2 表「移动端」行的 202 件是**归档根里的清单数**（`apps/phone` 180 ＋ `design/mobile*` 22），
但工作树里实际删除的只有 `design/mobile*`——`apps/phone` 未随该批出仓，仍在仓、仍在被后续批次落码（复算＝`git ls-files apps/phone` 非 0，
与 `git log --diff-filter=D -- apps/phone` 为空）。同批 §3 第二条「随目录删除」句因此只对 `design/mobile*` 成立：`apps/phone` 的
`.gradle/`／`app/build/`／`build/`／`local.properties` 从未随任何删除动作消失，它们只是被 `apps/phone/.gitignore` 忽略的本机产物。
该目录自 2026-12-19 起与 `apps/desktop` 并列**正式在册**（判定行见 [VERSION-NEXT-BACKLOG.md](VERSION-NEXT-BACKLOG.md) 的 `NX-08`；
仓规面见 `AGENTS.md` 开头段与「手机形态」段），在册只改变路线地位、不改变验收态。本文其余分组不受影响。

> 本节写在**文末**而不是插在 §3 末尾：插入会把 §4 的行整体下移，让写入时点仍在引用 `docs/ARCHIVE-REGISTER.md:47` 的 `docs/02-需求/1127-…-方案验收.md` 硬锚失配（复算＝`node scripts/check-doc-refs.mjs` 的失败行）；该锚改回符号形制后，本句只作成因记录。
