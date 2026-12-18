package com.soforge.mobile.feature.inbox

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.soforge.mobile.core.data.SoforgeRepository
import com.soforge.mobile.core.designsystem.component.AgentBadge
import com.soforge.mobile.core.designsystem.component.AppScaffold
import com.soforge.mobile.core.designsystem.component.BadgeSize
import com.soforge.mobile.core.designsystem.component.Btn
import com.soforge.mobile.core.designsystem.component.BtnVariant
import com.soforge.mobile.core.designsystem.component.EmptyState
import com.soforge.mobile.core.designsystem.component.IconBtn
import com.soforge.mobile.core.designsystem.component.IconBtnVariant
import com.soforge.mobile.core.designsystem.component.ScrollRoot
import com.soforge.mobile.core.designsystem.component.SegOption
import com.soforge.mobile.core.designsystem.component.StatusPill
import com.soforge.mobile.core.designsystem.component.TopBar
import com.soforge.mobile.core.designsystem.component.rememberPress
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.designsystem.theme.toneOf
import com.soforge.mobile.core.model.Approval
import com.soforge.mobile.core.model.ApprovalStatus
import com.soforge.mobile.core.model.Preset
import com.soforge.mobile.core.model.Run
import com.soforge.mobile.core.model.Tone
import com.soforge.mobile.core.state.SoforgeUiStateHolder
import com.soforge.mobile.feature.sheet.SoforgeSheetHolder
import com.soforge.mobile.feature.sheet.SheetSpec
import com.soforge.mobile.navigation.SoforgeNav

/**
 * 屏内 chrome 文案（逐字抄 `js/screens.js:584-639`）。
 *
 * ⚠ **偏差登记（随回报上报，不是自由发挥）**：§7 RISK-03 要求 chrome 外置 `res/values/strings.xml`，
 * 但本棒写入面被限定在 `feature/inbox/`（§6.1 行 656「各屏棒只新增自己包内文件」），
 * `strings.xml` 属 A 组共享件 → 文案先落包内常量，外置需要 Leader 指定单点棒改 A 组。
 * 连带后果：`ToastSpec(@StringRes …)` 只能收资源 id，故**屏侧发不出 Toast**——
 * 本屏没有 Toast 出口（`mark-all-read` 那枚在通知屏，见 `feature/notifications` 的同名 TODO）。
 */
private object InboxCopy {
    const val TITLE = "待办收件箱"
    const val SUB = "审批与决策记录"
    const val BACK = "返回"
    const val SEG_LABEL = "审批筛选"

    const val FILTER_PENDING = "待处理"
    const val FILTER_RESOLVED = "已处理"
    const val FILTER_ALL = "全部"

    /** js/screens.js:600 的字面是「等待审批」，与 `R.string.status_waiting_approval`「待审批」不是同一串。 */
    const val PENDING_PILL = "等待审批"
    const val CHIP_APPROVED = "已允许"
    const val CHIP_REJECTED = "已拒绝"
    const val CHIP_MODIFIED = "已修改"

    /** js/screens.js:586 `!apr.createdAt || apr.createdAt === '刚刚'` → 9999 档。 */
    const val JUST_NOW = "刚刚"

    /** js/screens.js:603 模板串：`${agent.name} 请求执行 N 条命令 · riskLabel`。 */
    const val REQUEST_VERB = " 请求执行 "
    const val COMMANDS_TAIL = " 条命令 · "
    const val CMD_PROMPT = "$ "
    const val SEPARATOR = " · "

    const val OPEN_PENDING = "去审批"
    const val OPEN_RESOLVED = "查看会话"

    const val EMPTY_PENDING_TITLE = "没有待处理的审批"
    const val EMPTY_PENDING_BODY = "专家请求写盘、批量出图或对外发布时会出现在这里，并由你决定是否放行。"
    const val EMPTY_OTHER_TITLE = "这里还没有记录"
    const val EMPTY_OTHER_BODY = "处理过的审批会保留在这里，方便回看当时的决定与说明。"
    const val CREATE_TASK = "发起任务"
}

