# SoForge Harness · 桌面端交互优化设计稿（design/harness）

> 交付日期：2027-01-01 · 交付团队：UI 设计全栈专家团（主理人编排，视觉 / 体验 / 前端 三阶段）
> 输出位：`design/harness/`（2027-01-01 用户指定；已在 `AGENTS.md` §3 根目录纪律与 `scripts/check-root-hygiene.mjs` 登记为入库白名单）。
> 本轮范围：**只出设计稿与规范，不改 `apps/desktop` 源码、不改 `soforge-design` 公共包、不装依赖、不引外网资源**。

---

## 0. 先看什么（评审路线）

| 顺序 | 文件 | 看什么 | 预计 |
| --- | --- | --- | --- |
| 1 | 双击打开 **`index.html`** | 高保真可交互设计稿（评审台 + 产品画框）：切场景 / 主题 / 视口 / 演示态，实际点一遍 | 5–10 分钟 |
| 2 | 本文 §1–§6 | 为什么改、改了什么、怎么落地 | 10 分钟 |
| 3 | `UX-SPEC.md` | 体验规范全文：诊断 UX-01…、信息架构、流程 F1–F6、输入区、状态闭集、a11y 与两档、验收清单与 testid 契约、落地批次 B1–B6 | 按需查 |
| 4 | `DESIGN-TOKENS.md` + `assets/tokens.css` | 视觉方向与令牌（三主题、字阶、布局栅格、组件视觉规范、禁止项、与 `soforge-design` 的映射） | 按需查 |

**目录**

```
design/harness/
├── index.html            # 评审台外壳（25 行）：工具条 + 画框宿主 + 演示态面板
├── README.md             # 本文件：总说明 + 诊断摘要 + 裁决记录 + 验收证据 + 落地方案
├── DESIGN-TOKENS.md      # Phase 1 视觉方向与令牌规范（411 行）
├── UX-SPEC.md            # Phase 2 体验规范（850 行）
└── assets/
    ├── tokens.css        # 令牌实现（542 行，三主题 + 语义色 + 间距/字阶/动效 + --so-* 对齐块）
    ├── app.css           # 设计稿组件与布局样式（2951 行，只消费 --sf-* 语义令牌）
    ├── app.js            # 场景 / 主题 / 视口 / 演示态 / 交互逻辑（1947 行，原生 JS 零依赖）
    └── demo-data.js      # 演示数据：20 个交付单元、结论、计划/待办/交付清单文案（101 行）
```

- **零构建、零 CDN、零 fetch**：`file://` 双击即可运行；三个 woff2 字体（HarmonyOS Sans SC 400/500/700）走 `tokens.css` 内相对路径 `../../../apps/desktop/src/renderer/src/assets/fonts/`，取不到时回退系统字体栈。
- 设计稿**不接后端**：生成结果、图片预览、下载按钮等均为演示态，不落盘。

---

## 1. 一句话方向

**延续铁核的灵魂，去掉铁核的噪点。**

保留「暖炭黑 + 琥珀金 + 锻钢青」这一眼可辨的产品色相与等宽技术眉标气质；砍掉装饰层（警示条纹、扫描线、铆钉、角括、渐变字）、砍掉 6.5–9.5px 的微字号（现状 `workspace.css` + `desktop.css` 合计 **156 处 < 10px**，正文档位 14px 只有 1 处）、砍掉无差别发光，把对比度和垂直空间还给**任务与输入**。

现状不是「不好看」，而是「好看的东西没用在承载信息的地方」：`current-01.png` 里最亮的是品牌字、渐变标题和输入框上方的琥珀色悬浮 chip，而用户真正要做的两件事——**选 Agent 预设、看长任务进度**——一处也没被强调。

---

## 2. 现状诊断（TOP 问题，详见 `UX-SPEC.md` §1 与 `DESIGN-TOKENS.md` §1.2）

