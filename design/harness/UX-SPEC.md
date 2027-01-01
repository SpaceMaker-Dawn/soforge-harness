# SoForge Harness 桌面端 · 体验设计规范（Phase 2 交付）

> 读者：Phase 3（设计稿落地 `index.html`）、后续改 `apps/desktop/src/renderer/src` 的前端工程师、评审。
> 上游：`tmp/harness-design/baseline.md`（现状基线）、`design/harness/DESIGN-TOKENS.md`（视觉方向与令牌，**本轮不改**）、`design/harness/assets/tokens.css`。
> 下游：`design/harness/index.html`（高保真可交互设计稿，Phase 3）、`design/harness/README.md`（Phase 4）。
> 取证口径：`apps/desktop/src/renderer/src` 读码为准（行号取自本轮快照），加 `tmp/shots/current-01.png` 实拍、`locales/zh-CN/{desktop,workspace}.json` 词条。**本轮只写规范，不改源码。**

---

## 0. 这份规范负责什么、不负责什么

| 负责 | 不负责（归属） |
| --- | --- |
| 现状体验问题诊断与优先级 | 色值/字号/圆角/阴影取值（Phase 1 §3–§5） |
| 信息架构、命名、流程、状态闭集 | 组件内部视觉（Phase 1 §7 已定，本文件只引用） |
| 交互规则、键盘与焦点顺序、a11y 清单 | 真实 DOM/React 实现（后续批次） |
| 两档视口（1320×860 / 1024×700）下的**取舍** | 设计稿 HTML/CSS/JS 写法（Phase 3） |
| 文案闭集与旧词收敛（含 i18n key 迁移） | 三语译文最终润色（由词条负责人执行 §3.4 原则） |
| 验收清单与 `data-testid` 契约 | — |

**与 Phase 1 的分工边界**：凡是「长什么样」以 `DESIGN-TOKENS.md` §7 为准，本文件不复述像素值，只写「出现条件、顺序、交互、状态词、可访问语义」。两处冲突时以 Phase 1 的视觉取值为准、以本文件的流程与状态口径为准；若冲突无法调和，回到主理人裁决。

---

## 1. 现状诊断

### 1.1 问题总表（按严重度）

| 编号 | 问题 | 严重度 | 证据 |
| --- | --- | --- | --- |
| UX-01 | 空态与设置分组仍在讲旧叙事（工作流控制台 / 调用模式 / 铸造 / 直连 ComfyUI / 五层链路） | **P0** | `workspace.json` `welcome.desc`/`welcome.tipLead`/`welcome.titleAccent`、`rail.runningCount`、`toasts.running`、`toasts.runLimit`、`toasts.newSession`、`composer.toasts.running`、`composer.toasts.emptyPrompt`；`desktop.json` `settings.groups.harness`=「五层链路 · HARNESS」、`settings.about.desc`=「桌面生图控制台」 |
| UX-02 | 空态 CTA 竞争 + 前置条件事后报错（无工作区时「新建会话」仍可点） | **P0** | `WorkspaceWelcome.tsx:46-63`（两枚并列按钮）+ `WorkspaceRail.tsx:297-307`（NO WORKSPACE）双空态；`toasts.needWorkspace`（点击后才 toast） |
| UX-03 | 长任务卡终态不分质量：`skipped` 不计入 `done` 却计入「收口」，恒用 `chip-green` | **P0** | `SessionLongTaskCard.tsx:12/32/38/68-71`（`TERMINAL_STATUSES` 含 skipped/failed；`chip chip-green` 无条件；`longTask.count`=「{done}/{total} 已完成」而 done 只计 done，`session-projection.ts:458-462`） |
| UX-04 | 审批弹窗视觉层级与危险语义倒挂：`拒绝` 恒为 `danger` 填充主按钮、无风险分档、无二次确认、无「默认焦点在拒绝」 | **P0** | `ToolApprovalDialog.tsx:108-116`（`variant="danger"` 无条件）、`:62` 仅一条 `reason`、无 `riskTier` 分支（`request.riskTier` 只用于 `sendBlocked`） |
| UX-05 | 三处「我在哪」重复：窗口栏面包屑 + 舞台头两行（大写眉标 + 标题）+ 左栏选中项 | P1 | `WindowBar.tsx:71-75`；`WorkspaceStageHeader.tsx:34-47`（`.stage-crumb` + `<h1>`）；`current-01.png` 顶部两行吃掉约 78px |
| UX-06 | 任务信息双份呈现：`ws-plan-stack` 顶部常驻三卡 + `WorkspaceAgentCard` 内再嵌 compact 长任务卡 | P1 | `WorkspaceView.tsx:3714-3739`；`WorkspaceAgentCard.tsx:112`；`workspace.css:3691-3702`（栈不折叠、不收缩） |
| UX-07 | 输入区控件过载：一条 bar 塞 `＋`/授权 chip/规划开关/张数步进/模型/发送，外加框上悬浮座位 chip、框下 context 行 | P1 | `WorkspaceComposer.tsx:989-1052`（hero 座位）、`:1206-1301`（tools 四件）、`:1313-1375`（model + send）、`:1483-1530`（context 行）；`current-01.png` 底部三行 |
| UX-08 | 空态/阻断态用小号灰字表达且无动作：未配置模型、座位为空、引擎离线 | P1 | `WorkspaceComposer.tsx:1344`（`composer.model.unsetShort`=「未配置」）；`composer.agentSeat.none`=「暂无可落座的智能体」（`:1003-1021` 以 `placeholder` 形态出现）；离线只在窗口栏有文字，无入口 |
| UX-09 | 设置 rail 未按用户意图分组；高危授权藏在「通用」里 | P1 | `SettingsScreen.tsx:60-196`（6 组 14 项，组名为系统模块名）；`SettingsGeneralPanel.tsx:35` 挂 `SettingsAuthTierSection`（默认授权档位） |
| UX-10 | 没有任何「去哪改」的直达路径：状态点不可点、模型/引擎问题无跨页动作 | P1 | `RailAccountCard.tsx:90-103`（唯一的 connection 入口是纯图标 cpu）；`composer.model.unsetHint` 只作为下拉项文案存在 |
| UX-11 | 验收视口 1024×700 无对应断点：现有断点是 1180/980/760 与 1360/1180/1120/900 | P1 | `workspace.css:3270/3280/3325`；`desktop.css:4303/4318/4393/4758`；1024 落在 1180 与 980 之间，只吃 `workspace.css:3270` 的 42vw 与 7px 内边距 |
| UX-12 | 窄档隐藏的是**状态**而不是**次要控件** | P1 | `workspace.css:4175-4177`（`@media max-width:760` 下 `.stage-plan-actions .chip{display:none}`）；真正该收的按钮反而在平铺（`:4171-4174` `max-width:52%`） |
| UX-13 | 可读性：156 处 <10px 字号、muted-2 对比度 3.66:1、中文 uppercase 眉标 | P1 | Phase 1 §1.2 已取证（`workspace.css` 61 处 + `desktop.css` 95 处）——本文件只把它列为验收项，不重复取证 |
| UX-14 | 键盘与焦点不成体系：全局只绑了 `Ctrl/,` 与 `N`、`/`；Esc 语义在 5 处各写一遍；关闭弹窗后焦点无回位契约；无 ⌘K 入口 | P1 | `WorkspaceView.tsx:3621-3642`（唯一全局监听）；`RailAccountCard.tsx:57`、`WorkspaceView.tsx:3596-3620` 各自处理 Escape |
| UX-15 | 计划/待办/长任务/交付清单四套卡片语言（状态词、chip 色名、按钮位置各不相同） | P2 | `SessionPlanCard.tsx:17-27`（`chip-cyan/gold/green`+图标）、`SessionTodoCard.tsx:10-15`（`GOAL_TONE` 四值）、`SessionLongTaskCard.tsx:52-71`（纯文字 chip）；三张卡各有一套动作区 |
| UX-16 | 死键与死文案：`rail.today/week/earlier` 三键存在但**无任何组件引用**（会话列表实为平铺，无时间分组）；`settings.agentPresets.note` 教用户「启停仍在『智能体管理』页」（跨页指路） | P2 | 全仓 grep `rail.today` 零命中；`Rail.tsx:366-404` 直接 `sessionsFor().map`；`desktop.json` `settings.agentPresets.note` |
| UX-17 | 会话列表缺「待审批」信号；左栏没有会话级置顶（pin 只在工作区层） | P2 | `WorkspaceRail.tsx:23-27`（props 只有 `runningIds`，无待审批输入）；`WorkspaceRail.tsx:161-167`；`rail.workspaceMenu.pin/unpin` |
| UX-18 | 常驻占位不常显：`本地` + `0%` 上下文电池常驻输入区下方一行 | P2 | `WorkspaceComposer.tsx:1483-1490`（`composer.context.local`）、`:1520-1529`（`contextUsage.percent` 恒输出） |
| UX-19 | 侧栏宽度两个默认值：逻辑 292 / CSS 回退 264 | P2 | `runtime/services/prefs.ts:10`（`RAIL_WIDTH_DEFAULT=292`）；`workspace.css:3271`（`var(--rail-w, 264px)`） |

### 1.2 与基线 7 条观察的复核结论

| 基线观察 | 复核 | 处置 |
| --- | --- | --- |
| ① 首页文案与产品现状脱节 | **成立**，并把范围扩到 8 处「铸造」+ 设置组名「五层链路」 | UX-01，升为 P0（红线） |
| ② 导航层级重复 | **成立**，实拍三处；补充量化：窗口栏 38 + 舞台头 40 的账面下，`.stage-crumb` 是纯装饰 | UX-05 |
| ③ 输入区控件过载 | **成立**，实拍 3 行（悬浮 chip / 主行 / context 行）；补充：`composer-hero` 占位把输入区总高压到 ~132 且主行有 6 个可交互物 | UX-07 + UX-08 |
| ④ 空态 CTA 竞争 | **成立**，且根因是「前提条件没有前置」而非按钮多 | UX-02（P0） |
| ⑤ 概念命名过载（六个近义分区） | **成立**，并定位到具体归并路径（§3.3） | UX-09 |
| ⑥ 残缺/占位态 | **部分成立**：账号卡两枚图标按钮**有** `aria-label` 与 `title`（`RailAccountCard.tsx:90-117`），基线说「无文字」准确、「语义不明」成立——缺的是可见文字与自解释图标（cpu ≠ 连接设置） | UX-10/UX-18 |
| ⑦ 四套卡片语言 | **成立**，并补一条更严重的：终态用绿色 chip 覆盖 `failed` 情况（UX-03） | UX-03 / UX-15 |

**基线未覆盖、本轮新增的 6 条**：UX-03（终态谎言）、UX-04（审批层级倒挂/无风险分档）、UX-06（双份进度）、UX-11/UX-12（1024 无断点 + 藏错东西）、UX-14（键盘焦点不成体系）、UX-16（死键与跨页指路）、UX-17（待审批无信号）。

### 1.3 严重度定义（本文件统一口径）

- **P0 = 违反硬约束，或让主路径给出错误信息 / 走不通**：本轮必须在新 IA 里解决，不接受折中。
- **P1 = 明显增加认知成本或操作步数**：本轮必须解决，但允许分批次落地（§9）。
- **P2 = 一致性欠债**：本轮出规范，落地可排在最后一批。

---

## 2. 优化原则（5 条，冲突时按序）

1. **前提先行，禁止事后报错。** 任何「做不了」都要在读操作之前说清，并给出唯一去处：无工作区 → 先添加；无模型 → 先配置；引擎离线 → 先连接。`toasts.needWorkspace` 这类「点了才告诉你不许」的文案一律不再作为首条反馈。
2. **一个状态，最多两处：一处 glance，一处 detail。** 会话状态在舞台头（glance：chip + 迷你进度）与任务卡（detail：计数 + 单元清单）各一次，**不再有第三处**（目标：删掉回合内 compact 卡与窗口栏面包屑）。
3. **状态词来自闭集，且不骗人。** 五个卡级状态、五个单元状态、五个审批结果、三档授权，集合外不造词；终态必须区分「全部完成 / 有失败 / 被中止」——绿色只给真正全部完成。
4. **主次靠位置和层级，不靠字号缩小。** 主要动作（选择 Agent 预设、发送/停止、审批决定）常驻在输入区与弹窗动作区；参数类控件（张数、规划开关、目录、分支）收进溢出，不占主行。
5. **键盘可达即可完成全流程。** 从「选工作区 → 选预设 → 发任务 → 处理审批 → 读交付清单 → 回改设置」全程不依赖指针；危险决定永远不默认聚焦，且不与 Esc 同义。