/**
 * `state.inboxFilter` 的取值域（js/screens.js:621，缺省 `pending`）。
 * 字面与 js 一致，便于换真数据时按串对齐；屏内态归本屏（§4.1 `SoforgeUiState` 顶注）。
 */
private object InboxFilterKey {
    const val PENDING = "pending"
    const val RESOLVED = "resolved"
    const val ALL = "all"
}

/** js/screens.js:585-589 `aprScore()`：`刚刚`/空 → 9999，`HH:MM` → 分钟数，其余 → 0。 */
private val CLOCK_PATTERN = Regex("^(\\d{1,2}):(\\d{2})$")

private fun aprScore(apr: Approval): Int {
    val createdAt = apr.createdAt
    if (createdAt.isEmpty() || createdAt == InboxCopy.JUST_NOW) return 9999
    val matched = CLOCK_PATTERN.matchEntire(createdAt) ?: return 0
    val hour = matched.groupValues[1].toIntOrNull() ?: 0
    val minute = matched.groupValues[2].toIntOrNull() ?: 0
    return hour * 60 + minute
}

/**
 * pend / done 两桶（js/screens.js:617-622）。
 * `all` 是 **pend ++ done**，不是按 [aprScore] 重排——原型的「全部」档就是这个拼接序，照抄。
 */
private class InboxBuckets(val pending: List<Approval>, val resolved: List<Approval>) {
    val all: List<Approval> = pending + resolved

    fun listFor(filter: String): List<Approval> = when (filter) {
        InboxFilterKey.RESOLVED -> resolved
        InboxFilterKey.ALL -> all
        else -> pending
    }

    fun countOf(filter: String): Int = when (filter) {
        InboxFilterKey.RESOLVED -> resolved.size
        InboxFilterKey.ALL -> all.size
        else -> pending.size
    }

    companion object {
        /** pend / done 两桶各自按 [aprScore] 降序（js 先 filter 再 sort，两桶互不影响）。 */
        fun of(approvals: List<Approval>): InboxBuckets {
            val sorted = approvals.sortedByDescending { aprScore(it) }
            return InboxBuckets(
                pending = sorted.filter { it.status == ApprovalStatus.Pending },
                resolved = sorted.filterNot { it.status == ApprovalStatus.Pending }
            )
        }
    }
}

/** 度量（CSS 出处见每条注；本屏独有的档位，故不放 core 的 [com.soforge.mobile.core.designsystem.theme.SoforgeShapes]）。 */
private object InboxMetrics {
    /** `.inbox-card { border-radius: 18px; padding: 12px 12px 12px 14px }`。 */
    val card = RoundedCornerShape(18.dp)
    val cardPaddingStart = 14.dp

    /** `.seg-control { r14 / padding 4 / gap 3 }`、`.seg-btn { min-height 34 / r10 / gap 4 }`。 */
    val seg = RoundedCornerShape(14.dp)
    val segItem = RoundedCornerShape(10.dp)
    val segHeight = 34.dp

    /** `.resolved-chip { height 22 / r7 / padding 0 8 / gap 4 / .ic 11 }`。 */
    val chip = RoundedCornerShape(7.dp)

    /** `.inbox-cmd` / `.inbox-note` 同为 `r10 / padding 7~9`。 */
    val block = RoundedCornerShape(10.dp)

    /** `.inbox-open { min-height 34 / r11 / padding 0 11 / gap 3 / .ic 13 }`。 */
    val open = RoundedCornerShape(11.dp)
    val openHeight = 34.dp
}

