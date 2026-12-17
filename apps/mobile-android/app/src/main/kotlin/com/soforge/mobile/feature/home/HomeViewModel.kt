package com.soforge.mobile.feature.home

import com.soforge.mobile.core.model.EndKind
import com.soforge.mobile.core.model.Preset
import com.soforge.mobile.core.model.Run
import com.soforge.mobile.core.model.RunStatus
import com.soforge.mobile.core.model.Workspace
import java.time.DayOfWeek
import java.time.LocalDate

/**
 * 工作台的文案与纯逻辑（蓝本 `design/mobile/js/screens.js:53-163` 的 `buildHome()`
 * + `design/mobile/js/core.js:60-93` 的统计 / 端 / 工作区解析）。
 *
 * 与 tasks / artifacts / notifications 三包同一口径：文件名沿用 `ARCHITECTURE.md` §6.2 的
 * `HomeViewModel.kt`，但**内容不是 androidx `ViewModel`**（A 组没落 ViewModel 装配基座，
 * `MainActivity` 只做手写 DI）——本文件只承载**无 Android 依赖的纯逻辑**，
 * 订阅与动作都在 [HomeScreen]。命名落差已随四包一并登记在回报偏差里。
 */

/**
 * 屏内中文文案（逐字取自 `buildHome()`）。
 *
 * ⚠ 本该进 `res/values/strings.xml`（§7 RISK-03），但那一文件是 A 组产物、本棒被禁止改动，
 *   故先落包内常量，D 组收口时整体上移到资源面（回报偏差 1）。
 * · [GREETING_TITLE] 里的「Lin」是原型的演示账号名——契约里**没有**任何用户/账号读点
 *   （`SoforgeRepository` 12+1 个订阅面里不含账号），故按字面照抄并登记为数据缺口，
 *   不臆造一个 `Account` 模型。
 */
internal object HomeCopy {
    const val BRAND = "soforge"

    /** 顶栏端切换（`screens.js:126-129`）：项标签取 CSS 字面，组名取 `aria-label`。 */
    const val END_PC = "PC"
    const val END_MOBILE = "手机"
    const val END_SWITCH_LABEL = "切换端工作区"

    /** `.icon-btn` 的无障碍名（`:132`）与头像字面（`:133`，[com.soforge.mobile.core.designsystem.component.IconBtn] 的 `letter`）。 */
    const val AVATAR_LETTER = "L"
    const val SETTINGS_DESC = "设置"

    /** 通知按钮的 `aria-label`（`:132`）：「通知中心，${'$'}{unread} 条未读」——整串给出，气泡数字本身不带语义。 */
    const val NOTIF_DESC_PREFIX = "通知中心，"
    const val NOTIF_DESC_SUFFIX = " 条未读"

    /** `.greeting`（`:138-143`）。日期段按设备时钟现算，见 [greetingEyebrow]。 */
    const val GREETING_EYEBROW_SUFFIX = "工作台"
    const val GREETING_TITLE = "下午好，Lin"
    const val WORKSPACE_DESC_PREFIX = "切换工作区（当前 "
    const val WORKSPACE_DESC_INFIX = " · "
    const val WORKSPACE_DESC_SUFFIX = "）"

    /** 问候副行的两态（`:143` 的三元）。 */
    const val PENDING_COUNT_SUFFIX = " 项审批"
    const val PENDING_COUNT_TAIL = "等你确认 · "
    const val RUNNING_COUNT_SUFFIX = " 个任务运行中"
    const val DONE_SEGMENT = " · 今日已完成 "
    const val DONE_SUFFIX = " 项"

    /** `.stat-strip` 三格的单位后缀与标签（`:146-148`）。 */
    const val STAT_RUNNING_SUFFIX = "个"
    const val STAT_PENDING_SUFFIX = "项"
    const val STAT_DONE_SUFFIX = "个"
    const val STAT_RUNNING_LABEL = "运行中"
    const val STAT_PENDING_LABEL = "待审批"
    const val STAT_DONE_LABEL = "已完成"