---

## 3. 信息架构

### 3.1 工作台：五区职责与元素清单

工作台 = **窗口栏（36） / 左栏（268｜232） / 舞台头（44） / 会话流 / 输入区**。五区中只有「会话流」可滚动，其余固定。

#### A. 窗口栏（36，`WindowBar.tsx`）

| 现有元素 | 处置 | 说明 |
| --- | --- | --- |
| 品牌 `SOFORGE` + `HARNESS`（`window-brand`） | 保留 | 1024 档只留 sigil + `HARNESS`（§7.4） |
| 面包屑 `工作台 · <会话名>`（`window-crumb`, `WindowBar.tsx:71-75`） | **删除** | 当前在哪由「左栏工作区选择器 + 舞台头标题」表达（UX-05） |
| 引擎状态 `ENGINE ONLINE/OFFLINE/STANDBY`（`:76-81`） | 保留 + 升级为**入口** | 「状态点即入口」：可点，落到 设置·引擎连接（§3.3 `connection`） |
| 三枚窗口控件（`:82-113`） | 保留 | 桥不可用时置 `aria-disabled` 而非消失 |
| —（新增） | 新增 | **命令面板入口** 32×32（⌘K），承载全局搜索（会话 / 提示词预设 / Agent 预设 / 技能 / 设置项） |

**窗口栏不再承载任何会话层信息**；`crumb`/`session` 两个 prop 可以保留但仅用于 `aria-label`（不渲染文本）。

#### B. 左栏（`WorkspaceRail.tsx`）

| 现有元素 | 处置 | 说明 |
| --- | --- | --- |
| 搜索框 + `<kbd>/</kbd>`（`:239-254`） | **收进命令面板（删除框）** | 全局搜索进 ⌘K；`/` 改为打开命令面板；面板默认范围为「当前工作区」，`Tab` 可切「全部工作区」（保住旧行为） |
| `+ 新会话` 全宽按钮（`:255-261`） | 保留 | 唯一的「新建」入口，全站只此一处 |
| 「工作区」组标题 + 折叠树（`:265-295`、`:309-408`） | **合并为工作区选择器** | 由「树」改为「单行 select 样控件 + 下拉管理」；会话列表从树里提出来，成为左栏主体（§3.2） |
| `NO WORKSPACE` + 虚线 `添加工作区`（`:297-307`） | **删除** | 空态改由选择器位直接变成主按钮「添加工作区」（§3.2 空态 A） |
| 工作区行内三点运行动画（`:354-364`） | 收进选择器的下拉行 | 列表里不再有工作区树，运行信号改用下拉行右侧 6px 点 |
| 会话行 + 三点运行动画 + `session-more`（`:369-397`） | 保留行结构、**替换动画** | 三点动画 → 6px 实心点（呼吸，reduced-motion 静止）；`session-more` 保留 |
| 已封存开关（`:267-282`） | 移到工作区下拉的「已封存」折叠段 | 左栏不再常驻封存计数 |
| 账号卡 `RailAccountCard`（`:411-418`） | 保留 + 精简 | 已登录：头像 + 名称 + 邮箱 + **一枚可见「设置」按钮**；未登录：整卡是按钮「登录以同步会话」 |
| 账号卡下两枚纯图标按钮（`RailAccountCard.tsx:90-117`） | **删除** `connection` 那枚 | 连接入口改由窗口栏引擎状态点承载；保留 `settings` 一枚并补可见文字「设置」（12px） |
| 账号菜单（`RailAccountCard.tsx:201-274`） | 保留但瘦身 | 只留「设置 / 外观 / 语言 / 退出登录」——`通用` 与 `⌘,` 提示保留 |
| 侧栏拖拽分隔条（`:420-435`） | 保留 | 键盘 ←/→/Home/End 已实现，保留 |
| （新增）折叠左栏 | 新增 | 舞台头左端 28×28 + `⌘B`；1024 档默认展开，可折叠 |

#### C. 舞台头（44，`WorkspaceStageHeader.tsx`）

| 现有元素 | 处置 | 说明 |
| --- | --- | --- |
| `.stage-crumb` 大写眉标 `WORKSPACE / NEW SESSION`（`:34`） | **删除** | 中文不做 uppercase，此行为纯装饰（UX-05） |
| `<h1>` 会话标题（`:46`） | 保留 | 15/500，单行 ellipsis，`min-width:0` |
| 状态 chip（`state`） | 保留 | 四值：生成中 / 重生成中 / 已完成 / 等待审批（沿用 `stageState.*` 键） |
| 计划相位 chip（`:52`）+ 一串 `.stage-plan-btn`（`:60-83`） | **收敛为 chip + 1 枚主操作 + 溢出** | chip 常显（1024 档**不得隐藏**，见 UX-12）；主操作按相位取「进入规划 / 查看评审 / 重新规划」；`退出规划` 与次要动作进溢出菜单。原 testid 全部保留在对应按钮/菜单项上 |
| —（新增） | 新增 | 顶部 4px 迷你进度条（`width: 56`，仅长任务 `known && total>0` 时出现，无数字，`aria-hidden`——数字在任务卡里） |
| —（新增） | 新增 | 右端 28×28 溢出菜单（查看计划 / 退出规划 / 重新规划 / 折叠任务卡） |

#### D. 会话流

| 现有元素 | 处置 | 说明 |
| --- | --- | --- |
| `ws-plan-stack` 顶部三卡常驻（`WorkspaceView.tsx:3715`） | **合并为一张 `SessionTaskCard`** | 保留 `data-testid="session-plan-stack"` 容器（契约），内容改为一张统一卡；默认折叠为 40px 摘要行，展开才铺单元（§3.1-C 与 §6） |
| `SessionPlanCard` 独立外框 | 合并为卡内侧段 | 保留 `plan-card` 等 testid，去掉嵌套描边（Phase 1 §3.3 禁卡内套卡） |
| `SessionTodoCard` 独立外框 | 合并为卡内侧段 | 保留 `todo-card`/`todo-count`/`todo-goal`/`todo-item` |
| `SessionLongTaskCard`（含 compact，见 `WorkspaceAgentCard.tsx:112`） | 合并；**删除回合内 compact 卡** | 回合内不再重复进度（UX-06）；卡根保留 `long-task-*` testid 全部 |
| `WorkspaceWelcome`（英雄区） | 改造为 `EmptyStage` | 与「空会话」共用（§3.1-E、§4 F1） |
| `WorkspaceThread` 消息流 | 保留 | 删掉日期分隔的 7.5px 大写 mono（Phase 1 §7.5） |
| 滚动到底提示（`:3700-3712`） | 保留 | `aria-label` 已有，补「新消息 N 条」时用 `aria-live=polite` |

#### E. 空态合并（一个新的 `EmptyStage`，三态由条件派生）

| 条件 | 主 CTA（唯一） | 副文与次级入口 | 输入区表现 |
| --- | --- | --- | --- |
| A 无工作区 | `添加工作区`（accent 填充） | 副文「会话与产出都保存在工作区目录里」 | 文本域可输入；发送 `disabled` + 一行「先添加工作区」+ 文字按钮 |
| B 有工作区、无活动会话 | `新建会话`（accent 填充） | 次级链接「查看 Agent 预设」+ 3 枚示例任务 chip（填入输入区） | 正常可用（直接发首条即自动建会话，或按 `N` 建） |
| C 空会话（已建、0 消息） | `选择 Agent 预设`（打开选择器） | 同 3 枚示例任务 chip | 正常可用 |

> 三态共用同一中轴、同一组件；**任何时刻只有一个主 CTA**。C 态不再出现「新建会话」，A 态的「新建会话」不出现（避免 UX-02）。

#### F. 输入区

见 §5（独立成节，含常驻/条件/溢出三档清单）。

### 3.2 左栏结构（新）

```
┌ 左栏 268 / 232 ─────────────────┐
│ [工作区选择器 32]  ← 名称+会话数+chevron │  ← 下拉：工作区列表(含置顶/运行点) · 已封存(n) · ＋添加工作区 · 管理工作区…
│ [ ＋ 新会话 全宽 36 accent ]      │
│ ── 列表区（唯一滚动区）────────── │
│   进行中（3）                      │  ← 自动吸顶段：running 或 待审批
│     会话A            ● 运行中      │
│     会话B            ▲ 待审批      │
│   今天                             │  ← 11/500/tertiary/tracking .08em
│     会话C              12:40 (hover)│
│   近 7 天                          │
│   更早                             │
│ ── 底部 ──────────────────────── │
│ [头像] 名称              [设置]    │
└──────────────────────────────────┘
```

- **会话项**：单行 32，标题 ellipsis，右侧槽位按优先级取一个信号：`待审批`（warning 点 + 12px 文字，**因为需要你的动作**）> `运行中`（6px accent 点，呼吸；reduced-motion 静止）> hover 时的时间。同一行不同时挂两个信号（待审批优先）。
- **分组**：只有三类分组标题（今天 / 近 7 天 / 更早）——启用已有死键 `rail.today/week/earlier`，落实 UX-16；「进行中」段为**视图分组**而非时间分组，位于三个时间分组之上，最多显示 3 条，超出显示一行「还有 N 个进行中」，点击展开（避免挤压正常列表）。
- **待审批信号需要新数据**：`WorkspaceRail` 新增 prop `attentionIds: string[]`（来自 `approvalPending` 的会话 id 集合），`WorkspaceView` 传入。testid：`rail-session-awaiting`。
- **置顶**：沿用工作区层 `pin`（`rail.workspaceMenu.pin/unpin`），在下拉里置顶并带小图钉；**不在会话列表做会话级置顶**（避免与「进行中吸顶」争夺顶部，且代码里无会话 pin 字段）。
- **空态**：列表区空时一行 12px「该工作区还没有会话」（`rail.noSessions`），不摆空插图。

### 3.3 设置中心：按用户意图重分组（可落地映射）

**原则**：rail 上每一项 = 一句用户会说的话（「我想换模型」「我想换主题」）。组名去系统模块词（`五层链路 · HARNESS`、`工作台 · WORKSPACE` 这类中英混排组名不再出现，改纯中文，英文仅作 `aria-label` 补充）。

#### 新分组与顺序（5 组 12 页 + 扩展槽）

| 新组 | 组名（zh / en / ko） | 新页（rail label） | 对应旧 id | 类型 |
| --- | --- | --- | --- | --- |
| A | 开始用 / Get started / 시작하기 | **Agent 预设** | `agent-presets` **+** `agents` | 合并 |
| A | | 技能 | `skills` **+** `tools` **+** `workflows` | 合并（页内页签） |
| A | | 提示词预设 | `prompts` | 保留（改名自「预设提示词」） |
| B | 怎么跑 / How it runs / 실행 방식 | 模型 | `model` | 保留（改名「模型设置」→「模型」），挂 warning 状态点 |
| B | | 引擎连接 | `connection` | 保留（改名「ComfyUI 设置」→「引擎连接」），挂状态点 |
| B | | 授权与安全 | **新** `auth` | 新增（吸收 `general` 里的 `SettingsAuthTierSection` + `ExternalConfirmPolicyBadge`） |
| C | 看与感 / Look & feel / 보기와 느낌 | 外观 | `appearance` | 保留 |
| C | | 快捷键 | `shortcuts` | 保留 |
| C | | 通用 | `general` | 保留但减负（移出授权档位） |
| D | 扩展 / Extensions / 확장 | 扩展与插件 | `plugins` + `ext:*` | 保留（`ext:*` 动态项位置不变） |
| E | 关于 / About / 정보 | 关于 | `about` | 保留 |
| E | | 个人资料 | `profile` | 保留 |

页面数：14 个旧 id → 12 个 rail 项（`agents`→`agent-presets`，`tools`+`workflows`→`skills`，新增 `auth`，其余保留）。

#### id 保留与页签合并策略（关键，必须照做）

