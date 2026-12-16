# 1110 会话模式页对齐 DSH「Agent 预设」· 语义裁定与签样

阶段：需求分析（**只出方案与签样稿，不落 app 代码**）。产物＝本页 ＋ 同目录 [1110 设计预览](1110-会话模式对齐DSH-Agent预设-设计预览.html)。
依据：用户诉求原话一条（§0 第 1 条）＋ 仓外截图一件（§0 第 2 条）＋ `git show HEAD:` 基线现读（§2）。
**基线-floor 声明**：HEAD＝`7412695`；本轮开工时工作树在飞两棒（编码棒在改 `apps/desktop/**`，文档棒在改 `docs/02-需求/1107*/**` 与 `docs/README.md`、`docs/REQUIREMENTS.md`）。本页**所有代码事实一律取 `git show HEAD:<路径>`**；工作副本只在 §8 用作「在飞冲突面」登记，不作 1110 的现状引用。
引用约定：本页条款在后续工单、测试名与代码注释中一律写全称「**1110 D-xx**」，待拍板项写「**1110 Q-xx**」。
**不入闸声明**：`docs/design-preview/` 不在 `check:docs` 任何一段的扫描面内（实测判据见 §7.5）。本页与那份 HTML **没有门禁兜底**，文中每个读数都附复算命令，收口棒须现跑而不是引用本页数字。

## 0. 用户原话与证据件

1. 2026-12-16（逐字，不改写）：「会话模式，期望的到的结果是和dsh中的agent预设的功能一致」
2. 证据件（截图，**未入仓**）：`C:\Users\jsong\.qoder\tmp\1110-dsh-agent-presets\dsh-agent-presets-2026-12-16.png`，154 712 字节，md5 `29c14bf716d0bc38931beb47b64df30d`。**件缺即把 §1 全部降级为「2026-12-16 当日读数」**，不得继续当作可复核事实引用。复算：`node -e "const c=require('crypto'),f=require('fs');const b=f.readFileSync(process.argv[1]);console.log(b.length,c.createHash('md5').update(b).digest('hex'))" "C:/Users/jsong/.qoder/tmp/1110-dsh-agent-presets/dsh-agent-presets-2026-12-16.png"`。

## 1. 截图现读（以件为准，本棒直读该 PNG）

件里可见的是 DSH 设置面的「Agent 预设」分区，视口约 1280 宽、内容在底部被裁：

| 编号 | 元素 | 件内现形制（本棒读图所得） |
| --- | --- | --- |
| S-1 | 设置容器形制 | 左上标题「设置」＋右上「×」关闭钮 ⇒ 是**带关闭钮的弹窗／抽屉**，不是整页路由；「×」与「打开配置文件」按钮同区重叠 |
| S-2 | 左侧 rail | 四项：账号与余额／通用设置／模型／**Agent 预设**；当前项的可见线索是**浅灰底＋图标**，青色描边是标注框（见 §11 第 1 条） |
| S-3 | 页头 lead 句 | 「选择 Agent 的工具和工作方式。日常任务用「标准模式」，扩展 DSH 的能力用「创造模式」。」——两行、灰色、占满内容宽 |
| S-4 | 页头动作 | 右上角一枚描边按钮「打开配置文件」 |
| S-5 | 分组 | 分组标题「内置」（小字灰）；件内**只出现这一组**，其下是**两列卡片网格**，末行只有左卡（创造模式）且被视口下沿裁掉 |
| S-6 | 卡头 | 左＝名称（粗体，如「标准模式」）＋紧跟一枚 badge；右＝等宽小字 key（`standard`／`chat`／`ptc`／`minimal`／`cordis`），浅灰、非强调色 |
| S-7 | badge 两档 | 「新任务默认」＝**深色实心胶囊＋反白字**（只出现在标准模式卡）；「内置」＝**描边胶囊**（其余四张都有） |
| S-8 | 卡体描述 | 一段描述正文，件内**完整显示、未截断**（2–3 行为主，本预览按三行复刻）；文字是简体中文 |
| S-9 | 卡尾 | 一条分隔线之下两枚文字项「模式说明」「如何使用」——前者深色（选中）、后者浅灰（未选），**没有下划线／滑块等非色相指示**；最右一枚描边小方块文档图标按钮 |
| S-10 | 可点性 | 件内**看不出**卡片本身可否点击（无 hover／选中态线索，且被裁） |

## 2. 现盘基线（HEAD-floor，一律按符号名锚）

> **本节是拟稿时点（HEAD＝`7412695`）的快照，不是现态盘**：2026-12-16 更名批已把下表的组件、纯函数模块、分组键、词条段与界面标题改成「Agent 预设」形制（逐条对照见 §11 第 8 条，映射唯一承载＝[REQUIREMENTS.md](../REQUIREMENTS.md) §10 第 7 条）。本表按当批现读照录、不批量改写；1110 落码批开工前须按新 HEAD 重取。

