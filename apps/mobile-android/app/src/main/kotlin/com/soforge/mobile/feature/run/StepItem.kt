package com.soforge.mobile.feature.run

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.soforge.mobile.core.designsystem.component.rememberPress
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.icon.SoforgeIcons
import com.soforge.mobile.core.designsystem.theme.KairoMono
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.model.Artifact
import com.soforge.mobile.core.model.LogLine
import com.soforge.mobile.core.model.LogTone
import com.soforge.mobile.core.model.ListRow
import com.soforge.mobile.core.model.RunStep
import com.soforge.mobile.core.model.StepBody
import com.soforge.mobile.core.model.StepState
import com.soforge.mobile.core.model.SummaryTone

/**
 * 时间线节点的 5 种正文变体（§6.2 给本包的 `StepItem.kt（5 变体）`）。
 * 蓝本 `design/mobile/js/screens.js:649-743` 的 `renderStep`，样式 `styles-run.css:73-275`。
 *
 * 分流口径：
 * · 外层 `.tl-item` 栅格与 `.tl-node` 圆点归 [Timeline]（`renderStep` 的 `:739-741` 尾段），
 *   本文件只出 `main` 那一段（`:660-736` 的五个分支）。
 * · approval 分支（`:688-723`）整块在 [ApprovalCard]，本文件不重复。
 * · 展开态取 §8 D-11：js 读 `step.open`，这里读 `uiState.expandedStepIds`（由屏侧算好传入
 *   [expanded]），模型里没有这个字段。js `.is-collapsed { display: none }`（`:108`）＝不渲染分支。
 *
 * 未移植项（都登记在回报）：
 * · `.spinner` 的 `animation: spin 0.8s`（styles.css:437-440）与 `.thinking-dots i` 的
 *   `dotPulse`（:441-447）→ 落静态形制（[StepSpinner] 画 12dp 缺角环、[ThinkingDots] 画三枚 4dp 点），
 *   不引入 `Transition`/`rememberInfiniteTransition`（§3.3 减动效联动留给 D 组，回报偏差 21）。
 * · `.tool-summary::after` / `.seg-rail i.current` 的 `softPulse` 同上，只落静态琥珀点（回报偏差 21）。
 * · `.code-view` / `.term-view` / `.diff-view` 的 `overflow-x: auto` + `min-width: max-content`
 *   → [Modifier.horizontalScroll] + `softWrap = false`（行宽不被压缩，等价于 max-content）。
 * · `.tl-item.is-new` 的 `stepIn` 入场与 `--enter-delay` 阶梯（`:69` / `screens.js:650-655`）不移植：
 *   骨架级不做逐条入场（回报偏差 19）。
 * · `.think-body code`（`:104-107`）与 `.tool-summary .ok`（`:120`）是**正文里的内联标记**，
 *   而 §9 Q-01 已把 body 降级为纯文本串（`RunStep.Thinking.body` 的注释同口径），故无内联着色。
 */

/** `.prompt-bubble` 的 `border-radius: 4px 16px 16px 16px`（:74）——左上角是「说话方向」提示。 */
private val PromptShape = RoundedCornerShape(topStart = 4.dp, topEnd = 16.dp, bottomEnd = 16.dp, bottomStart = 16.dp)

/** `.tool-card` r15（:110）/ `.summary-card` r18（:241）/ `.metric-pill` r8（:262）/ `.artifact-link` r10（:270）。 */
private val ToolShape = RoundedCornerShape(15.dp)
private val SummaryShape = RoundedCornerShape(18.dp)
private val MetricShape = RoundedCornerShape(8.dp)
private val ArtifactLinkShape = RoundedCornerShape(10.dp)

/** `.prompt-meta`：mono 8.5 / 0.05em / uppercase（:77-80）；`b` 是 W500 + text-2（:81）。 */
private val PromptMetaStyle = TextStyle(fontSize = 8.5.sp, fontFamily = KairoMono, letterSpacing = 0.05.em)
private val PromptMetaLabelStyle = PromptMetaStyle.copy(fontWeight = FontWeight.W500)