**契约：`SettingsSection` 仍是 `string`，旧 id 一律继续可用。** 复用现有机制 `LEGACY_SETTINGS_SECTIONS`（`App.tsx:47-48` 已经用它把 `language → appearance`），把它从 1 条扩成下表：

| 传入 `initialSection` | 落到 | 页内位置 |
| --- | --- | --- |
| `agents` | rail 项 `agent-presets` | 页签 `roster`（「预设名单与启停」） |
| `agent-presets` | `agent-presets` | 页签 `default`（「默认与本工作区」） |
| `tools` | rail 项 `skills` | 页签 `defaults`（「默认参数与草稿」） |
| `workflows` | rail 项 `skills` | 页签 `binding`（「模板绑定（只读）」） |
| `skills` | `skills` | 页签 `roster`（「技能清单」） |
| `language` | `appearance` | 已有映射，保留 |
| `auth`（新） | `auth` | — |
| `ext:owner:id` | 原样 | `App.tsx:184` 的 `ext:` 前缀判断保留 |
| 其他（`model`/`connection`/`profile`/`general`/`appearance`/`prompts`/`shortcuts`/`about`/`plugins`） | 原样 | — |

**实现口径（写给前端）**

1. `SettingsScreen` 内部状态由 `active: SettingsSection` 改为 `active: { section: string; tab?: string }`；`onSection(section)` 上报的仍是**旧语义字符串**（`agents` / `tools` / `workflows` 保持原值上报，便于标题栏按 `settings.nav.<id>` 取词与既有用例不变红）。
2. rail 高亮规则：`resolveNavId(active)` → `agents→agent-presets`、`tools/workflows→skills`、其余不变；`SettingsRail` 的 `active` 比较用解析后的 id。
3. 页签用 `role="tablist"`；页签 id 固定为 `roster|default|defaults|binding`，切换只改本地 state，不触发 `onSection`（避免标题栏跳词）。
4. **不要删除任何旧 `id`** 的 testid/关键词；`keywords` 字段继续保留历史别名（现有裁定见 `SettingsScreen.tsx:73-77` 注释），收敛只管**显示面**（label / 标题 / 正文）。
5. 标题栏段名映射 `SETTINGS_NAV_KEY_BY_SECTION` 需要新增：`auth → 'auth'`，`tools → 'skills'`，`workflows → 'skills'`，`agents → 'agentPresets'`（否则标题栏会露出原始 key，这是 `App.tsx:50-55` 已踩过的坑）。

#### 三页合并后的具体内容分工（避免"合并了但说不清"）

| 页 | 页签 | 内容 | 保留的 testid |
| --- | --- | --- | --- |
| Agent 预设 | 预设名单与启停 | 7 枚内置 + 目录包条目；行内启用/停用开关；「恢复内置默认」 | `agent-presets-list/grid/count/empty/error/loading/panel/reset-default`、`settings.agents.*` 字段 |
| | 默认与本工作区 | 「本工作区默认 Agent 预设」选择器 + 生效来源说明；目录预设包（信任/根路径） | `preset-packages-*`、`preset-roots`、`preset-trust-dialog`、`settings-default-tier` 族（若保留在这页则见下） |
| 技能 | 技能清单 | 内置技能 + 自定义技能 + 目录技能包（启用/停用、来源根、信任） | `skills-panel`、`skill-packages-*`、`skill-roots`、`skill-trust-dialog` |
| | 默认参数与草稿 | 原「工具管理」：逐条默认参数、阶段草稿、引用方 | `tools` 页原有 testid 全部保留 |
| | 模板绑定（只读） | 原「工作流模板」，只读投影表 | `settings.workflows.*` 字段 |
| 授权与安全 | —（单页） | 默认授权档位（`SettingsAuthTierSection`）+ `ExternalConfirmPolicyBadge`（外部确认策略只读徽标）+ 危险操作说明 | `settings-default-tier*` 全套 |
| 通用 | — | 启动/托盘/本地数据（授权档位已迁出） | 原 `general` 全部 |

> **合并带来的收益要写进文案**：`settings.agentPresets.note` 里「启停仍在『智能体管理』页设置」这句跨页指路可以**删除**（同页页签即可启停），这是 UX-16 的直接修复。

#### 状态点规则（rail 上的引导，F6 依赖它）

| rail 项 | 状态来源 | 点色 | 可访问文本 |
| --- | --- | --- | --- |
| 模型 | 无可用模型（`effective.source === 'none'`） | `warning` | 「尚未配置模型」 |
| 引擎连接 | `ComfyLinkState`：offline / checking → `warning`；online → 不显示 | 态 | 「引擎未连接」/「引擎检测中」 |
| 扩展与插件 | 有 degraded / failed 扩展 | `danger` | 「N 个扩展不可用」 |
| 其余项 | — | 不显示 | — |

- 点直径 6，位于项行右端；同时进入 `aria-label`（`aria-label="{label}，{状态}"`）——不依赖颜色单独表意。
- 新增 `data-testid="settings-nav-status"` + `data-status="warn|danger"`。
- **状态点必须可点**：点它 = 点该项（整行可点，命中区 ≥ 32×32）。

### 3.4 禁止词 / 旧词收敛表

术语口径（硬约束）：**Agent 预设** = 7 枚内置 dedicated 座位，是唯一可称「Agent」的类目；其余能力是 **Skill / 技能**。界面不得出现「子智能体」「调起另一个 Agent」。旧叙事（铸造 / 形态 / 调用模式 / ComfyUI 控制台 / 五层链路 / 工作流直连）在**显示面**退场。

#### 逐条收敛表（zh-CN 实证）

| # | 旧文案（key） | 新文案（同 key 或新 key） | 处置 |
| --- | --- | --- | --- |
| 1 | `workspace.welcome.desc`「面向 ComfyUI 的生图控制台。选择工作流、写好提示词，并在下方确认调用模式与本地链路状态。」 | 「选一个 Agent 预设，交给它一件长任务：它会按交付单元推进，最后给你一份交付清单。」 | 改写（同 key） |
| 2 | `workspace.welcome.tipLead`「三个工作流直连 ComfyUI（」/ `tipTail`「），云端通道暂为占位。」 | **删除两个 key**（连 `welcome.tipLead/tipTail` 与 `WorkspaceWelcome.tsx:34-43` 的 `.welcome-tip` 一起删） | 删除 |
| 3 | `workspace.welcome.titleLead`「把想象，」/ `titleAccent`「铸成资产」 | `titleLead`「把一件事说明白，」/ `titleAccent` 删除（Phase 1 §7.4 标题单色，无渐变 span） | 改写 + 删 key |
| 4 | `workspace.welcome.agentRun`「智能体创作」 | **删除**（按钮一并删） | 删除 |
| 5 | `workspace.rail.runningCount`「{count} 个铸造任务进行中」 | 「{count} 个任务进行中」 | 改词（同 key） |
| 6 | `workspace.toasts.running`「当前仍有铸造任务在运行」 | 「当前仍有任务在运行」 | 改词 |
| 7 | `workspace.toasts.runLimit`「同时最多运行 {max} 个铸造任务…」 | 「同时最多运行 {max} 个任务…」 | 改词 |
| 8 | `workspace.toasts.newSession`「已切换到新的铸造会话」 | 「已新建会话」 | 改词 |
| 9 | `workspace.composer.toasts.running`「当前仍有铸造任务在运行」 | 「当前仍有任务在运行」 | 改词 |
| 10 | `workspace.composer.toasts.emptyPrompt`「先写一句提示词，再开始铸造」 | 「先写一句任务说明，再开始」 | 改词 |
| 11 | `workspace.toasts.paramsReleased`「…请在控制台重新提交」 | 「…请重新提交本轮」 | 改词（「控制台」退场） |
| 12 | `workspace.toasts.iterate`「已将上一轮提示词带入控制台」 | 「已将上一轮输入带回输入区」 | 改词 |
| 13 | `workspace.rail.searchPlaceholder`「搜索会话 / 提示词」 | 随搜索框删除而删除（命令面板新 key `palette.placeholder`「搜索会话、预设与设置项」） | 删除 + 新增 |
| 14 | `workspace.composer.agentSeat.label`「智能体座位」 | **删除**（概念退场：座位是 Agent 预设的选择，不再是独立控件） | 删除 |
| 15 | `workspace.composer.agentSeat.none`「暂无可落座的智能体」 | 新 key `composer.agent.empty`「没有可用的 Agent 预设」 | 删除 + 新增 |
| 16 | `workspace.composer.agentSeat.catalogLoading/catalogError/catalogRetry` | 保留同 key，词面把「智能体目录」改「Agent 预设目录」 | 改词 |
| 17 | `workspace.composer.agentSeat.directRound`「…不跑「{name}」的智能体流程」 | 「…本轮改按参考图编辑直接出图，不交由「{name}」执行」 | 改词 |
| 18 | `workspace.composer.addMenu.pickAgent`「指定智能体」/ `pickAgentHint`「跳到上方座位改选归属」 | 「选择 Agent 预设」/「改由另一枚预设执行本轮」（不再说「上方座位」） | 改词 |
| 19 | `workspace.toasts.sessionLocked`「该会话已绑定智能体…要换智能体请新建会话」 | 「该会话已绑定 Agent 预设…要更换请新建会话」 | 改词 |
| 20 | `workspace.welcome.aria`「新建生成引导」 | 「开始使用引导」 | 改词 |
| 21 | `workspace.stageAria`「生图工作台」 | 「工作台」 | 改词 |
| 22 | `workspace.errors.generic`「…请检查 ComfyUI 控制台」 | 「…请检查 ComfyUI 侧日志」（ComfyUI 自带 console，不是本产品「控制台」） | 改词 |
| 23 | `desktop.settings.groups.harness`「五层链路 · HARNESS」 | **组名删除**（新组名见 §3.3） | 删除 |
| 24 | `desktop.settings.nav.agents`「智能体管理」 | 并入 `nav.agentPresets`「Agent 预设」 | 删除页 |
| 25 | `desktop.settings.agentPresets.note`「…启停仍在「智能体管理」页设置…」 | 删掉该句，改为「在同一页的『预设名单与启停』中开关」 | 改词 |
| 26 | `desktop.settings.about.desc`「面向本地 ComfyUI 的桌面生图控制台。」 | 「面向本地引擎的桌面 AI 工作台。」 | 改词 |
| 27 | `desktop.settings.agents.*`（`title`/`desc`/`empty`/`descFallback`/`explainLink` 等「智能体」15 处） | 并入预设页后，显示面词面统一为「Agent 预设」；`descFallback`「智能体预设」→「Agent 预设」 | 改词 |
| 28 | `desktop.externalConfirm.waitTitle`「外部确认等待形态」 | 「等待外部确认」（「形态」是退役轴词） | 改词 |
| 29 | `workspace.composer.context.local`「本地」 | **删除**（引擎状态只留在窗口栏） | 删除 |
| 30 | `desktop.settings.nav.connection`「ComfyUI 设置」/ `nav.model`「模型设置」 | 「引擎连接」/「模型」（页标题可保留「模型设置」） | 改名 |
| 31 | `workspace.longTask.title`「长任务进度」 | 「长任务」（统一卡标题位用短形式；`aria-label` 保留「长任务进度」） | 改词（可选，见 §6 备注） |

#### 三语词条迁移原则（可执行）

1. **只改显示面，不改 key**：能用同 key 改值的一律改值（上表 1/5–12/16–21/26/28/31），减少三语同时漏改的风险与用例红。
2. **需要新增的 key 单独列清单**（上表 15/§5/§6），新增时 `zh-CN`/`en-US`/`ko-KR` **三语同提交**，不允许先落 zh-CN 空占位；缺词回退 zh-CN 是现有机制（`settings.appearance.languageDesc` 已声明），但新 key 不允许靠回退上线。
3. **删除的 key 先留一轮**：把 `welcome.tipLead`、`welcome.tipTail`、`welcome.agentRun`、`welcome.titleAccent`、`rail.searchPlaceholder`、`composer.agentSeat.label`、`composer.agentSeat.none`、`composer.context.local`、`settings.groups.harness` 先在三语里标 `@deprecated`（或在批次 B6 统一删除），避免死键导致「词条数对不上」的用例红（真实历史：1127/1133 批次常改词条）。
4. **英文与韩文的同义改写口径**：en：`forge/forged → run`（`A forge task → A task`）、`invocation mode → （删）`、`workflow console → workspace`；ko：`주조 → 작업`、`호출 모드 → （삭제）`、`워크플로 콘솔 → 워크스페이스`。三者都遵守「不出现 sub-agent / 子智能体 / 서브 에이전트」。
5. **`keywords`（搜索别名）不收敛**：把旧词形留在 `keywords` 里（`铸造 调用模式 智能体座位 子智能体 会话模式 形态`），保证老用户用旧词也能搜到新页——这是现行裁定（`SettingsScreen.tsx:73-77`），本轮继承。
6. **禁改 `data-testid`**：本表所有改动都不得触碰 testid（契约）。