| 编号 | 级别 | 问题 | 取证 |
| --- | --- | --- | --- |
| UX-01 | P0 | **旧叙事占据界面**：欢迎区写「面向 ComfyUI 的生图控制台。选择工作流、写好提示词，并在下方确认调用模式与本地链路状态」「三个工作流直连 ComfyUI」；词条里 8 处「铸造」、设置组名「五层链路 · HARNESS」、关于页「桌面生图控制台」——「形态 / 调用模式」轴已在 1114 整面退场，产品已转为 Agent 预设 + 长任务 + 技能 | `locales/zh-CN/*.json`、`WorkspaceWelcome.tsx` |
| UX-03 | P0 | **长任务终态会说谎**：`SessionLongTaskCard` 用 `done|skipped|failed` 判「收口」且无条件绿 chip，存在失败单元时仍显示「全部单元已收口」；投影 `done` 只计 `done` 与卡片判据错位 | `session-projection.ts:458`、`SessionLongTaskCard.tsx:12/38/68` |
| UX-04 | P0 | **审批层级倒挂**：`ToolApprovalDialog` 里「拒绝」恒为 danger 填充主按钮、无 `riskTier` 分支、无二次确认、无默认焦点在拒绝——违背「危险操作默认取消」红线，中性工具时主次也反了 | `ToolApprovalDialog.tsx:108` |
| UX-02 | P0 | **空态 CTA 竞争是「前提未前置」**：无工作区时「新建会话」仍可点，靠 `toasts.needWorkspace` 事后报错；左栏 NO WORKSPACE 与舞台英雄区各占一个 CTA | `WorkspaceWelcome.tsx`、`WorkspaceRail.tsx:300` |
| UX-07/18 | P1 | **输入区控件过载 + 常驻占位**：一条底栏塞 `＋`/授权 chip/规划开关/张数步进/模型/发送，外加框上悬浮座位 chip、框下「本地」与恒显「0%」；「未配置模型」「暂无可落座的智能体」是阻断/空态却以灰字呈现 | `WorkspaceComposer.tsx:989-1052/1206-1301/1483-1530` |
| UX-11/12 | P1 | **1024 档没有断点且藏错东西**：断点为 1180/980/760，1024 落在空档；760 档隐藏的是**计划相位 chip（状态）**，而该收的文字按钮在平铺 | `workspace.css:3270/3280/3325/4171/4175` |
| UX-06 | P1 | 任务信息双份呈现：`ws-plan-stack` 顶部常驻三卡 + `WorkspaceAgentCard` 内再嵌 compact 长任务卡 | `WorkspaceView.tsx:3714-3739`、`WorkspaceAgentCard.tsx:112` |
| UX-16 | P1 | 设置中心 14 个旧分区按系统模块平铺（智能体管理 / Agent 预设 / 技能管理 / 工具管理 / 工作流模板 / 提示词预设…），命名近义、去错页；默认授权档位藏在「通用」 | `SettingsScreen.tsx`、`SettingsGeneralPanel.tsx:35` |
| 视觉 | — | 明度台阶压平（公共包 ironcore `bg-surface` 与 `bg-elevated` 同值 `#2a2a2a`）→ 满屏靠 2px 描边 + 发光区分；字族声明（Orbitron / Rajdhani / Share Tech Mono）与实际分发（仅 HarmonyOS Sans SC）不一致，字宽随机器变 | `theme.css`、`soforge-design/dist/tokens.css` |

---

## 3. 优化原则（冲突时按序）

1. **内容先于容器**：装饰元素答不出「它承载什么状态」就删。
2. **一屏一个主 CTA、一屏一个最强信号**：光晕/强调色是预算，同屏最多 2 处发光（焦点环 + 运行中/待审批）。
3. **层级用明度台阶讲，不靠描边堆**：四级面 bg → surface → elevated → overlay 差值 ≥ 6 亮度点；描边一律 1px；卡片内不再套卡片。
4. **可读性是硬指标**：最小字号 11px，正文 14px，任何文字对比度 ≥ 4.5:1，禁止用 `opacity` 弱化文字。
5. **状态词来自闭集，视觉随状态走**：闭集外的词不进界面；颜色不临时发明。

---

## 4. 新信息架构（摘要）

### 4.1 工作台五区（`UX-SPEC.md` §3.1–§3.2）

| 区 | 现状 | 新稿 |
| --- | --- | --- |
| 窗口栏 36px | 品牌 + 面包屑（`工作台 · 会话名`）+ 引擎状态 + 窗口三键 | **删面包屑**（「我在哪」由左栏选中项 + 舞台头标题表达）；品牌 + 可点引擎状态 + 命令面板入口（⌘K）+ 窗口三键 |
| 左栏 268 / 232（可折叠） | 搜索框 + `＋新会话` + 工作区折叠树 + 会话列表 + 账号卡 + 两枚无文字图标按钮 | 命令面板取代常驻搜索；工作区**单行选择器**（含「添加工作区」入口）；会话列表四段：**进行中 / 今天 / 近 7 天 / 更早**；运行中＝6px 呼吸点，待审批＝warning 点 + 「待审批」；账号卡未登录整卡是按钮，已登录右侧一枚「设置」；**删两枚无文字图标按钮**（主题/语言归设置） |
| 舞台头 44px | 双层：7.5px mono crumb + 13px 标题；右侧 4 枚计划文字按钮 | **单行上下文条**：折叠侧栏 + 标题 15/500（ellipsis）+ 状态 chip；右侧计划 chip（规划中/待评审/已批准）+ 迷你进度条（56/40px）+ 溢出菜单 |
| 会话流 | 欢迎区 / 用户气泡 / 生成卡 / 计划卡 / 待办卡 / 长任务卡 / 审批弹窗各说各话 | 欢迎区改为 **`EmptyStage` 三态（A 无工作区 / B 有工作区无会话 / C 空会话）**，任何时刻只有 1 个主 CTA；提案 3 枚示例任务 chip 填入输入区；四套任务卡合并为 **一张统一任务卡**（`data-task-kind` 切 plan/todo/longtask/delivery）；删除回合内 compact 长任务卡；审批默认走**会话内状态条**，「查看详情」才开弹窗 |
| 输入区 | 3 行 + 框上悬浮座位 chip + 框下「本地」/「0%」 | 三行（上下文行按需 → 文本域 → 底条）；**底条恰好 6 槽**：`＋`、Agent 预设 chip、授权档位 chip、模型 chip、溢出 `⋯`、发送/停止；张数步进 / 规划开关 / 打开目录 / 刷新分支收进溢出；上下文占用 **≥70% 才出现**；删常驻「本地」「0%」与框上座位 chip |

