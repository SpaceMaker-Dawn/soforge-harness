package com.soforge.mobile.feature.home

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.soforge.mobile.core.designsystem.component.AgentBadge
import com.soforge.mobile.core.designsystem.component.BadgeSize
import com.soforge.mobile.core.designsystem.component.Card
import com.soforge.mobile.core.designsystem.component.CardVariant
import com.soforge.mobile.core.designsystem.component.StatusPill
import com.soforge.mobile.core.designsystem.component.rememberPress
import com.soforge.mobile.core.designsystem.component.screenBleed
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.EaseOutKairo
import com.soforge.mobile.core.designsystem.theme.SoforgeColors
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.designsystem.theme.statDotLime
import com.soforge.mobile.core.model.Approval
import com.soforge.mobile.core.model.Preset
import com.soforge.mobile.core.model.Run
import com.soforge.mobile.core.model.RunStatus
import com.soforge.mobile.core.model.TickerRole
import com.soforge.mobile.core.model.TickerSegment
import com.soforge.mobile.core.model.Tone
import com.soforge.mobile.core.model.Workspace
import com.soforge.mobile.core.state.isRunDone

/**
 * 工作台的分区构件（蓝本 `design/mobile/js/screens.js:53-163` 的 `buildHome()`
 * + `design/mobile/styles-home.css:32-181`）。
 *
 * 与 [com.soforge.mobile.feature.tasks.TaskRunCard]、[com.soforge.mobile.feature.notifications.NotifRow]
 * 同一口径：**包内** composable（§2.7 禁改 `core/designsystem`），度量逐条按 CSS 字面钉住；
 * A 组已提供的共享件（[Card] / [AgentBadge] / [StatusPill] / [rememberPress]）一律直接复用。
 */

/**
 * 各分区的度量，每条带 CSS 出处。
 * 对 [HomeScreen] 也开放（行间距一类落在屏侧的列表容器上），故 `internal` 而非 `private`。
 */
internal object HomeMetrics {
    /** `.greeting { padding: 9px 2px 0 }`（:32）+ `.greeting .eyebrow { margin-bottom: 8px }`（:33）。 */
    val greetingTop = 9.dp
    val greetingSide = 2.dp
    val eyebrowBottom = 8.dp

    /** `.greeting-top { gap: 8px }`（:34）+ `.greeting p { margin: 7px 0 0 }`（:40）。 */
    val greetingGap = 8.dp
    val leadTop = 7.dp

    /** `.workspace-btn`（:17-23）：gap 3 / height 30 / 图标 13；`.greeting-top .workspace-btn { max-width: 152px }`（:36）。 */
    val wsHeight = 30.dp
    val wsGap = 3.dp
    val wsMaxWidth = 152.dp
    val wsIcon = 13.dp

    /** `.stat-strip { margin-top: 15px }`（:44）+ `.stat-cell { padding: 11px 8px 10px 14px }`（:47）+ `::before` 上下内缩 13（:49）。 */
    val stripTop = 15.dp
    val cellStart = 14.dp
    val cellTop = 11.dp
    val cellEnd = 8.dp
    val cellBottom = 10.dp
    val cellHairline = 13.dp

    /** `.stat-dot { 6px; r2 }`（:57）+ `.stat-val { gap: 5px }` / `.stat-label { gap: 5px; margin-top: 4px }`（:52/:56）。 */
    val statDot = 6.dp
    val statDotShape = RoundedCornerShape(2.dp)
    val statGap = 5.dp
    val statLabelTop = 4.dp

    /** `.run-hero { r22 }`（:64）——22 不在 `SoforgeShapes` 里（该表最大是 `emptyState` 20），故本地建。 */
    val hero = RoundedCornerShape(22.dp)

    /** `.run-hero-main { padding: 15px 15px 13px }`（:70）+ `.run-hero-top { gap: 10px }`（:72）+ kicker mb 3（:75）。 */
    val heroStartEnd = 15.dp
    val heroTop = 15.dp
    val heroBottom = 13.dp
    val heroTopGap = 10.dp
    val kickerBottom = 3.dp

    /** `.run-hero-obj { margin: 10px 0 12px }`（:83）+ `.progress-meta { margin-top: 7px }`（:91）。 */
    val objTop = 10.dp
    val objBottom = 12.dp
    val metaTop = 7.dp

    /** `.progress-track { height: 4px }`（:86）——r999 即 `shapes.pill`。 */
    val trackHeight = 4.dp

    /** `.terminal-ticker { margin-top: 11px; padding: 8px 10px; r10; gap: 6px }`（:94-98）。 */
    val tickerTop = 11.dp
    val tickerGap = 6.dp
    val tickerPadH = 10.dp
    val tickerPadV = 8.dp

    /** `.terminal-ticker { border-radius: 10px }`（:95）。与 `shapes.chip`（记的是 `.tool-chip`）同值不同义，故本地建。 */
    val tickerShape = RoundedCornerShape(10.dp)