| 件／面 | 现读事实（`git show HEAD:`） |
| --- | --- |
| `apps/desktop/src/renderer/src/components/settings/SettingsSessionModesPanel.tsx` | 104 行只读面板。数据源 `useAgentCatalog()`／`loadAgentCatalog()`；分组 `sessionModeGroupsOf(agents)`；状态分支 `idle`／`loading`／`error`／`ready`＋空态；行形制 `settings-row` ＋ `settings-row-copy`，行内三小行：`b`（名称＋`small.settings-agents-id` 显示 `presetId`）、`small`（`description ?? descFallback`）、`small.settings-agents-plan`（`metaForms · metaSessionShape · metaCallable`）；尾部 `p.settings-agents-note`。**无卡片、无 badge、无 tab、无动作按钮** |
| `apps/desktop/src/shared/sessionModes.ts` | 纯函数面：`isSessionModeDescriptor`＝「`callablePresets` 非空」，`sessionModeGroupsOf` 返回 `sessionMode`／`assetAgent` 两组；注释自陈「不写死 4／8／12」 |
| `apps/desktop/src/shared/ipc.ts` | 215 字节整表 re-export（`export * from '@soforge/harness-protocol'`）⇒ **协议加字段不需改本件** |
| `packages/harness-protocol/src/index.ts` 的 `AgentPresetDescriptor` | 字段集现读：`presetId`／`name`／`version`／`capabilities`／`available`／`unavailableReason?`／`description?`／`icon?`／`skillScope?`／`toolWhitelist?`／`plan?`／`inputHints?`／`skillBindings?`／`callablePresets?`／`payloadRequired?`／`forms?`／`sessionShape?`／`routingKeywords?`。**没有**「如何使用」正文、没有内置／自定义分类、没有默认位 |
| `packages/harness-agent/src/identity.ts` | `AGENT_IDENTITY_RECORDS` 现读 15 枚 `agent-*` 记录，逐枚带 `name`（中文）与 `description`（中文 40–68 字）；`callablePresets` 只在 `createOrchestrationPreset`／`createArtistPreset` 支路由 `record.callableOverride` 注入 ⇒ 分组随数据变化。复算：`git show HEAD:packages/harness-agent/src/identity.ts\| grep -c "id: 'agent-"` |
| `apps/desktop/src/renderer/src/services/agent-context-prefs.ts` | 1107 已入库的默认座位链：`readWorkspaceDefaultSeat`／`hasWorkspaceDefaultSeat`／`writeWorkspaceDefaultSeat`／`resolveEffectiveSeat(sessionId, workspaceId, knownSeatIds)`／`hydratedAgentSeat`；`EffectiveSeatResolution = {presetId, layer:'session'\|'workspace'\|'builtin', seatSource, stale, staleValue}`，注释明写「`layer` 是**设置页『当前生效』徽章**要读的那枚」 |
| `apps/desktop/src/renderer/src/components/settings/SettingsAgentsPanel.tsx` | 同仓已有的「默认会话模式」编辑面：`readLastWorkspace(userId)` 取工作区、`settings-default-seat-effective` 行、`span.settings-badge.is-accent`（当前值）＋`span.settings-badge.is-muted`（内置：自动分派）、`button.settings-badge` 复位钮 |
| `apps/desktop/src/renderer/src/services/desktop.ts` | `openWorkspaceFolder(userId, id)` 已在（桥 `workspaceOpenFolder`），另有 `pluginsOpenFolder`；`host/src/main/bindings/ipc/workspace-ipc.ts` 与 `plugins-ipc.ts` 各自 `shell.openPath` |
| `apps/desktop/src/renderer/src/styles/desktop.css` | 现读 121 902 字节、md5 前缀 `17ef3788714d`、选择器规则 907 条。可复用锚点（**逐枚实测规则数**，见 §7.4）：`.settings-theme-grid`／`.settings-theme-card`（含 `:hover`／`.is-active`）／`.settings-badge`（含 `.is-accent`／`.is-muted`／`button` 变体）／`.settings-page-head.is-split`＋`.settings-head-copy`＋`.settings-head-hint`／`.settings-card`／`.settings-agents-id`。三条实测细则：① `.settings-badge` 只有**描边**两档（`is-accent`＝`rgba(var(--cyan-rgb),.36)` 边框＋彩字，`is-muted`＝虚线），**无实心反白档**；② `.settings-theme-card` 本体是 `display:flex; align-items:center`（横排皮肤卡），纵向卡只能复用它的 `cursor:pointer`／`text-align:left`／边框与 `is-active` 形制，**不能整类照搬**；③ `.settings-theme-grid` 在 `@media (max-width: 1180px)` 块内被改写为 `grid-template-columns: minmax(0, 1fr)`（同块还有 `.settings-rail` 宽 224px、`.settings-inner` 内边距 32/28/44）⇒ 照搬该类会在窗口 ≤1180px 时**塌成一列** |
| 六语 `desktop.json` | `settings.sessionModes.*` 六语各 18 键（zh-CN 标题「会话模式」、en「Session modes」、ja「セッションモード」、ko「세션 모드」、de「Sitzungsmodi」）；`settings.nav.sessionModes` 与标题同字面；`settings.agents.desc` 自陈「**预设内容由代码定义**」 |
| 图标 | 精灵图已有 `i-file`／`i-folder`／`i-external`／`i-bookmark`／`i-sparkles` ⇒ S-9 的文档图标不需新建 |

## 3. 逐元素差异表（工单第 1 项）

差距类型取值：**缺数据**（描述符／运行态没有该字段）｜**缺 i18n**（六语无词条）｜**缺组件**（React 侧无该结构）｜**缺交互**（无可点语义）｜**纯样式**（数据与结构都在，只缺 CSS 形制）。