### 4.2 设置中心：从 14 个旧分区到 5 组 12 项（`UX-SPEC.md` §3.3）

| 新组 | rail 项 | 对应旧 id | 合并方式 |
| --- | --- | --- | --- |
| **开始用** | Agent 预设 | `agent-presets` + `agents` | 合并；页签「预设名单与启停」/「默认与本工作区」 |
| | 技能 | `skills` + `tools` + `workflows` | 合并；页签「技能清单」/「默认参数与草稿」/「模板绑定（只读）」 |
| | 提示词预设 | `prompts` | 保留（改名自「预设提示词」） |
| **怎么跑** | 模型 | `model` | 保留；未配置时挂 warning 状态点 |
| | 引擎连接 | `connection` | 保留；挂 online/offline 状态点 |
| | 授权与安全 | 新 `auth` | 吸收「通用」里的默认授权档位 + 外部确认策略徽标 |
| **看与感** | 外观 / 快捷键 / 通用 | `appearance` / `shortcuts` / `general` | 通用减负（移出授权档位） |
| **扩展** | 扩展与插件 | `plugins` + `ext:*` | 保留 |
| **关于** | 关于 / 个人资料 | `about` / `profile` | 保留 |

**旧 id 不删、全部继续可用**（复用 `LEGACY_SETTINGS_SECTIONS` 扩表）：`agents → agent-presets(tab=roster)`、`agent-presets → tab=default`、`tools → skills(tab=defaults)`、`workflows → skills(tab=binding)`、`language → appearance`（已有）、`ext:*` 原样；`onSection` 对外仍上报旧语义字符串，rail 高亮用 `resolveNavId()`。设计稿演示：`?scene=settings&sec=skills&tab=defaults` 复现 `initialSection='tools'` 的落点。

### 4.3 文案与概念收敛（`UX-SPEC.md` §3.4，31 条全表）

- 概念口径：只有 **Agent 预设**可称「Agent」（7 枚内置），其余能力是 **技能/Skill**；界面不得出现「子智能体」「调起另一个 Agent」。
- 典型改写：「把想象，铸成资产」→「把一件事说明白，交给一个 Agent 预设」；「三个工作流直连 ComfyUI」整行删除；「N 个铸造任务进行中」→「N 个任务进行中」；「智能体座位 / 暂无可落座的智能体」整控件删除，改为输入区「Agent 预设 chip」；「搜会话 / 提示词」→ 命令面板「搜索会话、预设与设置项」。
- 迁移原则：**能用同 key 改值就改值**；新增 key 三语同批；删除 key 同批删（或先 `@deprecated` 一轮）；`keywords` 搜索别名保留历史词形（老用户仍搜得到）；**不碰任何 `data-testid`**。

---

## 5. 关键状态与交互闭集（摘要，详见 `UX-SPEC.md` §4–§6）

- **长任务卡级 5 值**：未开始 / 进行中 / 待审批 / 已完成 / 已中止。`done` 副标：`failed>0` → 卡头 1 枚 danger chip「N 项失败」+ 摘要行文字注「含 N 项未通过」（**不得绿**）；`failed=0 && skipped>0` → 卡级 success，「N 项跳过」走 `text-tertiary` 文字注（不另起第二枚绿 chip）；其余 → `已全部完成`。
- **单元 5 值**：待执行 / 进行中 / 已完成 / 已跳过 / 失败；`done` 只计 `done`，`skipped`/`failed` 不计入；`conclusion` 只对终态单元显示。
- **未知态** `longTask.known=false`：**不渲染任务卡**，仅一行「本会话未记录任务进度」，不出现 `0%`、空进度条、`0/0`。
- **审批闭集五值 ↔ 三枚按钮**：`allowed-once`＝仅本次允许；`allowed-session`＝本次会话允许；`rejected`＝拒绝 / Esc / 遮罩 / 右上关闭；`cancelled`＝运行被中止而请求未作答（落点「本次调用已取消」，不得显示成已拒绝）；`unavailable`＝工具不可用，**不弹窗**，只流内一行提示（`tool-approval-unavailable`）。
- **危险审批**（删除 / 覆盖 / 越界 / `full-access`）：默认焦点在「拒绝」且**权重互换**——「拒绝」升为 accent 主按钮，「允许一次」降为 surface 次按钮（`DESIGN-TOKENS.md` §7.8 / 主理人裁决 Q-05）；「允许一次」需**二次点击**（armed 后才变「再次点击确认」+ danger 描边，不用主色推销不可撤销动作）；越界/删除不支持「本次会话允许」（置灰并说明）；Esc 语义＝取消，不等于确认。
- **授权三档**：每次询问（默认）/ 自动审批 / 完全访问（切换需行内二次确认，确认前 chip 档位不变）；运行中改档给说明行。
- **计划 4 态**：无计划 / 规划中 / 待评审 / 已批准；规划态输入区与发送行为按 `UX-SPEC.md` §4.4。
- **预算提示三态**：`estimate` / `over`（只提示不阻断，发送仍可点）/ `limit`（退化只显上限）。