    /** `.hero-approval { padding: 11px 15px; gap: 8px }`，`.ic` 16 / `.tail` 14（:103-110）。 */
    val heroAprPadV = 11.dp
    val heroAprPadH = 15.dp
    val heroAprGap = 8.dp
    val heroAprIcon = 16.dp
    val heroAprTail = 14.dp

    /** `.approval-row { r16; padding: 11px 12px; gap: 10px }` + `.approval-icon { 34; r11 }` 图标 17 + 尾部 `.ic` 16（:132-147）。 */
    val aprShape = RoundedCornerShape(16.dp)
    val aprPadH = 12.dp
    val aprPadV = 11.dp
    val aprGap = 10.dp
    val aprIcon = 34.dp
    val aprIconShape = RoundedCornerShape(11.dp)
    val aprIconGlyph = 17.dp
    val aprChevron = 16.dp
    val aprSubTop = 2.dp

    /** `.empty-inline { r16; padding: 12px 13px; gap: 8px }`（:148-150）。虚线框用 Dp（`drawRoundRect` 要半径值，不是 Shape）。 */
    val inlineRadius = 16.dp
    val inlinePadH = 13.dp
    val inlinePadV = 12.dp
    val inlineGap = 8.dp
    val inlineIcon = 16.dp

    /** `.approval-row + .approval-row { margin-top: 8px }`（:136）。 */
    val aprRowGap = 8.dp

    /** `.quick-scroll { gap: 9px; margin: 0 -18px; padding: 0 18px 4px }`（:154-157）。 */
    val railGap = 9.dp
    val railBleed = 18.dp
    val railBottom = 4.dp

    /** `.quick-card { flex: 0 0 144px }`（:160）+ `.quick-card .agent-badge { margin-bottom: 9px }`（:165）+ `.quick-plus { 15px }`（:168）。 */
    val cardWidth = 144.dp
    val badgeBottom = 9.dp
    val plusSize = 15.dp

    /** `.task-list { r18; padding: 3px 12px }`（:170）。 */
    val listPadH = 12.dp
    val listPadV = 3.dp

    /** `.task-row { padding: 9px 2px; r10; gap: 10px }`（:171-173）+ `.task-row-end { gap: 5px }` / `.ic` 15（:179-180）。 */
    val rowShape = RoundedCornerShape(10.dp)
    val rowPadH = 2.dp
    val rowPadV = 9.dp
    val rowGap = 10.dp
    val rowEndGap = 5.dp
    val rowChevron = 15.dp
    val rowSubTop = 2.dp
}

/** `.run-hero-title h3` 16.5 / **22** / 700 / -0.015em（`styles-home.css:78-80`）。 */
private val HeroTitleStyle = TextStyle(
    fontSize = 16.5.sp,
    lineHeight = 22.sp,
    fontWeight = FontWeight.W700,
    letterSpacing = (-0.015).em
)

/** `.run-hero-obj` 12.5 / 1.58（`:83`，行高 = 12.5 × 1.58）；CSS 未声明字重 → 常规体，不用 `type.cardStrong`。 */
private val HeroObjStyle = TextStyle(fontSize = 12.5.sp, lineHeight = 19.75.sp)

/**
 * 两档等宽小字都在 [com.soforge.mobile.core.designsystem.theme.SoforgeTypography.metaRow]（9sp 等宽）
 * 上按 CSS 字面改数值，且**在组合内**取（`type` 只在 `SoforgeTheme` 里可得，文件级常量拿不到等宽字族）：
 * · `.progress-meta` = 9.5sp / 0.01em（`styles-home.css:92`）→ [RunHero] 内的 `progressMetaStyle`
 * · `.terminal-ticker` = 10sp / 行高 1.4（`:96-97`）→ [TerminalTicker] 内的 `tickerStyle`
 */

/** `.hero-approval` 11.5 / 600（`:106`）。 */
private val HeroApprovalStyle = TextStyle(fontSize = 11.5.sp, fontWeight = FontWeight.W600)

/** `.approval-row-title` 13 / 600 与 `.approval-row-sub` 10.5（`:144-145`）。 */
private val ApprovalTitleStyle = TextStyle(fontSize = 13.sp, fontWeight = FontWeight.W600)
private val ApprovalSubStyle = TextStyle(fontSize = 10.5.sp)

/** `.task-row-title` 12.5 / 600 与 `.task-row-sub` 10.5（`:177-178`）。 */
private val TaskRowTitleStyle = TextStyle(fontSize = 12.5.sp, fontWeight = FontWeight.W600)
private val TaskRowSubStyle = TextStyle(fontSize = 10.5.sp)

/** `.quick-card p` 10.5 / 1.45（`:167`，行高 = 10.5 × 1.45）；标题用 `type.cardStrong`（12.5 / 600 同值）。 */
private val QuickDescStyle = TextStyle(fontSize = 10.5.sp, lineHeight = 15.225.sp)