---

## 4. 关键流程与状态

> 每个流程给：**步骤（带编号）· 触发点 · 界面反馈 · 异常分支**。所有"反馈"都指向本文件 §6 的闭集词。

### 4.1 F1 首次使用（无工作区 → 添加工作区 → 新会话空态 → 选 Agent 预设 → 发首条任务）

| # | 动作/触发 | 界面反馈 | 异常分支 |
| --- | --- | --- | --- |
| 1 | 应用启动，`view=workspace`，`workspaces.length===0` | 进入**空态 A**：左栏选择器位显示主按钮「添加工作区」；舞台 `EmptyStage` 主 CTA =「添加工作区」，`新建会话` 按钮**不出现**；输入区文本域可输入，发送按钮 disabled，上方一行 12px「先添加工作区」+ 文字按钮 | 若用户直接按 `N`（新会话）→ 不建会话，改为聚焦「添加工作区」按钮并播报 `aria-live`「请先添加工作区」 |
| 2 | 点「添加工作区」 | 原生目录选择框（`dialog.showOpenDialog`）；确认后 `toasts.workspaceAdded` | 取消 → 留在空态 A，焦点回「添加工作区」；目录不可写 → `RenderFailureCard`/toast，保留行为 |
| 3 | 工作区建立 | 进入**空态 B**：左栏出现工作区选择器（单行）+ 会话列表空态「该工作区还没有会话」；舞台主 CTA 换为「新建会话」+ 3 枚示例任务 chip | — |
| 4 | 点「新建会话」或按 `N` | 建立草稿会话（`activeSessionId` 生成），进入**空态 C**：主 CTA =「选择 Agent 预设」；输入区 Agent 预设 chip 以 accent 描边 ghost 呈现「选择 Agent 预设」 | 目录未就绪（`catalogStatus=idle/loading`）→ chip 显示骨架 + `composer-catalog-state[data-mode=loading]`；`error` → 显示「Agent 预设目录加载失败」+ `composer-catalog-retry`「重新加载」（现有行为保留） |
| 5 | 点 chip 或按 `⌘K` → 选预设 | 弹出预设选择器（`SoDropdown`，7 枚内置 + 目录包）；选中 → chip 变为「图标 + 预设名」；`aria-live` 播报「已选 Agent 预设：{name}」。会话正式绑定（此后 `seatLocked=true`，chip 转只读标签 `agent-seat-locked`） | 会话内已有消息后再改预设 → 不允许改（锁定态只读标签 + title「该会话已绑定 Agent 预设」）；要换必须新建会话 |
| 6 | 输入任务文本 → Enter | 校验顺序：无工作区 → 无模型（仅 Agent 链）/目录未就绪 → 空值 → 发送。通过后消息入流，任务卡以「未开始」出现，舞台头状态 chip 转「生成中」 | 空值 → `composer.toasts.emptyPrompt`（新词面）+ 输入区抖动（**保留** `is-shake`，但 reduced-motion 下改为描边闪一次，不位移）；目录未就绪 → 不发 |
| 7 | 发送成功 | 输入区清空、焦点留在文本域；任务卡入场 + 迷你进度条出现 | — |

**退出条件**：用户始终能从任何一步按 `Esc`（关闭当前层）或点舞台头折叠按钮回到可操作态；不存在「卡在模态里」的状态。

### 4.2 F2 发起一次长任务

| # | 动作/触发 | 界面反馈 | 异常分支 |
| --- | --- | --- | --- |
| 1 | 输入任务描述 | 文本域自增高（66→240）；预算提示进入 `estimate` 态（`composer-budget-hint[data-state=estimate]`，12px，只提示不阻断） | 预算不可估算或 `degraded!==null` → `data-state=limit`（只显示上限，不算估算值）；超限 → `data-state=over` + `composer-budget-problem`（warning 底，**仍可发送**） |
| 2 | 确认「谁来做 / 什么档位 / 用哪个模型」 | 底条三枚 chip 各显其值：Agent 预设 chip（profile）、授权档位 chip（`auth-tier-chip`，默认「每次询问」）、模型 chip（已配置显示模型名） | 模型未配置 + 当前预设走 Agent 链 → 发送 disabled + 一行 12px「先配置模型」+ 文字按钮「去配置」（落 设置·模型，`model` 页 warning 点同时亮）；**直调出图不需要文本模型，允许发送**（保持 `draft.notConfigured` 的既有兜底：走规则整理） |
| 3 | Enter 发送（或点发送按钮 32×32） | 授权档位若为 `auto-approve`/`full-access`，本轮工具调用按该档放行；舞台头状态 chip →「生成中」，迷你进度条出现；任务卡由「未开始」→「进行中」 | 引擎离线（`engine=offline`）且本轮需要出图 → 不静默失败：输入区常显一行 12px「引擎离线，无法出图」+ 动作「重新检测」（触发探活）；纯 LLM 回合不阻断 |
| 4 | 运行中 | 任务卡展开：头行 `状态点 + 长任务 + 12/20 + chevron`、4px 进度条（`role="progressbar"`，`aria-valuenow=done`）、当前单元行、单元清单（每单元 `data-unit-key`/`data-unit-status`） | `longTask.known===false`（会话无投影）→ **不渲染任务卡**；如需占位只用一行 12px「本会话未记录任务进度」，**不显示 0% 与空进度条** |
| 5 | 单元完成 | 该行状态图标换 `success` 对勾、标题正常色；`done` 计数 +1；`aria-live=polite` 播报「第 n 个单元已完成 · {title}」（节流：同一秒内多次完成合并播报） | 单元 `skipped` → 横线 + 「已跳过」，**不计入 done**（计数分母不变，分子不涨）；`failed` → danger 叹号 + 该行 danger-soft 底 |
| 6 | 全部单元进终态 | 卡级状态 →「已完成」（或「已完成 · N 项失败」，§6）／「已中止」；卡片自动**折叠为摘要行**（可点开）；摘要底行出现 `long-task-summary`「交付清单 · N 项」 | 终态含 `failed` → 摘要行 chip 用 `danger` 底 + 「N 项失败」，**不得**用绿色「已全部收口」措辞（修 UX-03）；终态含 `skipped` 且无 failed → 卡级状态 success（绿色），副标「N 项跳过」走**文字**（`text-tertiary`，不另加第二枚绿色 chip；**主理人裁决 2027-01-01 Q-02**，与 failed 态「1 枚卡级 chip + 一行注释」同构） |
| 7 | 收口（交付清单） | 卡内终态单元显示 `conclusion`（`long-task-unit-conclusion`，仅终态单元）；最终回复即交付清单（完成判据）；舞台头状态 chip →「已完成」；迷你进度条变全满并随卡片折叠消失 | 用户中途停止 → 卡级「已中止」+ 已完成单元保留；「重新规划」入口在舞台头溢出菜单（`stage-plan-replan` 语义沿用，仅 `locked` 态可用） |

### 4.3 F3 工具审批

**三条通道，同一闭集**

| 通道 | 出现时机 | 内容 | 降级 |
| --- | --- | --- | --- |
| ① 会话内状态条（默认） | 收到 `tool/approval-request` 且该会话**不是当前会话**，或用户在会话内选择了「稍后处理」 | 44px 行：`warning 点 + 「等待你批准：{tool} {参数摘要}」 + 三枚内联按钮（仅本次 / 本次会话 / 拒绝）+ 「查看详情」` | 用户离开会话页 → 左栏该项显示「待审批」信号（`rail-session-awaiting`） |
| ② 审批弹窗（详情） | 点是 ①的「查看详情」，或请求到达时该会话在前台 | `ToolApprovalDialog`（Phase 1 §7.8 结构） | 弹窗始终不遮住输入区以外的关键上下文；关闭 = `cancelled`? **不**——关闭与 Esc = `rejected`（见下） |
| ③ 不可用提示（不弹窗） | 工具未注册/已停用/授权链拒绝 | 消息流内 12px 一行「该工具当前不可用，本次调用未执行」`data-testid="tool-approval-unavailable"` | 不占模态、不进待审批计数 |

**闭集五值 ↔ 三枚按钮映射（必须一一对应）**

| 闭集值 | 触发 | 界面落点 | 文案（新/沿用） |
| --- | --- | --- | --- |
| `allowed-once` | 「仅本次允许」（`tool-approval-allow-once`） | 弹窗/状态条关闭；该次调用执行 | 「已允许一次」 |
| `allowed-session` | 「本次会话允许」（`tool-approval-allow-session`） | 同上；并写入会话级放行 | 「本会话内已允许」 |
| `rejected` | 「拒绝」（`tool-approval-reject`）／`Esc`／右上角关闭／点遮罩 | `ToolApprovalOutcome` 可见终态（`role="status"`，`tool-approval-outcome`，`tools.approval.rejectedNotice`） | 「已拒绝」 |
| `cancelled` | 运行被中止（用户点停止/切会话中断/应用退出），请求**未作答** | 不显示「已拒绝」；显示「本次调用已取消」`tool-approval-cancelled` | 新增 key |
| `unavailable` | 工具不可用（通道 ③） | 消息流一行提示，不弹窗 | 新增 key |

**三档授权 chip 切换与 `full-access` 二次确认**

- chip 常驻输入区底条（`auth-tier-chip`），点击开 `auth-tier-menu`（`role=menu`，行 `role=menuitemradio`）。
- 选 `full-access` → **行内展开**确认（现有 `auth-tier-confirm` + `auth-tier-confirm-cancel/ok` 保留），不叠模态；确认后 5s 播报（`auth-tier-announce`）。
- 运行中切档 → 显示 `auth-tier-run-hint`「本次运行已开始，新档位自下一次工具调用起生效」（保留）。
- 失效档位 → `auth-tier-stale` 说明改用哪一档（保留）。

**危险操作默认焦点与二次点击**

- 判定 `dangerous = riskTier∈{delete, overwrite} || 作用域越界 || 当前档为 full-access 相关的确认`。
- **非危险**：默认焦点 `仅本次允许`；`拒绝` 为 ghost（不填充 danger）。
- **危险**：默认焦点 **`拒绝`**；`仅本次允许` 首次点击后——不发决定——按钮文案切「再次点击确认」并加 `danger` 描边（第二次点击才发 `allowed-once`）。
- `Esc` 恒等 `rejected`，**绝不等于允许**。
- 焦点回归契约：弹窗关闭后焦点回到触发元素（状态条的三枚按钮之一；若由快捷键触发则回输入区）。

### 4.4 F4 计划（规划中 / 待评审 / 已批准）

| 相位 | 进入方式 | 舞台头 | 会话流 | 输入区 | 退出/流转 |
| --- | --- | --- | --- | --- | --- |
| 未知（`phase===null`） | 会话还没有计划事件 | 只有主操作「进入规划」（`stage-plan-enter`），不渲染相位 chip | 无计划段 | 正常 | 点「进入规划」或输入「进入规划」（`planCommandOf` 既有指令） |
| 规划中 `planning` | 点「进入规划」/会话 `plan` 事件 | chip「规划中」（`stage-plan-chip`，info 色）+ 主操作「退出规划」 | 任务卡内**计划段**可编辑（`plan-save`/`plan-submit`），并给一行 12px 约束提示：「规划中：只产出计划，不执行交付单元」 | 底条「规划」开关 `aria-pressed=true`；发送按钮文案「提交」；占位符提示「描述计划目标」 | 退出：舞台头主操作/溢出「退出规划」（`stage-plan-exit`）；流转：`plan-submit` → 待评审 |
| 待评审 `review` | 提交评审 | chip「待评审」（warning 色）+ 主操作「查看评审」（`stage-plan-review`） | 计划段只读渲染（Markdown）；`plan-open-review` 打开 `PlanReviewModal` | 仍可继续对话补需求 | 评审弹窗两枚决策：`继续规划`（`plan-review-keep` → 回 `planning`）/ `批准`（`plan-review-approve` → `locked`）；Esc/遮罩关闭 = **只关闭不提交**（现有 `PlanReviewModal.tsx:34-41` 已是此语义，保留） |
| 已批准 `locked` | 批准计划 | chip「已批准」（success 色）+ 主操作「重新规划」（`stage-plan-replan` → `enter`） | 计划段只读折叠（可点开）；任务卡进入可执行 | 正常发任务 | — |