/** `.prompt-text`：12.5 / 1.62 → 20dp 行高（:82）。 */
private val PromptTextStyle = TextStyle(fontSize = 12.5.sp, lineHeight = 20.sp)

/** `.think-label` 11.5 / W500（:87-90）与其内 `b` W600（:91）；`.scope` mono 9 / W400 / 0.02em（:92-95）。 */
private val ThinkTitleStyle = TextStyle(fontSize = 11.5.sp, fontWeight = FontWeight.W600)
private val ThinkScopeStyle = TextStyle(fontSize = 9.sp, fontFamily = KairoMono, letterSpacing = 0.02.em)

/** `.think-body p`：12 / 1.68（:103）。 */
private val ThinkBodyStyle = TextStyle(fontSize = 12.sp, lineHeight = 20.sp)

/** `.step-meta`：inline-flex / gap 4 / mono 9 / text-3（:96-98）。 */
private val StepMetaStyle = TextStyle(fontSize = 9.sp, fontFamily = KairoMono)

/** `.tool-name`：mono 10 / W500 / 0.01em / nowrap ellipsis（:114-117）。 */
private val ToolNameStyle = TextStyle(fontSize = 10.sp, fontFamily = KairoMono, fontWeight = FontWeight.W500, letterSpacing = 0.01.em)

/** `.tool-summary`：12 / 1.48 → 18dp 行高 / W500 / text（:119）。 */
private val ToolSummaryStyle = TextStyle(fontSize = 12.sp, lineHeight = 18.sp, fontWeight = FontWeight.W500)

/** `.code-row` 与 `.term-view` 同为 mono 9.5 / 1.8（:129-132 / :163-166）；`.ln` 是 8.5（:133-136）。 */
private val MonoLineBodyStyle = TextStyle(fontSize = 9.5.sp, lineHeight = 17.sp, fontFamily = KairoMono)
private val CodeLineNumberStyle = TextStyle(fontSize = 8.5.sp, fontFamily = KairoMono, textAlign = TextAlign.End)

/** `.list-row`：mono 9 / 1.6（:173-175）；`.idx` 宽 11（:176）。 */
private val ListRowStyle = TextStyle(fontSize = 9.sp, lineHeight = 14.sp, fontFamily = KairoMono)
private val ListIndexStyle = ListRowStyle.copy(fontWeight = FontWeight.W500)

/** `.summary-kicker`：mono 9 / W500 / 0.06em / uppercase（:250-253）。 */
private val SummaryKickerStyle = TextStyle(fontSize = 9.sp, fontFamily = KairoMono, fontWeight = FontWeight.W500, letterSpacing = 0.06.em)

/** `.summary-card h3`：17 / 23 / W700 / -0.02em（:256-258）；`p`：12 / 1.65（:259）。 */
private val SummaryTitleStyle = TextStyle(fontSize = 17.sp, lineHeight = 23.sp, fontWeight = FontWeight.W700, letterSpacing = (-0.02).em)
private val SummaryDescStyle = TextStyle(fontSize = 12.sp, lineHeight = 20.sp)

/** `.metric-pill`：mono 9 / 1.3（:261-265）；`.artifact-link`：11.5 / W500（:269-272）。 */
private val MetricPillStyle = TextStyle(fontSize = 9.sp, lineHeight = 12.sp, fontFamily = KairoMono)
private val ArtifactLinkStyle = TextStyle(fontSize = 11.5.sp, fontWeight = FontWeight.W500)

/** `.table-preview th`：mono 8 / W500 / 0.06em / uppercase（styles-pages.css:196-200）。 */
private val TableHeadStyle = TextStyle(fontSize = 8.sp, fontFamily = KairoMono, fontWeight = FontWeight.W500, letterSpacing = 0.06.em)