/** `.empty-inline` 12px（`:150`）。 */
private val InlineNoteStyle = TextStyle(fontSize = 12.sp)

/**
 * `.greeting`（`screens.js:137-144`）：眉标 + 标题 + 工作区按钮 + 两态副行。
 *
 * · 眉标的日期串由调用方给（口径见 [greetingEyebrow]：原型是写死字面，这里按设备时钟现算）。
 * · 副行两态逐字对 `:143`：`pending > 0` 时首段是 `<strong>`（amber / 600），否则**没有**粗体段
 *   ——两分支的串本身不同，不是隐藏数字。
 * · CSS `.greeting-top h1 { flex: 0 1 auto }` + `.workspace-btn { flex: none; margin-left: auto }`
 *   → 标题取 `weight(1f, fill = false)`（可压缩、不强行撑满），按钮自然贴右。
 */
@Composable
internal fun HomeGreeting(
    eyebrow: String,
    workspace: Workspace?,
    pending: Int,
    running: Int,
    done: Int,
    endLabel: String,
    onOpenWorkspace: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography

    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(top = HomeMetrics.greetingTop, start = HomeMetrics.greetingSide, end = HomeMetrics.greetingSide)
    ) {
        Text(
            text = eyebrow,
            modifier = Modifier.padding(bottom = HomeMetrics.eyebrowBottom),
            color = colors.text3,
            style = type.eyebrow,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(HomeMetrics.greetingGap)
        ) {
            Text(
                text = HomeCopy.GREETING_TITLE,
                modifier = Modifier.weight(1f, fill = false),
                color = colors.text,
                style = type.greetingTitle,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            if (workspace != null) {
                WorkspaceChip(
                    workspace = workspace,
                    endLabel = endLabel,
                    onClick = onOpenWorkspace
                )
            }
        }
        Text(
            text = buildAnnotatedString {
                if (pending > 0) {
                    withStyle(SpanStyle(color = colors.amber, fontWeight = FontWeight.W600)) {
                        append("$pending${HomeCopy.PENDING_COUNT_SUFFIX}")
                    }
                    append("${HomeCopy.PENDING_COUNT_TAIL}$running${HomeCopy.RUNNING_COUNT_SUFFIX}")
                } else {
                    append("$running${HomeCopy.RUNNING_COUNT_SUFFIX}${HomeCopy.DONE_SEGMENT}$done${HomeCopy.DONE_SUFFIX}")
                }
            },
            modifier = Modifier.padding(top = HomeMetrics.leadTop),
            color = colors.text2,
            style = type.greetingSub
        )
    }
}

/**
 * `.workspace-btn`（`screens.js:141`）——开工作区 Sheet，不做导航。
 *
 * · 无障碍名整串给出（js 的 `aria-label`），内部两枚图标是 `aria-hidden`（[SoforgeIcon] 默认不描述）。
 * · r10 复用 [com.soforge.mobile.core.designsystem.theme.SoforgeShapes.brandMark]（该档注释即记 `.workspace-btn`）。
 * · CSS **没有** `.workspace-btn:active`（实测 `styles-home.css:17-23` 只有基础规则）→ 不加按压缩放。
 */
@Composable
private fun WorkspaceChip(
    workspace: Workspace,
    endLabel: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val shapes = SoforgeTheme.shapes
    val type = SoforgeTheme.typography
    // CSS 无 :active 档 → 只取 interactionSource 关掉 Material ripple，不消费 pressed
    val press = rememberPress(pressedScale = 1f)
    val shape = shapes.brandMark

    Row(
        modifier = modifier
            .widthIn(max = HomeMetrics.wsMaxWidth)
            .height(HomeMetrics.wsHeight)
            .clip(shape)
            .background(colors.surface, shape)
            .border(1.dp, colors.border, shape)
            .semantics {
                contentDescription = HomeCopy.WORKSPACE_DESC_PREFIX + workspace.name +
                    HomeCopy.WORKSPACE_DESC_INFIX + endLabel + HomeCopy.WORKSPACE_DESC_SUFFIX
            }
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            )
            // CSS `padding: 0 7px 0 8px`（:19）
            .padding(start = 8.dp, end = 7.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(HomeMetrics.wsGap)
    ) {
        SoforgeIcon(name = workspace.icon, size = HomeMetrics.wsIcon, tint = colors.text3)
        Text(
            text = workspace.name,
            color = colors.text2,
            style = type.workspaceBtn,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        SoforgeIcon(name = "chevron-down", size = HomeMetrics.wsIcon, tint = colors.text3)
    }
}

/**
 * `.stat-strip` 三格（`screens.js:145-149`）。
 *
 * · 等分取 `weight(1f)`（CSS `repeat(3, minmax(0,1fr))`）；分隔线是 `.stat-cell + .stat-cell::before`
 *   （`left:0; top:13px; bottom:13px`）→ 只在非首格左侧画 1dp、上下各内缩 13dp。
 * · 数字与后缀是 **baseline** 对齐（`align-items: baseline`，`:52`）→ [Modifier.alignByBaseline]（`Alignment` 无 `Baseline` 档）。
 * · 点色走 CSS 字面：lime 档取 `--accent-text`（`:58`），映射单点在
 *   [com.soforge.mobile.core.designsystem.theme.statDotLime]（§8 D-12 不让组件写 `colors.lime`）。
 */
@Composable
internal fun HomeStatStrip(running: Int, pending: Int, done: Int, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val shapes = SoforgeTheme.shapes
    val hairline = colors.border

    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(top = HomeMetrics.stripTop)
            .clip(shapes.strip)
            .background(colors.surface, shapes.strip)
            .border(1.dp, colors.border, shapes.strip)
    ) {
        StatCell(
            value = running,
            suffix = HomeCopy.STAT_RUNNING_SUFFIX,
            label = HomeCopy.STAT_RUNNING_LABEL,
            dot = colors.statDotLime,
            hairline = hairline,
            divider = false,
            modifier = Modifier.weight(1f)
        )
        StatCell(
            value = pending,
            suffix = HomeCopy.STAT_PENDING_SUFFIX,
            label = HomeCopy.STAT_PENDING_LABEL,
            dot = colors.amber,
            hairline = hairline,
            divider = true,
            modifier = Modifier.weight(1f)
        )
        StatCell(
            value = done,
            suffix = HomeCopy.STAT_DONE_SUFFIX,
            label = HomeCopy.STAT_DONE_LABEL,
            dot = colors.green,
            hairline = hairline,
            divider = true,
            modifier = Modifier.weight(1f)
        )
    }
}