**规划态只读约束如何提示（不能只靠灰掉）**

1. 计划段顶部一条 12px 提示：「规划中只能编辑这份计划；批准后才会按计划执行」（`data-testid="plan-readonly-hint"` 反向使用于 `locked` 态：「计划已批准，修改需重新规划」+ 文字链接「重新规划」）。
2. 输入区：`planning` 态发送按钮文案改为「提交规划指令」（tooltip 说明）；`review` 态不阻断发送，但在底条显示一个 chip「计划待评审」——点击直达评审弹窗（把「待评审」从舞台头复制到动作点旁，减少来回找）。
3. 缺标题（`planTitleOfBody` 为空）→ `plan-title-warning`（`role=alert`）保留；`plan-save`/`plan-submit` disabled，**并且说明原因就在警告行里**（现有行为一致）。

### 4.5 F5 阻断与退化态总表

| 场景 | 在哪提示 | 给什么动作 | 不可用时降级成什么 |
| --- | --- | --- | --- |
| 无工作区 | ①左栏选择器位是主按钮 ②舞台空态 CTA ③输入区一行 + 发送 disabled | 「添加工作区」 | 不建会话；`N` 键改聚焦该按钮并播报 |
| 模型未配置（Agent 链需要） | 输入区模型 chip 变 accent ghost「配置模型」；发送按钮 disabled + 一行理由 | chip 点击 → 设置·模型；设置 rail 该项挂 warning 点 | 直调出图不阻断（规则整理兜底）；Agent 链阻断（不静默按空模型跑） |
| Agent 预设目录为空 | 输入区 Agent chip 显示「没有可用的 Agent 预设」 | 「查看预设」→ 设置·Agent 预设 | 直调仍可发；Agent 链阻断并说明 |
| 目录加载中 / 失败 | `composer-catalog-state[data-mode=loading|error]`（现有）+ `composer-catalog-retry` | 「重新加载」 | 加载中：chip 只读 + 骨架；失败：阻断 Agent 链，直调可用 |
| 引擎离线（ComfyUI） | 窗口栏引擎状态点（可点）；出图类提交后输入区一行「引擎离线，无法出图」 | 「重新检测」→ 探活；「打开连接设置」 | 只读浏览、会话管理、纯文本回合不受影响；出图提交不静默排队 |
| 引擎检测中 | 窗口栏状态点「检测中」 | 无 | 提示为不确定态，不报错 |
| 桥不可用（web 预览 / IPC 缺失） | 窗口栏三枚控件 `aria-disabled` + tooltip；涉及能力的动作给一次 toast | 「了解」 | 数据落内存（保留 `toasts.storageUnavailable` 语义）；同步/托盘/加密凭证降级为不可用，不假装成功 |
| 预算越界 | `composer-budget-hint[data-state=over]` + `composer-budget-problem` | 无（只提示） | 仍可发送；运行中由 Agent 自行收敛 |
| 预算退化（无法估算） | `[data-state=limit]` 只给上限 | 无 | 不显示估算数字，不显示 0 |
| 上下文占用高 | ≥70% 才出现迷你条 + 百分比（`composer-context-usage`） | 无（hover 给 usageTitle 现有文案） | <70% 完全不渲染（修 UX-18） |
| 长任务未知（`known:false`） | 不渲染任务卡 | — | 需要占位时一行「本会话未记录任务进度」，不显示 0% |
| 工具不可用（`unavailable`） | 消息流一行提示 | 无 | 不弹窗、不计入待审批 |
| 会话绑定冲突（已有会话改预设） | 锁定态只读标签 | 「新建会话」 | 拒绝改动并说明（保留 `toasts.sessionLocked` 改词版） |

### 4.6 F6 设置页找功能

1. **从句内出口直达**：模型 chip / 引擎状态点 / 目录 retry / 「去配置」都能带 `section` 参数跳设置（现有 `onOpenSettings(section)` 已支持 `profile|general|appearance|connection|model`，本轮扩展 `auth|skills|agent-presets`）。
2. **rail 搜索**（`settings.search`，保留）：占位「搜索设置」；命中范围 `label + keywords + id`；搜索态下组标题仍显示、无匹配时给 `settings.searchEmpty`；**Enter 打开首条命中**（新增，键盘效率）。
3. **状态点引导**：进入设置前，rail 上已有 warning 点（模型/引擎），用户不必先猜；点在项行右端，不挤标题。
4. **打开后焦点**：设置页打开 → 焦点落 rail 当前项（`aria-current="page"`）；`Tab` 顺序 = 返回 → 搜索 → 当前组各项 → 内容区。关闭（返回/`Esc`）→ 焦点回触发元素（如模型 chip）。
5. **标题不露 key**：`SETTINGS_NAV_KEY_BY_SECTION` 必须覆盖新映射（§3.3 第 5 条），否则窗口栏会露出 `settings.nav.auth`。

### 4.7 高风险交互清单与降级（评审必看）

| 编号 | 高风险动作 | 风险 | 本轮约束 | 降级方案 |
| --- | --- | --- | --- | --- |
| R1 | 审批里的「仅本次允许」 | 越界写文件/删文件 | 危险态默认聚焦「拒绝」+ 二次点击；`full-access` 需行内确认 | 若风险判定缺失（`riskTier` 空）→ 按危险处理（保守优先） |
| R2 | 切到「完全访问」 | 之后工具调用不再询问 | 二次确认 + 播报 + 运行中改档只对后续调用生效 | 无法二次确认（弹层被裁）→ 拒绝切换，保持原档并 toast |
| R3 | 批准计划（`locked`） | 计划生效后进入执行 | 评审弹窗两枚决策，「批准」在缺标题时 disabled；Esc 不提交 | 计划正文解析失败 → 只允许「继续规划」 |
| R4 | 停止运行 | 已产出单元是否保留 | 赛道头/输入区同一个停止按钮；停止后卡级「已中止」+ 已完成单元保留 | 停止失败 → 显示「正在中断…」（`toasts.aborting`）并禁用发送 |
| R5 | 删除会话 | 不可撤销 | 现有 `DeleteSessionModal` 确认；危险按钮 `danger`，默认焦点「取消」 | 运行中不可删（`toasts.deleteRunningBlocked`） |
| R6 | 封存工作区 | 会话不可见 | 默认工作区不可封存（`toasts.defaultWorkspaceLocked`）；默认焦点「取消」 | 运行中不可封存（`toasts.archiveRunningBlocked`） |
| R7 | 越界产出写入 | 写到工作区外 | 只能经原生对话框例外，且 toast 明说「不受工作区边界保护」 | 拒绝 → `toasts.outputBoundaryRejected`（保留） |

---

## 5. 输入区交互规范

### 5.1 结构（自上而下三行，参考 Phase 1 §7.7）

```
[上下文行 · 条件显示]  附件 chip · 预算提示 · 上下文占用(≥70%)
[文本域]               14/1.6，min 66 / max 240 内部滚动
[底条 36px]  ＋(28)  [Agent 预设 chip]  [授权档位 chip]  ……  [模型 chip]  [发送/停止 32]
```

### 5.2 常驻 / 条件 / 溢出 / 删除 四档清单

| 元素 | 档位 | 现状 → 目标 | 备注 |
| --- | --- | --- | --- |
| 文本域 | **常驻** | 保留 | `aria-label` 保留 `composer.promptAria`；placeholder 随归属变化（保留现有逻辑） |
| `＋` 28×28 → 引用/指令菜单 | **常驻** | 保留（`composer-add-menu`） | 1024 档不得隐藏它（它是附件唯一入口，`workspace.css:3325` 注释已确立） |
| Agent 预设 chip | **常驻** | 由「框上悬浮座位 chip」迁到「底条内」（UX-07/UX-08） | 空态 = accent 描边 ghost「选择 Agent 预设」；已锁定 = 只读标签（`agent-seat-locked` 保留）；`agent-seat` testid 挂到新 chip |
| 授权档位 chip | **常驻** | 保留（`auth-tier-chip`） | 三档闭集，28 高，右侧 16px chevron |
| 模型 chip | **常驻** | 保留（`SoSelect`），未配置时是 accent ghost 动作 | 1024 档收成图标 + 模型名截断 6 字 |
| 发送 / 停止按钮 | **常驻** | 保留，32×32 | 运行中 → 停止（`surface` 底 + `danger` 描边）；`aria-label` 保留 |
| 附件 chip 列表 | **条件** | 保留 `attach-row` / `attach-document-row` | 有附件才出现；超过 1 行折叠「+N 个附件」 |
| 预算提示 | **条件** | 保留 `composer-budget-hint`（三态） | 无预算信息不出现 |
| 上下文占用 | **条件（≥70%）** | 由**常驻 0%** 改为 ≥70% 才出现（UX-18） | 阈值：70–89% warn，≥90% danger；`data-testid="composer-context-usage"` |
| 直通标识 | **条件** | 保留 `pass-through-chip` / `pass-through-hint` | 有布防才出现 |
| 提示行（禁用/直接出图/目录） | **条件** | 保留 `composer-direct-note`、`composer-catalog-state` | 一行 12px，最多一条（优先级：禁用理由 > 目录错误 > 直调说明） |
| 规划开关 `composer-plan-toggle` | **收进溢出** | 由底条移入「更多 ⋯」菜单（保留 `aria-pressed` 与 testid） | 规划态激活时**溢出菜单按钮**带 dot 指示，并在舞台头 chip 已表达 |
| 生成张数步进器 `composer-count` | **收进溢出** | 由底条移入溢出（仅直调、非归档、非自定义技能时显示该菜单项） | testid 保留 |
| 打开工作区目录 / 刷新分支 | **收进溢出** | 原 `composer-context` 行迁入溢出菜单 | 新增 `composer-open-folder`、`composer-refresh-branch` |
| 「本地」小字 | **删除** | 引擎状态只在窗口栏（UX-18） | 删 `composer.context.local` |
| 框上悬浮座位 chip + 「暂无可落座的智能体」 | **删除** | 由底条 chip 取代（UX-07/UX-08） | 删 `composer-hero` 整块 |
| 悬浮座位区内的卡塔尔状态（catalog loading/error） | **条件** | 保留语义，落点改为底条上方一行提示 | testid 不变 |
| 运行中 STEP/ETA/STAGE 文本条（`composer-hint`） | **删除文字，保留进度** | 标记 36px 内：改为 4px 顶边进度 + 停止按钮；`STEP/ETA/STAGE` 三元组对普通用户无动作价值，且与长任务卡重复 | 若需保留运行细节，放提示 tooltip；`composer-progress` 保留 |

**溢出菜单（`composer-overflow`）内容顺序**：`生成张数`（直调）→ `规划`（有会话时）→ 分隔 → `打开工作区目录` → `刷新分支` → 分隔 → `模型设置…`（跳转兜底）。

### 5.3 键盘行为

| 键 | 行为 | 边界 |
| --- | --- | --- |
| `Enter` | 发送（`submit()`），先跑门禁校验 | IME `composing` 期间不发送（现有 `composing` 判定保留）；`Shift` 不发送 |
| `Shift+Enter` | 换行 | — |
| `Esc` | 有菜单开 → 关菜单；有弹窗 → 关（=取消/拒绝）；无以上 → 不动作 | 输入区**不**因 Esc 清空文本（避免误清） |
| `⌘/Ctrl+Enter` | 同 Enter（给习惯「发送」的用户，不影响主行为） | 可选 |
| `⌘/Ctrl+K` | 打开命令面板 | 全局；输入中也可用 |
| `⌘/Ctrl+,` | 打开设置（现有，`.key===''` 用法保留；补 `⌘,` 的 macOS 语义） | — |
| `N`（非输入态） | 新建会话 | 输入态屏蔽 |
| `/`（非输入态） | 打开命令面板并聚焦输入 | 由「聚焦左栏搜索」改；旧行为由面板覆盖 |
| `⌘/Ctrl+B` | 折叠/展开左栏 | 新增 |
| `Tab` / `Shift+Tab` | 见 §7.1 焦点顺序 | 不可跳出弹窗（模态内循环） |