/**
 * 待办收件箱（§6.2 行 670「最轻，可作并行首砖」；蓝本 `js/screens.js:584-639` + `js/app.js` 的
 * `inbox-filter` / `open-approval` / `go-back` / `open-create` 四个动作）。
 *
 * 依赖注入按统一的屏签名（brief）：`(repository, uiState, sheets, navController)`。
 * · 数据全部经 [SoforgeRepository] 契约订阅（§2.7：feature 不引用 `DemoRepository`、不读 seed 常量）。
 * · **不写 Sheet 本体**：待审批只发 [SheetSpec.approval]，正文属 C 组。
 * · 本屏不发 Toast、不展开时间线 → [uiState] 未消费；参数保留是为了让 D 组按同一形参表接线。
 *
 * ⚠ 与 `design/mobile-android/ARCHITECTURE.md` §1.2 行 158 的口径冲突：该行把 Inbox 写成
 * 「收件箱空态 … 无业务实体（纯展示 + 文案常量）」，但蓝本 `js/screens.js:595-615` 渲染的是
 * **真实审批卡片列表**。本屏按蓝本落（brief 的「真实布局结构 + 数据绑定」），差异已随回报登记。
 */
@Composable
fun InboxScreen(
    repository: SoforgeRepository,
    uiState: SoforgeUiStateHolder,
    sheets: SoforgeSheetHolder,
    navController: NavHostController,
    modifier: Modifier = Modifier
) {
    val approvals by repository.approvals().collectAsStateWithLifecycle(emptyList())
    val runs by repository.runs().collectAsStateWithLifecycle(emptyList())
    val presets by repository.presets().collectAsStateWithLifecycle(emptyList())
    var filter by rememberSaveable { mutableStateOf(InboxFilterKey.PENDING) }

    val buckets = remember(approvals) { InboxBuckets.of(approvals) }
    val runsById = remember(runs) { runs.associateBy { it.id } }
    val list = buckets.listFor(filter)

    AppScaffold(
        modifier = modifier,
        header = {
            TopBar(
                title = InboxCopy.TITLE,
                sub = InboxCopy.SUB,
                leading = {
                    IconBtn(
                        onClick = { SoforgeNav.goBack(navController, sheets) },
                        icon = "chevron-left",
                        contentDescription = InboxCopy.BACK,
                        variant = IconBtnVariant.Back
                    )
                }
            )
        }
    ) {
        // weight(1f)：AppScaffold 的内容列已被限高，滚动容器只吃剩余高度，避免整页超出一屏
        ScrollRoot(modifier = Modifier.weight(1f)) {
            InboxSegControl(
                options = listOf(
                    SegOption(InboxFilterKey.PENDING, InboxCopy.FILTER_PENDING),
                    SegOption(InboxFilterKey.RESOLVED, InboxCopy.FILTER_RESOLVED),
                    SegOption(InboxFilterKey.ALL, InboxCopy.FILTER_ALL)
                ),
                counts = buckets,
                selectedKey = filter,
                onSelect = { filter = it }
            )

            if (list.isEmpty()) {
                EmptyState(
                    icon = "inbox",
                    title = if (filter == InboxFilterKey.PENDING) InboxCopy.EMPTY_PENDING_TITLE else InboxCopy.EMPTY_OTHER_TITLE,
                    text = if (filter == InboxFilterKey.PENDING) InboxCopy.EMPTY_PENDING_BODY else InboxCopy.EMPTY_OTHER_BODY,
                    action = {
                        Btn(
                            text = InboxCopy.CREATE_TASK,
                            onClick = { SoforgeNav.openCreate(navController, sheets, CREATE_PRESET_ID) },
                            variant = BtnVariant.Primary,
                            icon = "plus"
                        )
                    }
                )
            } else {
                // `.inbox-list { flex-direction: column; gap: 9px; margin-top: 12px }`
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(9.dp)
                ) {
                    list.forEach { apr ->
                        InboxApprovalCard(
                            approval = apr,
                            run = runsById[apr.runId],
                            agent = agentOf(runsById[apr.runId], presets),
                            onOpen = { openApproval(apr, navController, sheets) }
                        )
                    }
                }
            }
        }
    }
}