    /** 五个分区头（`:150-158`）。 */
    const val SECTION_RUNNING = "正在运行"
    const val SECTION_PENDING = "待你处理"
    const val SECTION_QUICK = "快速开始"
    const val SECTION_LIBRARY = "预设专家库"
    const val SECTION_RECENT = "最近任务"
    const val EYEBROW_LIVE = "LIVE NOW"
    const val EYEBROW_NEXT = "UP NEXT"
    const val EYEBROW_TEMPLATES = "TEMPLATES"
    const val LINK_INBOX = "收件箱"
    const val LINK_ALL_PREFIX = "全部 "
    const val LINK_LIBRARY_SUFFIX = " 位"

    /** `.run-hero`（`:74-83`）。 */
    const val KICKER_LIVE = "LIVE"
    const val KICKER_WAITING = "WAITING"
    const val KICKER_PAUSED = "PAUSED"
    const val KICKER_READY = "READY"
    const val SEGMENT_SEP = " · "
    const val STEP_SUFFIX = " 步"
    const val ELAPSED_PREFIX = "已运行 "
    const val PAUSED_MARK = "■"
    const val PAUSED_LINE = "已暂停 · 现场保留"
    const val HERO_APPROVAL_SUFFIX = " · 等待你的确认"

    /** `.approval-row-sub`（`:91`）：`<b>riskLabel</b> · agent[ · run.title]`。 */
    const val ROW_SEP = " · "

    /** `.empty-inline`（`:94`）。 */
    const val EMPTY_INLINE_ICON = "check-circle"
    const val EMPTY_INLINE_TEXT = "没有待审批的操作，专家在写盘、批量出图或发布前会提醒你。"

    /** 预设库轨道末位的「浏览专家库」卡（`:104-107`）。条数取运行时的 `presets().size`，不写字面 15。 */
    const val LIB_TAIL_ICON = "grid"
    const val LIB_TAIL_TITLE = "浏览专家库"
    const val LIB_TAIL_TEXT_SUFFIX = " 位内置预设 · 按领域分组"

    /** `.task-row-sub` 的时间段兜底（`:116` 的 `r.createdAtLabel || '刚刚'`）。 */
    const val CREATED_FALLBACK = "刚刚"
}

/**
 * 快速开始的一格（`screens.js:44-50` 的 `QUICK`）。
 *
 * · [key] 是 js `DRAFT_PRESETS` 的**别名**（`character` / `novel` / …），不是预设 id；
 *   js 把它原样塞进 `data-preset` → `openCreate(key)` → `makeDraft(key)`。
 *   Kotlin 侧 `Routes.create(presetId)` 沿用同一形制（`CreateDraft.BLANK_PRESET_ID == "blank"`
 *   就是别名而非 id），故导航传 [key]，徽标查表传 [presetId]。
 * · js 的 `makeDraft` 还会预填一句目标文案（`flows2.js:500-508`）——那属发起页的屏内草稿态
 *   （§6.2 的 `feature/create`），本屏只把 key 交出去。
 */
internal data class QuickStart(
    val key: String,
    val presetId: String,
    val title: String,
    val text: String
)

/** 五枚快速开始卡，次序与字面逐字对齐 `screens.js:44-50`（不按计数或分组排）。 */
internal val QUICK_STARTS: List<QuickStart> = listOf(
    QuickStart("character", "agent-character", "主角定妆 + 三视图", "视觉设定 · 从章节提取设定再出图"),
    QuickStart("novel", "agent-novelist", "续写下一章", "内容统筹 · 章节正文与设定要点"),
    QuickStart("storyboard", "agent-storyboard", "把章节拆成分镜", "分镜统筹 · 镜序、提示词与拍摄理由"),
    QuickStart("ecommerce", "agent-ecommerce", "商品成套配图", "商业素材 · 主图与场景留白位"),
    QuickStart("blank", "agent-novelist", "从空白开始", "自己写目标，再挑一位专家")
)

/** 预设专家库轨道的 5 枚预览（`screens.js:62` 的 id 清单字面 + 次序）。 */
internal val LIB_PREVIEW_IDS: List<String> =
    listOf("agent-character", "agent-novelist", "agent-storyboard", "agent-ecommerce", "agent-artist")

/**
 * 主卡（hero）的选择链（`screens.js:59`）：running → paused → waiting_approval → 首枚。
 * 入参必须是 `repository.runs()` 的**原序**（契约已按 `runOrder` 保序），这里不重排。
 */