**Tab 顺序（输入区内）**：`＋` → Agent 预设 chip → 授权档位 chip → 模型 chip → 发送/停止 →（绕回上下文行第一个可交互项：附件删除按钮）。溢出菜单按钮在「模型 chip」之前（视觉顺序即焦点顺序）：`＋ → 预设 → 授权 → ⋯ → 模型 → 发送`。

### 5.4 预算提示三态（`composer-budget-hint`）

| `data-state` | 触发 | 文案形态 | 视觉（Phase 1 令牌） | 是否阻断 |
| --- | --- | --- | --- | --- |
| `estimate` | 有 `estimatedTotalChars` / `estimatedUnits` 且 `problem` 空 | 「预计 {chars} 字符 ≈ {units} 个交付单元（预算 {turns} 轮 × {unitChars} 字/单元 = {limit} 字符）」 | 12px `text-tertiary` | 否 |
| `over` | `problem` 非空 | 上行同上 + 第二行 `composer-budget-problem`（problem 文案） | 12px + `warning-soft` 4% 底 + `warning` 文字 | 否（明确「仅提示不阻断」） |
| `limit` | `degraded!==null` 或两项估算为 `null` | 「本预设预算 {turns} 轮 × {unitChars} 字/单元 = {limit} 字符」 | 12px `text-tertiary` + `data-degraded` 属性保留 | 否 |

**约束**：预算提示永不阻断发送；`role="status" aria-live="polite"` 保留；`data-state` 与 `data-degraded` 属性不变（用例可断言）。

### 5.5 上下文占用

- 阈值：`percent >= 70` 才渲染；`70–89 → warn 令牌`；`>=90 → danger 令牌`。
- 形态：4px 迷你条（`width: 28`）+ 12px `tabular-nums` 百分比；`title`/`aria-label` 用现有 `composer.context.usageTitle(Estimated)`。
- **不渲染**时不留占位（不显示「0%」）。

### 5.6 运行中 / 禁用 / 错误

| 态 | 发送按钮 | 文本域 | 其他 |
| --- | --- | --- | --- |
| 空闲可发 | accent 填充，箭头图标 | 可编辑 | — |
| 运行中 | 变「停止」（`surface` + `danger` 描边，图标 stop）；**同一位置**不换位 | 可继续编辑（草稿），但 Enter 不再发送（改为提示「当前有任务在运行」） | 顶边 4px 进行进度保留 |
| 禁用（无工作区 / 无模型 / 目录未就绪） | `disabled`，`text-disabled` 图标，无 hover | 仍可编辑（不吞掉用户输入） | 上方一行 12px 理由 + 文字动作（「添加工作区」/「去配置」/「重新加载」） |
| 错误（空值 / 附件超限 / 预算说明） | 不置灰 | 焦点回文本域 | 抖动一次（reduced-motion 下改描边闪）；toast/inline 用 `composer.toasts.*` 改词版 |

**门禁顺序（写死，前端照此实现）**：① 无工作区 → ② 无可用模型且本轮走 Agent 链 → ③ 目录未就绪且要走 Agent → ④ 空值（无文本且无附件）→ ⑤ 允许发送。所有失败都**留在界面内**（inline），不弹模态。

---

## 6. 状态与文案闭集

> 每个状态给：中文词 · 视觉 · 可执行动作 · 空/未知态。**闭集外的词不进界面**；颜色不新造，全部取 Phase 1 令牌。

### 6.1 卡级状态（5 值，`SessionTaskCard` 头部）

| 值 | 中文词 | 视觉 | 可执行动作 | 判定 |
| --- | --- | --- | --- | --- |
| `idle` | 未开始 | 6px 点 `text-tertiary`；无呼吸 | 溢出菜单「取消」/「查看计划」 | 有 `total>0` 且无单元进 running/terminal |
| `running` | 进行中 | 6px 点 `accent` + 呼吸（`--sf-dur-slow`）；卡左缘 2px accent | 「停止」（输入区同一枚） | `currentKey != null` 或存在 running 单元 |
| `awaiting` | 待审批 | 6px 点 `warning` + 12px「待审批」；卡左缘 2px warning | 「查看详情」（开弹窗）/ 三枚内联按钮 | 该会话存在未作答审批请求 |
| `done` | 已完成 | 6px 点 `success`；卡左缘 2px success；**副标**见下 | 溢出「重新规划」/「复制交付清单」 | 全部单元进终态且 `failed===0` |
| `aborted` | 已中止 | 6px 点 `text-tertiary`；副标「保留已完成单元」 | 「重新规划」/「重试」 | 运行被停止/失败于运行层 |

**`done` 的副标（闭集，紧跟状态词，不用新状态）**：
- `failed=0 && skipped=0` → 无副标（或「全部完成」）
- `failed>0` → **「N 项失败」**（`danger` 文字 + `danger-soft` 底；卡级 chip 底色改 `danger-soft`，**不得绿**）
- `failed=0 && skipped>0` → 「N 项跳过」（`text-tertiary`）

**未知态**：`longTask.known === false` → 不渲染卡片；需要占位时仅一行 12px「本会话未记录任务进度」（新 key `workspace.longTask.unknown`），**不显示 `0%`、不显示空进度条、不显示 `0/0`**。

### 6.2 单元状态（5 值，`workspace.longTask.status.*` 沿用）

| 值 | 中文词（沿用现有） | 视觉 | 可执行动作 | 说明 |
| --- | --- | --- | --- | --- |
| `pending` | 待执行 | 16px 空心圆 + `text-tertiary` | — | 计入 total，不计 done |
| `running` | 进行中 | 16px 半环/旋转（reduced-motion 静止 + 文字） | — | `currentKey` 指向它；行叠 14% accent-soft |
| `done` | 已完成 | `success` 对勾 | 「查看结论」（终态时行内已给） | 唯一计入 `done` 的状态 |
| `skipped` | 已跳过 | `text-tertiary` 横线 + 标题弱化 | — | 终态，**不计入 done**；卡级副标统计它 |
| `failed` | 失败 | `danger` 叹号 + 行底 `danger-soft` | 「重试该单元」? → 本轮不做单元级重试，只给卡级「重新规划」 | 终态；影响卡级副标 |

**空态**：`total === 0` 但有 `known:true` → 一行 12px「暂无交付单元」（`longTask.empty` 保留）。

### 6.3 审批结果（5 值）

见 §4.3 表（`allowed-once` / `allowed-session` / `rejected` / `cancelled` / `unavailable`），词面与落点已列。

### 6.4 授权三档（3 值 + 2 个边界态）

| 值 | 中文词（沿用 `authTier.*`） | chip 视觉 | 说明 |
| --- | --- | --- | --- |
| `ask-every-time` | 每次询问 | `border-soft` 中性 chip | 默认 |
| `auto-approve` | 自动审批 | `warning-soft` 底 + `warning` 文字 | 仅在工具声明需确认时询问 |
| `full-access` | 完全访问 | `danger-soft` 底 + `danger` 文字 | 切换需行内二次确认 |

**边界态**：`stale`（存着的档位失效）→ 提示「已忽略失效档位『X』，当前按『Y』执行」（`auth-tier-stale` 保留）；`draft`（新会话草稿档位）→ `auth-tier-unstored`「会话还没开始…」（保留）。

### 6.5 计划三态 + 未知（4 值）

`planning` 规划中 / `review` 待评审 / `locked` 已批准 / `null` 未见计划（不渲染 chip，只给「进入规划」）。词面沿用 `workspace.plan.chip.*`。

### 6.6 会话级状态（用于左栏与舞台头，不新增词）

复用 `stageState.*`：`generating` 生成中 / `regenerating` 重生成中 / `done` 已完成 / `awaitingApproval` 等待审批。

---

## 7. 无障碍与响应式

### 7.1 焦点顺序（工作台）

```
窗口栏: 引擎状态(按钮) → 命令面板(§⌘K) → 最小化 → 最大化 → 关闭
左栏:   工作区选择器 → 新会话 → [会话列表: 进行中段 → 今天 → 近7天 → 更早，逐项 Tab] → 设置 →（登录卡整卡）
舞台头: 折叠左栏 → 标题(不可聚焦) → 计划主操作 → 溢出菜单
会话流: 任务卡 chevron → 卡内溢出 → 单元行（做 interactive 的行才可聚焦） → 消息内按钮（复制/重试/更多）
输入区: ＋ → Agent 预设 chip → 授权档位 chip → ⋯ 溢出 → 模型 chip → 发送/停止 →（回 ＋）
```

- **跳过链接**：`Tab` 第一个焦点给「跳到输入区」（视觉隐藏按钮，聚焦时显现）——长会话流里键盘用户不必穿 20 个节点。`data-testid="skip-to-composer"`。
- **弹窗**：`SoModal` 内循环；打开时记录 `document.activeElement`，关闭后 `focus()` 回去；危险决定默认焦点见 §4.3。
- **折叠左栏**后：焦点沿「舞台头第一个可聚焦元素」继续，折叠掉的左栏节点 `inert`（不可 Tab 到达）。
- **焦点环**：`--sf-focus-ring`（2px 底 + 4px accent）；任何交互元素不得 `outline:none` 而无补偿（Phase 1 §8.3）。`full-access` 与危险按钮的 focus-visible 也必须可见（容易被 `danger` 填充吃掉，需内偏 1px）。

### 7.2 快捷键全表（= `/settings/shortcuts` 面板必须能逐条对上）

| 组合 | 作用域 | 行为 | 现状 |
| --- | --- | --- | --- |
| `Enter` | 输入区 | 发送（IME 组合中不触发） | 已有 |
| `Shift+Enter` | 输入区 | 换行 | 已有 |
| `⌘/Ctrl+Enter` | 输入区 | 发送（等价 Enter） | 新增（可选） |
| `Esc` | 全局 | 关闭当前层：菜单 → 弹窗（=取消/拒绝） | 部分已有（各组件自写） |
| `⌘/Ctrl+K` | 全局 | 打开命令面板（会话/预设/技能/设置项） | 新增 |
| `⌘/Ctrl+,` | 全局 | 打开设置 | 已有 |
| `N` | 非输入态 | 新建会话 | 已有 |
| `/` | 非输入态 | 打开命令面板并聚焦输入 | 由「聚焦左栏搜索」改 |
| `⌘/Ctrl+B` | 全局 | 折叠/展开左栏 | 新增 |
| `←/→/Home/End` | 侧栏分隔条（聚焦时） | 调宽（12px / Shift 32px）/ 最小 / 最大 | 已有 |
| `↑/↓/Home/End` | 菜单/命令面板 | 行间移动 | 已有（`AuthTierMenu`） |
| `Tab` | 弹窗内 | 循环 | 由 `SoModal` 决定，需实测 |

**明确不做**：单键确认（`Y`/`Y`）在审批弹窗；`Esc` 等同主按钮；`Delete` 直接删会话。

### 7.3 语义与 `aria` 契约