/** 空发起模板：`data-preset="character"`（js/screens.js:626 的按钮带该参数）。 */
private const val CREATE_PRESET_ID = "character"

/**
 * `K.openApproval(aprId)`（js/core.js:365-371）：pending 才开审批 Sheet，
 * 否则**关 Sheet 并跳运行页**，把 `focus` 带成该审批对应的步骤 id（§9 Q-12 的深链定位）。
 */
private fun openApproval(approval: Approval, navController: NavHostController, sheets: SoforgeSheetHolder) {
    if (approval.status.isPending) {
        sheets.open(SheetSpec.approval(approval.id))
    } else {
        SoforgeNav.openRun(navController, sheets, approval.runId, approval.stepId)
    }
}

/** js `K.agentOf(run)` = `PRESET_BY_ID[run.agent] || PRESETS[0]`；仓库空池时退化为 null（图标位不渲染）。 */
private fun agentOf(run: Run?, presets: List<Preset>): Preset? =
    run?.agent?.let { agent -> presets.firstOrNull { it.id == agent } } ?: presets.firstOrNull()

/**
 * `.inbox-card`（styles-pages.css:246-257）。
 *
 * · 容器**不可点**（原型是 `<article>`，只有 `.inbox-open` 是 button）→ 不套 clickable。
 * · `is-pending` 三处差异：描边转 `--amber-line`、底色换 160° 渐变、左缘 3dp 琥珀条（CSS `::before`）。
 *   渐变角度按 [Brush.linearGradient] 的默认对角近似（CSS 160°），登记在回报。
 * · `is-resolved { opacity: .94 }` → 整卡 [Modifier.alpha]，与 CSS 同语义（连子元素一起压暗）。
 */
@Composable
private fun InboxApprovalCard(
    approval: Approval,
    run: Run?,
    agent: Preset?,
    onOpen: () -> Unit
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    val pending = approval.status.isPending
    val shape = InboxMetrics.card
    val background = if (pending) {
        Brush.linearGradient(listOf(colors.amberSoft, colors.surface))
    } else {
        null
    }

    Box(
        modifier = Modifier
            .fillMaxWidth()
            .alpha(if (pending) 1f else 0.94f)
            .clip(shape)
            .then(
                if (background != null) Modifier.background(background, shape)
                else Modifier.background(colors.surface, shape)
            )
            .border(1.dp, if (pending) colors.amberLine else colors.border, shape)
    ) {
        if (pending) {
            // `.inbox-card.is-pending::before { width:3px; background:var(--amber); opacity:.88 }`
            Box(
                modifier = Modifier
                    .align(Alignment.CenterStart)
                    .fillMaxHeight()
                    .width(3.dp)
                    .alpha(0.88f)
                    .background(colors.amber)
            )
        }

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(
                    start = InboxMetrics.cardPaddingStart,
                    top = 12.dp,
                    end = 12.dp,
                    bottom = 12.dp
                )
        ) {
            // `.inbox-card-top { gap 8 / margin-bottom 8 }`，时间靠 `margin-left:auto` 推到右
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                if (pending) {
                    StatusPill(
                        label = InboxCopy.PENDING_PILL,
                        tone = Tone.Amber,
                        icon = "shield"
                    )
                } else {
                    ResolvedChip(approval.status)
                }
                Text(
                    text = approval.createdAt.ifEmpty { InboxCopy.JUST_NOW },
                    modifier = Modifier.weight(1f),
                    color = colors.text3,
                    style = type.metaRow,
                    textAlign = TextAlign.End,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            Text(
                text = approval.title,
                color = colors.text,
                style = type.sectionTitle
            )
            Text(
                text = approval.reason,
                modifier = Modifier.padding(top = 5.dp),
                color = colors.text2,
                style = TextStyle(fontSize = 11.5.sp, lineHeight = 18.sp)
            )

            if (pending) {
                // js/screens.js:603：命令数与风险档同句，命令首条单独立块
                Text(
                    text = buildString {
                        append(agent?.name.orEmpty())
                        append(InboxCopy.REQUEST_VERB)
                        append(approval.commands.size)
                        append(InboxCopy.COMMANDS_TAIL)
                        append(approval.riskLabel)
                    },
                    modifier = Modifier.padding(top = 7.dp),
                    color = colors.text3,
                    style = TextStyle(fontSize = 10.5.sp, lineHeight = 16.sp)
                )
                val command = approval.commands.firstOrNull().orEmpty()
                if (command.isNotEmpty()) {
                    InboxCmdBlock(command)
                }
            } else if (approval.note.isNotEmpty()) {
                InboxNoteBlock(approval.note)
            }

            // `.inbox-foot { justify-content: space-between; margin-top: 11px }`
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 11.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Row(
                    modifier = Modifier.weight(1f),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(7.dp)
                ) {
                    AgentBadge(
                        icon = agent?.icon,
                        tone = agent?.tone ?: Tone.Neutral,
                        size = BadgeSize.Sm
                    )
                    Text(
                        text = buildString {
                            append(agent?.name.orEmpty())
                            if (run != null) {
                                append(InboxCopy.SEPARATOR)
                                append(run.title)
                            }
                        },
                        color = colors.text3,
                        style = TextStyle(fontSize = 10.5.sp),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                }
                InboxOpenButton(
                    label = if (pending) InboxCopy.OPEN_PENDING else InboxCopy.OPEN_RESOLVED,
                    secondary = !pending,
                    onClick = onOpen
                )
            }
        }
    }
}

