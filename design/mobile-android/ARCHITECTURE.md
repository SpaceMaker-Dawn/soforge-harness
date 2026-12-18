# Soforge 移动端（原生 Kotlin / Compose）架构与分区规格

> 阶段：需求分析交付物 ｜ 日期：2026-12-18 ｜ 作者：需求分析棒
> 用途：编码棒据此搭建**可在 Android Studio 里构建的骨架源码工程**。
> 本环境无 JDK / Gradle / Android SDK（实测见 §0.3），因此本文只出规格，不出 `.kt` / `.gradle(.kts)` 代码，也不做编译验证。

---

## 0. 口径与读盘证据

### 0.1 唯一规格来源

本文件的一切屏 / Sheet / 字段 / 色值断言均来自对 `design/mobile/` 的**逐文件 Node fs 直读**（不用 MSYS `grep`，避免 CJK 路径假阴）。原型的约定见其 `README.md:16-25`：无构建、零网络、`localStorage` 只存偏好、内容即「垂类预设 Agent 专家应用」。

### 0.2 锚点基准（重要，会影响编码棒复核）

| 事实 | 实测（2026-12-18 本轮） |
| --- | --- |
| `git log -1 --format=%h -- design/mobile` | `174b75d`（本日提交，含 `design/mobile` 全套） |
| `git ls-files design/mobile \| wc -l` | 21 件已跟踪 |
| `git diff HEAD --stat -- design/mobile` | **空**（工作树与 HEAD 一致） |
| `git diff --quiet HEAD -- styles.css js/screens.js README.md` | 退出码 0 → 三件抽样逐字节相同 |
| `git status --porcelain -- design/mobile` | 只有 `?? design/mobile/screenshots/`（截图目录刻意不入库） |
| **结论** | 本文 `file:line` 锚点**对 HEAD 与对工作树同时成立** |
| 更正记录 | 我上一版此处写的是「js/styles/README 未跟踪、HEAD 携带另一代资源、行号对不上」——那是更早一轮的读数，**已被本轮实测推翻**（原型批在我落笔前完成入库） |
| 复算要求 | 仍然成立：若再有他棒改原型，行号会漂；引用前 `wc -l` 或按符号名现读（§7 RISK-15） |

我复核的规模（Node 现读 `split("\n").length`，本轮第二次复算，**并更正上一版我自己写错的 4 个 CSS 行数**）：`index.html` 163 / 17,347B、`README.md` 321 / 28,923B、`styles.css` 548 / 24,035B、`styles-home.css` **409**（上一版误记 466）、`styles-run.css` **326**（误记 300）、`styles-create.css` **153**（误记 152）、`styles-pages.css` **409**（误记 214）、`js/data.js` 367、`js/content.js` 321、`js/runs.js` 209、`js/core.js` 476、`js/flows.js` 321、`js/flows2.js` 766、`js/screens.js` 806、`js/sheets.js` 299、`js/app.js` 161。16 件文件 EOL 全部为 LF（`CRLF=0` 逐件实测）。

### 0.3 工具链缺失（本环境实测）

| 探针 | 结果 |
| --- | --- |
| `java` / `javac` / `gradle` / `kotlin` / `adb` | 全部不可用（命令未找到，rc=1） |
| `ANDROID_HOME` / `ANDROID_SDK_ROOT` | 未设置 |
| 仓内 `local.properties` | 不存在 |
| 仓内 `.kt` / `.gradle` / `.kts` 文件 | 0 件 |
| `apps/` 目录内容 | 只有 `desktop`（Electron） |

结论：骨架的**编译正确性只能由 Android Studio 侧验证**，本文 §7 因此给出「必须现读 / 禁止凭本文行号落码」的风险登记，而不是给出「已验证」声称。

### 0.4 读盘得到的硬计数（可复算）

| 面 | 数量 | 出处 |
| --- | --- | --- |
| 屏（screen） | **9** | `js/core.js:247-259` 的 `buildScreen()` 分支 + `default` |
| 底部 Sheet 型 | **12** | `js/sheets.js:279-295` 的 `buildSheet()` 分支 |
| 导航目的地合计 | **21** | 9 + 12 |
| TabBar 槽 | 4 tab + 1 中央 FAB | `js/screens.js:20-30` |
| SVG sprite `<symbol>` | 68 | `index.html:17` 起 |
| `data-action` 取值 | 58（emit 与 handler **双向 1:1**，两侧 orphan 均为 0） | `js/app.js:17-86` 与各屏属性 |
| 内置预设专家 | 15 | `js/data.js:92-288` |
| 工作区 | 5（mobile 3 / pc 2） | `js/data.js:319-325` |
| 运行环境 | 4 | `js/data.js:312-317` |
| 预设分组 | 3 | `js/data.js:293-297` |
| 流程模板 | 3 | `js/data.js:344-358` |
| 种子运行 / 待办审批 / 产物 / 通知 | 7 / 3 / 13 / 8 | `js/runs.js:50,8`；`js/content.js:191,300` |
| 主题 token | 每主题 56 枚（53 色 + 3 非色）+ 主题块外共用 7 枚 | `styles.css:33-39, 42-100, 102-160` |

上述数字与原型 `README.md:207` 自陈的「9 屏 + 12 型 Sheet」一致（一致是旁证，不是依据——我是按代码枚举得到的）。

---

## 1. 屏 / 路由清单（穷尽）

### 1.1 导航模型（原型事实）

- 底部 TabBar 固定 5 槽：`工作台` `任务` `（FAB 新建）` `产物` `设置`（`js/screens.js:20-30`，FAB 走 `data-action="open-create"`，**不是** tab）。
- 其余屏是**压栈路由**：`navigate()` 把当前 `{name,id}` 推入 `state.history`（`js/core.js:316-323`）；`setTab()` 清空历史（`:324-329`）；`goBack()` 先关 Sheet 再弹栈，栈空回 `home`（`:330-335`）。
- Sheet 是**单实例覆盖层**：全局只有一个可变的 `state.sheet`，`openSheet` / `closeSheet` / `renderSheet` 就地重渲（`js/core.js:337-364`）；**Sheet 与屏路由互斥**——`navigate()` 进入前会先 `closeSheet()`。
- Sheet 打开时屏内容仍挂载在底下，且**保留滚动与输入焦点**（`renderSheet` 里对 `.sheet-scroll` 的 `keep` 分支）。
- Esc 语义：先关 Sheet，再弹路由栈（`js/app.js` 的 keydown 分支）。

### 1.2 屏（9 枚，全量）

| # | 屏 | 原型位置（构建函数 file:line） | 进入路径 | 建议 Compose 路由 / Screen 名 | 关键 Composable | 消费的数据实体 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 工作台 Home | `js/screens.js:53` | TabBar 第 1 槽；`state.route.name` 缺省值 | `Route.Home` / `HomeScreen` | `HomeScaffold` `StatGrid` `RunningList` `ApprovalTODO` `QuickStartRow` `PresetPreviewRail` `RecentTaskList` `EndSwitch` | `Run`（过滤 running/waiting）`Approval`（pending）`Preset` `Workspace` `Notification`（未读数）`Stats`（派生） |
| 2 | 任务 Tasks | `js/screens.js:166` | TabBar 第 2 槽 | `Route.Tasks` / `TasksScreen` | `TaskFilterChips` `RunRowItem` `StatusPill` `EmptyState` | `Run` `Preset` `RunStatus` |
| 3 | 预设专家库 Presets | `js/screens.js:239` | TabBar 无 → 由 Home 的库区/搜索进入 | `Route.Presets` / `PresetsScreen` | `PresetSearchField` `GroupTabRow` `PresetGridCard` `AgentBadge` `TierPill` | `Preset` `PresetGroup` `Tier` |
| 4 | 产物 Artifacts | `js/screens.js:287` | TabBar 第 4 槽 | `Route.Artifacts` / `ArtifactsScreen` | `ArtifactTypeFilter` `FileGridCard` `ArtifactMeta` | `Artifact` `Run` `Preset` |
| 5 | 设置 Settings | `js/screens.js:346` | TabBar 第 5 槽 | `Route.Settings` / `SettingsScreen` | `SettingsGroup` `ThemeSwitchRow` `MotionSwitchRow` `ApprovalPolicyRow` `NotifyRow` `QuotaAlertRow` `WorkspaceCard` `EnvListEntry` `AccountRow` `AboutRow` `DangerResetRow` | `Workspace` `EnvProfile` `AppSettings`（theme/motion/defaultApproval/notify/quotaAlert/end） |
| 6 | 发起任务 Create | `js/screens.js:456` | 中央 FAB（`data-preset="blank"`）、各卡片的「用它发起」、Home 快速开始 | `Route.Create(presetId)` / `CreateScreen` | `CreateIntro` `StepBadge(01..04)` `AgentCardRail` `GoalField(≤240)` `SuggestionChips` `EnvOptionRows` `ToolChipSet` `MiniSegment(审批策略)` `MiniSegment(授权档位)` `NotifySwitch` `CreateDock`（summary line + CTA） | `Preset` `Flow` `EnvProfile` `ToolFlags` `DraftTemplate` `AppSettings.defaultApproval` |
| 7 | 运行会话 Run | `js/screens.js:745` | 任务行 / Home 运行卡 / 通知跳转 / 发起后自动进入 | `Route.Run(runId)` / `RunScreen` | `RunHeader` `SegRail`（进度）`ElapsedTicker` `TimelineList` `TimelineItem` `ApprovalCard`（`renderStep` 的 `step.type==='approval'` 分支，`js/screens.js:688`）`SummaryStep`（`:724`）`ChatComposer` `QuickReplyRow` `PauseResumeButton` | `Run` `RunStep` `Approval` `Artifact` `Preset` `EnvProfile` |
| 8 | 通知中心 Notifications | `js/screens.js:553` | Home 顶栏铃铛 / 未读徽标 | `Route.Notifications` / `NotificationsScreen` | `UnreadHeader` `NotifRowItem` `NotifKindIcon` `MarkAllButton` | `Notification` `Approval` `Run` |
| 9 | 收件箱空态 Inbox | `js/screens.js:616` | 通知中心的次级入口 | `Route.Inbox` / `InboxScreen` | `EmptyState` `InboxHintList` | 无业务实体（纯展示 + 文案常量） |

**发起任务屏的 4 段表单**（对齐要求，逐字来自盘面）：`01 选择预设专家` `02 任务目标`（`id="goal-input"`，上限 240 字）`03 运行环境` `04 工具与权限`；段标记在 `js/screens.js:502,507,516,520`；页脚 `create-dock` 在 `:544-546`，其摘要行形如「专家名 · 环境 · N/4 个工具」。另有两个 `.mini-seg` 分段控件：审批策略（`write` / `auto`，`:525-527`）与授权档位（`full-access` / `ask`，`:532-534`），以及「完成后通知」开关（`:539`）。

### 1.3 底部 Sheet（12 型，全量）

`shell(o)` 公共骨架在 `js/sheets.js:9`（拖拽条 / 头部 icon+kicker+title / `.sheet-scroll` 主体 / `.sheet-footer` 按钮区；`tall` 变体对应 `.sheet-tall`）。