---

## 6. 视觉规范摘要（详见 `DESIGN-TOKENS.md`）

- **三主题**：`ironcore`（默认暗，暖炭黑 + 琥珀金）、`nexus`（暗，冷青 + 品红）、`daylight`（亮）——只换令牌不换类名，不新增第四套配色。
- **面层级**（ironcore）：`bg #171614 / surface #1f1e1c / elevated #262422 / overlay #2d2a27`；描边统一 1px，2px 只留给「选中会话左指示条」与「运行中卡左缘」。
- **字阶 7 级**：11 / 12 / 13 / 14 / 16 / 20 / 28（全部 `calc(Npx * --sf-font-scale)` 兼容 90/100/110% 界面档位）；只用 400/500/700；中文不做 uppercase；数字 `tabular-nums`。
- **光晕预算**：同屏最多 2 处（焦点环 + 运行中/待审批）；hover 不发光，只提描边。
- **焦点环**：所有交互元素 `:focus-visible` 用 `--sf-focus-ring`（实测三底最小 6.64:1）。
- **两档视口**：1320×860 与 1024×700 均以真实 px 渲染验收（画框不缩放；评审台「适应窗口」只 transform 外层）。1024 档四条判据：① 舞台头 title ellipsis 后 chip 仍在 ② 任务卡单元行不折行 ③ 审批弹窗 440 宽在窗内 ④ 设置页无横向滚动。
- **输入区高度**（主理人裁决 Q-01）：常驻基线 ≈120（1024 档 ≈114），上限 132；附件/预算/上下文行按需出现时 ≤150（1024 档 ≤144）。
- **禁止项 11 条**：不新增配色、不硬编码色值（只准 `var(--sf-*)`）、不用渐变字、不禁用焦点环、危险操作默认焦点在取消、不做装饰性动效、字号不小于 11px、不两层以上嵌套描边、不用图标当文案、常驻占位不常显、不改公共包内部类名（只改 `--so-*` 令牌值）。

---

## 7. 设计稿怎么用（`index.html`）

**评审台工具条**：场景（空态 / 会话进行中 / 会话完成 / 设置中心 / 审批弹窗）· 主题（ironcore / nexus / daylight）· 视口（1320×860 / 1024×700）· 缩放（适应窗口 / 1:1，只缩放外层，画框内部始终真实 px）· 演示态面板开关。

**右栏「演示态」面板**（点一下即生效，不占产品画框）：

- 空态 A / B / C；长任务卡 6 态（未开始 / 进行中 / 待审批 / 已完成 / 已中止 / 未知）；终态副标（全部完成 / 含失败 / 含跳过）；卡内区块（长任务 / 计划 / 待办 / 交付清单）；计划相位 4 态
- 审批（非危险 / 危险 / 已取消 / 不可用）；授权档位 3 档（选完全访问 → 行内确认 `auth-tier-confirm`）；预算 3 态；上下文占用（隐藏 / 72% / 91%）；输入区 6 态（默认 / 未配置模型 / 无工作区 / 运行中 / 预算 / 上下文）；引擎 3 态
- 设置页分组与技能页三个页签；左栏折叠；任务卡展开/折叠

**画框内可点**：折叠左栏（`⌘B` 语义）· 折叠/展开任务卡 · 审批状态条「查看详情」开弹窗 · 危险弹窗「允许一次」需二次点击（文案会原地提示、不发决定）· Esc/遮罩 = 拒绝并回焦触发元素 · 弹窗内 Tab 循环 · ⌘K 命令面板 · 授权/溢出/模型/预设四个下拉菜单 · 计划评审弹窗（舞台头「查看评审」或计划段「打开评审」→ `plan-review-approve` 批准 / `plan-review-keep` 继续规划 / Esc 返回规划）· 空态示例任务 chip（点击才填入输入区）· 文本域 Enter 发送（disabled 时不发，Shift+Enter 换行）。