@Composable
private fun StatCell(
    value: Int,
    suffix: String,
    label: String,
    dot: Color,
    hairline: Color,
    divider: Boolean,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography

    Column(
        modifier = modifier
            .then(
                if (divider) Modifier.drawBehind {
                    drawRect(
                        color = hairline,
                        topLeft = Offset(0f, HomeMetrics.cellHairline.toPx()),
                        size = Size(1.dp.toPx(), size.height - HomeMetrics.cellHairline.toPx() * 2f)
                    )
                } else Modifier
            )
            .padding(
                start = HomeMetrics.cellStart,
                top = HomeMetrics.cellTop,
                end = HomeMetrics.cellEnd,
                bottom = HomeMetrics.cellBottom
            )
    ) {
        // CSS 的 `align-items: baseline` 在 Compose 侧落在**子项**上：`RowScope.alignByBaseline()`。
        // `Alignment` 上没有 `Baseline` 档（`verticalAlignment` 只有 Top / CenterVertically / Bottom）。
        Row(
            horizontalArrangement = Arrangement.spacedBy(HomeMetrics.statGap)
        ) {
            Text(
                text = value.toString(),
                modifier = Modifier.alignByBaseline(),
                color = colors.text,
                style = type.statValue,
                maxLines = 1
            )
            Text(
                text = suffix,
                modifier = Modifier.alignByBaseline(),
                color = colors.text3,
                style = type.statSuffix,
                maxLines = 1
            )
        }
        Row(
            modifier = Modifier.padding(top = HomeMetrics.statLabelTop),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(HomeMetrics.statGap)
        ) {
            Box(
                Modifier
                    .size(HomeMetrics.statDot)
                    .clip(HomeMetrics.statDotShape)
                    .background(dot, HomeMetrics.statDotShape)
            )
            Text(text = label, color = colors.text2, style = type.statLabel, maxLines = 1)
        }
    }
}

/**
 * `.run-hero` 主卡（`screens.js:74-83`）：整块是 `open-run` 按钮，底部**可选**一条 `.hero-approval`
 * （js 的条件是 `apr && hero.status === 'waiting_approval'`，两判据都保留在参数上）。
 *
 * · 底色是 CSS 的 `linear-gradient(160deg, --surface-2 0%, --surface 72%)`（`:63`）——Compose 的
 *   [Brush.linearGradient] 不接受角度，按默认左上→右下近似，72% 色停用 `colorStops` 原样保住
 *   （与 `NotifRow.kt` 同一口径，属 RISK-07 观感差）。
 * · `.run-hero::after` 的右上径向发光（`:66-69`）不移植（RISK-07）；`box-shadow: var(--shadow-card)`
 *   同理（`Card.kt` 已注明负 spread 无对应物）。
 * · `.run-hero-main:active { opacity: .9 }`（`:71`）→ [rememberPress] 取 `pressedScale = 1f` 只拿布尔态配 alpha。
 * · `.hero-approval:active { filter: brightness(1.12) }`（`:111`）：Compose 无 brightness 修饰符
 *   → **不做**该按压态（不自造近似色），登记在回报偏差 6。
 * · 进度条 `transition: width 500ms`（`:87`）→ 见 [HeroProgress]。
 */