| 编号 | DSH 元素（件） | 本仓 HEAD 现形制 | 1110 目标态 | 差距类型 |
| --- | --- | --- | --- | --- |
| E-1 | 两列卡片网格（S-5） | `settings-card` 内的 `settings-row` 行式列表 | 卡片网格；用 1110 自有类名（`session-mode-grid`），列数由 `auto-fit` 决定而非硬写两列；**不**直接挂 `.settings-theme-grid`（见 D-02） | 纯样式＋缺组件 |
| E-2 | badge「新任务默认」（S-7 实心） | 该页无 badge；默认位在「智能体管理」页以 `is-accent` badge 呈现 | 命中生效座位的那张卡给一枚 badge，文案带作用域（见 D-03／Q-03） | 缺组件＋缺 i18n（实心档另计 E-9） |
| E-3 | badge「内置」（S-7 描边） | 无 | **不引入**（见 D-04：本仓 15 员全为代码内置，badge 恒真＝零信息）；改立「已停用」badge 承载 `available === false` | 缺组件＋缺 i18n（判定为不做＋替代） |
| E-4 | 右上等宽 key（S-6） | `small.settings-agents-id` 紧跟名称之后（同一行左段） | 移到卡头右对齐，沿用 `--font-mono`／`--muted-2` 形制 | 纯样式 |
| E-5 | 描述正文与截断（S-8） | `small` 一行、CSS 无 clamp、超长自然换行 | 卡内固定两行截断＋`title` 全文（与座位下拉「两行截断＋悬停全文」同口径，见 D-05）。截断是**本仓需要**：描述实测角色组 51–63 字、资产组 40–68 字，DSH 件内仅约 25–35 字 | 纯样式（件内并未截断，此为我们的选择） |
| E-6 | 底部两 tab「模式说明／如何使用」（S-9） | 无 tab；三项元信息挤在 `settings-agents-plan` 一行 | 「模式说明」＝描述全文＋`forms`／`sessionShape`／`callablePresets` 三轴；「如何使用」**无数据源，Phase 1 不做**（见 D-06／Q-02） | 缺组件＋缺数据＋缺 i18n |
| E-7 | 文档图标按钮（S-9 右） | 无 | 随「如何使用」一起延后；Phase 1 不放该钮（无目标可跳） | 缺交互＋缺数据 |
| E-8 | 页头 lead 句（S-3） | `settings-page-head` 的 `h1`＋`p`（`settings.sessionModes.desc`） | 保留现 `desc` 并改写为一句「选谁、何时选」式引导；`desc` 现文含「资产子智能体」需随 1109 之后口径改 | 缺 i18n（改写） |
| E-9 | 右上「打开配置文件」（S-4） | 页头无动作槽（但 `.settings-page-head.is-split` 已具备，`SettingsModelPanel.tsx` 在用） | 页头右侧一枚 `button.settings-badge` 形制的动作；语义按 Q-06 定（本仓无「预设配置文件」） | 缺组件＋缺交互（＋跨包，若坚持原语义） |
| E-10 | rail 项名「Agent 预设」（S-2） | `settings.nav.sessionModes`＝「会话模式」族（六语） | **推荐不改名**（见 Q-01）；若改，需同批改 `SettingsScreen.tsx` 该项 `keywords`（**2026-12-16 已按 §11 第 8 条翻转为「改名」落地**：nav 键改 `settings.nav.agentPresets`，`keywords` 里保留「会话模式」作搜索同义词） | 缺 i18n |
| E-11 | 分组标题「内置」（S-5） | 两组：`groups.sessionMode`／`groups.assetAgent`；1109 在飞已把本面过滤成只剩角色组 | 单分组；标题字面按 Q-01 一并定 | 缺 i18n（＋与 1109 同面冲突） |
| E-12 | 卡片可点性（S-10） | 行不可点，本页自陈「只读」 | 按 Q-03 定；若做，`note` 句「本页只读，不提供编辑入口」必须翻，且 `settings-session-modes-dom.test.tsx` 的只读断言要改 | 缺交互＋缺 i18n |
| E-13 | 选中态非色相线索 | `.settings-badge.is-accent` 只有色＋边框色 | badge／tab 的选中态必须带第二通道（前缀字或描边形制差），见 D-08 | 纯样式＋可达性 |
| E-14 | 无对应元素（DSH 卡尾是 tab） | `small.settings-agents-plan` 把三轴拼成一行：`metaForms · metaSessionShape · metaCallable`，且 `callablePresets` 是**全串照列** | 卡宽 ~320px 下全串会撑 4–5 行（真值最多 8 枚 id，见 §4 末）⇒「可调用」轴改**计数**呈现（D-10／Q-08） | 纯样式＋缺 i18n（计数词条） |

## 4. 数据源判定（工单第 2 项）

| 元素 | 现字段能否喂 | 结论 |
| --- | --- | --- |
| 卡名 | `descriptor.name` ✅ | 可直接喂。注意：15 枚 `name` 是 identity.ts 的**中文常量**，不随界面语言变——与 DSH 同形（DSH 也是中文），但要在 §12 登记「卡名与描述非六语」这条既有口径 |
| 右上 key | `descriptor.presetId` ✅ | 可直接喂（现盘已在显示）。是否剥 `agent-` 前缀＝Q-05 |
| 描述正文 | `descriptor.description` ✅（15/15 非空） | 可直接喂；`descFallback` 分支保留但实际不触发 |
| badge「内置」 | 无分类字段 | **不需要新增**：本仓无自定义预设，恒真即零信息（D-04）。若将来引入用户预设，才需 `builtin:boolean` 类字段——那是跨包缺口（`AgentPresetDescriptor` ＋ identity 生产者），本批只登记不落码 |
| badge「新任务默认」 | 运行态 ✅（不在描述符里） | 取 `resolveEffectiveSeat(null, workspaceId, knownSeatIds)`：`presetId` 决定哪张卡亮，`layer` 决定文案（`workspace`＝本工作区默认／`builtin`＝内置默认）。工作区 id 取法沿用 `SettingsAgentsPanel.tsx` 的 `readLastWorkspace(userId)`。**不需新字段、不需跨包** |
| 「模式说明」正文 | ✅ 组合现字段 | `description` ＋ `forms`／`sessionShape`／`callablePresets`（三轴词条 `metaForms`／`metaSessionShape`／`metaCallable` 六语已在） |
| 「如何使用」正文 | ❌ **缺字段** | 全仓无该正文源：`docs/DESIGN-AGENTS-SKILLS.md` 的 §5.x 是**仓内设计文档**（zh-only、不进包、运行时读不到）；locale 里也没有。要做只有两条路——(a) 描述符加 `usage?` 并由 `packages/harness-agent/src/identity.ts` 逐枚给中文常量（**跨包**：协议加字段＋15 枚生产者＋`check:ai` 清单面登记，沿用 `inputHints` 「预设自带中文、不做六语」口径）；(b) 六语词条 `settings.sessionModes.usage.<presetId>`（**跨包成本为零**，但 15×6＝90 条人工文案，且与代码内置的 `name`／`description` 分属两套口径）。本批两条都不落，按 Q-02 拍板 |
| 停用态 | `available` ✅／`unavailableReason` ⚠️ | `available` 可用，且 badge 文案**可直接复用**六语已有的 `settings.agents.disabled`（zh「已停用」／en「Disabled」／ja「無効」／ko「비활성화됨」／de「Deaktiviert」，实测六语齐备）⇒ 停用档零 i18n 成本；`unavailableReason` 在协议里**有键无生产者**（1107 已实测并写进 `WorkspaceComposer.tsx` 注释），不得当作可用文案源 |
| 「打开配置文件」目标 | ❌ 无「预设配置文件」 | `settings.agents.desc` 现文自陈「预设内容由代码定义」⇒ 没有用户可编辑的预设文件。可开的真实目录有两个：工作区目录（`openWorkspaceFolder`）与插件目录（`pluginsOpenFolder`），**两条都已在 preload＋host 具备，零跨包**。原语义（打开预设定义文件）等价于把预设外置，属跨包大改，本批只登记为缺口 |

