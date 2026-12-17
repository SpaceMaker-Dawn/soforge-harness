package com.soforge.mobile.feature.create

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusEvent
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.soforge.mobile.core.designsystem.component.rememberPress
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.KairoMono
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.model.CreateDraft

/**
 * 02 段「任务目标」的三个部件（`design/mobile/js/screens.js:508-513` 的 `.goal-card` /
 * `.goal-error` / `.goal-suggestions`）。§6.2 把本段单独建档，因为它是九屏里唯一的多行输入面。
 *
 * · 输入用 [BasicTextField]（与 `feature/presets` 的搜索框同选择：A 组未包 TextField，
 *   `OutlinedTextField` 会带出自家的边框/标签/占位排布，对不上 CSS）。
 * · CSS `maxlength="240"` 是**输入侧硬截断**，故这里在 [onGoalChange] 之前先 [clampGoal]，
 *   计数器永远 ≤240（超限提示路径在本屏不可达，见回报偏差 10）。
 * · `.goal-card:focus-within` 的 `box-shadow: 0 0 0 3px --lime-soft` 用 [Modifier.drawBehind]
 *   画在边框**内侧**近似（不是外发光，RISK-07 同一口径）：实测差在光环落在卡内 0–3dp，观感近似。
 * · `.has-error` 的另一半是 `animation: shake 300ms`——**未移植**：抖动是纯装饰，且与
 *   `motion=Reduced` 联动（§3.3），骨架级先只落边框色与错误行（回报偏差 11）。
 */

/** `.goal-card` 的圆角与内距（styles-create.css:39-41）。半径同时喂给描边，故取常量。 */
private val GoalRadius = 17.dp
private val GoalShape = RoundedCornerShape(GoalRadius)

/** textarea 的 13px / 1.65（styles-create.css:45-48）→ 13sp / 22 行高，A 组无同档 token 故就地建。 */
private val GoalTextStyle = TextStyle(fontSize = 13.sp, lineHeight = 22.sp)

/** `.goal-foot` 的 10px / text-3（:50-53）。 */
private val GoalFootStyle = TextStyle(fontSize = 10.sp)

/** `.goal-foot kbd` 8.5px mono / r5 / surface-2 底 + 描边（:54-57）。 */
private val KbdShape = RoundedCornerShape(5.dp)

private val KbdStyle = TextStyle(fontSize = 8.5.sp, fontFamily = KairoMono)

/**
 * 目标输入卡。[focusRequester] 由屏侧持有，错误态触发时 `requestFocus()`（js `flows2.js:583-584`）。
 */
@Composable
internal fun GoalCard(
    goal: String,
    placeholder: String,
    error: Boolean,
    onGoalChange: (String) -> Unit,
    focusRequester: FocusRequester,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    var focused by remember { mutableStateOf(false) }
    val ringColor = colors.limeSoft
    val borderColor = when {
        error -> colors.coralLine
        focused -> colors.limeLine
        else -> colors.border
    }

    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(GoalShape)
            .background(colors.surface, GoalShape)
            .border(1.dp, borderColor, GoalShape)
            .then(
                if (focused && !error) {
                    Modifier.drawBehind {
                        drawRoundRect(
                            color = ringColor,
                            size = Size(size.width, size.height),
                            topLeft = Offset.Zero,
                            cornerRadius = CornerRadius(GoalRadius.toPx()),
                            style = Stroke(width = 3.dp.toPx())
                        )
                    }
                } else {
                    Modifier
                }
            )
            .padding(start = 13.dp, top = 12.dp, end = 13.dp, bottom = 10.dp)
    ) {
        BasicTextField(
            value = goal,
            onValueChange = { onGoalChange(clampGoal(it)) },
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 80.dp)
                .focusRequester(focusRequester)
                .onFocusEvent { focused = it.isFocused },
            textStyle = GoalTextStyle.copy(color = colors.text),
            cursorBrush = SolidColor(colors.lime),
            decorationBox = { inner ->
                if (goal.isEmpty()) {
                    Text(
                        text = placeholder,
                        color = colors.text3,
                        style = GoalTextStyle,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                inner()
            }
        )
        GoalFoot(used = goal.length)
    }
}

/** `.goal-foot`：左「N/240」、右「⌘ + Enter 启动」，顶边 1px 分隔（:50-57）。 */
@Composable
private fun GoalFoot(used: Int, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val hairline = colors.border

    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(top = 7.dp)
            .drawBehind {
                drawRect(color = hairline, size = androidx.compose.ui.geometry.Size(size.width, 1.dp.toPx()))
            }
            .padding(top = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Text(
            text = used.toString() + CreateCopy.GOAL_COUNT_SEP + CreateDraft.GOAL_MAX_CHARS,
            color = colors.text3,
            style = GoalFootStyle,
            maxLines = 1
        )
        Spacer(modifier = Modifier.weight(1f))
        // ⚠ 键位串按原型逐字（`screens.js:510`）。手机端无 ⌘ 键，平台化措辞留给 D 组（回报偏差 12）。
        KbdChip(text = CreateCopy.GOAL_KBD_CMD)
        Text(text = CreateCopy.GOAL_KBD_INFIX, color = colors.text3, style = GoalFootStyle)
        KbdChip(text = CreateCopy.GOAL_KBD_ENTER)
        Text(text = CreateCopy.GOAL_KBD_TAIL, color = colors.text3, style = GoalFootStyle)
    }
}