**URL 参数（评审与截图用）**：
`?scene=welcome|session|done|settings|approval`、`theme=ironcore|nexus|daylight`、`vp=1320x860|1024x700`、`empty=A|B|C`、`task=idle|running|awaiting|done|aborted|unknown`、`flavor=all|failed|skipped`、`kind=longtask|plan|todo|delivery`、`plan=null|planning|review|locked`、`approval=safe|danger|cancelled|unavailable`、`tier=ask-every-time|auto-approve|full-access`、`budget=estimate|over|limit`、`ctx=off|warn|danger`、`composer=default|no-model|no-workspace|running`、`emit=online|offline|standby`、`sec=model|skills|agent-presets|auth`、`tab=roster|default|defaults|binding`、`rail=open|closed`、`taskOpen=auto|1|0`、`chrome=0`（只留画框）、`panel=0`、`reduce=1`、`sim=a,b,c`（顺序点击 `data-act` 回放）、`audit=1`（往页面塞几何审计 JSON）、`planReview=1`、`planWarn=1`、`sampleText=…`。

**旧深链兼容**：`?scene=settings&sec=tools` → 技能页「默认参数与草稿」页签、`sec=agents` → Agent 预设「预设名单与启停」、`sec=workflows` → 技能「模板绑定」、`sec=language` → 外观（面板「设置页」里也有「旧链 tools→技能」可直接点）。

**默认场景**：`scene=session` 默认 `task=awaiting`，一屏同时看到审批状态条 + 长任务卡 + 计划 chip + 运行中停止键；`scene=done` 默认 `done` + 任务卡展开；`scene=welcome` 默认空态 B 且输入区不预填。

**testid 契约**：保留 `UX-SPEC.md` §8.2 表中的全部既有 `data-testid`（`long-task-card/count/bar/current/finished/unit(+data-unit-key/data-unit-status)/summary/unit-conclusion`、`plan-card`/`plan-*`、`todo-*`、`session-plan-stack`、`stage-plan-*`、`tool-approval-*`、`auth-tier-*`、`composer-*`、`agent-seat` 等）；新增一律 kebab-case（`approval-bar`、`tool-approval-unavailable`、`composer-model-chip`、`settings-nav-status`、`settings-tabs`…）。`long-task-card` 仍是任务卡卡根的唯一 testid，`data-task-kind` 承担语义区分。

---

## 8. 落地方案（`UX-SPEC.md` §9，本轮不改源码）

```
B1 令牌与壳层 ──▶ B2 工作台 IA ──▶ B3 输入区 ──┬─▶ B4 任务卡统一 ──▶ B6 a11y + 1024 + 三语文案
                                              └─▶ B5 审批与设置重组 ──┘
```

| 批次 | 主改文件（`apps/desktop/src/renderer/src/` 下） | 要点 |
| --- | --- | --- |
| **B1** 令牌与壳层 | `styles/theme.css`、`workspace.css`、`desktop.css`、`components/WindowBar.tsx`、`layouts/WorkspaceLayout.tsx` | 引入 `--sf-*` 与 `--so-*` 对齐块；删未分发字体声明、删装饰、2px→1px；窗口栏删面包屑、加命令面板入口 |
| **B2** 工作台 IA | `WorkspaceRail.tsx`、`WorkspaceStageHeader.tsx`、`WorkspaceWelcome.tsx`（→ `EmptyStage`）、`RailAccountCard.tsx`、`WorkspaceView.tsx` | 工作区选择器；会话四段；舞台头单行；空态三态唯一 CTA；左栏 `attentionIds` 待审批信号 |
| **B3** 输入区 | `WorkspaceComposer.tsx`、`AuthTierChip.tsx`、`AuthTierMenu.tsx`、`desktop.css` composer 段 | 删 `composer-hero`；底条 6 槽 + 溢出菜单；上下文 ≥70%；删「本地」；门禁顺序按 §5.6 |
| **B4** 任务卡统一 | `SessionLongTaskCard.tsx`（→ `SessionTaskCard`）、`SessionPlanCard.tsx`、`SessionTodoCard.tsx`、`WorkspaceAgentCard.tsx`（删 compact）、`WorkspaceThread.tsx` | 一卡四态（`data-task-kind`）；修 UX-03；`aria-valuetext`；testid 全保留 |
| **B5** 审批与设置 | `ToolApprovalDialog.tsx`、`WorkspaceView.tsx` 审批段、`SettingsScreen.tsx`、`SettingsRail.tsx`、`SettingsGeneralPanel.tsx`、新 `SettingsAuthPanel.tsx`、`App.tsx` legacy 映射 | 危险分档 + 二次点击 + 默认焦点；会话内状态条；设置 5 组 12 项 + 页签 + 状态点；`LEGACY_SETTINGS_SECTIONS` 扩表与 `SETTINGS_NAV_KEY_BY_SECTION` 补键 |
| **B6** a11y / 两档 / 文案 | `workspace.css`（1024 档 + reduced-motion）、`WorkspaceView.tsx`（跳过链接、快捷键、焦点回位）、三语 `locales/*`、`SettingsShortcutsPanel.tsx` | §3.4 全表 31 条；新 key 三语同批；1024 档四条判据；退回键表更新 |