## 5. 交互语义映射（工单第 3 项）

**5.1 「新任务默认」↔ 1107 默认会话模式。**
唯一真源是 `resolveEffectiveSeat`（注释自陈「默认座位的唯一取数入口：会话记忆 > 工作区层 > 内置层」），存储层是**按工作区**的（`DEFAULT_SEAT_FIELD` 挂在 workspace 记录上），所以：

- **能多工作区各自默认** ✅——但「新任务默认」这句话在 DSH 是全局语气，我们的是**每工作区**语气。⇒ 卡片 badge 文案必须带作用域（现成词条 `settings.agents.defaultModeScope = "作用域：{name}"` 可借形制），否则用户会在 A 工作区看到 badge、切到 B 工作区消失而以为坏了。
- 未显式配过时生效值是 `builtin` 层＝自动分派 ⇒ **没有任何一张卡该亮**。Phase 1 的读法：`layer === 'workspace'` 才在对应卡上亮 badge；`layer === 'builtin'` 时在页头 hint 位显示「当前默认：自动分派」（复用 `defaultSeatSourceBuiltin` 字面）。
  **［2026-12-16 行为修正批翻正］** 本条的 `builtin` 层语义已换轴：`resolveEffectiveSeat` 的内置层现在＝**可落座名单首枚启用预设**（名单判据自本批起再收一层：`enabledAgentEntries` ∧ `available` ∧ 可调集非空，见 `apps/desktop/src/shared/agents.ts` 的 `selectableAgentEntries`；不再有「自动分派」这一取值），所以「没有任何一张卡该亮」不再成立——生效座位总有一枚，Phase 1 的 badge／页头 hint 读法须按「`builtin` 层也亮在名单首枚那张卡上」重排，措辞取现成字面 `settings.agents.defaultSeatSourceBuiltin`（zh-CN 现为「来源：内置默认（名单首枚启用预设）」，复算 `grep -n "defaultSeatSourceBuiltin" apps/desktop/src/renderer/src/locales/zh-CN/desktop.json`）。签样页 `docs/design-preview/1110-会话模式对齐DSH-Agent预设-设计预览.html` 里 `settings-head-hint` 的「当前默认：自动分派」同批按本条改口，落码时以本条为准（现态口径另见 `docs/REQUIREMENTS.md` §10 第 8 条）。
- 与「智能体管理」页的默认座位编辑面**并存**⇒ 同一状态两个入口。1110 若也提供写侧（Q-03 选项 b），必须写同一枚 `writeWorkspaceDefaultSeat`，不得新增第二存储面（1107 的教训：假开关来自「界面能选、判定核不认」）。

**5.2 两 tab 的文案源。** 见 §4 末两行：「模式说明」有源（现字段组合），「如何使用」**无源**。仓内既有的同类先例是 `inputHints`——预设自带的中文输入位文案，协议注释明写「这里不做六语词条，界面仅在缺省时回退到 i18n」。⇒ 若用户坚持要「如何使用」，**推荐按 (a) 预设自带中文**（与 `name`／`description` 同口径，不产生 90 条六语债），但那是跨包批。

**5.3 点卡片是否切换默认。** 件内看不出（S-10）。按实标为 **Q-03 待拍板**，本批不写「DSH 支持点卡设默认」。

**5.4 键盘与可达性。** 卡若可点，整卡不得是 `div[onclick]`：用 `button.settings-theme-card` 同款形制（该类的 CSS 已含 `cursor:pointer` 与 `text-align:left`，且 `SettingsAppearancePanel.tsx` 就是拿它当按钮用）；tab 两枚要 `role="tab"`＋`aria-selected`，或退化成一枚展开钮（Phase 1 推荐后者，少一套 ARIA 债）。本页现有 `section[aria-label]`＝`settings.sessionModes.aria` 保留。

## 6. 设计方向（签样 brief，随本页一并交接）

- **D-01 目标**：把「会话模式」页（**2026-12-16 更名批起该页现称「Agent 预设」页**）从"能看懂的清单"升级为"能一眼比对的预设卡"，交互结果仍是**只读**（Phase 1），不引入第二套默认位写侧。
- **D-02 网格**：**借形制、不借类名**。用 1110 自有 `.session-mode-grid`，声明同族的 `repeat(auto-fit, minmax(<卡最小宽>, 1fr))`＋`gap:10px`，**不硬写两列**；卡最小宽须容纳「7 字中文名＋实心 badge＋19 字符 mono key」（本预览稿按 320px 画的，属预览层取值，非现盘实测值，落码须实测）。不复用 `.settings-theme-grid` 的原因见 §2 细则 ③：它已被 `@media (max-width: 1180px)` 改写成单列，笔记本窗口下就读不出两列对照。新类名一律带 `session-mode-` 前缀且**同批落 CSS**（§7.4 实测这些名字在 HEAD 全为 0 条规则）。
- **D-03 badge**：「新任务默认」需**新增实心档**——HEAD 的 `.settings-badge` 实测只有描边两档（`is-accent` 边框＋彩字／`is-muted` 虚线），没有 DSH 那种深底反白胶囊。落法二选一：给 `.settings-badge` 加 `.is-solid` 变体，或立 `.session-mode-badge.is-default`；两者都**必须同批写规则**，否则重演 `.settings-agents-callable*`「类名有、CSS 0 条规则」的零间距缺陷。「已停用」直接复用 `is-muted` ＋现成六语 `settings.agents.disabled`。
- **D-04 不做「内置」badge**：恒真即噪声；分组标题也不写「内置」，写「会话模式」（随 Q-01 定；**2026-12-16 更名批已定＝写「Agent 预设」**，分组键取 `rolePreset`）。
- **D-05 描述截断**：卡内两行 clamp ＋ `title` 全文；与座位下拉同口径。**判据不许用 jsdom**（clamp 在 jsdom 不算），要真机 `getClientRects`／`scrollHeight` 读数。
- **D-06 tab 退场**：Phase 1 不做「模式说明／如何使用」双 tab，把三轴元信息作为卡内一行（沿用 `settings-agents-plan` 现词条）；双 tab 留 Phase 2，且以 Q-02 有真数据为前提。
- **D-07 页头**：`.settings-page-head` 转 `is-split`，左 `settings-head-copy`（`h1`＋`desc`），右 `settings-head-hint`（当前默认值与来源一句）。动作钮是否出现由 Q-06 定。
- **D-08 状态线索**：选中／默认态一律带非色相通道（前缀字或描边形制差），不只换色——默认皮肤是 ironcore，其 `--cyan` 本身就是橙，纯换色在窄栏截图里读不出差别。
- **D-09 形制差异不跟**：DSH 的「×」弹窗形制（S-1）不在本批范围——我们的设置面是 `SettingsLayout` 的 `.settings-screen` 整屏视图，改形制属另一批。
- **D-10 「可调用」轴改计数**：真数据实测 3–8 枚 id（视频博主 8、剧本／分镜／原画 各 7、小说 5、网店／广告 各 3），全串在卡内不可读 ⇒ Phase 1 显示「可调用的子智能体：N 枚」，全串留给 Phase 2 的展开区；`metaCallable` 词条保留不动、`callableNone` 继续服务 0 枚的资产卡。