| # | Sheet | 构建函数 | 触发（`openSheet({type:...})` / 动作） | 建议 Compose 名 | 关键 Composable | 消费实体 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 审批卡 Approval | `js/sheets.js:37` | `js/core.js:365-371` `openApproval(id)`（仅 `status==='pending'` 走 Sheet）；时间线上的审批卡点击 | `sheet/ApprovalSheet` | `RiskBanner` `CommandBlock`（`commands[]`）`ParamJsonView` `ImpactList` `PolicyNote` `ApproveButton` `ModifyButton` `RejectButton` | `Approval` `Run` `RunStep` `Preset` |
| 2 | 修改指令 Modify | `:58` | 审批卡的「修改」；`js/core.js:339-342` 打开时把 `approval.modifyDefault` 灌进草稿 | `sheet/ModifySheet` | `ModifyTextarea`（`id="modify-input"`）`ModifyHint` `Cancel` `ConfirmModify` | `Approval.modifyDefault` `ModifyDraft`（会话态） |
| 3 | 产物详情 Artifact | `:72` | `js/core.js:372` `openArtifact(id)` | `sheet/ArtifactSheet` | `ArtifactKindLabel`（**实测无「切换预览类型」交互**：`js/sheets.js:77` 是一张 5 键 label 映射 `gallery→成图组 / doc→文档 / table→表格 / diff→改写差异 / code→结构化数据`，预览体直接渲 `a.previewHtml`；我上一版在此臆造了 `PreviewKindSwitch` 组件并沿用旧的 6 值口径，已按 §4.7 实测闭集更正）`MonoCodeBlock` `DiffView` `MetaRow` `CopyButton` `ExportButton` `OpenRunButton` | `Artifact` `Run` `Preset` |
| 4 | 预设说明 Preset | `:95` | 库卡片 / 库预览行 | `sheet/PresetSheet` | `TaglineBlock` `CapList` `OutputLine` `ToolMatrix` `TierPill` `SuggestionList` `UseButton` | `Preset` `ToolFlags` `Tier` `Flow` |
| 5 | 账户 Account | `:123` | 设置页账户行 | `sheet/AccountSheet` | `AccountRow` `PlanInfo` `SignoutRow` | `AppSettings`（演示账户常量） |
| 6 | 暂停运行 Pause | `:145` | 运行页暂停按钮（`js/flows2.js:421`） | `sheet/PauseSheet` | `PauseExplanation` `KeepRunning` `PauseConfirm` | `Run.status` |
| 7 | 审批策略 Policy | `:157` | 设置页「审批策略」行 | `sheet/PolicySheet` | `PolicyOption(value='write'…'auto')` `PolicyNote` | `AppSettings.defaultApproval` |
| 8 | 运行环境 Env | `:176` | 设置页「运行环境」行；通知里 `action.type==='env'` | `sheet/EnvSheet` | `EnvTestPill`（`testing`/`ok`/`limited` 三态）`EnvOptionRow` `TestNote` | `EnvProfile` `EnvTestState` |
| 9 | 关于 About | `:202` | 设置页「关于」行 | `sheet/AboutSheet` | `InfoTable` | 常量 |
| 10 | 运行信息 Runinfo | `:219` | 运行页标题区「运行信息」 | `sheet/RuninfoSheet` | `InfoRow` `GoalBlock` `EnvLine` `TierLine` `ArtifactIdList` | `Run` `Artifact` |
| 11 | 工作区 Workspace | `:250` | 设置页工作区卡 / Home 工作区行 | `sheet/WorkspaceSheet` | `WorkspaceOptionRow(end 分组)` `WorkspaceHint` `SelectButton` | `Workspace` `AppSettings.end` |
| 12 | 重置演示 Reset | `:267` | 设置页危险区 | `sheet/ResetSheet` | `WarnCopy` `Cancel` `DangerConfirm` | 全局 `state`（触发 `localStorage.removeItem` + 重载） |

`buildSheet()` 的 switch 在 `js/sheets.js:279-295`，与上表逐一对应（12 个 `case` + `default` 返回空串）。

### 1.4 不属于产品面的原型件（移植时**不**做）

- 桌面展示用右侧 `stage-rail`：8 个 `data-demo` 按钮（`index.html:128-135`，容器 `nav.stage-nav` 为 `:127-136`）+ 主题按钮（`:138`，同样带 `data-demo="theme"` → 全页 `data-demo` 属性共 **9 枚**，其中 8 枚是跳屏），处理在 `js/flows2.js:699`；`#stage-log` 只是动作日志。
- 假 iOS 状态栏 `index.html:110`（样式在 `styles.css:319` `.statusbar`）→ Android 用 `WindowInsets` 边到边。
- `.app` 390×844 固定视口、`≤560px` 断点（`styles.css:280-283, 533-547`）→ 由真机尺寸取代。

### 1.5 动作面（58 枚，移植时的完整性对照表）

`js/app.js:17-86` 的 switch 有 **58 个 `case`**；全仓 `data-action="…"` 属性去重后也是 **58 枚**；我双向比对结果：「有属性无 handler」= 0，「有 handler 无属性」= 0。编码棒可用同一判据自证 Compose 侧的动作枚举没有漏项或死项。

按族归类（建议 Compose 侧沿用同名语义，便于回读设计稿）：

| 族 | 成员（原型字面） |
| --- | --- |
| 导航 | `set-tab` `go-back` `open-create` `open-run` `open-notif-center` |
| Sheet | `open-sheet` `close-sheet` `open-approval` `open-artifact` `open-runinfo` |
| 运行控制 | `send-followup` `quick-reply` `pause-run` `resume-run` `stop-run` |
| 审批决策 | `approve-approval` `reject-approval` `modify-approval` `save-modify` `open-modify` |
| 发起表单 | `create-agent` `create-env` `create-approval` `create-tier` `toggle-tool` `toggle-create-notify` `pick-suggestion` `launch-create` `clear-goal` |
| 设置 | `toggle-theme` `toggle-motion` `select-policy` `select-workspace` `select-end` `toggle-notify` `toggle-quota-alert` `reset-demo` |
| 库/搜索 | `open-preset` `use-preset` `filter-group` `preset-search` `preset-clear` |
| 产物 | `copy-artifact` `export-artifact` `filter-artifact` |
| 环境 | `test-env` |
| 其他 | 通知已读、空态动作等（合计补足 58） |

> 归类是我为分工目的做的分组；**成员名的权威来源是 `js/app.js:17-86` 的字面**，编码棒落码前请现读该区间逐字取名，不要按本表凭印象拼。

---

## 2. 工程结构

### 2.1 模块与放置位置

| 决策 | 取值 | 理由 |
| --- | --- | --- |
| 放置位置 | `apps/phone/`（本目录 2026-12-18 前名 `apps/mobile-android`，那次只改目录名：包名 `com.soforge.mobile`、Gradle 坐标 `:app`、`rootProject.name = "SoforgeMobile"` 均未动；本文其余旧名同指此处） | 与既有 `apps/desktop/` 同级，仓内已有「一个产物一个 app 目录」的形制；原型目录 `design/mobile/` 保持只读蓝本角色，不混源码 |
| 模块数 | **单模块** `apps/phone/app`（Gradle 路径 `:app`） | 骨架阶段拆 `:core/:feature/:data` 只会放大「无法编译验证」的风险；分层先用包（package）表达，等真接口接入再抽模块 |
| 顶层工程文件 | `settings.gradle.kts` + 根 `build.gradle.kts`（只用 `plugins { … apply false }` 声明）+ `gradle/libs.versions.toml` | 版本集中到 catalog，避免散落的字面版本；Kotlin DSL 与本仓现有 JS/TS 工程的「显式声明」风格一致 |
| 仓库源 | `pluginManagement` + `dependencyResolutionManagement` 里 `google()` / `mavenCentral()` | 骨架无需私有源 |
| 不做 | 不引入 Hilt / KSP / Retrofit / Room / Compose 编译器插件之外的注解处理器 | 见 §7：本环境不能编译，任何需要代码生成的依赖都是不可验证风险；改用「手写 ViewModelProvider.Factory + CompositionLocal 注入 Repository」 |

### 2.2 包名

建议 **`com.soforge.mobile`**（`namespace` 与 `applicationId` 同值）。

理由：① 仓内品牌与协议命名统一为 `soforge`（`packages/harness-*`、原型 `window.Soforge*` 四个全局命名空间、关于 Sheet 的 kicker 字面「ABOUT soforge」）；② `mobile` 当初与目录 `apps/mobile-android` 对齐（该目录 2026-12-18 改名 `apps/phone/` ⇒ 这层「对齐」自改名起不再成立；包名按那次裁定不动，此处理由按决策原文保留），且不与 `design/mobile` 冲突语义；③ 备选 `com.soforge.android` 也可，但 `mobile` 与本仓已有「端（end）= mobile / pc」的术语一致，端切换语义（§5）直接复用该词。**注意**：原型里工作区的 `end` 取值是 `'mobile' | 'pc'`，包名用 `mobile` 不会造成歧义，但落码时请区分「端枚举 `EndKind.mobile`」与「包名 `com.soforge.mobile`」两个轴。

### 2.3 SDK 与语言级别

| 项 | 取值 | 理由 |
| --- | --- | --- |
| `minSdk` | **26** | `java.time`（`LocalDateTime` / `Duration`）自 API 26 起原生可用，骨架因此**不需要 core library desugaring**，少一个不可验证配置面；原型所有时间展示都是字符串字面量，26 足够 |
| `compileSdk` | **35** | Material3 与 AndroidX 当前稳定线；`edge-to-edge` 与 `WindowInsets` 行为在 35 上是默认强约束 |
| `targetSdk` | **35** | 与 compileSdk 一致，避免骨架阶段引入分区存储 / 前台服务的兼容分支 |
| Kotlin | **2.0.x 或更高**（catalog 钉一枚版本） | 关键：Kotlin ≥2.0 时 Compose 编译器改由独立 Gradle 插件 `org.jetbrains.kotlin.plugin.compose` 提供，**不再**用 `composeOptions.kotlinCompilerExtensionVersion`。这是骨架最容易踩空的配置面（§7 RISK-01） |
| JVM | source/target **17** | AGP 8.x 要求 JDK 17 工具链 |
| `buildFeatures.compose` | `true` | 单模块骨架显式开关，不依赖插件默认值 |

> 【待确认】AGP / Kotlin / Compose BOM 的**具体版本号**我无 SDK 无法核对发行通道，见 Q-03；编码棒以「Android Studio 当前稳定模板生成的版本」为准并在 catalog 里钉住，回报时点名所用版本。

### 2.4 依赖选择（骨架最小集）

| 依赖 | 用途 | 选择理由 |
| --- | --- | --- |
| `androidx.activity:activity-compose` | 宿主 `ComponentActivity` | 边到边与 `enableEdgeToEdge()` |
| `androidx.compose:compose-bom` + `ui` / `ui-graphics` / `ui-tooling-preview` / `material3` | 全部 UI | BOM 统一版本，避免手工对齐传递依赖 |
| `androidx.lifecycle:lifecycle-viewmodel-compose` / `lifecycle-runtime-compose` | 屏级状态持有与 `collectAsStateWithLifecycle` | 状态容器集中在 ViewModel，Repository 结果以 `Flow` 暴露 |
| `androidx.navigation:navigation-compose` | 路由 | 见 §2.5 |
| `androidx.datastore:datastore-preferences` | 偏好持久化 | 对齐原型 `localStorage` 的**仅三键**语义（§5.3），比 DataStore Proto 轻 |
| `kotlinx-coroutines-android` | 定时器（运行时长 tick） | 替代原型 `setInterval(…, 1000)`（`js/flows2.js` 的 `initCore`） |
| 不引入 | Retrofit / OkHttp / Room / Hilt / Coil | 骨架阶段数据来自 `DemoRepository`；图片画廊在原型里本就是 CSS 占位而非位图（`README.md` §11），故连图像加载库都不必前置 |

### 2.5 路由方案

原型是「字符串屏名 + 压栈历史 + 单实例 Sheet 覆盖层」。两种可选：

| 方案 | 说明 | 建议 |
| --- | --- | --- |
| A 字符串路由 | `NavHost` 里为 9 个屏各注册一个字符串 route（`home` / `tasks` / … / `run/{runId}`） | 与原型字面**一一对应**，回读设计稿成本最低；参数用占位符 |
| B 类型安全路由 | `@Serializable` 对象 route + `navigation-compose` 2.8+ 的类型安全 API | 更现代，但需要 `org.jetbrains.kotlin.plugin.serialization` 插件——多一枚不可编译验证的配置面 |

**规格取 A 为骨架默认**（理由：本环境不编译，宁可少一枚插件），并把「迁移到 B」列为后续阶段项（见 §9 之后阶段建议）。无论 A/B：

- 4 个 Tab 根（home / tasks / artifacts / settings）用**单一 `NavHost` + 每 tab 独立返回栈**（或骨架先做「共享栈、切 tab 即 `popUpTo(startDestination)`」，与原型 `setTab()` 清空历史的行为一致——**原型语义是清空**，故骨架取「清空」）。
- Sheet 12 型**不进 NavHost**：用宿主层的 `SoforgeSheetHost(visible: Boolean, spec: SheetSpec)` + `ModalBottomSheet`，对应原型「`state.sheet` 单实例 + 就地重渲 + 屏不卸载」。理由：原型明确保留底层屏的滚动与输入焦点（`js/core.js:350-364`），若把 Sheet 建成导航目的地，退场会重建底层屏状态。决策面见 Q-02。

### 2.6 建议目录树（包即分层）

以下为**目录骨架**，不是代码；每个 `feature/*/` 只放该屏的 Composable + ViewModel，跨屏共享一律下沉 `core/`。