| 组件 | 必须有的语义 | 说明 |
| --- | --- | --- |
| 任务卡 | `<article aria-label="长任务进度">`（保留）；卡级状态点 `aria-hidden`，状态词文本可见 | 状态不靠颜色 |
| 进度条 | `role="progressbar"` `aria-valuemin=0` `aria-valuemax=max(total,1)` `aria-valuenow=done`，**新增 `aria-valuetext="{done}/{total} 单元已完成"`** | 现有 testid `long-task-bar` 保留；未知态不渲染 |
| 单元清单 | `<ul aria-label="交付单元状态">`（保留）；单行 `data-unit-key` / `data-unit-status` | 读屏可用 `aria-label="{title}，{状态词}"` 补齐顺序语义 |
| 预算提示 | `role="status" aria-live="polite"`（现有） | 词条不要每秒变（节流 300ms） |
| 审批状态条 | `role="status" aria-live="polite"`，`aria-label` 含工具名与动作摘要 | 不进 assertive（打断读屏） |
| 审批弹窗 | `role="dialog" aria-modal="true"`（`SoModal` 提供）+ 标题 `aria-labelledby`；三枚按钮 `aria-describedby` 指向风险提示（危险时） | 默认焦点见 §4.3 |
| 审批结果终态 | `role="status"`（`tool-approval-outcome` 现有） | `cancelled` 用同一形制 |
| 授权 chip | `aria-haspopup="menu"` `aria-expanded`；菜单 `role="menu"`，行 `role="menuitemradio" aria-checked`（现有） | 保留 |
| 左栏状态 | 运行中 `role="status" aria-label="正在运行"`；待审批 `aria-label="等待你批准"` | 现状运行中已用 `role=status` |
| 设置 rail 项 | `aria-current="page"`；状态点进 `aria-label` | 新增 |
| 折叠控件 | 任务卡 chevron `aria-expanded` + `aria-controls`；左栏折叠按钮 `aria-expanded` | 现有 `ws-row` 已有 `aria-expanded`，沿用 |
| 图标按钮 | 一律 `aria-label` + tooltip（tooltip 不得只靠 hover，需 `:focus-visible` 同显） | 现存 `RailAccountCard` 已合规，新稿继续 |

### 7.4 两档视口布局规则

#### 1320×860（宽）与 1024×700（窄）差异表

| 区域 | 1320×860 | 1024×700 | 取舍理由 |
| --- | --- | --- | --- |
| 窗口栏高 | 36 | 36 | 不缩（命中区 44×36 保持） |
| 品牌 | sigil + `SOFORGE HARNESS` | sigil + `HARNESS`（`SOFORGE` 省） | 给引擎状态/命令面板让位；品牌识别由 sigil 承担（**待视觉角色确认**） |
| 命令面板入口 | 32×32 + tooltip | 32×32 保留 | 它是唯一全局搜索入口，不可省 |
| 左栏宽 | 268（可拖 232–400） | 232（可折叠到 0） | Phase 1 §6.1 |
| 左栏可折叠 | 是 | 是（且默认更依赖折叠腾空间） | `⌘B` 两档同用 |
| 舞台左右留白 | 32 | 20 | Phase 1 §6.1 |
| 内容最大宽 | 860 | 860（实际撑满 752） | 同一中轴 |
| 舞台头标题 | 15/500 单行，可显示约 24 字 | 15/500 单行 ellipsis（≥12 字）+ **必须保留状态 chip** | UX-12：窄档隐藏的应是按钮文字，不是状态 |
| 舞台头计划区 | chip + 主操作文字按钮 + 溢出 | chip + **主操作仅图标**（`aria-label` 全称）+ 溢出 | 窄档把 4 个文字按钮折成 1 图标 |
| 舞台头迷你进度 | 56px | 40px | 仍可见（glance 不丢） |
| 任务卡 | 展开默认；单元行含 `key` 列 | 摘要行默认折叠；展开时**隐藏行内 `key`**（保留 `data-unit-key` 与 hover 提示） | 防折行（Phase 1 §6.3 ②） |
| 任务卡结论 | 缩进 24，最多 2 行 | 最多 2 行，缩进 16 | — |
| 输入区底条 | 5 枚：＋ / 预设 / 授权 / 模型 / 发送 | 同 5 枚；模型 chip 名称截断 6 字 | 不把模型 chip 收进溢出（它是未配置时的入口） |
| 输入区文本域 | min 66 / max 240 | min 60 / max 200 | 700 高度下保证消息流 ≥ 380px |
| 输入区常驻总高 | ≈120（含附件/预算/上下文行 ≤150） | 同（≈114 / ≤144） | Phase 1 §6.2；**主理人裁决（2027-01-01 Q-01）**：常驻上限 132，上下文行按需出现 |
| 溢出菜单项 | 全部 | 全部（菜单是同一实现，不按档隐藏功能） | 功能两档一致，只有呈现差异 |
| 设置 rail 宽 | 232 | 232 | Phase 1 §6.1 |
| 设置内容宽 | max 720 + 左右 28 | max 680 + 左右 20 | 卡片内控件不挤出 |
| 审批弹窗宽 | 480 | 440 | 均在窗内（Phase 1 §6.3 ③） |
| 计划评审弹窗宽 | 480 | 440 | 同上 |
| 弹窗内边距 | 20 | 16 | — |
| 消息间距 | 24 | 16 | Phase 1 §5.1 |
| 日期分隔上下留白 | 24 | 16 | Phase 1 §7.5 |
| 左栏会话行高 | 32 | 32 | 命中区不缩（触控/指针统一） |

#### 1024 档必须逐项验证的四条（Phase 1 §6.3 已列，这里给判据）

1. 舞台头：标题 ellipsis 后 **仍有** 状态 chip 与计划 chip（`scrollWidth <= clientWidth` 且 chip 可见）。
2. 任务卡单元行：单行不折（`line-height` 行数 = 1，`text-overflow: ellipsis` 生效）。
3. 审批弹窗 440 宽 + 遮罩：`document.documentElement.scrollWidth === clientWidth`（无横向滚动）。
4. 设置页：rail 232 + 内容 680 + 边距 ≤ 1024（无横向滚动，卡片控件不溢出）。

### 7.5 `prefers-reduced-motion` 降级表

| 元素 | 默认 | reduce 时 | 状态信息是否保留 |
| --- | --- | --- | --- |
| 运行中 6px 点（左栏/任务卡） | 呼吸（`--sf-dur-slow`，opacity 1→.45） | 静止实心（opacity 1） | 是（状态词「进行中」/`aria-label` 仍在） |
| 舞台头迷你进度 / 任务卡进度条 | 宽度过渡 200ms | 宽度瞬时 | 是（`aria-valuenow`） |
| 卡折叠/展开 | 高度 140ms | 瞬时 | 是（`aria-expanded`） |
| 菜单/弹层出现 | 淡入 + 轻微位移 140ms | 无动画直接出现 | 是 |
| 输入区空值抖动（`is-shake`） | 位移 3px ×2 | 改为描边闪一次（不位移） | 是（toast 文案仍在） |
| 滚动到底 | smooth | 瞬跳 | 是 |
| Toast 进出 | 滑入 200ms | 淡入 0 | 是 |

**实现**：`--sf-motion-scale: 0`（Phase 1 §5.5），并在 `html` 上保留既有全局兜底（`desktop.css:4485` 已把 `*` 的 animation/transition 归 0.01ms，两档不要互相抵消）。验收时手动开系统「减弱动态效果」跑一遍 F2/F3。

---

## 8. 测试与验收

### 8.1 Phase 3 设计稿自检表（逐条可勾）

**结构与场景**

- [ ] 场景可切：新会话空态 / 会话进行中（长任务+审批+计划）/ 会话完成（交付清单）/ 设置中心
- [ ] 视口可切：1320×860 与 1024×700（真实 px 渲染，不缩放整页）
- [ ] 主题可切：ironcore（默认）/ nexus / daylight 至少暗亮各一套可验证
- [ ] 关键交互可点：切场景、切主题、开关审批弹窗（含危险二次确认路径）、折叠左栏、折叠任务卡、预算三态切换、上下文 ≥70% 态

**IA**

- [ ] 窗口栏无面包屑；有命令面板入口与可点引擎状态
- [ ] 左栏只有 1 个「新会话」入口；工作区选择器为单行；会话列表有「进行中 / 今天 / 近 7 天 / 更早」四段
- [ ] 空态三态（A/B/C）各有唯一主 CTA，互相不重复出现
- [ ] 设置 rail 为 5 组 12 项；组名纯中文；`auth` 页存在；模型/引擎项有状态点
- [ ] 没有「铸造 / 调用模式 / 工作流模板作为界面主张 / 五层链路 / 智能体座位 / 可落座 / 子智能体」字样（`keywords` 字段不计）

**输入区**

- [ ] 底条恰好 6 个槽位且有且仅有 1 个主按钮：`＋`、Agent 预设 chip、授权档位 chip、`⋯` 溢出、模型 chip、发送/停止；张数与规划开关不在底条上
- [ ] 框上无悬浮座位 chip；框下无「本地」「0%」常驻
- [ ] 未配置模型态：模型 chip 为 accent ghost「配置模型」，发送 disabled，有理由行
- [ ] 运行中：发送位变停止；Enter 不发送
- [ ] 预算三态可切；上下文占用仅在 ≥70% 时出现

**任务卡**

- [ ] 计划 / 待办 / 长任务 / 交付清单在**一张卡**内，`data-task-kind` 可切
- [ ] 终态含 failed 时卡片不用绿色、副标有「N 项失败」
- [ ] `known=false` 场景只有一行「本会话未记录任务进度」，无 0%
- [ ] 单元行五种状态都能显示，含 `conclusion` 只在终态

**审批**

- [ ] 会话内状态条 + 查看详情 → 弹窗；危险操作默认焦点在「拒绝」（Tab 走一圈确认）
- [ ] 危险态「仅本次允许」需二次点击
- [ ] `cancelled` / `unavailable` 都有可见落点（不是「已拒绝」）
- [ ] `full-access` 需行内二次确认；运行中改档有说明行

**a11y / 响应式**

- [ ] 焦点环在 bg / surface / overlay 三底上均清晰（Phase 1 §11 已验令牌，这里验组件）
- [ ] `role="progressbar"` + `aria-valuenow` + `aria-valuetext` 均在；`aria-live` 文案不刷屏
- [ ] reduced-motion 打开后：脉冲停止但状态词仍在、折叠瞬时、无位移抖动
- [ ] 1024 档四条验证全部通过（标题 ellipsis + chip 保留 / 单元行不折 / 弹窗不溢出 / 设置页无横向滚动）

### 8.2 未来落地的 DOM 用例/断言建议

**必须保留的 `data-testid`（契约，一个都不能丢）**

| 组 | testid |
| --- | --- |
| 长任务 | `long-task-card`、`long-task-count`、`long-task-bar`、`long-task-current`、`long-task-finished`、`long-task-unit`（+`data-unit-key`/`data-unit-status`）、`long-task-summary`、`long-task-unit-conclusion` |
| 计划/待办 | `plan-card`、`plan-phase-chip`、`plan-save`、`plan-submit`、`plan-open-review`、`plan-title-warning`、`plan-review-approve`、`plan-review-keep`、`plan-review-title-warning`、`todo-card`、`todo-count`、`todo-goal`、`todo-item`、`session-plan-stack` |
| 舞台头 | `stage-plan-actions`、`stage-plan-chip`、`stage-plan-enter`、`stage-plan-exit`、`stage-plan-review`、`stage-plan-replan` |
| 审批 | `tool-approval-dialog`、`tool-approval-allow-once`、`tool-approval-allow-session`、`tool-approval-reject`、`tool-approval-outcome`、`tool-approval-reason`、`tool-approval-send-notice` |
| 授权 | `auth-tier-chip`、`auth-tier-menu`、`auth-tier-row`、`auth-tier-current`、`auth-tier-confirm`、`auth-tier-confirm-cancel`、`auth-tier-confirm-ok`、`auth-tier-announce`、`auth-tier-run-hint`、`auth-tier-stale`、`auth-tier-unstored` |
| 输入区 | `agent-seat`、`agent-seat-locked`、`composer-budget-hint`、`composer-budget-problem`、`composer-catalog-state`、`composer-catalog-retry`、`composer-chapter-import`、`composer-count`、`composer-direct-note`、`composer-plan-toggle`、`attach-document-row`、`pass-through-chip`、`pass-through-hint` |
| 设置 | `agent-preset-grid/list/count/empty/error/loading/panel/reset-default`、`settings-default-tier*`、`preset-packages-*`、`preset-roots`、`preset-trust-dialog`、`skill-packages-*`、`skill-roots`、`skill-trust-dialog`、`skills-panel` |

**新增 testid（kebab-case，建议）**