## 7. 落码影响面清单（工单第 4 项，**本批不落**）

**7.1 涉及件（逐路径）**

- `apps/desktop/src/renderer/src/components/settings/SettingsAgentPresetsPanel.tsx`（主改：卡网格、badge、页头 split；**2026-12-16 更名批现名**，本页拟稿时的 `SettingsSessionModesPanel.tsx` 已不存在）
- `apps/desktop/src/renderer/src/styles/desktop.css`（新卡样式；HEAD 已 121 902 字节）
- `apps/desktop/src/renderer/src/locales/{zh-CN,zh-TW,en-US,ja-JP,ko-KR,de-DE}/desktop.json`（新键 ×六语）
- `apps/desktop/src/renderer/src/components/SettingsScreen.tsx`（仅当改 rail 项名或 `keywords`）
- `apps/desktop/src/shared/agentPresets.ts`（仅当改分组判据；Phase 1 不改；**2026-12-16 更名批现名**，原 `apps/desktop/src/shared/sessionModes.ts` 已不存在，纯函数改叫 `agentPresetGroupsOf`／`isRolePresetDescriptor`，分组键 `rolePreset`／`assetAgent`）
- 只读复用、**不需改**：`services/agent-context-prefs.ts`、`services/desktop.ts`、`apps/desktop/src/shared/ipc.ts`、`packages/harness-protocol`（除非走 Q-02 的 (a) 支）

**7.2 会被改红的既有用例（按文件）**

| 用例件 | 触发点 |
| --- | --- |
| `apps/desktop/tests/renderer/settings-agent-presets-dom.test.tsx` | testid 面 `agent-preset-row-*`／`agent-presets-group-*`；行内文本断言；只读断言（若走 Q-03 b）（**2026-12-16 更名批现名**，原 `settings-session-modes-dom.test.tsx`） |
| `apps/desktop/tests/renderer/settings-modes-retired.test.tsx` | 改名即红：该件正断言导航出现 `/会话模式/` 按钮；另锁 `SettingsScreen` 源码含 `SettingsSessionModesPanel`、`id: 'session-modes'` 在位、`SettingsModesPanel.tsx` 不存在（**2026-12-16 更名批已把这组断言翻成 `SettingsAgentPresetsPanel`／`id: 'agent-presets'`，并新增「上一代名在装配面与盘面上都已退场」锁；该件文件名未改**） |
| `apps/desktop/tests/renderer/locale-mode-terms.test.ts` | 首条用例锁「六语 desktop.json **键集合与数量一致**」⇒ 任何新键必须六语齐投，漏一语即红 |
| `apps/desktop/tests/domain/agent-presets-groups.test.ts` | 仅当动 `agentPresetGroupsOf` 判据（**2026-12-16 更名批现名**，原 `session-modes-groups.test.ts`；该用例现断 `['rolePreset','assetAgent']` 与 7＋8 分组） |
| `apps/desktop/tests/renderer/settings-agents-callable-dom.test.tsx` | 低风险；若把 `.settings-badge` 变体挪作他用需复跑 |

**7.3 六语新增词条量级**：Phase 1 最小集＝实心 badge 一枚＋页头 hint 一枚＋（若 Q-08 选计数）可调用计数一枚＋（若改名）nav 一枚 ⇒ **每语 2–4 键、六语共 12–24 键**；「已停用」复用既有 `settings.agents.disabled`，**不计新增**。Phase 2 若走「如何使用」的 (b) 支＝每语 15 键、六语 90 键。**不钉死数字**（写盘即过期），复算口径：`node -e` 读六语 `settings.sessionModes` 顶层键数并断言六值全等＋键集合 md5 全等（本棒 HEAD 实测六语均 18 键、键集合 md5 相同；**2026-12-16 更名批后该段键名现为 `settings.agentPresets`，段内键数仍是六语各 18 且键集合 md5 全等**——改名只动键名与取值，未增删键）。

**7.4 样式面与「类名有、规则无」自查（HEAD 实测）**

探针：把 `git show HEAD:apps/desktop/src/renderer/src/styles/desktop.css` 按选择器拆分计数（本棒读数：907 条选择器规则）。