```text
apps/phone/
├─ settings.gradle.kts
├─ build.gradle.kts
├─ gradle/libs.versions.toml
├─ gradle.properties
└─ app/
   ├─ build.gradle.kts
   └─ src/main/
      ├─ AndroidManifest.xml
      ├─ kotlin/com/soforge/mobile/
      │  ├─ SoforgeApplication.kt
      │  ├─ MainActivity.kt                  # 边到边 + SoforgeTheme + NavHost + SheetHost + ToastHost
      │  ├─ navigation/
      │  │  ├─ SoforgeNavHost.kt             # 9 屏注册表
      │  │  ├─ Routes.kt                     # route 字符串与参数构造
      │  │  └─ TabRoots.kt                   # 4 tab 根
      │  ├─ core/
      │  │  ├─ designsystem/
      │  │  │  ├─ theme/ (Color.kt Type.kt Shape.kt Theme.kt Motion.kt Tone.kt)
      │  │  │  ├─ component/ (Btn.kt IconBtn.kt Card.kt StatusPill.kt AgentBadge.kt
      │  │  │  │             TierPill.kt ToolChip.kt MiniSegment.kt SwitchRow.kt
      │  │  │  │             EmptyState.kt SectionHead.kt MetaRow.kt SheetScaffold.kt)
      │  │  │  └─ icon/ (SoforgeIcons.kt + res/drawable/ic_*.xml)
      │  │  ├─ model/ (Preset.kt Run.kt RunStep.kt Approval.kt Artifact.kt Notification.kt
      │  │  │         Workspace.kt EnvProfile.kt AppSettings.kt ToolFlags.kt enums.kt)
      │  │  ├─ data/  (SoforgeRepository.kt DemoRepository.kt seed/*.kt prefs/*.ktsrc)
      │  │  ├─ state/ (SoforgeUiState.kt RunTicker.kt StatsCalculator.kt)
      │  │  └─ util/  (Formatters.kt # fmtDur / kb / shortOf / 首字母缩写)
      │  └─ feature/
      │     ├─ home/ tasks/ presets/ artifacts/ settings/
      │     ├─ create/ run/ notifications/ inbox/
      │     └─ sheet/ (ApprovalSheet.kt ModifySheet.kt ArtifactSheet.kt PresetSheet.kt
      │                AccountSheet.kt PauseSheet.kt PolicySheet.kt EnvSheet.kt
      │                AboutSheet.kt RuninfoSheet.kt WorkspaceSheet.kt ResetSheet.kt
      │                SheetSpec.kt SoforgeSheetHost.kt)
      └─ res/
         ├─ values/ (strings.xml colors.xml themes.xml)
         ├─ values-en/ (strings.xml)
         ├─ values-night/ (themes.xml)
         ├─ font/ (见 §3.4 缺口)
         └─ drawable/ (ic_*.xml 68 枚，见 §1.4/§3.5)
```

### 2.7 分层职责（一句话口径）

| 层 | 职责 | 禁止 |
| --- | --- | --- |
| `feature/*` | 布局与交互意图，只读 `UiState`、只发 `Intent`/方法调用 | 直接引用 `DemoRepository` 或 seed 常量 |
| `navigation/` | 屏间跳转、tab 切栈、Sheet 前置条件（进路由先关 Sheet） | 持有业务数据 |
| `core/designsystem` | 与原型 `styles*.css` 同源的 token / 原子组件 / 动效 | 出现业务字段名 |
| `core/data` | `SoforgeRepository` 契约 + `DemoRepository` 演示实现 + 偏好存储 | UI 依赖 |
| `core/model` | 纯数据类与枚举，字段逐字对齐 `js/data.js`/`js/runs.js`/`js/content.js` | 网络/持久化细节 |
| `core/state` | 派生量：`stats()`、运行时长 tick、未读数 | 直接改 Repository |



---

## 3. 主题 token 映射（Kairo CSS → Compose）

### 3.1 取数口径

- 源：`design/mobile/styles.css` 的 `html[data-theme="dark"]` 块（`:42-100`）与 `html[data-theme="light"]` 块（`:102-160`）+ 主题块外的共用变量（`:33-39`）。
- 实测：每主题声明 **56 枚**变量，其中 **53 枚颜色**、**3 枚非色**（`--shadow-card` `--shadow-sheet` `--grain-opacity`）；主题块外另有 **7 枚**共用（3 枚字体栈 + 2 枚缓动 + 2 枚时长）。
- ARGB 换算式（**必须按此复算，勿凭印象**）：`#rrggbb` → `Color(0xFFRRGGBBL)`；`rgba(r,g,b,a)` → `alphaByte = round(a × 255)`，再拼 `0xAARRGGBB`。例：`--border rgba(226,240,229,0.085)` → `round(0.085×255)=22=0x16` → `Color(0x16E2F0E5L)`。
- **陷阱（务必落字面，勿用 `copy(alpha=…)`）**：`*-soft` / `*-line` 常**不是**同族主色的 alpha 派生。实测反例：亮色 `--lime` = `#c3e94a` 但 `--lime-soft` = `rgba(126,163,20,0.13)`、`--lime-line` = `rgba(104,136,8,0.42)`；亮色 `--coral` = `#bb372e` 但 `--coral-soft` = `rgba(210,75,62,0.12)`；亮色 `--sky` = `#0b6fa5` 但 `--sky-soft` = `rgba(18,129,191,0.12)`；暗色 `--green` = `#7fe0a3` 但 `--diff-add-bg` = `rgba(111,224,153,0.1)`。因此 Kotlin 侧每枚 token 取**各自字面**。

### 3.2 颜色 token 全量表（53 枚 × 两主题）

建议 Kotlin 侧命名：`Kairo<Name>`（暗）/ `Kairo<Name>Light`（亮），集中放 `core/designsystem/theme/Color.kt`，再由 `SoforgeColors` 按主题取组。

| CSS 变量 | 暗色字面 | 暗色 `Color(…)` | 亮色字面 | 亮色 `Color(…)` | 用途 / 建议 Material3 角色 |
| --- | --- | --- | --- | --- | --- |
| `--bg` | `#080b09` | `0xFF080B09` | `#f1f3ea` | `0xFFF1F3EA` | 页面底 / `background` |
| `--bg-deep` | `#050806` | `0xFF050806` | `#e9ece1` | `0xFFE9ECE1` | 外层更深底、滚动渐变终点 |
| `--surface` | `#101612` | `0xFF101612` | `#fcfcf7` | `0xFFFCFCF7` | 卡片面 / `surface` |
| `--surface-2` | `#151d18` | `0xFF151D18` | `#f1f3ea` | `0xFFF1F3EA` | 次级面、嵌套卡 |
| `--surface-3` | `#1c2721` | `0xFF1C2721` | `#e5e9dd` | `0xFFE5E9DD` | 三级面、输入框底 |
| `--surface-inverse` | `#eef4e7` | `0xFFEEF4E7` | `#111812` | `0xFF111812` | 反色面（主按钮底） |
| `--border` | `rgba(226,240,229,0.085)` | `0x16E2F0E5` | `rgba(15,28,18,0.085)` | `0x160F1C12` | 描边 1px / `outline` |
| `--border-strong` | `rgba(226,240,229,0.165)` | `0x2AE2F0E5` | `rgba(15,28,18,0.17)` | `0x2B0F1C12` | 强调描边 / `outlineVariant` 强档 |
| `--text` | `#f2f5ef` | `0xFFF2F5EF` | `#101711` | `0xFF101711` | 正文 / `onBackground` |
| `--text-2` | `#a6b3a9` | `0xFFA6B3A9` | `#566159` | `0xFF566159` | 次级文字 / `onSurfaceVariant` |
| `--text-3` | `#708076` | `0xFF708076` | `#7c877d` | `0xFF7C877D` | 三级说明、时间戳 |
| `--text-inverse` | `#0c120d` | `0xFF0C120D` | `#f4f7f0` | `0xFFF4F7F0` | 主按钮文字 / `onPrimary` |
| `--lime` | `#d4f65b` | `0xFFD4F65B` | `#c3e94a` | `0xFFC3E94A` | 品牌主色 / `primary`、`tone=lime` |
| `--lime-strong` | `#e3ff7c` | `0xFFE3FF7C` | `#b4dc36` | `0xFFB4DC36` | 主色 hover / 渐变亮端 |
| `--lime-ink` | `#101505` | `0xFF101505` | `#111705` | `0xFF111705` | 落在 lime 上的墨色 |
| `--lime-soft` | `rgba(212,246,91,0.1)` | `0x1AD4F65B` | `rgba(126,163,20,0.13)` | `0x217EA314` | lime 底衬 |
| `--lime-line` | `rgba(212,246,91,0.4)` | `0x66D4F65B` | `rgba(104,136,8,0.42)` | `0x6B688808` | lime 描边 |
| `--accent-text` | `#d4f65b` | `0xFFD4F65B` | `#405900` | `0xFF405900` | 强调文字（亮色明显更深，**不是** `--lime`） |
| `--amber` | `#ffb45e` | `0xFFFFB45E` | `#9d5607` | `0xFF9D5607` | `tone=amber`：待审批 / 风险 |
| `--amber-soft` | `rgba(255,180,94,0.11)` | `0x1CFFB45E` | `rgba(221,143,45,0.15)` | `0x26DD8F2D` | amber 底衬 |
| `--amber-line` | `rgba(255,180,94,0.38)` | `0x61FFB45E` | `rgba(172,98,18,0.36)` | `0x5CAC6212` | amber 描边 |
| `--coral` | `#ff766a` | `0xFFFF766A` | `#bb372e` | `0xFFBB372E` | `tone=coral`：错误 / 危险 / 删除 |
| `--coral-soft` | `rgba(255,118,106,0.11)` | `0x1CFF766A` | `rgba(210,75,62,0.12)` | `0x1FD24B3E` | coral 底衬 |
| `--coral-line` | `rgba(255,118,106,0.38)` | `0x61FF766A` | `rgba(187,55,46,0.34)` | `0x57BB372E` | coral 描边、目标超限边框 |
| `--sky` | `#78cdff` | `0xFF78CDFF` | `#0b6fa5` | `0xFF0B6FA5` | `tone=sky`：环境 / 信息 |
| `--sky-soft` | `rgba(120,205,255,0.11)` | `0x1C78CDFF` | `rgba(18,129,191,0.12)` | `0x1F1281BF` | sky 底衬 |
| `--sky-line` | `rgba(120,205,255,0.34)` | `0x5778CDFF` | `rgba(11,111,165,0.3)` | `0x4D0B6FA5` | sky 描边 |
| `--violet` | `#c7b6ff` | `0xFFC7B6FF` | `#6c52bd` | `0xFF6C52BD` | `tone=violet`：分镜 / 脚本类 |
| `--violet-soft` | `rgba(199,182,255,0.1)` | `0x1AC7B6FF` | `rgba(108,82,189,0.11)` | `0x1C6C52BD` | violet 底衬 |
| `--violet-line` | `rgba(199,182,255,0.34)` | `0x57C7B6FF` | `rgba(108,82,189,0.3)` | `0x4D6C52BD` | violet 描边 |
| `--green` | `#7fe0a3` | `0xFF7FE0A3` | `#297a4c` | `0xFF297A4C` | `tone=green`：完成 / 通过 |
| `--green-soft` | `rgba(127,224,163,0.11)` | `0x1C7FE0A3` | `rgba(54,142,92,0.12)` | `0x1F368E5C` | green 底衬 |
| `--green-line` | `rgba(127,224,163,0.32)` | `0x527FE0A3` | `rgba(41,122,76,0.28)` | `0x47297A4C` | green 描边 |
| `--diff-add-bg` | `rgba(111,224,153,0.1)` | `0x1A6FE099` | `rgba(46,142,88,0.11)` | `0x1C2E8E58` | diff 增行底 |
| `--diff-add-text` | `#a9efc0` | `0xFFA9EFC0` | `#1c6a3d` | `0xFF1C6A3D` | diff 增行字 |
| `--diff-del-bg` | `rgba(255,118,106,0.1)` | `0x1AFF766A` | `rgba(196,68,56,0.09)` | `0x17C44438` | diff 删行底 |
| `--diff-del-text` | `#ffb1a9` | `0xFFFFB1A9` | `#a33228` | `0xFFA33228` | diff 删行字 |
| `--code-k` | `#c7b6ff` | `0xFFC7B6FF` | `#6c52bd` | `0xFF6C52BD` | 代码着色：关键字 |
| `--code-fn` | `#8fd8ff` | `0xFF8FD8FF` | `#0b6fa5` | `0xFF0B6FA5` | 代码着色：函数 |
| `--code-str` | `#ddb97b` | `0xFFDDB97B` | `#8e5a12` | `0xFF8E5A12` | 代码着色：字符串 |
| `--code-num` | `#ffb45e` | `0xFFFFB45E` | `#a25808` | `0xFFA25808` | 代码着色：数字 |
| `--nav-bg` | `rgba(10,14,11,0.88)` | `0xE00A0E0B` | `rgba(250,251,245,0.9)` | `0xE6FAFBF5` | TabBar 底（半透明 + 模糊） |
| `--toast-bg` | `#eef4e8` | `0xFFEEF4E8` | `#121a13` | `0xFF121A13` | Toast 底（**两主题反色**） |
| `--toast-text` | `#0d140e` | `0xFF0D140E` | `#f5f8f0` | `0xFFF5F8F0` | Toast 字 |
| `--backdrop` | `rgba(0,0,0,0.64)` | `0xA3000000` | `rgba(12,18,13,0.44)` | `0x700C120D` | Sheet 遮罩 |
| `--hero-glow` | `rgba(212,246,91,0.13)` | `0x21D4F65B` | `rgba(164,196,52,0.22)` | `0x38A4C434` | Home 顶部光晕 |
| `--focus-ring` | `#d4f65b` | `0xFFD4F65B` | `#577400` | `0xFF577400` | 焦点环 |
| `--stage-bg` | `#050806` | `0xFF050806` | `#e7ebe1` | `0xFFE7EBE1` | 仅桌面展示 rail，**手机侧不移植** |
| `--stage-text` | `#edf3e9` | `0xFFEDF3E9` | `#111812` | `0xFF111812` | 同上 |
| `--stage-muted` | `#8b998e` | `0xFF8B998E` | `#5b675e` | `0xFF5B675E` | 同上 |
| `--stage-line` | `rgba(237,243,233,0.1)` | `0x1AEDF3E9` | `rgba(17,24,18,0.12)` | `0x1F111812` | 同上 |
| `--stage-panel` | `rgba(14,20,15,0.62)` | `0x9E0E140F` | `rgba(255,255,252,0.62)` | `0x9EFFFFFC` | 同上 |
| `--stage-accent` | `#d4f65b` | `0xFFD4F65B` | `#4e6a00` | `0xFF4E6A00` | 同上 |
| （非色）`--shadow-card` | `0 22px 52px -32px rgba(0,0,0,0.95)` | — | `0 22px 50px -34px rgba(16,30,18,0.4)` | — | → `Card` elevation/阴影：Compose 无 spread，**登记为近似** |
| （非色）`--shadow-sheet` | `0 -30px 70px -20px rgba(0,0,0,0.78)` | — | `0 -30px 70px -24px rgba(15,28,18,0.36)` | — | 同上（Sheet 上抛阴影） |
| （非色）`--grain-opacity` | `0.035` | — | `0.018` | — | 颗粒噪点层透明度；骨架可整面**不实现**（§7 RISK-07） |