/** `.table-preview td`：10.5 / 1.5 / text-2（:201-204）；首列与末列是 mono 9（:206 / :208）。 */
private val TableCellStyle = TextStyle(fontSize = 10.5.sp, lineHeight = 16.sp)
private val TableCellMonoStyle = TextStyle(fontSize = 9.sp, fontFamily = KairoMono)
private val TableCellStrongStyle = TextStyle(fontSize = 10.5.sp, lineHeight = 16.sp, fontWeight = FontWeight.W500)
private val TableCapStyle = TextStyle(fontSize = 9.sp, fontFamily = KairoMono)

/** `.spinner`（styles.css:437-440）：12dp 环、1.7px 描边、缺角取 `--accent-text`。**旋转未移植**。 */
@Composable
private fun StepSpinner(modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val ring = colors.borderStrong
    val head = colors.accentText

    Canvas(modifier = modifier.size(12.dp)) {
        val stroke = Stroke(width = 1.7.dp.toPx())
        drawArc(color = ring, startAngle = 0f, sweepAngle = 260f, useCenter = false, style = stroke)
        drawArc(color = head, startAngle = -80f, sweepAngle = 100f, useCenter = false, style = stroke)
    }
}

/** `.thinking-dots`（styles.css:441-447）：三枚 4dp violet 点、gap 3。**脉动未移植**。 */
@Composable
private fun ThinkingDots(modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors

    Row(
        modifier = modifier,
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(3.dp)
    ) {
        repeat(3) {
            Box(modifier = Modifier.size(4.dp).background(colors.violet, CircleShape))
        }
    }
}

/** `.prompt-bubble`（:73-82）：`followup` 换 lime-soft 底 + lime-line 边（:76）。 */
@Composable
internal fun PromptBubble(step: RunStep.Prompt, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val followup = step.isFollowup
    val fill = if (followup) colors.limeSoft else colors.surface
    val line = if (followup) colors.limeLine else colors.border

    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(PromptShape)
            .background(fill, PromptShape)
            .border(1.dp, line, PromptShape)
            .padding(start = 12.dp, top = 10.dp, end = 12.dp, bottom = 11.dp)
    ) {
        // `.prompt-meta`（:77-79）：space-between + gap（浏览器 gap 在 space-between 下不产生额外空隙，故只留 weight）
        Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text(
                text = step.label.ifEmpty { RunCopy.PROMPT_LABEL_FALLBACK }.uppercase(),
                modifier = Modifier.weight(1f),
                color = colors.text2,
                style = PromptMetaLabelStyle,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = step.at.ifEmpty { RunCopy.PROMPT_AT_FALLBACK }.uppercase(),
                color = colors.text3,
                style = PromptMetaStyle,
                maxLines = 1
            )
        }
        Text(
            text = step.text,
            modifier = Modifier.padding(top = 5.dp),
            color = colors.text,
            style = PromptTextStyle
        )
    }
}

/**
 * `.think-head` + `.think-body`（:84-108）：整行是可点的折叠开关（js 是 `<button>`），
 * 收起时正文**不渲染**（`:108` 的 `display: none`）。
 * 正文优先，无正文且进行中才出 [ThinkingDots]（`screens.js:670` 的 `body || (active ? dots : '')`）。
 */