@Composable
internal fun RunHero(
    run: Run,
    agent: Preset?,
    elapsed: String,
    pendingApproval: Approval?,
    onOpenRun: () -> Unit,
    onOpenApproval: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    val shape = HomeMetrics.hero
    val press = rememberPress(pressedScale = 1f)
    val meta = RunStatus.metaOf(run.status, run.outcome)
    val waiting = run.status == RunStatus.WaitingApproval
    val done = minOf(run.doneSteps, run.totalSteps)
    // `.progress-meta` mono 9.5 / 0.01em（styles-home.css:92）——metaRow 是 9sp 无字距，按字面改两值
    val progressMetaStyle = type.metaRow.copy(fontSize = 9.5.sp, letterSpacing = 0.01.em)

    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(shape)
            .background(
                Brush.linearGradient(
                    colorStops = arrayOf(0f to colors.surface2, 0.72f to colors.surface)
                ),
                shape
            )
            .border(1.dp, colors.borderStrong, shape)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .alpha(if (press.pressed) 0.9f else 1f)
                .clickable(
                    interactionSource = press.interactionSource,
                    indication = null,
                    onClick = onOpenRun
                )
                .padding(
                    start = HomeMetrics.heroStartEnd,
                    top = HomeMetrics.heroTop,
                    end = HomeMetrics.heroStartEnd,
                    bottom = HomeMetrics.heroBottom
                )
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(HomeMetrics.heroTopGap)
            ) {
                AgentBadge(icon = agent?.icon, tone = agent?.tone ?: Tone.Neutral)
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = heroKicker(run, agent?.name ?: run.agent),
                        modifier = Modifier.padding(bottom = HomeMetrics.kickerBottom),
                        color = colors.text3,
                        style = type.kicker,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = run.title,
                        color = colors.text,
                        style = HeroTitleStyle,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                StatusPill(status = meta)
            }
            Text(
                text = run.goal,
                modifier = Modifier
                    .padding(top = HomeMetrics.objTop, bottom = HomeMetrics.objBottom)
                    .fillMaxWidth(),
                color = colors.text2,
                style = HeroObjStyle,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
            HeroProgress(ratio = run.progressRatio, amber = waiting)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = HomeMetrics.metaTop),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = "$done/${run.totalSteps}${HomeCopy.STEP_SUFFIX}",
                    color = colors.text3,
                    style = progressMetaStyle,
                    maxLines = 1
                )
                Text(
                    text = HomeCopy.ELAPSED_PREFIX + elapsed,
                    color = colors.text3,
                    style = progressMetaStyle,
                    maxLines = 1
                )
            }
            TerminalTicker(
                segments = run.ticker,
                paused = run.status == RunStatus.Paused,
                modifier = Modifier.padding(top = HomeMetrics.tickerTop)
            )
        }
        if (pendingApproval != null && waiting) {
            HeroApprovalBar(
                title = pendingApproval.title,
                onClick = { onOpenApproval(pendingApproval.id) }
            )
        }
    }
}

/**
 * `.progress-track` + `.progress-fill${amber}`（`styles-home.css:86-89`）：4dp 胶囊，
 * `waiting_approval` 转琥珀（js 的 `fill` 变量只加 `amber`，`sky` 档在首页用不到）。
 *
 * CSS `transition: width 500ms var(--ease-out)` → [animateFloatAsState] + [EaseOutKairo]，
 * 时长走 `motion.durationOf(motion.progressWidth)`，减动效档归 0（§3.3 双通道）。
 */
@Composable
private fun HeroProgress(ratio: Float, amber: Boolean, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val shapes = SoforgeTheme.shapes
    val motion = SoforgeTheme.motion
    val animated by animateFloatAsState(
        targetValue = ratio,
        animationSpec = tween(
            durationMillis = motion.durationOf(motion.progressWidth),
            easing = EaseOutKairo
        ),
        label = "heroProgress"
    )

    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(HomeMetrics.trackHeight)
            .clip(shapes.pill)
            .background(colors.surface3, shapes.pill)
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth(animated)
                .height(HomeMetrics.trackHeight)
                .clip(shapes.pill)
                .background(if (amber) colors.amber else colors.lime, shapes.pill)
        )
    }
}

/**
 * `.terminal-ticker`（`screens.js:72` + `styles-home.css:94-102`）。
 *
 * · 暂停态 js 是**整段替换**（`■` + `已暂停 · 现场保留`），不是追加 → [paused] 优先于 [segments]。
 * · `ok` 段 CSS 是 `margin-left: auto; flex: none`（`:102`）→ 拆成「其余段落占 weight(1f) 的列
 *   + ok 段贴尾」；`prompt/cmd/mid` 的类色见 [tickerColor]。
 * · 容器 `overflow: hidden; white-space: nowrap` → 单行、逐段 Clip（`clipToBounds` 保住圆角裁切）。
 */