> 上表最后 6 行（`--stage-*`）属于原型右侧展示 rail，不在手机产品面；列出只为让「56 枚/主题」这一计数可复算。**产品面实际需要 47 枚颜色 token**。

### 3.3 共用 token（主题块外，`styles.css:33-39`）

| CSS 变量 | 字面 | Compose 侧建议 |
| --- | --- | --- |
| `--font-sans` | `"Space Grotesk","Noto Sans SC",-apple-system,…` | `FontFamily`（见 §3.4） |
| `--font-cn` | `"Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif` | **声明了但全仓无 `var()` 引用** → 不移植（登记，见 §8 D-13） |
| `--font-mono` | `"JetBrains Mono","Noto Sans SC",ui-monospace,…` | 系统 `FontFamily.Monospace` 兜底（见 §3.4） |
| `--ease-out` | `cubic-bezier(0.22,1,0.36,1)` | `CubicBezierEasing` |
| `--ease-spring` | `cubic-bezier(0.3,1.25,0.6,1)` | 同上（注意 y>1 的回弹） |
| `--dur-fast` | `140ms` | `Motion.durFast` |
| `--dur` | `240ms` | 同 `--font-cn`：**无引用**，登记 |

动效实测清单（编码棒请现读 CSS 复核）：屏转场 `.screen.route-enter` 300ms `--ease-out`（`styles.css:339`）；Sheet 上抛 `sheetUp` 340ms（`styles-pages.css:29`）；Toast 入 `toastIn` 240ms `--ease-spring`（`:13`）；遮罩 `fadeIn` 200ms（`:23`）；时间线新步 `stepIn` 380ms + `var(--enter-delay, 0ms)`（`styles-run.css:69`，**元素内联赋值**，非主题 token）；待审批点 `softPulse` 1.8s / 1.2s 无限（`styles.css:436`、`styles-run.css:30,123`）；spinner `spin` 0.8s linear（`styles.css:439`）；目标超限 `shake` 300ms（`styles-create.css:44`）；审批闪光 `flashRing` 900ms（`styles-run.css:71`）。

**减弱动效**：原型 `html[data-motion="reduced"]` 覆盖（`styles.css:514-530`）把时长压到近 0 并停掉脉冲/闪光。Compose 侧建议双条件：① 尊重系统「移除动画」（`Settings.Global.ANIMATOR_DURATION_SCALE == 0`）；② 应用内开关 `AppSettings.motion`（原型可手动切换且**持久化**）。实现口径：时长与缓动集中到 `Motion.kt`，经 `CompositionLocalProvider(LocalSoforgeMotion provides …)` 下发，组件从 local 取值而不是写死数字——这样一次开关覆盖全面。

### 3.4 字体（**登记为已知缺口**）

原型 `@font-face` 4 枚 woff2 子集（`styles.css:3-30`）：Space Grotesk（拉丁）、JetBrains Mono（等宽）、Noto Sans SC 两个 unicode-range 子集（CJK）。Android **不能直接用 woff2**，需 otf/ttf 或 `res/font` 资源。

| 缺口 | 影响 | 骨架建议 | 状态 |
| --- | --- | --- | --- |
| 本环境无 otf/ttf 源、也无法下载/转换字体 | `res/font` 为空 → 全部回退系统字体 | 先用 `FontFamily.Default` / `FontFamily.Monospace`，三枚家族名集中在单一常量处便于日后替换 | **未解**（Q-07） |
| Noto Sans SC 子集在原型里已漏 296 / 859 个实际用到的 CJK 字（34.5%，原型自陈） | 桌面版靠系统回退补齐；Android 系统字体覆盖较好，但**字重与字宽不同**，行高/折点会漂移 | 验收按真机复核每屏文案折行，不以设计稿截图逐像素对齐 | 已知偏差 |
| Space Grotesk 缺失影响标题观感与字距 | `kicker`、数字 `01..04`、`mono-title` 与原型不一致 | 不允许打包时退化为 `sans-serif-medium` + 手工字距 | 需拍板（Q-07） |
| JetBrains Mono 缺失影响代码块 / 参数 JSON / diff 对齐 | 等宽是**语义**需求（列对齐），不只观感 | 必用 `FontFamily.Monospace` 兜底，不得用比例字体 | 已定兜底 |
| CJK 全量字体体积（十 MB 级）与授权 | APK 体积 | 骨架不打包，子集化留后续阶段 | 后续阶段 |

### 3.5 图标

原型 sprite 在 `index.html:17` 起，实测 **68 枚** `<symbol id="ic-*">`。移植为 `res/drawable/ic_*.xml`（Vector Drawable）或 Compose `ImageVector`。静态字面在 9 个 JS 文件里可扫到 63 枚；**5 枚找不到任何 `'name'` 字面引用**：`arrow-right` `lock` `mail` `radar` `trash`（其中 `lock` 的 29 处子串命中全部来自 `clock` 等词，非图标名）。另有 7 枚（`home` `tasks` `box` `code` `play` `moon` `send`）只以**间接形制**出现（`item('home','home','工作台')`、`ic(light ? 'moon' : 'sun')`、`NOTIF_ICON` / `TOOL_ICONS` 映射表），我的第一轮静态扫描曾误判为未用——**该轮结论已作废**，最终以第二轮形制无关普查为准。

### 3.6 尺寸与结构 token（从 CSS 实测，供 Layout 对齐）

| 原型选择器 | 关键值 | file:line | Compose 口径 |
| --- | --- | --- | --- |
| `.app` | 390 × 844、圆角 49px（手机视口框） | `styles.css:280-283` | 不照搬，改全屏 + `WindowInsets` |
| `.scroll-root` | 上下留白、底部给 TabBar 让位 | `styles.css:340-345` | `contentPadding` = `PaddingValues` |
| `.btn` | `min-height: 44px` | `styles.css:372` | 主按钮高度 ≥44dp |
| `.icon-btn` | 40 × 40 | `styles.css:386` | 图标按钮 40dp（骨架可抬到 48 命中区） |
| `.agent-badge` | tone 变体（lime/amber/coral/sky/violet/green） | `styles.css:407-421` | `AgentBadge(tone: Tone)` 取代 `[data-tone]` 属性选择器 |
| `.status-pill` | tone 变体 + `.status-dot` | `styles.css:423-436` | `StatusPill(status: RunStatus)`；`running/waiting_approval` 用点、其余用图标（分流见 `js/screens.js:15-19` 的 `pill()`） |
| `.tabbar` | 高 **76px** | `styles.css:450-455` | `NavigationBar` 高 76dp + 中央 FAB 凹槽 |
| `.topbar` | `min-height: 52px` | `styles.css:483` | 顶栏 52dp |
| `.sheet` | `max-height: 91%`、圆角 `28 28 0 0` | `styles-pages.css:26-31` | `ModalBottomSheet` + `heightIn(max=…)` 近似（§7 RISK-09） |
| `.sheet-tall` | `height/max-height: 92%` | `styles-pages.css:31` | 审批 / 产物 / 修改三型用 tall（对应 `shell` 的 `tall`） |
| `.sheet-scroll` | padding `2px 18px 16px` | `styles-pages.css:67` | Sheet 主体 padding |
| `.sheet-footer` | 分隔线 + 按钮区 | `styles-pages.css:72` | Sheet 底部固定栏 |
| `.btn-danger` | coral 语义 | `styles-pages.css:79` | `BtnDanger`（仅重置演示 / 驳回） |
| `.toast-root` | 距底 88px；有 Sheet 时 96px | `styles-pages.css:4-8` | Toast 层 offset，**两态**都保留 |
| `.mini-seg` | 按钮高 28px | `styles-create.css:121-127` | `MiniSegment`（端切换、审批策略、授权档位三处复用） |
| `.switch` | 42 × 26，knob 18 | `styles-create.css:129-138` | 可先用 Material3 `Switch`，若要贴合观感则自绘；登记差异 |
| `.create-dock` | 摘要行 + CTA 固定条（`.create-summary-line` :144、`.create-cta` :149） | `styles-create.css:140-149` | 发起页底部 `Scaffold.bottomBar` |
| `.preset-grid` | 2 列，gap 10 | `styles-home.css:383` | `LazyVerticalGrid(GridCells.Fixed(2))` |
| `.file-grid` | 2 列 | `styles-home.css:286` | 同上 |
| 断点 | `max-width: 560px`（另有 1240 / 900 两档只管舞台 rail） | `styles.css:541-547`（`:533,537` 是 rail 档） | 不适用；忽略或改 `WindowSizeClass`（登记） |

---

## 4. 数据模型与 Repository 契约

### 4.1 建模总则

1. **字段名逐字对齐原型**。下表「原型键」列即 `design/mobile/js/*.js` 里的对象字面量键；Kotlin 侧用同名 `camelCase` 属性（原型已是 camelCase，无需改名）。
2. **富文本字段先降级为字符串 / 结构化小表**（`previewHtml` / `bodyHtml` / `body` / `ticker` / `content`）。原型直接 `innerHTML` 注入；Compose 无对应物。HTML 渲染面记为缺口（Q-01）。
3. **枚举取闭集**，值与原型字面一致；与内核协议的分歧在 §4.10 登记，骨架**不擅自统一到内核**（避免把演示数据改成协议形状后又得改回）。
4. **骨架不引入序列化 / 数据库**。种子数据以 Kotlin `val` 常量落在 `core/data/seed/`，逐条对得上原型 JS。

### 4.2 `Preset`（预设专家，15 枚）

来源：`js/data.js:92-288`；字段形制逐字见 `js/data.js:94-104`。15 枚的**每一枚都完整含**下表 15 个键（逐键计数实测全部 = 15），且 `caps` 恒 4 项、`suggestions` 恒 3 项。

| Kotlin 属性 | 类型 | 原型键 | 出处 / 取值域 |
| --- | --- | --- | --- |
| `id` | `String` | `id` | `'agent-character' … 'agent-novelist'`（15 枚，见 §4.3） |
| `name` | `String` | `name` | 中文名，如「角色智能体」 |
| `short` | `String` | `short` | 短名：角色/场景/怪物/武器/载具/电商/食品/家具/剧本/分镜/原画/运营/博主/广告/小说 |
| `group` | `PresetGroupId` | `group` | `visual` \| `commerce` \| `orchestration`（`js/data.js:293-297`） |
| `flow` | `FlowKind` | `flow` | `image` \| `write` \| `ops`（`js/data.js:344-358`） |
| `icon` | `String` | `icon` | sprite 名，按花名册顺序实测：`user,globe,claw,blade,car,cart,cup,sofa,scissors,clapper,brush,chart,camera,megaphone,book` |
| `tone` | `Tone` | `tone` | `lime,sky,violet,coral,amber,green` 六档（实测分布 lime×3 sky×2 violet×2 coral×3 amber×3 green×2 = 15） |
| `tier` | `TierId` | `tier` | `'full-access'`（7 枚）\| `'ask'`（8 枚） |
| `ratio` | `String` | `ratio` | 出图比例，实测取值集合 `3:4,16:9,4:3,1:1,9:16`（**逐预设不同**，勿写死 3:4） |
| `topic` | `String` | `topic` | 领域词，如「角色」「场景」 |
| `tagline` | `String` | `tagline` | 一句职责描述（原型注释称取自 `packages/harness-agent/src/identity.ts`，`js/data.js:91`） |
| `caps` | `List<String>` | `caps[]` | 能力标签，恒 4 项 |
| `output` | **`String`** | `output` | 产物概述，如「设定卡 + 主图 + 三视图 + 细节图」——**是字符串不是数组**（§8 D-01） |
| `tools` | `ToolFlags` | `tools{…}` | 见 §4.4 |
| `suggestions` | `List<String>` | `suggestions[]` | 发起页建议，恒 3 项 |
| `envs` | `List<EnvCandidate>` | **派生**，非源字段 | `js/data.js:330-333` 运行时按 `flow` 赋：`image→[comfy,workspace,model]`、`ops→[workspace,model,publish]`、其它→`[workspace,model]`；首枚 `recommended=true` |