/** `.inbox-cmd`（styles-pages.css:264-269）：`$ ` 前缀取琥珀色，正文单行 ellipsis。 */
@Composable
private fun InboxCmdBlock(command: String) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    val shape = InboxMetrics.block
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 8.dp)
            .clip(shape)
            .background(colors.bgDeep, shape)
            .border(1.dp, colors.border, shape)
            .padding(horizontal = 9.dp, vertical = 7.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(3.dp)
    ) {
        Text(text = InboxCopy.CMD_PROMPT, color = colors.amber, style = type.tierPill)
        Text(
            text = command,
            modifier = Modifier.weight(1f),
            color = colors.text2,
            style = type.tierPill,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

/** `.inbox-note`（styles-pages.css:290-293）：已决策的说明块，可换行。 */
@Composable
private fun InboxNoteBlock(note: String) {
    val colors = SoforgeTheme.colors
    val shape = InboxMetrics.block
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 8.dp)
            .clip(shape)
            .background(colors.surface2, shape)
            .border(1.dp, colors.border, shape)
            .padding(horizontal = 9.dp, vertical = 8.dp)
    ) {
        Text(
            text = note,
            color = colors.text2,
            style = TextStyle(fontSize = 10.5.sp, lineHeight = 16.sp)
        )
    }
}

/**
 * `.resolved-chip`（styles-pages.css:281-289）三档；`pending` 不会走到这里，
 * 兜底取 approved 档——与 js `map[status] || map.approved` 同一回落（js/screens.js:592）。
 */
@Composable
private fun ResolvedChip(status: ApprovalStatus) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    val shape = InboxMetrics.chip
    val (icon, label, spec) = when (status) {
        ApprovalStatus.Rejected -> Triple(
            "x",
            InboxCopy.CHIP_REJECTED,
            colors.toneOf(Tone.Neutral).copy(container = colors.surface3)
        )

        ApprovalStatus.Modified -> Triple("edit", InboxCopy.CHIP_MODIFIED, colors.toneOf(Tone.Sky))
        else -> Triple("check", InboxCopy.CHIP_APPROVED, colors.toneOf(Tone.Green))
    }

    Row(
        modifier = Modifier
            .height(22.dp)
            .clip(shape)
            .background(spec.container, shape)
            .border(1.dp, spec.line, shape)
            .padding(horizontal = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        SoforgeIcon(name = icon, size = 11.dp, tint = spec.text)
        Text(text = label, color = spec.text, style = type.tierPill, maxLines = 1)
    }
}