`rail-workspace-select`、`rail-workspace-menu`、`rail-session-awaiting`、`rail-new-session`、`rail-collapse`、`stage-title`、`stage-status-chip`、`stage-task-progress`、`stage-overflow`、`task-card`（挂在卡根，用 `data-task-kind` 区分；**注意：与 `long-task-card` 同时存在时，本文件建议保留 `long-task-card` 为唯一 testid，`data-task-kind` 承担语义区分**）、`task-card-toggle`、`empty-stage-cta`、`empty-stage-sample`、`composer-agent-chip`、`composer-model-chip`、`composer-overflow`、`composer-context-usage`、`composer-send`、`composer-stop`、`composer-open-folder`、`composer-refresh-branch`、`composer-inline-notice`、`composer-overflow-dot`、`approval-bar`、`approval-bar-detail`、`tool-approval-unavailable`、`tool-approval-cancelled`、`plan-readonly-hint`、`settings-nav-status`、`settings-tabs`、`settings-tab`、`cmd-palette`、`cmd-palette-input`、`cmd-palette-item`、`skip-to-composer`。

**断言建议（可写成 DOM 用例）**

1. `long-task-card` 上恒有 `data-done`/`data-total`/`data-current`/`data-finished`；`known=false` 时**不存在** `long-task-card`，也**不存在**任何含 `%` 的进度文本。
2. 单元行断言：`[data-testid="long-task-unit"]` 数量 === `total`；`[data-unit-status="done"]` 数量 === `data-done`（这条能直接锁住 UX-03 的 `skipped` 语义）。
3. 终态带失败时：`long-task-finished` 的 `data-tone === 'danger'` 且文本含「失败」；**不得**同时出现 `data-tone="success"`。
4. 审批：危险请求下 `document.activeElement.dataset.testid === 'tool-approval-reject'`；点击 `tool-approval-allow-once` 一次后 `data-confirm-pending="true"` 且未发出决定；`Esc` → outcome 文本为「已拒绝」。
5. 授权：`auth-tier-menu` 中 `full-access` 行点击后必须出现 `auth-tier-confirm`，且未确认前 `auth-tier-chip` 的 `data-tier` 不变。
6. 输入区：无工作区时 `composer-send` 有 `disabled`，且存在 `composer-inline-notice` 且其文本长度 > 0；<70% 时**不存在** `composer-context-usage`。
7. 预算：`composer-budget-hint[data-state]` 在 `estimate|over|limit` 三态可切换，且 `over` 时 `composer-send` 仍非 `disabled`。
8. 设置：`settings-nav-status` 至少出现 1 个（模型未配置场景），且 `data-nav-id="model"`；`initialSection='tools'` 打开后 rail 高亮项为 `skills` 且 `settings-tab[aria-selected=true]` 为 `defaults`。
9. 焦点：故意删除测试元素并断言 `document.activeElement === document.body` 时不算通过——所有交互流程结束时焦点必须有落点（弹窗关闭回触发元素）。

### 8.3 回归风险（改动时最可能红的既有用例）

- `settings-modes-retired` 锁 `agent-presets` id 与 `settings.nav.agentPresets` 词条：合并页后 id 不变、词条不改名 → 安全。
- `settings-*` 锁 `keywords` 中历史词形（`子智能体 / 会话模式`）：**不要动 keywords**。
- 词条数校验类用例：删除 key 要在同一批里一起删（§3.4 原则 3）。
- `auth-tier-composer-dom` 注入用例（`AuthTierMenu` 行数来自注册表）：本次不动注册表 → 安全；移入溢出菜单时**行数不变**即可。
- `composer` 的 testid 迁移（`agent-seat` 从 hero 移到 chip）：只要 testid 不消失、仍可交互，脚本应通过；建议迁移时保留 `composer-hero` 之外无其他依赖。

---

## 9. 落地映射（UX 结论 → 代码文件，按批次）

> 本轮不改源码，以下是给后续批次的排期与改动面。**B1 必须先做**（壳层与令牌对齐后，后面几批的视觉判断才稳）。

### B1 视觉令牌与壳层（Phase 1 对齐）

| 文件 | 改动类型 | 内容 |
| --- | --- | --- |
| `styles/theme.css` | 改结构 | 引入 `--sf-*` 令牌与 `--so-*` 对齐块；删未分发字体声明（`--font-display: Orbitron` 等） |
| `styles/workspace.css`、`desktop.css` | 改结构 + 删 | 156 处 <10px 字号归并到 7 档；删 `muted-2`；删装饰（`window-bar::after` 斜纹、轨道、渐变字）；描边 2px→1px |
| `components/WindowBar.tsx` | 改结构 + 删 | 删 `.window-crumb`；引擎状态改可点按钮；新增命令面板入口与 `⌘K` |
| `layouts/WorkspaceLayout.tsx` / `ShellHost` | 改结构 | 新增 `collapseRail` 区域与 `--sf-windowbar-h` 等变量 |

### B2 工作台 IA（左栏 / 舞台头 / 空态）

| 文件 | 改动类型 | 内容 |
| --- | --- | --- |
| `components/WorkspaceRail.tsx` | 改结构（较大） | 折叠树 → 工作区选择器；删搜索框；会话列表加「进行中」段与时间分组（启用 `rail.today/week/earlier`）；新增 `attentionIds` prop 与待审批信号；新增折叠支持 |
| `components/workspace/WorkspaceStageHeader.tsx` | 改结构 | 删 crumb 行；计划区收敛为 chip + 主操作 + 溢出；新增迷你进度；testid 全部保留 |
| `components/workspace/WorkspaceWelcome.tsx` | 改结构 + 删 | 改造为 `EmptyStage`（三态）；删 tip 行、眉标、渐变标题、`智能体创作` 按钮 |
| `components/workspace/RailAccountCard.tsx` | 改结构 + 删 | 删 connection 图标按钮；设置按钮加可见文字；菜单瘦身 |
| `components/WorkspaceView.tsx` | 改结构 | 传入 `attentionIds`、`emptyState` 判定；`onOpenSettings` union 扩展（`auth|skills|agent-presets`）；`stageTitle` 去掉 crumb 依赖 |

### B3 输入区

| 文件 | 改动类型 | 内容 |
| --- | --- | --- |
| `components/WorkspaceComposer.tsx` | 改结构（较大） | 删 `composer-hero`（座位悬浮区）；底条重排为 5 槽；新增溢出菜单；上下文占用改 ≥70%；删「本地」；运行中文字条改顶边进度；门禁顺序按 §5.6 写死 |
| `components/workspace/AuthTierChip.tsx` / `AuthTierMenu.tsx` | 改文案 + 微结构 | chip 高度与三态视觉按 Phase 1 §7.7；菜单不变（行数来自注册表） |
| `styles/desktop.css` 的 composer 段 | 改结构 | 去掉 `composer-tools overflow-x:auto`（改溢出菜单后不再需要横向滚） |

### B4 任务卡统一

| 文件 | 改动类型 | 内容 |
| --- | --- | --- |
| `components/workspace/SessionLongTaskCard.tsx` | 改结构 | 升级为 `SessionTaskCard`（`data-task-kind`）；卡级状态 5 值 + 终态副标（修 UX-03）；`aria-valuetext`；摘要默认折叠 |
| `components/workspace/SessionPlanCard.tsx` | 改结构 | 去外框 → 卡内侧段；保留全部 testid |
| `components/workspace/SessionTodoCard.tsx` | 改结构 | 同上 |
| `components/workspace/WorkspaceAgentCard.tsx` | 删 | 删 `SessionLongTaskCard compact`（UX-06） |
| `components/workspace/WorkspaceThread.tsx` | 改文案 | 日期分隔改 12px（禁大写 mono） |

### B5 审批与设置重组

| 文件 | 改动类型 | 内容 |
| --- | --- | --- |
| `components/workspace/ToolApprovalDialog.tsx` | 改结构 | 危险分档（`riskTier`/越界判定）、按钮层级随风险、二次点击、默认焦点、三枚结果文案、`unavailable` 通道 |
| `components/WorkspaceView.tsx`（审批段 4060–4160） | 改结构 | 会话内 44px 状态条（`approval-bar`）+ 关闭回位；`cancelled` 落点 |
| `components/SettingsScreen.tsx` | 改结构（较大） | 5 组 12 项；`active` 改 `{section,tab}`；`resolveNavId`；页签（`roster/default/defaults/binding`）；`LEGACY_SETTINGS_SECTIONS` 扩表 |
| `components/settings/SettingsRail.tsx` | 改结构 | `aria-current`、状态点（`settings-nav-status`）、组名纯中文 |
| `components/settings/SettingsGeneralPanel.tsx` | 删 + 新 | 移出 `SettingsAuthTierSection` 与 `ExternalConfirmPolicyBadge`，前者迁到新 `SettingsAuthPanel.tsx` |
| `components/settings/SettingsAgentsPanel.tsx` | 合并 | 内容并入预设页「预设名单与启停」页签 |
| `components/settings/SettingsToolsPanel.tsx` / `SettingsWorkflowsPanel.tsx` | 合并 | 内容并入技能页 `defaults` / `binding` 页签 |
| `App.tsx:47-55` | 改结构 | `LEGACY_SETTINGS_SECTIONS` 扩表 + `SETTINGS_NAV_KEY_BY_SECTION` 补 `auth/tools/workflows/agents` |

### B6 a11y 与两档适配 + 文案收敛

| 文件 | 改动类型 | 内容 |
| --- | --- | --- |
| `styles/workspace.css` | 改结构 | 新增 1024 档规则（§7.4）；修 `@media 760` 隐藏 chip 的规则（UX-12）；`--sf-motion-scale` 与降级表 |
| `components/WorkspaceView.tsx` | 改结构 | 跳过链接；`⌘K`/`⌘B`/`/` 改绑；统一 Esc 分层（一个 handler）；焦点回位契约 |
| `locales/{zh-CN,en-US,ko-KR}/{workspace,desktop}.json` | 改文案（批量） | §3.4 全部条目；新增 key 三语同批；删除 key 同批删 |
| `components/settings/SettingsShortcutsPanel.tsx` | 改文案 | 快捷键表按 §7.2 全表更新（现只列 6 条） |
| 自由度 | — | 本轮不动 `soforge-design` 公共包内部（只改 `--so-*` 值，Phase 1 §8.11） |

### 分批依赖关系

```
B1 ──▶ B2 ──▶ B3 ──┬─▶ B4 ──▶ B6
                   └─▶ B5 ──┘
```

- B1→B2 强依赖（壳层变量与令牌）。
- B3/B4 可并行（改的文件几乎不重叠，除 `WorkspaceView.tsx` 的 props）。
- B5 的 `SettingsScreen` 改结构 → 与 B2 的 `onOpenSettings` union 需同一批合并，避免签名不一致。
- B6 必须最后（文案批量与 1024 规则依赖前面结构稳定）。

---

## 10. 附：给 Phase 3 的最小实现清单（设计稿必含的「可切换态」）

| 场景/态 | 必须可切（用于演示与验收） | 对应 § |
| --- | --- | --- |
| 空态 A / B / C | 三态按钮或状态切换 | §3.1-E、F1 |
| 长任务卡：未开始 / 进行中 / 待审批 / 已完成（含 failed 副标）/ 已中止 / 未知 | 6 个 demo 态 | §6.1 |
| 单元：5 值同时可见（一卡内混合） | 单场景内混合 | §6.2 |
| 审批：非危险 / 危险（默认焦点在拒绝）/ 二次确认 / cancelled / unavailable | 4–5 个 demo 态 | §4.3 |
| 授权：ask / auto / full-access + 行内确认 | 3+1 | §6.4 |
| 计划：规划中 / 待评审 / 已批准 / 无计划 | 4 态 | §4.4 |
| 输入区：默认 / 未配置模型 / 无工作区 / 预算三态 / 上下文 ≥70% / 运行中 | 6 态 | §5 |
| 设置：模型未配置（rail 状态点）、`tools` 旧深链落到技能页 `defaults` 页签 | 2 个演示 | §3.3、F6 |
| 两档视口 × 关键场景 | 1320 与 1024 各跑一遍 §7.4 四条 | §7.4 |

*定稿：Phase 2 体验规范（ux-ui-designer）。本文件与 `DESIGN-TOKENS.md` 冲突时按各章开头的归属说明处理；如需修订，先改本文件对应章节再回写 `README.md`。*