| 类名 | HEAD 规则数 | 判定 |
| --- | --- | --- |
| `.settings-theme-grid` / `.settings-theme-card` | 2 / 4 | 可复用（含 `:hover`、`.is-active`、`cursor:pointer`） |
| `.settings-badge` | 8 | 可复用（`is-accent`／`is-muted`／`button` 变体齐） |
| `.settings-page-head` / `.settings-head-copy` / `.settings-head-hint` | 5 / 1 / 1 | 可复用（`is-split` 形制已被 `SettingsModelPanel.tsx` 用过） |
| `.settings-card` / `.settings-row` / `.settings-agents-id` / `.settings-agents-plan` | 2 / 10 / 1 / 1 | 在位 |
| `.settings-agents-callable` | **0** | 1107 验收登记的缺陷在 HEAD 复现；工作树已由 1109 补样式（`git diff --numstat HEAD -- apps/desktop/src/renderer/src/styles/desktop.css` 现读 54 增／0 删） |
| `.agent-preset-card` / `-card-grid` / `-key` / `-tabs` | **0 / 0 / 0 / 0** | 1110 拟用名（**2026-12-16 更名批**：拟用名随页面改口为 `agent-preset-*`，原记 `session-mode-*`；两侧读数仍按本节判据取），**HEAD 无规则**⇒ 落码批必须同批写 CSS，且判据不能只看 testid 命中 |
| `.settings-theme-grid` 的 `@media (max-width: 1180px)` 覆写 | 1（覆写为 `minmax(0, 1fr)`） | **借类名＝继承单列**，故 D-02 改为借形制不借类名 |
| `.settings-badge.is-solid` / `.agent-preset-badge.is-default` | **0 / 0** | 实心档 HEAD 不存在，须新建规则（badge 拟用类名随 2026-12-16 更名批由 `session-mode-badge` 改为 `agent-preset-badge`） |

⇒ 该陷阱的机检判据（落码批必跑，绿不算证据）：对每个新类名，`git show HEAD:<件>` 侧应读 0、落码后工作树侧应 ≥1，两侧都要打印。

另两条照搬风险（同为 HEAD 实测）：`.settings-theme-card` 是横排皮肤卡的形制（`display:flex; align-items:center`），纵向卡不能整类照搬；`.settings-badge` 无实心变体。三者都属于「类名看着能用、规则只对原形制成立」的同一族陷阱。

**7.5 门禁覆盖判定（现读脚本常量）**

- `check:docs` 五段实测扫描面：`check-five-piece`＝`docs/02-需求/` 现存子目录；`check-doc-refs`＝`LIVE_ROOT_DOCS = ['REQUIREMENTS.md']` ＋ `REQ_DIRS = ['02-需求']`（只子目录）＋ `FLAT_DIRS = ['news']` ⇒ **`docs/design-preview/` 整面不入闸**；`check-package-boundaries`＝`packages/*`；`check-agent-keywords`＝只读 `identity.ts`／`harness-protocol/src/index.ts`／`agentRouting.ts`／`presets/index.ts`／路由夹具／`agents/` 目录（**不读 locales、不读 settings 组件**）；`check-news-copy`＝只 `docs/news/*.md`。
- ⇒ **1110 的 Phase 1 全部改动面（renderer 组件＋locales＋desktop.css＋测试）四闸一道都不响**。终态判据只能是：`npm test --workspaces --if-present` ＋ `npm run typecheck` ＋ `npm run smoke:desktop` RC=0 ＋ 真机可见性几何读数（1107 已确立这条口径）。
- 若走 Q-02 (a) 支（协议加 `usage`）：`check-agent-keywords` 的 C-09a「身份记录 15 条 ⇒ 清单派生」面会跟着动，`docs/AI-CONSTRAINTS.md` 清单需登记；`apps/desktop/src/shared/ipc.ts` 不需改（整表 re-export）。

## 8. 与 1109 的先后关系（工单第 5 项）

**在飞冲突面（本棒现读工作树，只作登记不作现状）**：`git diff --numstat HEAD` 对 `SettingsSessionModesPanel.tsx` 读 7 增／3 删、`SettingsScreen.tsx` 10／6、`desktop.css` 54／0、`settings-session-modes-dom.test.tsx` 25／11，六语 `desktop.json` 全在 M 列。1109 对该页做的事已从注释与 diff 现读确认：**把 `assetAgent` 那组从本页摘走**（`sessionModeGroupsOf(agents).filter((group) => group.id === 'sessionMode')`），子智能体改由新建的 `SettingsSubagentsPanel.tsx` 挂在「技能管理」槽，并把用例的写死条数换成 `MODES.length`。

| 方案 | 利 | 弊／重做成本 |
| --- | --- | --- |
| **A. 等 1109 入库后再开 1110（推荐）** | 1110 面对的是**单分组**页面，与 DSH 的 S-5 同形，卡网格只需铺一组；`desktop.css`、六语 `desktop.json`、该页用例与测试都不打架；1109 已把条数断言从 7／8 改成派生值，1110 不再背那枚锁 | 排期串行，1110 晚一个窗口 |
| B. 合并一批 | 一次改完该页 | 同文件双写者（`SettingsSessionModesPanel.tsx`／该页用例／六语／`desktop.css` 四面全重叠），1109 的「搬家深度」裁定若再变，1110 的卡网格要按新分组重排；混编后 porcelain 面无法逐件背书，收口与回退都难 |
| C. 1110 先落（不推荐） | 视觉先到位 | 1109 要摘的那组卡片样式与用例白做一轮；且 1109 正在改的 `settings.sessionModes.desc` 会被 1110 的 D-07 再改一次，直接冲突 |

⇒ **建议 A**，并把 1110 Phase 1 的开工前置条件写成一条：`git log -1 --format=%h` 已含 1109 的该页提交，且 `git show HEAD:apps/desktop/src/renderer/src/components/settings/SettingsSessionModesPanel.tsx` 里 `group.id === 'sessionMode'` 过滤在位。

## 9. 最小可用首版与分阶段

- **Phase 1（本批可落，零跨包）**：卡网格（D-02）＋ key 右移（E-4）＋ 描述两行 clamp（D-05）＋「新任务默认」badge 只读呈现（D-03／5.1）＋「已停用」badge（E-3 替代）＋ 页头 split 与 hint（D-07）。可观察验收：单分组卡数＝目录里角色组成员数（派生、不写死）；badge 只在 `layer === 'workspace'` 的那张卡上；窄栏降为一列且卡不被压扁（几何读数）；新类名 CSS 两侧读数按 §7.4 判据。
- **Phase 2（需 Q-02／Q-03 拍板）**：卡内展开「模式说明」全文，或双 tab ＋「如何使用」正文（跨包批）。
- **Phase 3（需 Q-06 拍板）**：页头动作钮（打开工作区目录／插件目录，或预设外置另立项）。