@Composable
private fun TerminalTicker(
    segments: List<TickerSegment>,
    paused: Boolean,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    // `.terminal-ticker` mono 10 / 行高 1.4（styles-home.css:96-97）
    val tickerStyle = type.metaRow.copy(fontSize = 10.sp, lineHeight = 14.sp)
    // r10 本地建，理由见 HomeMetrics.tickerShape
    val shape = HomeMetrics.tickerShape
    val shown = if (paused) {
        listOf(
            TickerSegment(TickerRole.Prompt, HomeCopy.PAUSED_MARK),
            TickerSegment(TickerRole.Cmd, HomeCopy.PAUSED_LINE)
        )
    } else {
        segments
    }
    val leading = shown.filterNot { it.role == TickerRole.Ok }
    val tail = shown.lastOrNull { it.role == TickerRole.Ok }

    Row(
        modifier = modifier
            .fillMaxWidth()
            .clip(shape)
            .background(colors.bgDeep, shape)
            .border(1.dp, colors.border, shape)
            .padding(horizontal = HomeMetrics.tickerPadH, vertical = HomeMetrics.tickerPadV),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(HomeMetrics.tickerGap)
    ) {
        Row(
            modifier = Modifier
                .weight(1f)
                .clipToBounds(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(HomeMetrics.tickerGap)
        ) {
            leading.forEach { segment ->
                Text(
                    text = segment.text,
                    color = tickerColor(segment.role, colors),
                    style = tickerStyle,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
        if (tail != null) {
            Text(
                text = tail.text,
                color = colors.accentText,
                style = tickerStyle,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

/**
 * `.terminal-ticker` 的段色（`styles-home.css:99-102`）。
 * 基线色 `--text-2`（`:97`）已由 [TickerRole.Mid] 档承担，容器上不再另设默认色。
 */
private fun tickerColor(role: TickerRole, colors: SoforgeColors): Color = when (role) {
    TickerRole.Prompt -> colors.text3
    TickerRole.Cmd -> colors.text
    TickerRole.Mid -> colors.text2
    TickerRole.Ok -> colors.accentText
}

/**
 * `.hero-approval`（`screens.js:82` + `styles-home.css:103-111`）：hero 底部的琥珀条。
 * `border-top: 1px solid var(--amber-line)` 在整宽底之上，用 [drawBehind] 画在自身顶边。
 */
@Composable
private fun HeroApprovalBar(title: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val line = colors.amberLine
    // `.hero-approval:active { filter: brightness(1.12) }` 无 Compose 对应物 → 只取 interactionSource
    val press = rememberPress(pressedScale = 1f)

    Row(
        modifier = modifier
            .fillMaxWidth()
            .background(colors.amberSoft)
            .drawBehind {
                drawRect(color = line, size = Size(size.width, 1.dp.toPx()))
            }
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            )
            .padding(
                horizontal = HomeMetrics.heroAprPadH,
                vertical = HomeMetrics.heroAprPadV
            ),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(HomeMetrics.heroAprGap)
    ) {
        SoforgeIcon(name = "shield", size = HomeMetrics.heroAprIcon, tint = colors.amber)
        Text(
            text = title + HomeCopy.HERO_APPROVAL_SUFFIX,
            modifier = Modifier.weight(1f),
            color = colors.amber,
            style = HeroApprovalStyle,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        SoforgeIcon(name = "chevron-right", size = HomeMetrics.heroAprTail, tint = colors.amber)
    }
}

/**
 * `.approval-row`（`screens.js:89-93`）——「待你处理」的一行。
 *
 * · `:active` 同改底色与描边（`--surface-2` + `--border-strong`，`:137`）→ [rememberPress] 布尔态现算
 *   （CSS 此处无缩放，故 `pressedScale = 1f`）。
 * · `.approval-icon` 恒为 amber 三件套（`:138-142`），图标名才取 `apr.icon`；它不是 [AgentBadge]
 *   （那是 `data-tone` 六档），故本地画 Box。
 * · 副行 `<b>riskLabel</b> · agent[ · run.title]`：`b` 是 amber/600 → annotated string；
 *   末段仅在运行存在时出现（js `r ? ' · ' + r.title : ''`），故 [run] 可空。
 */
@Composable
internal fun ApprovalRowItem(
    approval: Approval,
    run: Run?,
    agent: Preset?,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val shape = HomeMetrics.aprShape
    val press = rememberPress(pressedScale = 1f)

    Row(
        modifier = modifier
            .fillMaxWidth()
            .then(press.modifier)
            .clip(shape)
            .background(if (press.pressed) colors.surface2 else colors.surface, shape)
            .border(1.dp, if (press.pressed) colors.borderStrong else colors.border, shape)
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            )
            .padding(horizontal = HomeMetrics.aprPadH, vertical = HomeMetrics.aprPadV),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(HomeMetrics.aprGap)
    ) {
        Box(
            modifier = Modifier
                .size(HomeMetrics.aprIcon)
                .clip(HomeMetrics.aprIconShape)
                .background(colors.amberSoft, HomeMetrics.aprIconShape)
                .border(1.dp, colors.amberLine, HomeMetrics.aprIconShape),
            contentAlignment = Alignment.Center
        ) {
            SoforgeIcon(name = approval.icon, size = HomeMetrics.aprIconGlyph, tint = colors.amber)
        }
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = approval.title,
                color = colors.text,
                style = ApprovalTitleStyle,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = buildAnnotatedString {
                    withStyle(SpanStyle(color = colors.amber, fontWeight = FontWeight.W600)) {
                        append(approval.riskLabel)
                    }
                    append(HomeCopy.ROW_SEP + (agent?.name ?: run?.agent.orEmpty()))
                    if (run != null) append(HomeCopy.ROW_SEP + run.title)
                },
                modifier = Modifier.padding(top = HomeMetrics.aprSubTop),
                color = colors.text3,
                style = ApprovalSubStyle,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        SoforgeIcon(name = "chevron-right", size = HomeMetrics.aprChevron, tint = colors.text3)
    }
}

/**
 * `.empty-inline`（`screens.js:94` + `styles-home.css:148-152`）：行内的**虚线**空态，
 * 与整屏 [com.soforge.mobile.core.designsystem.component.EmptyState] 不是同一形制（无背景、无边距语义）。
 * Compose 没有 dashed border → `drawBehind` + `dashPathEffect`，段长 [3,3] 与 `EmptyState.kt:64` 同近似。
 */
@Composable
internal fun EmptyInline(text: String, icon: String, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val stroke = colors.borderStrong
    val radius = HomeMetrics.inlineRadius

    Row(
        modifier = modifier
            .fillMaxWidth()
            .drawBehind {
                drawRoundRect(
                    color = stroke,
                    cornerRadius = CornerRadius(radius.toPx(), radius.toPx()),
                    style = Stroke(
                        width = 1.dp.toPx(),
                        cap = StrokeCap.Butt,
                        pathEffect = PathEffect.dashPathEffect(floatArrayOf(3.dp.toPx(), 3.dp.toPx()))
                    )
                )
            }
            .padding(horizontal = HomeMetrics.inlinePadH, vertical = HomeMetrics.inlinePadV),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(HomeMetrics.inlineGap)
    ) {
        SoforgeIcon(name = icon, size = HomeMetrics.inlineIcon, tint = colors.green)
        Text(text = text, color = colors.text2, style = InlineNoteStyle)
    }
}

/**
 * `.quick-scroll` 横向轨道（`styles-home.css:154-158`）——快速开始与预设库两轨共用。
 *
 * · `margin: 0 -18px` + `padding: 0 18px 4px` 的「出血再回正」：先用 [screenBleed] 抵消 `AppScaffold`
 *   内容列的 18dp（Compose 的 `padding` 不接受负值，故改宽度 + 位移），再在滚动容器上补回来，
 *   于是首尾卡片与正文对齐、滚动时能贴到屏幕边
 *   （同 `ArtifactsScreen.kt` 里 `ArtifactFilterChips` 对 `.filter-chips` 的处理）。
 * · CSS `scroll-snap-type: x proximity` 在 `Row + horizontalScroll` 上没有对等物
 *   （snap fling 行为要 `LazyListState`）→ 不做，登记在回报偏差 6。
 */
@Composable
internal fun HomeRail(
    modifier: Modifier = Modifier,
    content: @Composable RowScope.() -> Unit
) {
    Row(
        modifier = modifier
            .screenBleed(HomeMetrics.railBleed)
            .horizontalScroll(rememberScrollState())
            .padding(start = HomeMetrics.railBleed, end = HomeMetrics.railBleed, bottom = HomeMetrics.railBottom),
        horizontalArrangement = Arrangement.spacedBy(HomeMetrics.railGap),
        content = content
    )
}

/**
 * `.quick-card`（`screens.js:96-107`）——两种卡共用同一形制：
 * 快速开始带徽标与 `+` 角标，预设库带徽标不带角标，轨道末位「浏览专家库」反之。
 *
 * · 外壳复用共享件 [Card]（`variant = CardVariant.Quick`：r17 + `--surface`/`--border` + `:active` scale .97）。
 *   两处与 CSS 的已知落差登记在回报偏差 6：`CardMetrics.padding(Quick)` 是 `start 11 / top 12`，
 *   CSS 是 `padding: 11px 12px 12px`（上 11、左右 12），两值被互换；CSS 的 `:active` 还把
 *   `border-color` 转 `--border-strong`（`:164`），`Card` 只做了缩放。
 * · `flex: 0 0 144px` → [Modifier.width] 钉住。轨道内 `align-items: stretch` 的等高效果不做
 *   （横向滚动容器上取子项 intrinsic 高度代价高，且标题/描述都已夹紧行数），差登记同条偏差。
 * · **内容必须自带纵向容器**：[Card] 的内容槽是 `BoxScope`（`Card.kt:71` 收 `@Composable BoxScope.() -> Unit`、
 *   内部就是一个 `Box`），徽标 / 标题 / 描述若不包 `Column` 会**叠在同一层**（真机实测：标题被挤到 8px 高、
 *   三行文字互相压字）。因此纵向排布归本函数，[Card] 只管「底 + 边 + 圆角 + 内间距」（§2.7 分工）。
 * · `.quick-plus` 是 `position: absolute; top: 11px; right: 10px`（`:168`）——正是要留在 [Card] 的
 *   Box 层作叠层，故不进 `Column`，用 `align(Alignment.TopEnd)` 取角位；与 CSS 的边框盒差约 2dp，不额外偏移。
 */
@Composable
internal fun QuickCard(
    title: String,
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    badgeIcon: String? = null,
    badgeTone: Tone = Tone.Neutral,
    plusIcon: String? = null
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography

    Card(
        modifier = modifier.width(HomeMetrics.cardWidth),
        variant = CardVariant.Quick,
        onClick = onClick
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            if (badgeIcon != null) {
                AgentBadge(
                    icon = badgeIcon,
                    tone = badgeTone,
                    modifier = Modifier.padding(bottom = HomeMetrics.badgeBottom)
                )
            }
            Text(
                text = title,
                color = colors.text,
                style = type.cardStrong,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = text,
                modifier = Modifier.padding(top = 3.dp),
                color = colors.text3,
                style = QuickDescStyle,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
        }
        if (plusIcon != null) {
            SoforgeIcon(
                name = plusIcon,
                modifier = Modifier.align(Alignment.TopEnd),
                size = HomeMetrics.plusSize,
                tint = colors.text3
            )
        }
    }
}

/**
 * `.task-list`（`screens.js:110-119` + `styles-home.css:170-181`）——「最近任务」的容器 + 行。
 *
 * · 条数（js 的 `all.slice(0, 4)`）由调用方给，这里不夹。
 * · 行间分隔线是 `.task-row + .task-row { border-top }` → 非首行在自身**顶边**画 1dp
 *   （Compose 无相邻兄弟选择器）。
 */
@Composable
internal fun RecentTaskList(
    runs: List<Run>,
    presetOf: (Run) -> Preset?,
    onOpenRun: (Run) -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val shapes = SoforgeTheme.shapes

    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(shapes.strip)
            .background(colors.surface, shapes.strip)
            .border(1.dp, colors.border, shapes.strip)
            .padding(horizontal = HomeMetrics.listPadH, vertical = HomeMetrics.listPadV)
    ) {
        runs.forEachIndexed { index, run ->
            TaskRowItem(
                run = run,
                agent = presetOf(run),
                divider = index > 0,
                onClick = { onOpenRun(run) }
            )
        }
    }
}

/**
 * `.task-row`（`screens.js:114-118`）：`:active` 是 **opacity .72**（`:175`），无缩放/换色。
 *
 * · 状态段的配色是 js 的 `cls`（`:113`）：`waiting_approval` → amber，`isRunDone` → `.done-mark`（green），
 *   其余继承 `.task-row-end` 的 `--text-3`。
 * · 副行的时间段取 `createdAtLabel || '刚刚'`——`createdAtLabel` 是**展示串**（RISK-04），不参与时长计算。
 */
@Composable
private fun TaskRowItem(
    run: Run,
    agent: Preset?,
    divider: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    val shape = HomeMetrics.rowShape
    val hairline = colors.border
    val press = rememberPress(pressedScale = 1f)
    val meta = RunStatus.metaOf(run.status, run.outcome)
    val waiting = run.status == RunStatus.WaitingApproval
    val done = run.isRunDone()
    val metaColor = when {
        waiting -> colors.amber
        done -> colors.green
        else -> colors.text3
    }
    val created = run.createdAtLabel.ifEmpty { HomeCopy.CREATED_FALLBACK }
    val sub = (agent?.name ?: run.agent) + HomeCopy.ROW_SEP + created

    Row(
        modifier = modifier
            .fillMaxWidth()
            .then(press.modifier)
            .alpha(if (press.pressed) 0.72f else 1f)
            .clip(shape)
            .then(
                if (divider) Modifier.drawBehind {
                    drawRect(color = hairline, size = Size(size.width, 1.dp.toPx()))
                } else Modifier
            )
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            )
            .padding(horizontal = HomeMetrics.rowPadH, vertical = HomeMetrics.rowPadV),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(HomeMetrics.rowGap)
    ) {
        AgentBadge(
            icon = agent?.icon,
            tone = agent?.tone ?: Tone.Neutral,
            size = BadgeSize.Sm
        )
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = run.title,
                color = colors.text,
                style = TaskRowTitleStyle,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = sub,
                modifier = Modifier.padding(top = HomeMetrics.rowSubTop),
                color = colors.text3,
                style = TaskRowSubStyle,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(HomeMetrics.rowEndGap)
        ) {
            Text(
                text = stringResource(meta.labelRes),
                color = metaColor,
                style = type.metaRow,
                maxLines = 1
            )
            SoforgeIcon(name = "chevron-right", size = HomeMetrics.rowChevron, tint = colors.text3)
        }
    }
}