> `PRESET_BY_ID`（`js/data.js:363` 导出）对应 Kotlin 侧 `Map<String, Preset>`，由 seed 构造，不手抄。

### 4.3 15 枚花名册（实测，逐枚带行号）

| `id` | `group` | `flow` | `tone` | `tier` | `ratio` | 起始行 |
| --- | --- | --- | --- | --- | --- | --- |
| `agent-character` | visual | image | lime | full-access | 3:4 | `js/data.js:94` |
| `agent-scene` | visual | image | sky | full-access | 16:9 | `:107` |
| `agent-monster` | visual | image | violet | full-access | 3:4 | `:120` |
| `agent-weapon` | visual | image | coral | full-access | 4:3 | `:133` |
| `agent-vehicle` | visual | image | amber | full-access | 16:9 | `:146` |
| `agent-ecommerce` | commerce | image | coral | ask | 1:1 | `:159` |
| `agent-food` | commerce | image | amber | ask | 4:3 | `:172` |
| `agent-furniture` | commerce | image | green | ask | 4:3 | `:185` |
| `agent-script` | orchestration | write | sky | ask | 16:9 | `:198` |
| `agent-storyboard` | orchestration | write | violet | ask | 16:9 | `:211` |
| `agent-artist` | orchestration | image | lime | full-access | 1:1 | `:224` |
| `agent-retail-ops` | orchestration | ops | green | ask | 1:1 | `:237` |
| `agent-video-blogger` | orchestration | write | coral | ask | 9:16 | `:250` |
| `agent-ad-creative` | orchestration | write | amber | ask | 16:9 | `:263` |
| `agent-novelist` | orchestration | write | lime | full-access | 3:4 | `:276` |

工具开关矩阵实测 5 种形制：`image+model+files`（出图类多数）／`image+model+files+publish`（电商、食品、家具）／`model+files`（写作类，`image:false`）／`model+files+publish`（运营，`image:false`）／`image+model`（`agent-artist`，`files:false`）。

### 4.4 `ToolFlags`

来源：`js/data.js:305-310`（`TOOLS` 表给显示名 / 图标 / 说明）。

| 属性 | 类型 | 显示名 | 图标 | 说明（原型字面） |
| --- | --- | --- | --- | --- |
| `image` | `Boolean` | 文生图 | `image` | 调用本机 ComfyUI 出图 |
| `model` | `Boolean` | 模型推理 | `sparkles` | 归纳、拆解与写作 |
| `files` | `Boolean` | 工作区写盘 | `file` | 写入章节、设定与素材 |
| `publish` | `Boolean` | 外部发布 | `external` | 推送到店铺或平台草稿箱 |

### 4.5 `Run` / `RunStep` / `RunStatus`

`Run` 来源：`js/runs.js:50-205`（7 枚种子：`novel-ch3:51` `char-lead:80` `storyboard-ep02:104` `ecom-detail:121` `food-set:138` `art-frame-ep02:154` `script-break:178`），顺序表 `RUN_ORDER_INIT:206`。字段逐字见 `js/runs.js:51-60`：

| 属性 | 类型 | 说明 / 实测取值 |
| --- | --- | --- |
| `id` | `String` | 7 枚见上 |
| `title` | `String` | 如「续写第 3 章 · 雨夜来客」 |
| `agent` | `String`（Preset id） | 外键 → `Preset.id` |
| `env` | `EnvId` | `workspace` \| `comfy` \| `model` \| `publish` |
| `envLabel` | `String` | 展示名，如「「黎锻」IP 设定库」——与 `Workspace.name` / `EnvProfile.name` 三处语义重叠（§8 D-06） |
| `approvalMode` | `ApprovalMode` | `write` \| `auto` |
| `status` | `RunStatus` | 见下 |
| `outcome` | `RunOutcome?` | 种子恒 `null`；`runStatusMeta` 又读 `outcome === 'stopped'`（§8 D-07） |
| `elapsed` | `Int`（秒） | 如 `96`；每秒 +1（`js/flows2.js:745-750` 的 `setInterval(…, 1000)`，选择器 `[data-elapsed]`） |
| `doneSteps` | `Int` | 进度条分子 |
| `totalSteps` | `Int` | 分母；新发起的运行恒 6（§8 D-05） |
| `goal` | `String` | 任务目标，≤240 字（输入约束在 `js/app.js`） |
| `createdAtLabel` | `String` | 「今天 14:03」——**展示串而非时间戳**（§7 RISK-04） |
| `timeDivider` | `String` | 时间线分隔串 |
| `ticker` | `String(HTML)` | 运行页状态条，含标记（Q-01） |
| `quickReplies` | `List<String>` | 快捷追问，种子 2 项 |
| `artifacts` | `List<String>` | Artifact id 列表；由 `createRunArtifacts` 回填（`js/core.js:229-244`，含幂等位 `_artifactsDone`） |
| `steps` | `List<RunStep>` | 时间线，见下 |
| `flow` `tier` `notify` `queue` `seq` `_timer` `timerStartedAt` `_create` | — | **只存在于新建运行**（`js/flows2.js:596-603`），种子 7 枚没有这些键 → 同一实体两套字段集（§8 D-16）；`createRunArtifacts` 靠 `run.flow \|\| p.flow` 回落 |

`RunStatus`（**实测两口径不同源**，落码前必读）：

- 展示分流 `runStatusMeta`（`js/core.js:79-85`）共 5 支，判据是 `running` / `waiting_approval` / `paused` / `stopped`（`stopped` 另可由 `run.outcome === 'stopped'` 触发）/ 其余一律「已完成」。
- 种子里实际出现的 status 字面是 `running` `waiting_approval` `completed`（7 枚实测：running 1、waiting_approval 3、completed 3）；`paused` 由暂停动作产生。
- 因此 Kotlin 闭集取 **5 值**：`Running` `WaitingApproval` `Paused` `Stopped` `Completed`，每值携带 `label / tone / icon`（label 逐字：运行中 / 待审批 / 已暂停 / 已停止 / 已完成；tone：`lime / amber / neutral / neutral / done`；icon：`pulse / shield / pause / stop / check`）。`Completed` 在原型走 default 兜底 → 移植时**显式化**（§8 D-03）。
- `waiting_approval` 就是首页「待你处理」与任务页 `approval` 筛选项的来源（`js/screens.js:152,172,177`）。

`RunStep` **是标签联合（sum type）**，实测 5 变体，分流点在 `js/screens.js:660,666,676,688,724`（`renderStep`）：

| 变体 | 键集合（逐字） | 备注 |
| --- | --- | --- |
| `Prompt` | `id, type='prompt', at, label, text` | 创作指令回显 |
| `Thinking` | `id, type='thinking', title, scope, duration, state, open, bodyHtml` | `state: 'done'\|'active'`；`open` 是展开态（UI 态混入数据，§8 D-11） |
| `Tool` | `id, type='tool', tool, summary, meta, state, open, body` | `body` 由 `listHtml` / `codeView` / `termHtml` 生成（Q-01） |
| `Approval` | `id, type='approval', approvalId` | **只有 3 个键**，正文靠外键 `Approval` 渲染（`js/runs.js:101,118,135`） |
| `Summary` | `id, type='summary', tone, kicker, title, …` | `tone: 'success'\|'neutral'`（`js/flows.js:92`；种子见 `js/runs.js:172,195`） |

Kotlin 建议：`sealed interface RunStep`，5 个 `data class`；`open` 移进 `UiState`。

### 4.6 `Approval`

来源：`js/runs.js:8-48`（3 枚：`apr-quota:9` `apr-overwrite:22` `apr-publish:35`）。字段逐字：

`id` `runId` `stepId` `status`（`pending` / 已决策族）`resolvedAt` `note` `risk` `riskLabel` `icon` `title` `reason` `commands: List<String>` `paramJson: String` `confirmLabel` `modifyDefault: String` `impacts: List<String>` `policy` `createdAt`。

- 审批 Sheet 只在 `status === 'pending'` 打开；已决策的跳运行页并定位 `stepId`（`js/core.js:365-371`）。
- 三枚的额外参数（`js/runs.js:9-47`）各不相同：额度类 `target/ratio/seed/negative`、覆盖类 `section/lines/backup/keepChapterNo`、发布类 `shop/sku/assets/autoOnline/sizes` → 建议收成 `params: Map<String,String>` 或 sealed 三类载荷（§8 D-10），别塞 6 个可空字段。

### 4.7 `Artifact` / `Notification`

`Artifact` 来源：`js/content.js:191-298`（**13 枚**，起始行 `193,199,205,217,223,235,241,249,260,267,275,281,292`；id 实测 `art-char-lead,art-char-detail,art-char-card,art-quota,art-ch3,art-ch3-diff,art-sb-table,art-sb-prompt,art-ecom-set,art-material,art-frame-ep02,art-break,art-food-set`）。字段：
`id` `type`（`image`\|`doc`\|`data`）`typeLabel` `filename` `title` `runId` `agent` `meta` `size`（`kb()` 生成的**字符串**）`time` `previewKind` `previewHtml` `content` `mime` `path`。

`previewKind` **实测闭集 5 值**：`gallery` `doc` `code` `diff` `table` → Kotlin 用 `enum class PreviewKind`。注意 `gallery` 在原型是 CSS 拼图占位而非位图（`README.md` §11 自陈），Compose 侧用色块网格即可。

生成面：`ART_BUILDERS` 共 **8 个 token**（`js/core.js:116-228`），`createRunArtifacts` 按 `FLOWS[run.flow || p.flow].artifacts` 逐个 build 并 `unshift`（幂等位 `_artifactsDone`）。

`Notification` 来源：`js/content.js:300-309`（`n1`–`n8`）。字段：
`id` `kind`（实测 `approval` `live` `done` `system`）`title` `body` `time` `read: Boolean` `action { type, id }`，`action.type ∈ {'approval','run','env'}`（消费点 `js/core.js:379-388`）。图标由 `kind` 映射（`NOTIF_ICON`），Kotlin 侧保留 `kind` 枚举 + 一张映射表。

### 4.8 `Workspace` / `EnvProfile` / `AppSettings`

`Workspace`（`js/data.js:319-325`）：`id` `name` `desc` `icon` `end`。实测 5 枚 = `dawn-forge`(mobile) `shancha`(mobile) `sandbox`(mobile) `repo-dawn`(pc) `docs-setting`(pc)。

`EnvProfile`（`js/data.js:312-317`）：`id` `name` `desc` `icon` `status`（`online`\|`limited`）`statusLabel`。实测 4 枚：`comfy` `model` `workspace` `publish`。

`AppSettings`（`js/core.js:22-30`）：`theme` `motion` `defaultApproval`（`'write'`）`notify` `quotaAlert` `workspace`（`'dawn-forge'`）`end`（`'mobile'`）。**只有 `theme` / `motion` / `end` 持久化**（`js/core.js:390-392` 字面），其余每次重载回默认 → Kotlin 照抄这一「三键持久化」范围（§5.3）。

派生量 `HomeStats`（`js/core.js:64` 的 `stats()`）：运行中 / 待处理 / 已完成 / 产物 / 未读等，放 `core/state`，**不进 Repository 契约**（由 `runs/approvals/artifacts/notifications` 组合算出，保证单一数据源）。

### 4.9 `SoforgeRepository`（可换接口）

约定：**读 / 订阅返回 `Flow`，动作是 `suspend`**；`DemoRepository` 用 `MutableStateFlow` + 协程定时器实现，逐条对齐 JS 行为。

订阅面（`Flow`）：