> B1 必须先做；B6 必须最后；B3/B4 可并行；B5 的 `SettingsScreen` 与 B2 的 `onOpenSettings` union 同批合并。

---

## 9. 验收证据（2026-12-31 ~ 2027-01-01 实测）

**视觉合规走查**（`frontend-design-architect`，只读，17 个 URL 快照 × 1036 个文本节点 + 真实 Tab 走位）：

- 字号 0 处 < 11px；文字对比度 0 处 < 4.5（最低 4.65：ironcore `.tasksummary-note`）；裸 hex / rgb 0；渐变与渐变字 0；opacity 弱化文字 0（唯一 0.45 在运行点呼吸关键帧）；嵌套描边 0 层；同屏发光最多 1 处；reduced-motion 下无限动画 0 且状态词保留。
- 焦点环：30 个可聚焦元素全部有环（最小 6.64:1，overlay 底）；**唯一缺陷 F-01 主输入框无环已由主理人修复**（`.composer:focus-within` 补 `box-shadow: inset 0 0 0 1px var(--sf-color-accent)`，复测 7.75 / 12.93 / 7.27）。
- 1024 四条判据 4/4 通过；审批状态条 1024 两行不截断路径；模型 chip 1024 不省略。
- failed 语义正确：卡级 danger chip 仅 1 枚，无绿 chip；`long-task-unit` 数 = total、`data-unit-status="done"` 数 = `data-done`（skipped 不计入）。

**主理人修订（基于走查的 F-02…F-05 与 Q-01/Q-02 裁决）**：

- F-02 去掉 `.frame :focus-visible` 的 `border-radius` 覆写（聚焦不再改形状）。
- F-03 空态（welcome）不再渲染附件 chip 与预算行，输入区回到基线高度。
- F-04 演示文案「铸炉学徒三视图」→「学徒三视图」（5 处）。
- F-05 跳过态与失败态同构：`long-task-finished`（success，文案「已完成」）+ `long-task-skipped-note`（文字「N 项跳过」），不再出现第二枚绿色 chip。
- Q-01 输入区常驻高度口径统一为「≈120，上限 132；含上下文行 ≤150」（两份规范已补裁决注）。
- Q-02 跳过态副标走文字（对齐 `UX-SPEC.md` §6.1，与 failed 态「1 枚卡级 chip + 1 行文字注」同构）。

**复跑**：`node tmp/harness-design/audit/run-matrix.mjs`（17 快照）与 `ta-focus2.mjs`（文本域聚焦探针）在修订后复测通过：`small=0 / low=0 / noRing=0`，容器聚焦阴影实测 `rgb(240,160,48) 0 0 0 1px inset`。

**UX 合规审查**（`ux-ui-designer`，只读，按 `UX-SPEC.md` §8.1 逐条 + 两档实测 + 禁词扫描 + testid 覆盖率）：首轮无红线违规（禁词 0、CSS 零硬编码色、危险默认焦点正确），提出 1 阻断 + 6 需修 + 13 建议，主理人已处置：

| 编号 | 问题 | 处置 |
| --- | --- | --- |
| UXA-01（阻断） | 单元 5 态样式选择器写 `.unit[data-unit-status]`，属性实际在 `li.unit-wrap` → 8 条规则失效 | 改为 `.unit-wrap[data-unit-status=…] > .unit` / 后代；补 skipped 标题横线；实测 running = accent-soft + 2px 左条 + accent 图标、done = success、skipped = tertiary + line-through、failed = danger-soft + danger |
| UXA-02 | 计划评审弹窗缺失（3 个保留 testid 空） | 新增 `plan-review-dialog`（批准 / 继续规划 / 标题缺失告警），`stage-plan-review` 与 `plan-open-review` 均可打开；Esc 返回规划 |
| UXA-03 | 旧深链 `sec=tools/agents/workflows/language` 落成空白页 | `LEGACY_SEC` 映射到新 rail 项 + 页签（并修正被 settings 默认 `tab=roster` 覆盖的顺序 bug）；实测 `sec=tools` → 标题「技能」、高亮「技能」、页签「默认参数与草稿」 |
| UXA-04 | 1024 档 `.plan-main` 隐藏文字后可访问名为空 | 四个相位按钮补 `aria-label` + `title` |
| UXA-05 | 未知态把评审说明写进产品文案且出现 `0%` 字样 | 只留一行「本会话未记录任务进度」 |
| UXA-06 | `tool-approval-send-notice` 语义误用；危险态仍可点「本会话内允许」 | 危险态改 `approval-risk-note`；`tool-approval-allow-session` 置 `disabled` + 说明（保留 testid） |
| UXA-07 | 切「完全访问」无 `auth-tier-announce` | 三档切换后显示对应播报行（`role=status aria-live=polite`），放在 `.composer-dock` 内、composer 之上（不撑高输入区，`.composer` 仍 150）；复验后又修 N1/N2：评审弹窗默认焦点落「继续规划」、Esc 只关窗不提交（焦点回 `stage-plan-review`，`DESIGN-TOKENS.md` §7.7 已补「播报行不得置于 composer 内」条款） |
| UXA-08/09/18/20 | 默认会话场景看不到审批条；占位页评审语；上下文 aria 中英混排 / 规划开关角色；空态预填示例任务 | `scene=session` 默认 `task=awaiting`；占位页改中性说明 + `data-spec-note="1"`；`aria-label` 改「上下文占用 72%」、规划开关改 `menuitemcheckbox`；空态不预填、点示例 chip 才填入 |
| UXA-10（建议，需视觉 owner 裁定） | 危险弹窗视觉权重偏向「允许一次」 | 架构师裁定并写入 `DESIGN-TOKENS.md` §7.8：危险变体**权重互换**（拒绝 = accent 主按钮，允许一次 = surface 次按钮，armed 仅 danger 描边）；已落地并实测：默认焦点 = 拒绝、`rejCls="btn btn-primary"`、armed 后 `btn-armed` 且 `data-confirm-pending="true"` |
| UXA-13 | `?audit=1` 的 `active` 读到上一帧焦点 | `audit()` 提前到焦点恢复后执行 |
| UXA-19（建议，需视觉 owner 裁定） | 11px + `text-tertiary` 的规范张力 | 架构师裁定：11px 仅限非正文短标签（分组标题 / 单元 key / 时间戳 / 徽标计数，≤16 字、字重 ≥500），说明句 ≥12px 且优先 `text-secondary`，`text-tertiary` 不得叠 `-soft` 语义底；已写入 `DESIGN-TOKENS.md` §3.2/§3.3 |