## 10. 需用户拍板（工单第 6 项）

| 编号 | 问题 | 选项 | 推荐 | 代价 |
| --- | --- | --- | --- | --- |
| Q-01 | rail 项与页标题是否改名「Agent 预设」 | a 保持「会话模式」；b 改「Agent 预设」；c 改名并在 lead 句里保留「会话模式」同义说明 | **a**（**2026-12-16 用户改选 c 形制并已落码**，见 §11 第 8 条） | b／c 需改六语 `settings.nav.sessionModes`＋标题＋`aria`＋`SettingsScreen.tsx` 的 `keywords`，并让 `settings-modes-retired.test.tsx` 的 `/会话模式/` 正断言当场红；且 1107 刚收口的六语术语族（zh 写「会话模式」、en/ja/ko/de 已换 session role 族）要再翻一遍 |
| Q-02 | 「如何使用」正文从哪来 | a 不做（Phase 1 退场）；b 描述符加 `usage`（预设自带中文，跨包）；c 六语词条（15×6） | **a**，若要内容则 **b** | c 造出 90 条人工六语债且与 `name`／`description` 的「预设自带中文」口径分叉；b 要动协议＋identity 生产者＋`check:ai` 清单面 |
| Q-03 | 点卡片能否设为默认 | a 只读（badge 只呈现）；b 点卡设默认（写 `writeWorkspaceDefaultSeat`）；c 卡上单独一枚「设为默认」钮 | **c**（若用户要写侧）否则 **a** | b 让整卡成为按钮，误触即改全局行为，且要翻 `note`「本页只读」＋改只读用例；c 保留只读卡＋一处显式动作，与「智能体管理」页共用同一写侧 |
| Q-04 | 要不要「内置」badge | a 不做；b 做（恒真） | **a** | b 零信息量（15 员全内置），且挤占卡头与名称同一行的宽度 |
| Q-05 | 右上 key 显示全串还是剥前缀 | a 全串 `agent-ecommerce`；b 剥 `agent-` | **a** | b 造出第二套标识形制：审计、座位下拉、CLI 与测试名都用全串，剥前缀后无法从界面反查注册表 |
| Q-06 | 「打开配置文件」开什么 | a 不做；b 开当前工作区目录（`openWorkspaceFolder` 已具备）；c 开插件目录；d 真要「预设配置文件」⇒ 预设外置另立项 | **b**（若用户要这枚钮）否则 **a** | b 语义与 DSH 不同（开的是工作目录不是预设文件），文案必须写「打开工作区目录」以免误导；d 是跨包大改（预设外置＋校验＋迁移），另立需求号 |
| Q-07 | 排期 | a 等 1109 入库后开（§8 方案 A）；b 与 1109 合并一批 | **a** | b 四面同文件双写者，重做与回退成本高（§8 表） |
| Q-08 | 「可调用的子智能体」轴怎么显示 | a 全串照列（现盘形制）；b 卡面显示「N 枚」，全串挪到 Phase 2 展开区；c 整轴从卡面退场 | **b** | a 在 320px 卡宽下撑 4–5 行且挤掉其它元信息；c 会丢掉"这一员能叫谁"的唯一卡面线索，且让现有 `metaCallable` 词条成为死键 |

## 11. 冲突与更正登记（不静默覆盖）

1. **「当前选中项有 focus 环」按图不成立**：件里的青色描边是一枚**把整个右栏内容框住的标注框**（线宽均匀、圆角一致，上沿压住「内置」标题之上），rail 项自己那圈同色描边是标注的一部分；rail 当前项的真实可见线索是**浅灰底**。⇒ 不得据此立「rail 要加 focus 环」的需求（我们现盘 `.settings-nav-item` 已有选中态与容器焦点环，另批再议）。
2. **「描述正文截断策略」不是 DSH 既证事实**：件内五张卡的描述**全部完整显示**。截断是 1110 的设计选择（D-05），已按此写。
3. **件内只有一个分组、且末行被裁**：⇒ 「DSH 有自定义预设分组」「卡片可点」都**不能从件里读出**，Q-02／Q-03 的前提是"看不出"，不是"DSH 没有"。
4. **「打开配置文件」与「×」同区重叠**（S-1）：说明 DSH 设置面是弹窗形制；我们的是整屏 `.settings-screen`。这枚钮若照搬位置，落点是页头右侧而非窗口栏，已按 D-07 写。
5. **「自定义预设（archive 那套）」在本仓不是预设集**：`archive` 现读只出现在 `packages/harness-agent/src/artist-preset-kit.ts` 的输入位声明里（`{ kind: 'persist', key: 'archive', title: '角色档案' }`），是**生图预设的一个持久化输入键**，不是用户自定义预设。⇒ 工单第 6 项那一问的前提需更正：本仓**没有**自定义预设概念，15 员全部代码内置（`settings.agents.desc` 现文自陈「预设内容由代码定义」）。
   └ 同因：件底行被视口下沿切掉，所以**「卡片可点」与「是否还有第二个分组」都属"件未答"，不是"件已答否"**——本预览的复刻卡只把选中项加深字重、不补下划线，以免把裁切掉的部分当成已证事实。