| 方法（签名口径） | 返回 | 原型对应 |
| --- | --- | --- |
| `presets(): Flow<List<Preset>>` | 15 枚 | `SoforgeData.PRESETS` |
| `preset(id): Flow<Preset?>` | 单枚 | `PRESET_BY_ID`（`js/data.js:363`） |
| `runs(): Flow<List<Run>>` | 按 `runOrder` | `state.runOrder` + `state.runs` |
| `run(id): Flow<Run?>` | 单枚 | `state.runs[id]` |
| `approvals(): Flow<List<Approval>>` | 含已决策 | `state.approvals` |
| `pendingApprovals(): Flow<List<Approval>>` | 待办 | `js/flows2.js:716` 用到的 `K.pendingApprovals()` |
| `artifacts(): Flow<List<Artifact>>` | 新→旧 | `state.artifacts`（`unshift` 保序） |
| `notifications(): Flow<List<AppNotification>>` | 含已读 | `state.notifications` |
| `unreadCount(): Flow<Int>` | 未读数 | `js/core.js` 的 `unreadCount()` |
| `workspaces(end): Flow<List<Workspace>>` | **按端过滤** | `workspacePool()`（`js/core.js:88-92`） |
| `envs(): Flow<List<EnvProfile>>` | 4 枚 | `ENVS` |
| `settings(): Flow<AppSettings>` | 偏好快照 | `state.settings` + `savePrefs` |

命令面（`suspend`）：

| 方法 | 语义 / 对齐的 JS 事实 |
| --- | --- |
| `createRun(draft: CreateDraft): Run` | `launchCreate`（`js/flows2.js:576-604`）：新建运行、`totalSteps = 6`、`unshift` 进 `runOrder`（`:606`），随后按 flow 启动模拟 |
| `startSimulation(runId, flowKind)` | `simulateImageRun/WriteRun/OpsRun`（`js/flows2.js:15,135,258`）；骨架用 `delay()` 复刻排队节奏（队列 `enqueue/prependQueue/pump` 在 `js/flows.js:20-49`） |
| `sendFollowup(runId, text)` | `js/flows2.js:376`：追加 prompt 步并驱动下一步 |
| `approve(id)` / `reject(id)` / `modify(id, note)` | `approveFlow/rejectFlow/modifyFlow`（`js/flows.js:106,137,151`）+ 决策入口（`js/flows2.js:471-492`）；三态都要写 `status/resolvedAt/note` 并落时间线 |
| `pauseRun(id)` / `resumeRun(id)` | `js/flows2.js:421,434`；`pauseRun` 有前置校验「非 running / waiting_approval 则提示无法暂停」（`:424`） |
| `registerApproval(runId, …)` | `js/flows.js:176,184-203`：运行中新拦一道审批 + 发通知（`status → waiting_approval`，`:195`） |
| `testEnv(envId): EnvTestResult` | `js/core.js:422-464`，**固定 650ms**；结果三态 `testing → ok \| limited` 按 `EnvProfile.status` 决定 |
| `markRead(id)` / `markAllRead()` / `markNotifForApprovalRead(approvalId)` | `js/core.js:105,110-112`（后者按 `action.type==='approval' && action.id===aprId` 批量置已读） |
| `copyArtifactPath(id)` / `exportArtifact(id)` | `js/core.js:422-464` 与 `js/flows2.js:761`；Android 侧改 `ClipboardManager` / SAF（§7 RISK-05） |
| `setWorkspace(id)` / `setEnd(end)` / `setTheme` / `setMotion` / `setDefaultApproval` / `setNotify` / `setQuotaAlert` | 对应 `select-workspace` / `select-end` / `toggle-theme` / `toggle-motion` / `select-policy` 等动作（`js/flows2.js:619-653`） |
| `resetDemo()` | `js/core.js:399-420`：清偏好 + 回种子（Android 侧 = 清 DataStore + 重建 Repository，**不是** `location.reload()`） |

### 4.10 与内核协议（`packages/harness-protocol`）的差异登记

骨架走演示数据，但**替换点要留在协议附近**。实测差异：

| 轴 | 原型 | 内核 / 桌面 | 处置 |
| --- | --- | --- | --- |
| 运行状态 | 5 值（§4.5） | `AgentRunStatus` 8 值 | 骨架保 5 值，加映射注释，不臆造 8 值 |
| 步骤种类 | 5 变体（prompt/thinking/tool/approval/summary） | `AgentStepKind = skill\|gate\|persist\|llm` | 语义不同层（展示型 vs 内核型）→ 移植期**不合并** |
| 审批决策 | 通过 / 修改 / 拒绝（「修改」是原型独有） | `ToolApprovalDecision = allow-once\|allow-session\|reject` | 「修改指令」无对应协议值 → Q-05 |
| 工具策略 | `tools{}` 4 枚布尔 + `approvalMode` | `ToolPolicy = allow\|ask\|deny` | 保留布尔，映射表另放 |
| 授权档位 | **2 档**（`js/data.js:299-303`） | 桌面 `AuthTierId` **3 值**（`authTiers.ts:24`） | 原型注释自称「与内核授权档位一致」但实为 2 档 → §8 D-04 + Q-04 |
| 预设描述符 | 15 键（§4.2） | `AgentPresetDescriptor` | 字段不重合，替换点集中在 `DemoRepository → 真 Repository` 一处 |

---

## 5. 端（mobile / pc）切换语义

### 5.1 原型的权威语义（逐字）

`js/flows2.js:646` 的注释是这条语义的权威表述：

> `/* 端开关：只换工作区候选池并落到该端首枚，不筛选运行 / 统计 / 审批；端偏好与主题同处持久化 */`

代码事实（逐条实测）：

| 行为 | 实测 | 出处 |
| --- | --- | --- |
| 端的合法值 | 只有 `'pc'`，其余一律归一为 `'mobile'` | `js/core.js:86`（`state.settings.end === 'pc' ? 'pc' : 'mobile'`） |
| 展示名 | `'PC 端'` / `'手机端'` | `js/core.js:87` |
| 候选池 | `WORKSPACES.filter(w => (w.end \|\| 'mobile') === e)`；池空则回落 `WORKSPACES.slice(0,1)` | `js/core.js:88-92` |
| 切端副作用 | 写 `settings.end` → **把 `settings.workspace` 重置为该端池首枚** → `savePrefs()` | `js/flows2.js:647-653` |
| 同值短路 | `currentEnd() === next` 直接 return（不重复持久化、不重刷） | `js/flows2.js:649` |
| **不联动** | 运行列表、首页统计、待办审批、产物集**都不按端过滤**（这些函数不接受 `end` 参数） | `js/core.js:64`（`stats()`）、`js/screens.js:166`（`buildTasks`）、`js/screens.js:287`（`buildArtifacts`） |

### 5.2 Kotlin 建模

- `enum class EndKind { Mobile, Pc }`，wire 字面沿用原型小写 `'mobile' | 'pc'`；放 `core/model`。
- `fromWire(String)` 必须复刻「非 `pc` 即 `mobile`」的**宽松归一**（别改成抛异常——原型是归一，见 §5.1 第一行）。
- 持有者：应用级 `UiState.end`，经 `SettingsRepository` 双向同步；UI 侧顶栏 `EndSwitch`（复用 `MiniSegment`；Home 在 `js/screens.js:53`、设置页在 `:346` 都出现该切换）。
- 切端调用序（务必照抄，顺序不同会写脏偏好）：`if (current == next) return` → 设 `end` → 取 `workspacePool(next).first()` 设 `workspace` → **持久化** → 刷新 + Toast。

### 5.3 持久化范围（可测事实）

原型 `savePrefs()` 只写三键 `{theme, motion, end}`，存储键名 `soforge-mobile-prefs`（`js/core.js:7` 与 `:390-392`）。因此 Android 侧：

| 项 | 处置 |
| --- | --- |
| 持久化 | `theme`、`motion`、`end`（DataStore Preferences，**三键**） |
| 不持久化 | `defaultApproval`、`notify`、`quotaAlert`、`workspace` ——**照抄这一不完整性**，是否扩面交拍板（Q-08） |
| 工作区 | 只持久化 `end`，`workspace` 由「该端池首枚」推导 → 用户手选的 `workspace` 重启即丢，这是**原型既有行为**，移植不改 |
| 主题初值 | 原型是显式二态（无「跟随系统」）→ 骨架保二态，首次进入按 `Configuration.uiMode` 定初值，之后是显式值 |

### 5.4 明确**不**做（防过度设计）

- 不按端过滤运行 / 产物 / 统计（§5.1 已证）。
- 不把 `end` 塞进路由参数（原型是全局偏好，不是导航态）。
- 不为 `pc` 端做布局分支（PC 端在原型里**只是工作区候选池的形制差异**：`~/projects/dawn-forge`、`~/docs/设定库` 这类目录路径，见 `js/data.js:323-324`）。

---

## 6. 可并行分工的文件清单

拆分原则：**同屏不共享文件**才能并行。A 组必须由 1 棒先落（工程外壳）；B 组每行可各派一棒并行；C 组（Sheet）互相独立但都依赖 A 的 `SheetScaffold` + `SheetSpec`。

### 6.1 A 组 · 工程外壳（**串行前置，1 棒**）

| 文件 | 内容 | 依赖 |
| --- | --- | --- |
| `settings.gradle.kts` / 根 `build.gradle.kts` / `gradle/libs.versions.toml` / `gradle.properties` / `app/build.gradle.kts` | 构建配置（§2.1-2.4） | 无 |
| `AndroidManifest.xml` | 单 Activity + 主题 | 无 |
| `SoforgeApplication.kt` `MainActivity.kt` | 宿主 + 三套 Host（Nav / Sheet / Toast） | A 其余 |
| `core/designsystem/theme/Color.kt` | §3.2 的 53 枚 ×2 主题字面 | 无 |
| `…/theme/Tone.kt` `Shape.kt` `Type.kt` `Theme.kt` `Motion.kt` | Tone 枚举、圆角、字阶、`SoforgeTheme`、动效 local | Color |
| `core/designsystem/icon/SoforgeIcons.kt` + `res/drawable/ic_*.xml` | 被引用面图标（§3.5） | 无 |
| `core/designsystem/component/*.kt` | `Btn` `IconBtn` `Card` `StatusPill` `AgentBadge` `TierPill` `ToolChip` `MiniSegment` `SwitchRow` `EmptyState` `SectionHead` `MetaRow` `SheetScaffold` `AppScaffold`（顶栏+TabBar）`ToastHost` | theme |
| `core/model/*.kt` | §4 的数据类与枚举 | 无 |
| `core/data/SoforgeRepository.kt` `seed/*.kt` `DemoRepository.kt` | §4.9 契约 + 种子 | model |
| `core/data/SettingsStore.kt` | 三键偏好（§5.3） | model |
| `core/state/StatsCalculator.kt` `RunTicker.kt` | 派生量与 tick | data |
| `navigation/Routes.kt` `TabRoots.kt` `SoforgeNavHost.kt` | 9 屏注册表 + 「进路由先关 Sheet」 | feature 骨架 |
| `res/values/strings.xml`（+ `values-en` 空壳） | 文案外置（§7 RISK-03） | 无 |
| `feature/sheet/SheetSpec.kt` `SoforgeSheetHost.kt` | Sheet 宿主（§2.5 决策） | theme |

> A 组落完即可编译出「有壳无肉」的空工程；各 B/C 棒**只新增自己包内文件**。若某棒必须改 A 组（如加共享组件），停下报 Leader 由一棒改——**共享文件唯一写者**。

### 6.2 B 组 · 各屏（9 个可并行单元）

| 单元 | 独占新增文件 | 仅读依赖（A 组） | 与其他屏的耦合 |
| --- | --- | --- | --- |
| `feature/home` | `HomeScreen.kt` `HomeViewModel.kt` `HomeSections.kt` | `AppScaffold` `StatusPill` `AgentBadge` `MiniSegment` | 无共享文件；跳转走 `Routes` 常量 |
| `feature/tasks` | `TasksScreen.kt` `TasksViewModel.kt` `RunRowItem.kt`（**放本包**） | `StatusPill` `EmptyState` | 无 |
| `feature/presets` | `PresetsScreen.kt` `PresetsViewModel.kt` `PresetCard.kt` | `TierPill` `AgentBadge` | 打开 `PresetSheet` 只发 `SheetSpec`，不 import C 的文件 |
| `feature/artifacts` | `ArtifactsScreen.kt` `ArtifactsViewModel.kt` `FileGridCard.kt` | `EmptyState` | 同上（`ArtifactSheet`） |
| `feature/settings` | `SettingsScreen.kt` `SettingsViewModel.kt` `SettingsRows.kt` | `SwitchRow` `MiniSegment` `SettingsStore` | 触发 5 个 Sheet（account/policy/env/workspace/reset）→ 只发 `SheetSpec` |
| `feature/create` | `CreateScreen.kt` `CreateViewModel.kt` `CreateDock.kt` `GoalField.kt` | `ToolChip` `MiniSegment` | 完成后跳 `Run` |
| `feature/run` | `RunScreen.kt` `RunViewModel.kt` `Timeline.kt` `StepItem.kt`（5 变体）`Composer.kt` `SegRail.kt` `ApprovalCard.kt`（**放本包**） | `StatusPill` | 与 `ApprovalSheet`/`ModifySheet` 交互最多，仍只经 `SheetSpec` |
| `feature/notifications` | `NotificationsScreen.kt` `NotificationsViewModel.kt` `NotifRow.kt` | `EmptyState` | 点击按 `action.type` 分流（approval / run / env） |
| `feature/inbox` | `InboxScreen.kt` | `EmptyState` | 无（最轻，可作并行首砖） |