**定稿版复跑**（17 快照 × 三主题 × 两档）：`overflow=0 / small=0 / nested=0 / grads=0 / lowered=0` 全部清零；两处矩阵命中属已文档化的预期：① 欢迎态 `noRing=1` 是 textarea 自身（焦点环由 `.composer:focus-within` 容器承载，内描边实测 `rgb(240,160,48) 0 0 0 1px inset`）；② 危险审批 `low=1` 是 `disabled` 的「本会话内允许」（`--sf-color-text-disabled` 2.85，禁用态豁免）。另修两处定稿前回归：运行中行 `.unit-key` 改用 `text-secondary`（避开「tertiary 叠 `-soft` 底」边界，实测 5.73/5.86/5.72）、运行中旋转图标缩至 11px（旋转 AABB 不超出 16px 槽，消除滚动溢出）。

主理人复跑探针（`tmp/harness-design/lead-check.mjs`，无头 Chrome CDP）复核：session 默认 `hasApprovalBar=true / statusChip=等待审批 / task=awaiting / planChip=true`；failed 态 `17/20`、`data-unit-status=done` 17 项、skipped 标题 `line-through`、failed 行 `danger-soft`、卡头唯一 danger chip「2 项失败」+ 摘要注「含 2 项未通过」；skipped 态卡内仅 1 枚绿 chip + 文字注「2 项跳过」；welcome 文本域为空、点示例 chip 后填入并聚焦；切 `auto-approve` 出现 `auth-tier-announce`。

**门禁**：`npm run check:root` RC=0（`design/` 已登记进白名单）。

---

## 10. 已知边界与未完成项