/** `<kbd>` 胶囊（:54-57）。 */
@Composable
private fun KbdChip(text: String, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors

    Text(
        text = text,
        modifier = modifier
            .clip(KbdShape)
            .background(colors.surface2, KbdShape)
            .border(1.dp, colors.border, KbdShape)
            .padding(horizontal = 5.dp, vertical = 2.dp),
        color = colors.text3,
        style = KbdStyle,
        maxLines = 1
    )
}

/** `.goal-error`（:58 + `screens.js:512`）：alert 图标 13dp + coral 文案 11px。 */
@Composable
internal fun GoalError(modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors

    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(top = 7.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp)
    ) {
        SoforgeIcon(name = CreateCopy.GOAL_ERROR_ICON, size = 13.dp, tint = colors.coral)
        Text(
            text = CreateCopy.GOAL_ERROR,
            color = colors.coral,
            style = TextStyle(fontSize = 11.sp),
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )
    }
}

/**
 * `.goal-suggestions`（:60-68）：虚线胶囊的流式排布。
 *
 * · `is-hidden`（goal 非空时）在 js 是 `display: none` → 这里由调用方决定是否渲染，
 *   本函数**空列表即不渲染**（同 CSS 的空集效果）。
 * · `border: 1px dashed` 在 Compose 无 `border(dashed)` 重载 → 用 [Modifier.drawBehind] +
 *   `PathEffect.dashPathEffect` 画虚线圆角矩形（实线描边会明显偏离原型，故没有退而求其次）。
 * · `:active` 换底（surface-2）与字色（text）→ [rememberPress] 的 `pressedScale = 1f` 取布尔态。
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun GoalSuggestions(
    suggestions: List<String>,
    onPick: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    if (suggestions.isEmpty()) return

    FlowRow(
        modifier = modifier
            .fillMaxWidth()
            .padding(top = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        suggestions.forEach { text ->
            SuggestionChip(text = text, onClick = { onPick(text) })
        }
    }
}

/** `.suggestion-chip`：min-height 32 / padding 4-10 / r10 / 11px / 虚线描边。 */
@Composable
private fun SuggestionChip(text: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val radius = 10.dp
    val shape = RoundedCornerShape(radius)
    val press = rememberPress(pressedScale = 1f)
    val foreground = if (press.pressed) colors.text else colors.text2
    val lineColor = colors.borderStrong
    val cardBackground = if (press.pressed) colors.surface2 else colors.surface

    Row(
        modifier = modifier
            .then(press.modifier)
            .defaultMinSize(minHeight = 32.dp)
            .clip(shape)
            .background(cardBackground, shape)
            .drawBehind {
                drawRoundRect(
                    color = lineColor,
                    size = Size(size.width, size.height),
                    topLeft = Offset.Zero,
                    cornerRadius = CornerRadius(radius.toPx()),
                    style = Stroke(
                        width = 1.dp.toPx(),
                        pathEffect = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 4.dp.toPx()))
                    )
                )
            }
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            )
            .padding(horizontal = 10.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp)
    ) {
        SoforgeIcon(name = CreateCopy.SUGGESTION_ICON, size = 12.dp, tint = colors.text3)
        Text(
            text = text,
            color = foreground,
            style = TextStyle(fontSize = 11.sp, lineHeight = 15.sp),
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )
    }
}

/** 02 段整体（label 行 + 卡 + 错误行 + 建议），供 [CreateScreen] 一次调用。 */
@Composable
internal fun GoalSection(
    goal: String,
    placeholder: String,
    error: Boolean,
    suggestions: List<String>,
    onGoalChange: (String) -> Unit,
    onPickSuggestion: (String) -> Unit,
    focusRequester: FocusRequester,
    modifier: Modifier = Modifier
) {
    FormSection(
        num = CreateCopy.NUM_02,
        label = CreateCopy.LABEL_GOAL,
        hint = CreateCopy.HINT_GOAL,
        modifier = modifier
    ) {
        GoalCard(
            goal = goal,
            placeholder = placeholder,
            error = error,
            onGoalChange = onGoalChange,
            focusRequester = focusRequester
        )
        if (error) GoalError()
        // js 的 `goal-suggestions${d.goal ? ' is-hidden' : ''}`：有目标就整段不出现
        if (goal.isEmpty()) GoalSuggestions(suggestions = suggestions, onPick = onPickSuggestion)
    }
}

/** 供 [GoalSection] 之外的两段复用的 `.form-section` + `.form-label-row`（见 [CreateScreen]）。 */
@Composable
internal fun FormSection(
    num: String,
    label: String,
    hint: String,
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography

    Column(modifier = modifier.fillMaxWidth().padding(top = 19.dp)) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(start = 2.dp, end = 2.dp, bottom = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.weight(1f),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(7.dp)
            ) {
                Text(text = num, color = colors.text3, style = type.kicker, maxLines = 1)
                Text(
                    text = label,
                    color = colors.text,
                    style = TextStyle(fontSize = 12.5.sp, fontWeight = FontWeight.W600),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            Text(
                text = hint,
                color = colors.text3,
                style = TextStyle(fontSize = 10.sp),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        content()
    }
}