@Composable
internal fun ThinkingStep(
    step: RunStep.Thinking,
    expanded: Boolean,
    onToggle: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val active = step.state == StepState.Active
    val press = rememberPress(pressedScale = 1f)
    val headShape = RoundedCornerShape(10.dp)

    Column(modifier = modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .then(press.modifier)
                .clip(headShape)
                .clickable(
                    interactionSource = press.interactionSource,
                    indication = null,
                    onClick = onToggle
                )
                .defaultMinSize(minHeight = 30.dp)
                .padding(horizontal = 2.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            // `.think-label`：flex 1 / baseline / gap 5 / nowrap + overflow hidden（:87-90）
            // baseline 档落在子项 `Modifier.alignByBaseline()`——`Alignment` 上没有 `Baseline`。
            Row(
                modifier = Modifier.weight(1f),
                horizontalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                Text(
                    text = step.title.ifEmpty { RunCopy.THINK_TITLE_FALLBACK },
                    modifier = Modifier.alignByBaseline(),
                    color = colors.text,
                    style = ThinkTitleStyle,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                if (step.scope.isNotEmpty()) {
                    Text(
                        text = step.scope,
                        modifier = Modifier.alignByBaseline().weight(1f, fill = false),
                        color = colors.text3,
                        style = ThinkScopeStyle,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
            // `.step-meta`：进行中出「spinner + 推理中」，否则出耗时（:673）
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                if (active) {
                    StepSpinner()
                    Text(text = RunCopy.STATE_THINKING, color = colors.text3, style = StepMetaStyle, maxLines = 1)
                } else if (step.duration.isNotEmpty()) {
                    Text(text = step.duration, color = colors.text3, style = StepMetaStyle, maxLines = 1)
                }
                TextChevron(expanded = expanded, size = 14.dp)
            }
        }
        if (expanded && (step.body.isNotEmpty() || active)) {
            // `.think-body`：padding 1px 2px 4px（:102）
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(start = 2.dp, top = 1.dp, end = 2.dp, bottom = 4.dp)
            ) {
                if (step.body.isNotEmpty()) {
                    Text(text = step.body, color = colors.text2, style = ThinkBodyStyle)
                } else {
                    ThinkingDots()
                }
            }
        }
    }
}

/** `.step-meta .chev`（:99）+ 收起时 `transform: rotate(-90deg)`（:100-101）。 */
@Composable
private fun TextChevron(expanded: Boolean, size: Dp) {
    val colors = SoforgeTheme.colors

    SoforgeIcon(
        name = RunCopy.CHEVRON,
        modifier = Modifier.rotate(if (expanded) 0f else -90f),
        size = size,
        tint = colors.text3
    )
}

/**
 * `.tool-card`（:110-125）：`is-open` 换 border-strong 边（:111），`is-loading` 在摘要尾部加琥珀点（:121-124），
 * 正文 `.tool-body` 是「上边框 + `--bg-deep` 底」（:125），收起不渲染（:108）。
 */
@Composable
internal fun ToolStep(
    step: RunStep.Tool,
    expanded: Boolean,
    onToggle: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val hairline = colors.border
    val active = step.state == StepState.Active
    val press = rememberPress(pressedScale = 1f)
    val hasBody = step.body !== StepBody.None

    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(ToolShape)
            .background(colors.surface, ToolShape)
            .border(1.dp, if (expanded) colors.borderStrong else hairline, ToolShape)
    ) {
        // `.tool-head`：column / gap 4 / padding 9px 11px（:112）
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .then(press.modifier)
                .clickable(
                    interactionSource = press.interactionSource,
                    indication = null,
                    onClick = onToggle
                )
                .padding(horizontal = 11.dp, vertical = 9.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text(
                    text = step.tool.ifEmpty { RunCopy.TOOL_NAME_FALLBACK },
                    modifier = Modifier.weight(1f),
                    color = colors.text2,
                    style = ToolNameStyle,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    if (active) {
                        StepSpinner()
                        Text(text = RunCopy.STATE_RUNNING, color = colors.text3, style = StepMetaStyle, maxLines = 1)
                    } else if (step.meta.isNotEmpty()) {
                        Text(text = step.meta, color = colors.text3, style = StepMetaStyle, maxLines = 1)
                    }
                    TextChevron(expanded = expanded, size = 14.dp)
                }
            }
            // `.tool-summary` + `is-loading` 的 5dp 琥珀点（:121-124；vertical-align: 1px 不近似）
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(text = step.summary, color = colors.text, style = ToolSummaryStyle)
                if (active) {
                    Box(
                        modifier = Modifier
                            .padding(start = 5.dp)
                            .size(5.dp)
                            .background(colors.amber, CircleShape)
                    )
                }
            }
        }
        if (hasBody && expanded) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(colors.bgDeep)
                    .drawBehind {
                        drawRect(color = hairline, size = Size(size.width, 1.dp.toPx()))
                    }
            ) {
                StepBodyView(body = step.body)
            }
        }
    }
}