- **未改源码**：本轮交付是设计稿与规范；`apps/desktop` 的落地按 §8 的 B1–B6 排期，落地时需各自补 DOM 用例与三语词条。
- **未在 Electron 真机验证**：设计稿只在无头 Chrome（`file://`）下实测，未验 Electron 壳内字号渲染、系统缩放与 CJK 字体回退。
- **未跑 axe-core / Lighthouse**：仓库不装依赖，a11y 以 DOM 断言 + 逐元素对比度实测 + 真实 Tab 走位替代。
- **三语文案**：设计稿正文为 zh-CN；en-US / ko-KR 的改写口径在 `UX-SPEC.md` §3.4「三语词条迁移原则」给出原则，未逐条出稿。
- **演示交互非全量**：⌘K 命令面板可开合与高亮，未做真搜索过滤；交付清单的下载/归档按钮为演示态不落盘；引擎离线不拦发送（规范未要求）。
- **键盘覆盖**：已支持 Esc / Tab（弹窗与命令面板循环）/ ⌘K / ⌘B / Enter 发送 / Shift+Enter 换行；`N`、`/`、`⌘,`、菜单与命令面板方向键、`⌘1…9` 未实现（`UX-SPEC.md` §7.2 全表为落地目标）。
- **未覆盖的条件态 testid（23 个，落地时按 `UX-SPEC.md` §8.2 补齐）**：`auth-tier-stale`、`auth-tier-unstored`、`composer-catalog-state`、`composer-catalog-retry`、`composer-direct-note`、`pass-through-chip`、`pass-through-hint`、`agent-preset-grid/panel/empty/error/loading`（5）、`preset-packages-section/title/empty/error/loading`（5）、`preset-trust-dialog`、`skill-packages-section/empty/error`（3）、`skill-roots`、`skill-trust-dialog`。保留契约 testid 命中 58/82。
- **有意不演示的 testid（1 个）**：`tool-approval-send-notice` —— 真实实现只在「发送类工具逐次确认」时出现并禁掉「本会话内允许」，本稿不建模该条件态，因此不拿它当通用提示；危险态改用 `approval-risk-note`。
- **落地别照抄的 6 条**：① `data-spec-note="1"` 的卡片是范围说明，不属产品文案；② 主输入与设置搜索的焦点环由容器承载（`.composer:focus-within` 内描边 / `.set-search:focus` 改边框色），不是缺陷；③ 真实实现不得整树 `innerHTML` 重绘（否则 `aria-live` 会重复播报），应按组件增量更新；④ 计划评审弹窗里 Esc / 遮罩 / 右上关闭**只关窗**、停在 `review` 相位，只有「继续规划」才提交 `keep-planning`（设计稿把三者合并为演示快捷路径）；⑤ `data-current` 是布尔 `true/false`，落地用当前单元 key；⑥ `kind`（长任务 / 计划 / 待办 / 交付清单）在面板里互斥切换只为逐段评审，产品里是同一张卡的四个区块；设置页非核心页（prompts/connection/appearance/shortcuts/general/plugins/about/profile）为占位示意。
- **运行中同屏循环动效 3 处**（左栏运行点呼吸、卡头状态点呼吸、单元旋转图标），`reduce=1` 时全部停止且状态词保留；如需更克制可在落地时只留 1 处。
- **走查脚本不在交付内**：`tmp/harness-design/` 与 `tmp/shots/` 为临时目录（已忽略），截图与审计脚本不随 `design/harness/` 入库。

---

## 11. 主理人裁决与文档一致性记录

| 编号 | 议题 | 裁决 | 落点 |
| --- | --- | --- | --- |
| Q-01 | 输入区常驻高 132 vs 112 | 常驻 ≈120（1024 档 ≈114），上限 132；附件/预算/上下文行按需出现时 ≤150（1024 档 ≤144）；空态不挂上下文行 | `DESIGN-TOKENS.md` §6.1/§6.2、`UX-SPEC.md` §7.4、`app.js` 的 `idleScene` |
| Q-02 | skipped 副标绿 chip vs 文字 | 卡级状态 success；「N 项跳过」走 `text-tertiary` 文字注，与 failed 态同构（1 枚卡级 chip + 1 行注释） | `UX-SPEC.md` §4.2/§6.1、`DESIGN-TOKENS.md` §7.6、`app.js` tasksummary |
| Q-03 | 1024 档审批状态条由 44 涨到 55 | 接受 2 行不截断路径（`-webkit-line-clamp: 2` + `title` 全路径）；规范无审批条高度硬约束 | `app.css`、`UX-SPEC.md` §4.3 注 |
| Q-04 | `long-task-finished` 落位 | 失败态落卡头（折叠态也看得到），跳过/全部完成落摘要行；`data-tone` 恒存在 | `app.js`、`UX-SPEC.md` §8.2 断言 3 |
| Q-05 | 危险审批按钮权重 | 危险变体权重互换：`拒绝` = accent 主按钮、`允许一次` = surface 次按钮，armed 仅 danger 描边 + 文字（品牌主色不推销不可撤销动作）；常规变体不变 | `DESIGN-TOKENS.md` §7.8、`app.js` dialogHTML、`app.css` `.btn-armed` / `[data-variant='danger']` |
| Q-06 | 11px + `text-tertiary` 规范张力 | 11px 仅限非正文短标签（分组标题 / 单元 key / 时间戳 / 徽标计数，单行 ≤16 字、字重 ≥500）；说明句 ≥12px 且优先 `text-secondary`；`text-tertiary` 不得叠 `-soft` 语义底 | `DESIGN-TOKENS.md` §3.2/§3.3 |
| Q-07 | 规范提到的 `accent-strong` 令牌在 `tokens.css` 不存在 | 统一按现有令牌 `--sf-color-accent-hover` / `--sf-color-accent`；落地以 `tokens.css` 为准 | `DESIGN-TOKENS.md` §7.8 措辞（落地读 tokens.css） |
| 文档 | 两份规范冲突处理 | 冲突以「体验优先、视觉配合」裁决并双写注记；`DESIGN-TOKENS.md` 是令牌唯一真源 | 本文 + 两份规范头注 |

---

*交付：UI 设计全栈专家团 · Phase 1 视觉（frontend-design-architect）→ Phase 2 体验（ux-ui-designer）→ Phase 3 工程（frontend-engineer，交付后触发限流离场，收尾修订与汇编由主理人完成）→ 主理人汇编（team-lead）。*