6. **本棒对工单的一处补正**：工单说现盘「每行 `settings-row` 里 `b>name + small.settings-agents-id(presetId)`」——实测还多一行 `small.settings-agents-plan` 承载三轴元信息（`metaForms · metaSessionShape · metaCallable`）。这行是「模式说明」tab 的天然内容源，已并入 §4／D-06。
7. **本棒补正二（工单与件都没覆盖的实测项）**：现盘把 `callablePresets` **全串**拼在 `settings-agents-plan` 一行——行式列表（约 1000px 宽）能自然换行，卡网格里不行。这是"照搬 DSH 卡片形制"才会暴露的落差，已立 D-10／Q-08，未列入工单第 1 项的十个元素内。
8. **Q-01 由「推荐 a」翻转为「取 c 形制并已落码」（2026-12-16 更名批）**——本页 §3 E-10／§6 D-01／§10 Q-01 的推荐档按拟稿时点照录，不静默覆盖，现态以本条为准：
   - 用户裁定：深度＝**文案＋渲染层形制全改**；标题形制＝rail 项与页 `h1` 取「**Agent 预设**」，说明句承载「**专项能力智能体**」（替换原「（专家角色）」位），**括注不并入标题**（避免窄栏挤压）；排期＝等 1109 入库后并入 1110 落码批（实际窗口＝1109 已随 `37a9c76`／`a4b137a` 入库后的干净树）。
   - 已落地的改名面：六语 `settings.nav.sessionModes`→`settings.nav.agentPresets`、词条段 `settings.sessionModes.*`→`settings.agentPresets.*`（**键数不变，六语各 18 键、键集合 md5 全等**）、分组键 `sessionMode`→`rolePreset`（`assetAgent` 未动）、组件 `SettingsSessionModesPanel.tsx`→`SettingsAgentPresetsPanel.tsx`、纯函数模块 `apps/desktop/src/shared/sessionModes.ts`→`agentPresets.ts`（`sessionModeGroupsOf`→`agentPresetGroupsOf`、`isSessionModeDescriptor`→`isRolePresetDescriptor`）、导航 id `session-modes`→`agent-presets`、testid `session-modes-group-*`／`session-mode-row-*`→`agent-presets-group-*`／`agent-preset-row-*`、用例件 `settings-session-modes-dom.test.tsx`→`settings-agent-presets-dom.test.tsx`、`session-modes-groups.test.ts`→`agent-presets-groups.test.ts`。
   - 原称的去向：「会话模式」不消失，保留为 `apps/desktop/src/renderer/src/components/SettingsScreen.tsx` 该导航项 `keywords` 里的搜索同义词，并由 `settings-modes-retired.test.tsx` 新增「搜「会话模式」与「Agent 预设」都命中同一项（各 1 条）」与「上一代名在装配面与盘面上都已退场」两把锁固定。
   - **不随更名**：协议与持久化面零改动（`AgentPresetDescriptor`／`presetId`／`callablePresets`／`forms`／`sessionShape`／座位键 `defaultSeat`／`SCHEMA_VERSION` 均未动⇒无迁移）；跨包措辞（`packages/harness-agent`、`packages/harness-protocol` 的注释与 `docs/CONTRACTS.md` 用词）不在本批射程，逐面对照只以 [REQUIREMENTS.md](../REQUIREMENTS.md) §10 第 7 条为唯一承载。
   - **读数代次连带更正**：本页 §2 与 §7.4 的表是 HEAD＝`7412695` 那一代的读数。1109 入库后，§7.4 里 `.settings-agents-callable` 的「HEAD 0 规则／工作树由 1109 补样式」已变成**HEAD 在位**事实，§2 的组件路径与键名也已在盘上换形制；1110 落码批开工前须整组重取，不得沿用。复算：`node -e` 读六语 `settings.agentPresets` 顶层键数并断言六值全等＋键集合 md5 全等，`grep -rn "会话模式" apps/desktop/src` 现读 6 行（全部为注释溯源与该 `keywords` 同义词位），`git ls-files docs/design-preview | wc -l` 校本页与那份 HTML 文件名未随更名改（历史目录名照录）。
   - **那份签样 HTML 的形制未随更名重写**（`docs/design-preview/1110-会话模式对齐DSH-Agent预设-设计预览.html` 现读 `session-mode` 116 处／`settings.sessionModes` 6 处／「会话模式」19 处）：它是**已签样的静态视觉件**，重写会作废那张签样，故按签样时点照录；1110 落码批的类名、词条段与 testid 一律按本节 §7.4 与 §11 第 8 条的新形制写（`.agent-preset-*`／`settings.agentPresets.*`／`agent-presets-*`），复算口径（2026-12-16 现读，Node 读盘按 substring 计数）：那份 HTML 的 `session-mode` **116 处**——换行口径 `grep -c "session-mode" docs/design-preview/1110-会话模式对齐DSH-Agent预设-设计预览.html` 现读 **91**（同一行多次只算一行），组件侧 `agent-preset` 在 `apps/desktop/src/renderer/src/components/settings/SettingsAgentPresetsPanel.tsx` 现读 6 处；两侧不同名属有意分叉而非漏改。

## 12. 未执行项与风险

- **视觉未证**：本页与那份 HTML 都是静态签样，本棒**未起真机、未截图**（红线：不跑 `build`／`smoke:desktop`，产物与在飞棒共用）。落码批的可见性判据要按 1107 已立的口径做几何读数（`scrollIntoView` 后取 `getClientRects`／`scrollHeight`），不能只看 testid 命中或 `innerText`。
- **clamp 判据不可用 jsdom**：两行截断在 jsdom 无解算，用例只能断类名与 `title` 属性，真机才断高度——这条要写进落码工单，否则会拿一条恒绿用例当证据。
- **卡名与描述是中文常量**：`name`／`description` 来自 identity.ts，不随界面语言变。DSH 同形（件内也是中文），但六语用户看到的卡面文字仍是中文——若用户期望"整页六语"，这是另一批（要动跨包生产者）。
- **同面双写者风险**：只要 1109 未入库，§8 列的四面就仍是双写面；本棒只登记，不代改。
- **读数代次**：本页所有 HEAD 读数属于 HEAD＝`7412695` 这一代；HEAD 一变（1109 入库），§2／§7.4 的表须整组重取，不得沿用。**现态提示（2026-12-16）**：1109 已随 `37a9c76`（代码）／`a4b137a`（文档）入库，且 Q-01 的改名面已在盘上（见 §11 第 8 条）——§2／§7.1／§7.2／§7.4 的标识符多为「拟稿时点照录」，1110 落码批开工前须按新 HEAD 整组重取。