/**
 * `.inbox-open`（styles-pages.css:273-280）：`lime` 实底 + `--lime-ink` 字，`.secondary` 换 surface-2 描边档。
 * 不用 `Btn`——原型的图标在文字**右侧**（`${label}${ic('chevron-right')}`），而 `Btn` 只支持左侧图标；
 * 圆角 11 也与 `shapes.button`（14）不同。`:active` scale 0.95 走 `rememberPress`。
 */
@Composable
private fun InboxOpenButton(label: String, secondary: Boolean, onClick: () -> Unit) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    val shape = InboxMetrics.open
    val press = rememberPress(0.95f)
    val foreground = if (secondary) colors.text else colors.limeInk

    Row(
        modifier = Modifier
            .then(press.modifier)
            .defaultMinSize(minHeight = InboxMetrics.openHeight)
            .clip(shape)
            .background(if (secondary) colors.surface2 else colors.lime, shape)
            .then(
                if (secondary) Modifier.border(1.dp, colors.borderStrong, shape) else Modifier
            )
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            )
            .padding(horizontal = 11.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(3.dp)
    ) {
        Text(
            text = label,
            color = foreground,
            style = TextStyle(fontSize = 11.5.sp, fontWeight = FontWeight.W600),
            maxLines = 1
        )
        SoforgeIcon(name = "chevron-right", size = 13.dp, tint = foreground)
    }
}

/**
 * `.seg-control` + `.seg-btn`（styles-home.css:197-207）：4 枚 tab 等分、右侧带计数 `<b>`。
 *
 * ⚠ 本档与 A 组 `MiniSegment`（`.mini-seg`，28dp / r11 / 无计数）**不是同一个组件**，
 * core 里没有 `.seg-control` 的落点；`feature/tasks` 需要同一形制，故两包各落一份 private 实现。
 * 合并进 `core/designsystem` 需改 A 组文件 → 已作为共享件缺口随回报上报。
 */
@Composable
private fun InboxSegControl(
    options: List<SegOption>,
    counts: InboxBuckets,
    selectedKey: String,
    onSelect: (String) -> Unit
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    val shape = InboxMetrics.seg
    val itemShape = InboxMetrics.segItem

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 15.dp)
            .clip(shape)
            .background(colors.surface, shape)
            .border(1.dp, colors.border, shape)
            .padding(4.dp),
        horizontalArrangement = Arrangement.spacedBy(3.dp)
    ) {
        options.forEach { option ->
            val active = option.key == selectedKey
            Row(
                modifier = Modifier
                    .weight(1f)
                    .defaultMinSize(minHeight = InboxMetrics.segHeight)
                    .clip(itemShape)
                    .background(if (active) colors.surface3 else Color.Transparent, itemShape)
                    .then(if (active) Modifier.border(1.dp, colors.border, itemShape) else Modifier)
                    .clickable { onSelect(option.key) }
                    .padding(horizontal = 6.dp, vertical = 7.dp),
                horizontalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterHorizontally),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = option.label,
                    color = if (active) colors.text else colors.text3,
                    style = if (active) type.chip.copy(fontWeight = FontWeight.W600) else type.chip,
                    maxLines = 1
                )
                Text(
                    text = counts.countOf(option.key).toString(),
                    modifier = Modifier.alpha(0.72f),
                    color = if (active) colors.text else colors.text3,
                    style = type.metaRow,
                    maxLines = 1
                )
            }
        }
    }
}