/** 四种结构化工具正文（§9 Q-01；对应 `js/data.js` 的 termHtml / listHtml / codeView 与 `content.js:186` 的 tablePreview）。 */
@Composable
private fun StepBodyView(body: StepBody, modifier: Modifier = Modifier) {
    when (body) {
        is StepBody.LogLines -> TermView(lines = body.lines, modifier = modifier)
        is StepBody.ListRows -> ListView(rows = body.rows, modifier = modifier)
        is StepBody.CodeBlock -> CodeView(startLine = body.startLine, lines = body.lines, modifier = modifier)
        is StepBody.Table -> TablePreview(caption = body.caption, head = body.head, rows = body.rows, modifier = modifier)
        StepBody.None -> Unit
    }
}

/** `.term-view`（:163-170）：mono 9.5 / 1.8、padding 10px 12px，按 tone 着色（dim / ok / acc）。 */
@Composable
private fun TermView(lines: List<LogLine>, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors

    Column(
        modifier = modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState())
            .padding(horizontal = 12.dp, vertical = 10.dp)
    ) {
        lines.forEach { line ->
            Text(
                text = line.text,
                color = when (line.tone) {
                    LogTone.Dim -> colors.text3
                    LogTone.Ok -> colors.green
                    LogTone.Acc -> colors.accentText
                    LogTone.Plain -> colors.text2
                },
                style = MonoLineBodyStyle,
                maxLines = 1,
                softWrap = false
            )
        }
    }
}

/** `.list-view`（:172-178）：gap 5 / padding 8px 12px 9px；行是 baseline + 序号列宽 11 + 落点右贴。 */
@Composable
private fun ListView(rows: List<ListRow>, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors

    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(start = 12.dp, top = 8.dp, end = 12.dp, bottom = 9.dp),
        verticalArrangement = Arrangement.spacedBy(5.dp)
    ) {
        rows.forEach { row ->
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(7.dp)
            ) {
                Text(
                    text = row.index,
                    modifier = Modifier.alignByBaseline().width(11.dp),
                    color = colors.text3,
                    style = ListRowStyle,
                    maxLines = 1
                )
                Text(text = row.text, modifier = Modifier.alignByBaseline().weight(1f), color = colors.text, style = ListIndexStyle)
                if (row.loc.isNotEmpty()) {
                    Text(
                        text = row.loc,
                        modifier = Modifier.alignByBaseline(),
                        color = colors.text3,
                        style = ListRowStyle,
                        maxLines = 1
                    )
                }
            }
        }
    }
}

/** `.code-view`（:127-137）：`padding: 9px 0` + 横向滚动；行号列 22dp 右对齐、透明度 .75。 */
@Composable
private fun CodeView(startLine: Int, lines: List<String>, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors

    Column(
        modifier = modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState())
            .padding(vertical = 9.dp)
    ) {
        lines.forEachIndexed { index, line ->
            Row(
                modifier = Modifier.padding(horizontal = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    text = (startLine + index).toString(),
                    modifier = Modifier.width(22.dp),
                    color = colors.text3.copy(alpha = 0.75f),
                    style = CodeLineNumberStyle,
                    maxLines = 1
                )
                // `white-space: pre`（:137）→ 不软换行，超长交给横向滚动
                Text(
                    text = line,
                    color = colors.text2,
                    style = MonoLineBodyStyle,
                    maxLines = 1,
                    softWrap = false
                )
            }
        }
    }
}