**并行安全结论**：B 组 9 个单元两两**不共享文件**（前提：屏专用小组件放各自包内，别预先抽到 `core/designsystem`）。真正共享的只有 A 组产物 → A 组必须先冻结。

### 6.3 C 组 · 12 型 Sheet（可并行）

每型一个文件、互不共享：`ApprovalSheet.kt` `ModifySheet.kt` `ArtifactSheet.kt` `PresetSheet.kt` `AccountSheet.kt` `PauseSheet.kt` `PolicySheet.kt` `EnvSheet.kt` `AboutSheet.kt` `RuninfoSheet.kt` `WorkspaceSheet.kt` `ResetSheet.kt`。

建议分 3 小批，避免同时抢 `SheetSpec` 定义：

- 批 1（决策链，耦合最深）：`Approval` `Modify` `Runinfo` `Pause`
- 批 2（内容链）：`Artifact` `Preset` `About`
- 批 3（设置链）：`Account` `Policy` `Env` `Workspace` `Reset`

### 6.4 D 组 · 收尾串行件

| 单元 | 内容 |
| --- | --- |
| `SoforgeNavHost` 接线 | 9 屏注册（含 `run/{runId}`、`create/{presetId}` 参数） |
| 动作面对账 | 按 §1.5 的 58 枚逐个确认有落点、无死项（枚举名 vs 使用点，两侧 orphan = 0） |
| 手测脚本 | 按 §10 清单执行并留证据 |

---

## 7. 编译风险登记（本环境不可编译 ⇒ 保守落码点）

| 编号 | 风险面 | 为什么在本环境不可验证 | 骨架应采取的保守做法 | 必须在 Android Studio 侧验证的点 |
| --- | --- | --- | --- | --- |
| RISK-01 | Compose 编译器接线 | Kotlin 2.x 需 `org.jetbrains.kotlin.plugin.compose` 插件；旧写法（`composeOptions`）会静默不生效 | catalog 声明插件 + `buildFeatures.compose = true`，**不**用 `kotlinCompilerExtensionVersion` | 首个 `@Composable` 能编译；同步无「Compose compiler not found」 |
| RISK-02 | 版本矩阵（AGP / Kotlin / BOM / minSdk） | 无 SDK、无依赖缓存 | 全部走 `libs.versions.toml` 单一来源；不追新版本 | `Sync` 绿；`assembleDebug` 出 APK |
| RISK-03 | 文案硬编码 | 本环境跑不了 lint | **所有原型中文串进 `res/values/strings.xml`**（留 `values-en` 空壳），别在 Composable 写死 | lint 报告；切语言不崩 |
| RISK-04 | 时间语义 | 种子时间是展示串（`createdAtLabel: '今天 14:03'`），无法反推时间戳 | `Run.elapsedSec: Int` 作真值 + `elapsedLabel()` 现算（对齐 `fmtDur`/`getElapsed`，`js/core.js:48-59`）；展示串留作常量 | 定时器读数与进程重启后一致 |
| RISK-05 | 系统能力替换 | 原型的 `navigator.clipboard` / `Blob + a[download]` / `location.reload()` 在 Android 无对应物 | 剪贴板 `ClipboardManager`；导出 `ACTION_CREATE_DOCUMENT`（SAF）或先 Toast 占位（Q-10）；重置 = 清 DataStore + 重建 Repository | 真机粘贴、导出、重置三动作 |
| RISK-06 | 富文本 → Compose | 种子里大量 HTML（`previewHtml/bodyHtml/body/ticker`） | **不要**临时写 HTML 解析器；按 §4.1 第 2 条结构化（`listHtml→行表`、`codeView→代码块`、`termHtml→日志行表`），HTML 面留 TODO | 每种 `previewKind` 至少一屏可见 |
| RISK-07 | CSS 特效不可直译 | `backdrop-filter`、`--grain-opacity` 噪点、负 spread 阴影、渐变描边 | 用 `Modifier.shadow(…)` / 半透明纯色近似；**噪点与模糊整面不做**，登记为观感差 | 逐屏截图对照原型（Q-09） |
| RISK-08 | 长列表与嵌套滚动 | 无真机测不出帧率；Sheet 内滚动 + 屏滚动在 Compose 里易死循环 | 时间线用 `LazyColumn` + `items(key = it.id)`；Sheet 内 `Column(verticalScroll)`；避免无界高度 `Column` 塞进 item | 7 枚种子运行逐个进页，滚动不卡、组合不爆 |
| RISK-09 | `ModalBottomSheet` 高度语义差 | CSS 是 `max-height: 91%/92%`，Compose 无同值参数 | `rememberModalBottomSheetState(skipPartiallyExpanded = true)` + `Modifier.heightIn(max = …)`；分「tall / 常规」两档，别猜像素 | 审批 / 产物两型在小屏不裁切 |
| RISK-10 | 返回语义 | 原型 Esc = 先关 Sheet 再弹栈（`js/app.js`），Compose 需分层 `BackHandler` | `SoforgeSheetHost` 内 `BackHandler(enabled = sheetVisible)` | 系统返回键在 5 处场景（Sheet / Sheet+push / 根 tab / 发起页 / 运行页）行为正确 |
| RISK-11 | 图标资源体量 | 68 枚 symbol 转 drawable 可能有 pathData 问题，且我无法目视校验 | 先只移植被引用面；每枚单独预览 | AS 里逐枚看渲染，无空图 / 无 24dp 裁切 |
| RISK-12 | 主题切换即时性 | 原型走 `data-theme` + CSS 变量，Compose 需状态驱动重组 | `SoforgeTheme(darkTheme = …)`，切换处**只改状态**、不重启 Activity | 切主题后 TabBar / Sheet / Toast 三处即时生效 |
| RISK-13 | 边到边与安全区 | 本环境看不到真机刘海 / 导航条 | `enableEdgeToEdge()` + `Scaffold` 默认 insets；**不要**用假状态栏补高度 | 三键导航 / 手势导航两形态下 TabBar 不被遮挡 |
| RISK-14 | 无测试基建 | 本环境跑不了任何 JVM / Android 测试 | 骨架只保证「可编译 + 手测」；**落码棒不得声称测试通过** | AS 侧再补 Compose UI test / 单元测试 |
| RISK-15 | 本文行锚会漂 | `design/mobile` 现与 HEAD 一致（§0.2，`174b75d`），但**下一次原型提交**仍会移动我引用的 `file:line` | 编码棒落码前**按符号名现读**（`buildHome`、`runStatusMeta`、`selectEnd`…），把本文行号当提示而非坐标 | 回报时列出「本文锚 vs 你实测锚」的差异 |

---

## 8. 设计面自身的不一致登记（**只登记，未擅改任何 design 文件**）

以下每条都是我在读盘时实测到的、原型内部口径不一致处。移植时**先按「建议处置」落 Kotlin**，是否回改原型由 Leader / 用户拍板。

| 编号 | 不一致 | 实测证据 | 建议处置（骨架阶段） |
| --- | --- | --- | --- |
| D-01 | `Preset.output` 是**字符串**，但被当数组取 `length` 渲染「可调用工具 N 类」 | `js/data.js:98`（`output: '设定卡 + 主图 + 三视图 + 细节图'`）vs `js/core.js:155`（`${(p.output \|\| []).length} 类`）→ 实际得到的是**字符串字符数**，非工具类数 | Kotlin 保 `output: String`，该句改为按 `tools` 里 `true` 的个数出数（发起页摘要行已是此口径：`js/screens.js:545` 的 `toolCount/enabled.length`） |
| D-02 | Home 第 5 区标题：代码是「最近任务」，README 写「最近产物」 | `js/screens.js:158` vs `README.md:38` | 以代码为准（`最近任务`，数据源是 `runOrder`） |
| D-03 | `runStatusMeta` 只判 `running/waiting_approval/paused/stopped`，`completed` 走 default 兜底 | `js/core.js:79-85` | 显式枚举 + 显式分支，不保留隐式兜底 |
| D-04 | 授权档位：原型 2 档（`full-access`/`ask`），注释自称「与内核授权档位一致」；桌面渲染层是 3 值 `AuthTierId` | `js/data.js:299-303` vs `apps/desktop/src/renderer/src/workspace/authTiers.ts:24` | 骨架保 2 档（跟随设计稿），把「是否对齐 3 档」上交拍板（Q-04） |
| D-05 | 新运行的 `totalSteps` 三元无操作：`flow.id === 'ops' ? 6 : 6` | `js/flows2.js:599` | 按字面落 6，并登记该表达式本意可能是「ops 走 6 / 其它走别的数」（Q-11） |
| D-06 | `Run.envLabel` 与 `Workspace.name` / `EnvProfile.name` 三处语义重叠，`launchCreate` 取的是**环境候选的 name**，而种子 `novel-ch3.envLabel` 写的是**工作区名** | `js/flows2.js:596`（`envLabel: env.name`）vs `js/runs.js:52`（`envLabel: '「黎锻」IP 设定库'`，同时 `env: 'workspace'`） | Kotlin 侧把 `env`（枚举）与 `envLabel`（展示串）保留，但明确：`envLabel` 是**当时那次运行的环境/工作区显示名**，派生逻辑单列一处 |
| D-07 | `Run` 的终态字段有两个：`status` 与 `outcome`，`outcome` 在种子里恒 `null`，但 `runStatusMeta` 会读 `outcome === 'stopped'` | `js/runs.js:53` + `js/core.js:83` | 合并成单一 `status`，`outcome` 作为可空附注（或按内核 `AgentRunSnapshot` 形状预留） |
| D-08 | 通知里的 `action.type==='env'` 深链**只落到设置页 + 打开环境 Sheet，不带定位**：`openSheet({type:'env', focus: act.id})` 的 `focus` 无人消费（`buildSheet` 调的是 `envSheet(keep)`） | `js/core.js:386` vs `js/sheets.js:176,288` | 二选一（Q-12）：要么实现「滚动/高亮到该环境」，要么删掉 `focus` 参数语义 |
| D-09 | 舞台 rail 的 `handleDemo('env')` 分支存在，但 `index.html` 的 8 枚 `data-demo` 按钮里没有 `env` → 不可达 | `js/flows2.js:731` vs `index.html:128-135` | 属展示层，手机侧不移植；登记 |
| D-10 | `Approval` 的上下文参数是**扁平 6 类字段**（`target/ratio/seed/negative/section/lines/backup/keepChapterNo/shop/sku/assets/autoOnline/sizes`），三枚各用不同子集 | `js/runs.js:9-47` | Kotlin 侧收成 `params: Map<String,String>` 或 sealed 三类载荷（§4.6 已建议），避免 6 个可空字段 |
| D-11 | 步骤对象把 UI 态（`open`）与数据混在一起 | `js/runs.js:62-77` | `open` 移进 `UiState`，不进 `RunStep` |
| D-12 | Home 的 `hero` 选取链允许 `paused`，但 `runStatusMeta` 对 `paused` 的 tone 是 `neutral`，而 `.status-pill[data-tone="neutral"]` 是否有样式需核 | `js/screens.js:59` | 落码时核 CSSOM，别假设 tone 都有样式 |
| D-13 | `--font-cn`（`styles.css:34`）与 `--dur`（`:39`）声明了却全仓零 `var()` 引用；另有两枚 token **只在元素内联赋值**、不在主题块声明 | token 普查：declared 66 / referenced 66，差集 = `font-cn`、`dur`；`var()` 引用了未声明的 `--r`（内联源：`js/data.js:36` 的 `style="--r:${o.ratio \|\| '1/1'}"`、`js/screens.js:312`）与 `--enter-delay`（内联源：`js/screens.js:654` 的 `style="--enter-delay:${state.ui.newCount++ * 70}ms"`） | 不移植 `--font-cn`；`--enter-delay` 改成显式的「条目索引 × **70ms**」错峰参数；`--r` 是 CSS 宽高比槽位，Compose 侧改 `AspectRatio` 参数 |
| D-14 | sprite 里 5 枚 symbol 在 JS 中无任何 `'name'` 字面引用 | 我的普查：`arrow-right` `lock` `mail` `radar` `trash` | 骨架可不移植，或整套 68 枚照搬后登记未用（**不得据此删原型资产**） |
| D-15 | `AGENTS.md` 声称 `backend/` 与 `apps/mobile/` 是空目录，但本仓只有 `apps/desktop`（无 `apps/mobile`） | 我实测 `apps/` 列表 | 属仓级文档陈旧，**不在本棒权限内改**（`AGENTS.md` 修改需授权）；只登记 |
| D-16 | **同一实体两套字段集**：`launchCreate` 造的新运行带 `flow/tier/notify/queue/seq/_timer/timerStartedAt/_create`，7 枚种子运行都没有这些键 | `js/flows2.js:596-603` vs `js/runs.js:51-60`；`createRunArtifacts` 靠 `run.flow \|\| p.flow` 回落（`js/core.js:233`） | Kotlin 用**同一** `Run` 类，缺省值显式化（`flow` 由 `preset.flow` 填、`notify` 默认 true、队列/计时器属运行期态不进数据类） |
| D-17 | **id 命名空间冲突**：`art-frame-ep02` 既是运行 id 又是产物 id | `js/runs.js:154` vs `js/content.js` 产物 id 表（§4.7 实测 13 枚） | Compose 侧若把两类 id 放进同一个 `Map` 或同一个导航参数会串台；建议类名区分（`RunId` / `ArtifactId` 值类）或强制前缀 |
| D-18 | 产物与所属运行的 `agent` 口径矛盾：`art-material.agent='agent-retail-ops'`，但其 `runId='ecom-detail'` 的运行 `agent='agent-ecommerce'` | `js/content.js:267` vs `js/runs.js:121` | 移植时以 `run.agent` 为准派生展示，`Artifact.agent` 保留但注明可覆盖；是否回改原型交拍板 |
| D-19 | 反查不一致：`art-char-lead` / `art-char-detail` 的 `runId='char-lead'`，但 `char-lead` 运行的 `artifacts` 只列了 `['art-char-card','art-quota']`（该运行实有 4 枚产物） | `js/content.js:193,199` vs `js/runs.js:80` | Kotlin 侧单向派生：产物列表由「产物的 `runId`」反查得到，不在两处各存一份（否则又是双源） |