internal fun heroOf(runs: List<Run>): Run? =
    runs.firstOrNull { it.status == RunStatus.Running }
        ?: runs.firstOrNull { it.status == RunStatus.Paused }
        ?: runs.firstOrNull { it.status == RunStatus.WaitingApproval }
        ?: runs.firstOrNull()

/**
 * hero 的 kicker（`screens.js:70-71`）：`STATUS · 专家名 · 流程标签`。
 *
 * ⚠ 第三段在 Kotlin 侧**无合法数据路径**：流程标签（出图链 / 写作链 / 运营链）只在
 *   `core/data/seed/SoforgeData.kt` 的 `FLOWS` 表里，而 §2.7 禁止 `feature/*` 读 seed 常量，
 *   `SoforgeRepository` 也没有 flows 订阅面。故这里只出两段，缺段登记在回报偏差 6
 *   ——**不**在本包复刻一份标签表（那会让同一条显示数据在两层各存一份）。
 */
internal fun heroKicker(hero: Run, agentName: String): String {
    val head = when (hero.status) {
        RunStatus.Running -> HomeCopy.KICKER_LIVE
        RunStatus.WaitingApproval -> HomeCopy.KICKER_WAITING
        RunStatus.Paused -> HomeCopy.KICKER_PAUSED
        else -> HomeCopy.KICKER_READY
    }
    return head + HomeCopy.SEGMENT_SEP + agentName
}

/**
 * 问候行的眉标（原型 `screens.js:138` 是**写死字面**「12月17日 · 周四 · 工作台」）。
 *
 * 这里按设备时钟现算：写死的日期在第二天就是错的，而日期既不在模型里也不在契约里，
 * 唯一真相只能是系统时钟。`minSdk = 26` 已保证 `java.time` 原生可用（`app/build.gradle.kts:§2.3`
 * 的注即为此条），故不引 desugaring。可传参以便复算。
 */
internal fun greetingEyebrow(today: LocalDate = LocalDate.now()): String =
    "${today.monthValue}月${today.dayOfMonth}日 · 周${weekdayCn(today.dayOfWeek)} · ${HomeCopy.GREETING_EYEBROW_SUFFIX}"

/** 中文星期（`周一…周日`，与原型字面「周四」同一形制）。 */
private fun weekdayCn(day: DayOfWeek): String = when (day) {
    DayOfWeek.MONDAY -> "一"
    DayOfWeek.TUESDAY -> "二"
    DayOfWeek.WEDNESDAY -> "三"
    DayOfWeek.THURSDAY -> "四"
    DayOfWeek.FRIDAY -> "五"
    DayOfWeek.SATURDAY -> "六"
    DayOfWeek.SUNDAY -> "日"
}

/** `endLabel`（`core.js:87`）——端切换 Toast 与工作区按钮无障碍名共用。 */
internal fun endLabelOf(end: EndKind): String = if (end == EndKind.Pc) "PC 端" else "手机端"

/**
 * `sumOf`（`screens.js:35-38`）：取 tagline 第一个「；」段的首句，超 30 字截断加省略号。
 * 截断阈值与分隔符都是原型字面，不做「按词边界」的改良。
 */
internal fun summaryOf(preset: Preset): String {
    val first = preset.tagline.split('；').first().split('。').first()
    return if (first.length > 30) first.take(30) + "…" else first
}

/**
 * `currentWorkspace()`（`core.js:93`）：在该端候选池里按 id 命中，未命中落池首。
 * 空池理论上不会发生（`DemoRepository.workspacePool` 已按 `core.js:88-92` 兜底整表首枚），
 * 故返回可空由调用方决定不渲染，而不是在这里再造一层回落。
 */
internal fun currentWorkspaceOf(pool: List<Workspace>, workspaceId: String): Workspace? =
    pool.firstOrNull { it.id == workspaceId } ?: pool.firstOrNull()

/**
 * 按 id 解析预设（`screens.js:10` 的 `presetOf`，与 [com.soforge.mobile.feature.tasks.agentOf] 同族）。
 * 与 js 的差别：js 未命中回落 `PRESETS[0]`，这里返回 null 交调用方跳过该格
 * ——预览轨道只有 5 枚已知 id，回落成首项会把同一位专家画两遍（回报偏差 6）。
 */
internal fun presetOfId(presets: List<Preset>, id: String): Preset? =
    presets.firstOrNull { it.id == id }