/**
 * `.table-preview`（styles-pages.css:194-208）：表头 surface-2 + mono 8 大写，
 * 首列 mono 9 accent-text、次列 W500、末列 mono 9；`tr:last-child td` 无下边框（:205）。
 *
 * ⚠ CSS 是**自动表格布局**（`width: 100%; min-width: 330px`），列宽随内容；这里给每列等权
 *   （`Modifier.weight(1f)`），六列在 360dp 宽下每列约 56dp，长单元格会换行到两行。
 *   回报偏差 22：列宽轴不等价，横向不滚动（原型 `overflow-x: auto` 只在内容撑破 min-width 时生效）。
 */
@Composable
private fun TablePreview(
    caption: String,
    head: List<String>,
    rows: List<List<String>>,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val hairline = colors.border

    Column(
        modifier = modifier
            .fillMaxWidth()
            .background(colors.surface)
    ) {
        if (caption.isNotEmpty()) {
            // `.table-cap`（styles-home.css:358）：mono 9 / text-3 / margin-bottom 7px
            Text(
                text = caption,
                modifier = Modifier.padding(start = 10.dp, top = 8.dp, end = 10.dp, bottom = 7.dp),
                color = colors.text3,
                style = TableCapStyle,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        if (head.isNotEmpty()) {
            Row(modifier = Modifier.fillMaxWidth().tableBottomLine(hairline)) {
                head.forEach { label ->
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .background(colors.surface2)
                            .padding(horizontal = 10.dp, vertical = 9.dp)
                    ) {
                        Text(
                            text = label.uppercase(),
                            color = colors.text3,
                            style = TableHeadStyle,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }
        }
        rows.forEachIndexed { rowIndex, row ->
            val last = rowIndex == rows.lastIndex
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .then(if (last) Modifier else Modifier.tableBottomLine(hairline))
            ) {
                row.forEachIndexed { colIndex, cell ->
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .padding(horizontal = 10.dp, vertical = 9.dp)
                    ) {
                        val isFirst = colIndex == 0
                        val isLastCol = colIndex == row.lastIndex
                        Text(
                            text = cell,
                            color = when {
                                isFirst -> colors.accentText
                                colIndex == 1 -> colors.text
                                else -> colors.text2
                            },
                            style = when {
                                isFirst || isLastCol -> TableCellMonoStyle
                                colIndex == 1 -> TableCellStrongStyle
                                else -> TableCellStyle
                            },
                            maxLines = if (isFirst || isLastCol) 1 else Int.MAX_VALUE,
                            overflow = if (isFirst || isLastCol) TextOverflow.Ellipsis else TextOverflow.Clip
                        )
                    }
                }
            }
        }
    }
}

/** 表格行的 1px 下边框（CSS `border-bottom`，styles-pages.css:199 / :203）。非组合函数：只做绘制。 */
private fun Modifier.tableBottomLine(color: Color): Modifier = drawBehind {
    drawRect(
        color = color,
        size = Size(size.width, 1.dp.toPx()),
        topLeft = Offset.Zero
    )
}

/**
 * `.summary-card`（:240-275）：r18 + 155° 渐变 + green-line 边，中性档换 border-strong 边（:248）。
 * [artifacts] 是本运行的产物表（屏侧已按 [RunStep.Summary.artifactIds] 过滤前的全集即可），
 * 解析口径同 js `K.findArtifact(id)`（`:729` 的 `.filter(Boolean)` ＝找不到就丢该枚）。
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun SummaryStep(
    step: RunStep.Summary,
    artifacts: List<Artifact>,
    onOpenArtifact: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val neutral = step.tone == SummaryTone.Neutral
    val glow = if (neutral) colors.borderStrong else colors.greenSoft
    val title = step.title
    val links = step.artifactIds.mapNotNull { id -> artifacts.firstOrNull { it.id == id } }

    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(SummaryShape)
            .background(Brush.verticalGradient(listOf(colors.surface2, colors.surface)), SummaryShape)
            .drawBehind {
                // `.summary-card::after`（:244-249）：right -62 / top -82 / 165dp 圆的径向渐变
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(glow, Color.Transparent),
                        center = Offset(size.width - 20.5.dp.toPx(), 0.5.dp.toPx()),
                        radius = 82.5.dp.toPx()
                    ),
                    radius = 82.5.dp.toPx(),
                    center = Offset(size.width - 20.5.dp.toPx(), 0.5.dp.toPx())
                )
            }
            .border(1.dp, if (neutral) colors.borderStrong else colors.greenLine, SummaryShape)
            .padding(14.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            SoforgeIcon(
                name = if (neutral) RunCopy.SUMMARY_KICKER_ICON_NEUTRAL else RunCopy.SUMMARY_KICKER_ICON_SUCCESS,
                size = 14.dp,
                tint = if (neutral) colors.text2 else colors.green
            )
            Text(
                text = step.kicker.ifEmpty { RunCopy.SUMMARY_KICKER_FALLBACK }.uppercase(),
                color = if (neutral) colors.text2 else colors.green,
                style = SummaryKickerStyle,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        if (title.isNotEmpty()) {
            Text(
                text = title,
                modifier = Modifier.padding(top = 7.dp, bottom = 6.dp),
                color = colors.text,
                style = SummaryTitleStyle
            )
        }
        if (step.desc.isNotEmpty()) {
            Text(text = step.desc, color = colors.text2, style = SummaryDescStyle)
        }
        if (step.metrics.isNotEmpty()) {
            FlowRow(
                modifier = Modifier.fillMaxWidth().padding(top = 11.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                step.metrics.forEach { metric ->
                    MetricPill(
                        icon = metric.icon.ifEmpty { RunCopy.SUMMARY_METRIC_ICON_FALLBACK },
                        text = metric.text,
                        neutral = neutral
                    )
                }
            }
        }
        if (links.isNotEmpty()) {
            FlowRow(
                modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(7.dp),
                verticalArrangement = Arrangement.spacedBy(7.dp)
            ) {
                links.forEach { artifact ->
                    ArtifactLink(artifact = artifact, onClick = { onOpenArtifact(artifact.id) })
                }
            }
        }
    }
}

/** `.metric-pill`（:261-267）：min-height 25 / 3px 8px / r8 / mono 9，图标 11dp 绿（中性档 text-2）。 */
@Composable
private fun MetricPill(icon: String, text: String, neutral: Boolean, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors

    Row(
        modifier = modifier
            .defaultMinSize(minHeight = 25.dp)
            .clip(MetricShape)
            .background(colors.surface, MetricShape)
            .border(1.dp, colors.border, MetricShape)
            .padding(horizontal = 8.dp, vertical = 3.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        SoforgeIcon(name = icon, size = 11.dp, tint = if (neutral) colors.text2 else colors.green)
        Text(text = text, color = colors.text2, style = MetricPillStyle, maxLines = 1)
    }
}

/** `.artifact-link`（:269-275）：min-height 36 / `0 10px 0 11px` / r10 / border-strong，尾部 13dp chevron。 */
@Composable
private fun ArtifactLink(artifact: Artifact, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val press = rememberPress(pressedScale = 1f)
    val background = if (press.pressed) colors.surface2 else colors.surface

    Row(
        modifier = modifier
            .then(press.modifier)
            .defaultMinSize(minHeight = 36.dp)
            .clip(ArtifactLinkShape)
            .background(background, ArtifactLinkShape)
            .border(1.dp, colors.borderStrong, ArtifactLinkShape)
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            )
            .padding(start = 11.dp, end = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        SoforgeIcon(name = SoforgeIcons.typeIcon(artifact.type.wire), size = 15.dp, tint = colors.text2)
        Text(
            text = artifact.title,
            modifier = Modifier.weight(1f, fill = false),
            color = colors.text,
            style = ArtifactLinkStyle,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        SoforgeIcon(name = RunCopy.SUMMARY_ARTIFACT_TAIL_ICON, size = 13.dp, tint = colors.text3, modifier = Modifier.padding(start = 1.dp))
    }
}