---

## 9. 需 Leader / 用户拍板的待定项

| 编号 | 决策点 | 我的推荐默认 | 选它的影响 / 选另一个的影响 |
| --- | --- | --- | --- |
| Q-01 | 富文本面（`previewHtml` `bodyHtml` `body` `ticker` `content`）怎么落 | **结构化降级**：`listHtml→行表`、`codeView→代码块`、`termHtml→日志行表`、`diffHtml→diff 行表`、`galleryHtml→网格占位`，其余按纯文本 | 降级＝观感与原型有差但可编译、可测；若改成「内置极小 HTML 渲染器」＝多一块不可编译验证的面（本环境无法验证解析正确性） |
| Q-02 | Sheet 建模 | **单实例覆盖层**（`SheetSpec` + `SoforgeSheetHost`），不进导航图 | 保住「Sheet 退场不重建底层屏滚动/焦点」的原型语义；代价：系统返回键要自己分层接（RISK-10）。若改成导航 destination＝返回键天然正确，但需要为每型额外做状态保持 |
| Q-03 | SDK / AGP / Kotlin / Compose BOM 具体版本号 | 由编码棒用 **Android Studio 当前稳定模板**的版本并在 catalog 钉住，回报时点名 | 我无 SDK 无法核对发行通道，**不要让我或编码棒凭空写版本号** |
| Q-04 | 授权档位取 2 档还是对齐内核 3 档 | 骨架**取 2 档**（跟随设计稿） | 对齐 3 档需同时改设计稿与种子（15 枚预设的 `tier` 值域），会污染「移植」边界 |
| Q-05 | 「修改指令」这一决策在内核无对应值 | 骨架保留三值（`Approve`/`Modify`/`Reject`），在 `ApprovalDecision` 上加注释标「原型扩展，非内核协议」 | 若删「修改」＝丢一整条已验收交互；若强行映射到 `allow-session`＝语义错 |
| Q-06 | 语言面 | 骨架**只做 zh**（`res/values/strings.xml` 为 zh 默认），留 `values-en` 空壳 | 桌面端是六语；手机侧一次做六语会把文案面成本乘 6 且无验收依据 |
| Q-07 | 字体是否打包 otf/ttf | **不打包**，用系统族兜底 + 等宽必保 `Monospace` | 打包＝APK 体积与授权成本；不打包＝标题观感偏差（§3.4） |
| Q-08 | 持久化面是否扩到 5 键 | **照抄原型的 3 键**（theme/motion/end） | 扩到含 workspace/defaultApproval＝更像真产品，但与设计稿行为不再逐字对齐 |
| Q-09 | 视觉近似档（阴影 / 模糊 / 噪点 / 渐变描边） | 取「近似」：只做阴影与半透明，**不做模糊与噪点** | 取「高保真」＝需逐条核对渲染管线，且本环境无截图可比 |
| Q-10 | 产物导出 | 骨架先 `ACTION_CREATE_DOCUMENT`(SAF) **或**只 Toast 占位 | 建议先占位（真接口未定），避免把演示数据导出成「看起来像功能」 |
| Q-11 | `totalSteps` 是否真的三链同 6 | 按字面 6 | 若本意是 ops≠6，需要设计稿补数才能定（D-05） |
| Q-12 | 环境通知深链是否要实现「定位到该环境」 | 实现为**打开环境 Sheet 并高亮该项**（比丢弃 `focus` 更贴近意图） | 需 D-08 拍板；另一选项是删除该语义 |
| Q-13 | 工程落点：本仓 `apps/` 下（当时目录名 `mobile-android`）还是独立仓 | **本仓 `apps/phone/`**（与 `apps/desktop` 同级；2026-12-18 由 `apps/mobile-android` 改名，只改目录名） | 同仓＝共享文档与门禁；独立仓＝构建耦合归零但协作成本上升 |
| Q-14 | 是否需要现在就提交这份文档 | **不提交**（本棒被严禁 git 写） | 若要入库，请 Leader 明确授权并只点名 `design/mobile-android/ARCHITECTURE.md`（`design/mobile` 现已与 HEAD 一致，不会被顺带扫入，§0.2） |

---

## 10. 骨架验收判据（Android Studio 侧，可核对）

**A. 结构类（可机检）**

1. `apps/phone/` 下 `settings.gradle.kts` + `app/build.gradle.kts` + `gradle/libs.versions.toml` 齐备；全仓 `.kt` 文件数 ≥ `9 屏 + 12 Sheet + 外壳`。
2. `SoforgeRepository` 是 interface，`DemoRepository` 是其唯一实现；`feature/*` 里**无**对 `DemoRepository` 具体类型的直接引用（只经注入点）。
3. `Color.kt` 里颜色字面量条数 == 53 × 2（§3.2），且逐条能对上本文表格；抽查 6 条：暗 `--border=0x16E2F0E5`、暗 `--backdrop=0xA3000000`、暗 `--nav-bg=0xE00A0E0B`、亮 `--accent-text=0xFF405900`、亮 `--coral=0xFFBB372E`、亮 `--focus-ring=0xFF577400`。
4. seed 常量计数：预设 15 / 工作区 5（mobile 3 + pc 2）/ 环境 4 / 分组 3 / 流程 3 / 运行 7 / 待办审批 3 / 产物 13 / 通知 8（逐项对得上 §0.4）。
5. 动作面对账：`Routes` 9 枚 + `SheetSpec` 12 型；§1.5 的 58 个动作名逐个有落点（可用「枚举名 vs 使用点」脚本自证，两侧 orphan = 0，与原型同判据）。

**B. 行为类（手测，逐条可观察）**

6. 冷启动进 Home；TabBar 4 槽 + 中央 FAB 常驻；系统返回键在「Sheet 开 / 栈深 >1 / 栈空」三态下分别关 Sheet / 弹栈 / 回 Home。
7. 端开关切到 `PC 端` 后：工作区候选**只剩 2 枚目录形制**（`~/projects/dawn-forge`、`~/docs/设定库`）且 `workspace` 自动落到该池首枚；**运行列表 / 首页统计 / 待办审批数量不变**（这是 §5 的核心可测点）。
8. 杀进程重启：`theme` `motion` `end` 三键保持；`defaultApproval` `notify` `quotaAlert` `workspace` **回到默认**（照抄原型，Q-08）。
9. 发起任务四段齐全（01 专家 / 02 目标≤240 字 / 03 环境 / 04 工具与权限）+ 两个 mini-seg（审批策略、授权档位）+ 完成通知开关 + 底部 dock 摘要行；超限 240 字有可见错误态（原型是 `shake` + `coral-line` 边框）。
10. 时间线 5 种步骤形制各自可辨（prompt / thinking / tool / approval / summary）；`thinking`/`tool` 可展开收起，收起态不丢内容。
11. 三枚待办审批（额度 / 覆盖 / 发布）都能走完三态：通过、修改（预填 `modifyDefault`）、拒绝；决策后审批卡转已解决态、对应通知转已读（`markNotifForApprovalRead` 语义）。
12. 产物详情 5 类预览（`gallery` `doc` `code` `diff` `table`）至少各见 1 次；`diff` 计数与行表一致。
13. 环境 Sheet 点任一项进入「连接中 → 正常/受限」，节奏约 650ms；发布通道恒 `受限`。
14. 主题切换即时（TabBar / Sheet / Toast 三处都跟随），且暗/亮两态下 `--toast-bg`/`--toast-text` 是**反色**关系（§3.2 里最容易被写错的一对）。
15. 减弱动效开关生效：切到 reduced 后，屏转场 / Sheet 上抛 / Toast 入 / 时间线新步动画都不再有位移或时长（对齐 `styles.css:514-530` 语义）。

**C. 明确不属于骨架验收**

- 真接口接入、鉴权、多设备适配、无障碍标签全覆盖、六语、单测/仪器化测试、性能基线。

---

## 11. 本棒的执行事实（回报依据）

| 项 | 实测 |
| --- | --- |
| 读盘方式 | Node `fs.readFileSync` 直读 `design/mobile/` 全部 16 个交付面文件（5 个 CSS + 9 个 JS + `index.html` + `README.md`；我上一版写「15 个」，与括号内枚举自相矛盾，已复算更正），未用 MSYS `grep` |
| 计数复算 | §0.4 的数字全部由脚本现算，不是沿用 README 自陈 |
| **我推翻的背来旧口径**（3 处） | ① `RunStatus` 旧记「running/waiting/done/failed/canceled」→ 实为 `running/waiting_approval/paused/stopped` + `completed` 兜底（§4.5）；② `previewKind` 旧记 6 值含 `html/md/json/csv/image` → 实测 5 值 `gallery/doc/code/diff/table`（§4.7）；③ 图标「未用 12 枚」→ 第一轮探针把间接形制（`item('home','home','工作台')`、`ic(light ? 'moon' : 'sun')`）误判为未引用，第二轮形制无关普查后收敛为 **5 枚**（§3.5） |
| **我自己的探针缺陷与更正** | 交叉校验脚本第一版按全文匹配 `id: 'art-…'`，把通知里的 `action.id='art-frame-ep02'` 读成产物、得出「某产物无 runId」的假结论；改用块内行区间重算后**作废该条**，真结论是 run 与 artifact 同名（D-17） |
| **本文档曾被我自己截断一次** | 我用内联 `node -e` 做「把 §8–§11 移到文末」的整篇重排，脚本静默丢内容 → 落盘只剩 344 行、§3–§7 全失。已按本上下文逐节重建（§3 / §4 / §5–§7）并核验节序与表列数；截断后的残件备份留在 `tmp/arch-backup-step1.md`（**不是**完整稿）。教训：整篇改写必须落地断言，内联 `node -e` 不可信 |
| 是否改过 `design/mobile` | **否**，零写入 |
| 是否 git 写 | **否**，无 stage / commit / push |
| 本棒新建 | `design/mobile-android/`（新目录）+ 本文件；读盘探针与自检脚本落在仓内 `tmp/`（**共享 scratch 目录，条目数随各棒读写持续变化，本棒不写快照数**；其中多为他棒所有）：本棒建的脚本与残件共 29 件（**逐件 `fs.existsSync` 现核存在**；本清单由最后一轮脚本 `tmp/seal-inventory.js` 写出，故该件自身与任何后续脚本不计入）：`probe-anchors.js` `probe-tokens.js` `probe-ids.js` `probe-actions.js` `probe-icons2.js` `probe-icons3.js` `probe-presets.js` `probe-presetkeys.js` `probe-create.js` `probe-tokencount.js` `probe-localvars.js` `probe-steps.js` `probe-claims.js` `probe-xref.js` `probe-xref2.js` `probe-status.js` `check-arch.js` `check-sizes.js` `check-css-anchors.js` `check-css2.js` `check-cols2.js` `check-pipes.js` `check-pipes2.js` `check-counts.js` `fix-doc.js` `fix-doc2.js` `fix-doc3.js` `fix-pipe.js` `arch-backup-step1.md`。清理请点名，我不自行删（同目录混有他棒文件，误删不可恢复） |
| 未执行 / 无证据面 | ① 任何 Kotlin / Gradle 侧编译（无工具链）；② 真机 / 模拟器行为；③ 与原型的逐像素比对（本文只做源码级对齐）；④ `README.md` 与代码的全量一致性核查（我只抽查了 §2 IA 树与 §10 计数两处） |


---
