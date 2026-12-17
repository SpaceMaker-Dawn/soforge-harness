package com.soforge.mobile.feature.run

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.soforge.mobile.core.designsystem.component.Btn
import com.soforge.mobile.core.designsystem.component.BtnVariant
import com.soforge.mobile.core.designsystem.component.rememberPress
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.KairoMono
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.model.Approval
import com.soforge.mobile.core.model.ApprovalStatus

/**
 * 审批卡（§6.2 明确「ApprovalCard.kt（**放本包**）」：时间线节点与待办页共用它的形制，
 * 但 §6.2 的并行安全条款不允许跨 feature 互引，故 inbox 侧若需要同类卡由该包自持）。
 * 蓝本 `design/mobile/js/screens.js:692-722`，样式 `design/mobile/styles-run.css:180-237` +
 * `.approval-more` 在 `styles-pages.css:387-392`。
 *
 * 动作口径（照 `js/app.js:29-62`）：**批准 / 拒绝是直连调用**（`approval-approve` /
 * `approval-reject` 直接改数据，无 Sheet），「修改指令」开 `SheetSpec.modify(id)`、
 * 「查看完整影响与授权范围」开 `SheetSpec.approval(id)`——本包只发 SheetSpec，不写 Sheet 本体（C 组）。
 *
 * 未移植项：
 * · `box-shadow: var(--shadow-card)`（:184）——负 spread，A 组 `Card.kt:63` 已定口径「不做」（RISK-07）。
 * · `165deg` 渐变按 [Brush.verticalGradient] 近似（与回报偏差 16 同一取舍）。
 * · `:active` 的 `opacity .65`（`.approval-more`，styles-pages.css:392）用 [rememberPress] 的按压布尔落地。
 */

/** `.approval-card` r18（:182）。 */
private val CardShape = RoundedCornerShape(18.dp)

/** `.risk-pill` r7 / h22（:190-194）。 */
private val RiskShape = RoundedCornerShape(7.dp)

/** `.cmd-block` r11（:199-202）。 */
private val CmdShape = RoundedCornerShape(11.dp)

/** `.approval-paused` r11（:215-219）。 */
private val PausedShape = RoundedCornerShape(11.dp)

/** `.resolved-note` r9（:232-235）。 */
private val NoteShape = RoundedCornerShape(9.dp)

/** `.risk-pill`：mono 8.5 / W500 / 0.04em（:190-194）。 */
private val RiskStyle = TextStyle(fontSize = 8.5.sp, fontFamily = KairoMono, fontWeight = FontWeight.W500, letterSpacing = 0.04.em)

/** `.approval-time` / `time`：mono 9（:196 / :228）。 */
private val ApprovalTimeStyle = TextStyle(fontSize = 9.sp, fontFamily = KairoMono)

/** `.approval-card h3`：16 / 22 / W700 / -0.015em（:197）。 */
private val ApprovalTitleStyle = TextStyle(fontSize = 16.sp, lineHeight = 22.sp, fontWeight = FontWeight.W700, letterSpacing = (-0.015).em)

/** `.approval-reason`：12 / 1.62（:198）。 */
private val ApprovalReasonStyle = TextStyle(fontSize = 12.sp, lineHeight = 20.sp)

/** `.cmd-line`：mono 9 / 1.8 / nowrap（:204-206）。 */
private val CmdLineStyle = TextStyle(fontSize = 9.sp, lineHeight = 16.sp, fontFamily = KairoMono)

/** `.approval-policy`：9.5 / 1.4（:209）。 */
private val ApprovalPolicyStyle = TextStyle(fontSize = 9.5.sp, lineHeight = 13.sp)

/** `.approval-actions .btn`：min-height 40 / r12 / 11.5（:212）。 */
private val ApprovalBtnStyle = TextStyle(fontSize = 11.5.sp, fontWeight = FontWeight.W600)

/** `.approval-paused`：11 / 1.4（:215-217）；其内按钮 11 / W600（:219）。 */
private val ApprovalPausedStyle = TextStyle(fontSize = 11.sp, lineHeight = 15.sp)
private val ApprovalPausedActionStyle = TextStyle(fontSize = 11.sp, fontWeight = FontWeight.W600)

/** `.resolved-head`：11 / W600（:226）；`h3`：12.5 / 18 / W600 / text-2（:231）。 */
private val ResolvedHeadStyle = TextStyle(fontSize = 11.sp, fontWeight = FontWeight.W600)
private val ResolvedTitleStyle = TextStyle(fontSize = 12.5.sp, lineHeight = 18.sp, fontWeight = FontWeight.W600)

/** `.resolved-note`：11 / 1.55（:232-235）。 */
private val ResolvedNoteStyle = TextStyle(fontSize = 11.sp, lineHeight = 17.sp)

/** `.approval-more`：11 / W600 / accent-text（styles-pages.css:387-390）。 */
private val ApprovalMoreStyle = TextStyle(fontSize = 11.sp, fontWeight = FontWeight.W600)

/**
 * 待定态 / 已决策态的分流（js `apr.status === 'pending'` 的 if-else，`:692` / `:710`）。
 * [runPaused] 决定待定态出动作行还是「已暂停」条（`:701-703`）。
 */
@Composable
internal fun ApprovalCard(
    approval: Approval,
    runPaused: Boolean,
    actions: TimelineActions,
    modifier: Modifier = Modifier
) {
    if (approval.status == ApprovalStatus.Pending) {
        PendingApprovalCard(approval = approval, runPaused = runPaused, actions = actions, modifier = modifier)
    } else {
        ResolvedApprovalCard(approval = approval, modifier = modifier)
    }
}

/** `.approval-card`（:181-219）：左侧 3dp 琥珀竖条是 `::before` 的绝对定位（:186-188）。 */
@Composable
private fun PendingApprovalCard(
    approval: Approval,
    runPaused: Boolean,
    actions: TimelineActions,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val barColor = colors.amber.copy(alpha = 0.88f)

    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(CardShape)
            .background(Brush.verticalGradient(listOf(colors.surface2, colors.surface)), CardShape)
            .drawBehind {
                drawRect(color = barColor, size = Size(3.dp.toPx(), size.height), topLeft = Offset.Zero)
            }
            .border(1.dp, colors.amberLine, CardShape)
            // padding: 13px 13px 13px 15px（左比右多 2dp，给竖条留位）
            .padding(start = 15.dp, top = 13.dp, end = 13.dp, bottom = 13.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            RiskPill(text = approval.risk)
            Spacer(modifier = Modifier.weight(1f))
            Text(
                text = approval.createdAt.ifEmpty { RunCopy.APPROVAL_TIME_FALLBACK },
                color = colors.text3,
                style = ApprovalTimeStyle,
                maxLines = 1
            )
        }
        Text(text = approval.title, color = colors.text, style = ApprovalTitleStyle)
        if (approval.reason.isNotEmpty()) {
            Text(
                text = approval.reason,
                modifier = Modifier.padding(top = 6.dp, bottom = 10.dp),
                color = colors.text2,
                style = ApprovalReasonStyle
            )
        } else {
            Spacer(modifier = Modifier.height(10.dp))
        }
        CmdBlock(approval = approval)
        if (approval.policy.isNotEmpty()) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(top = 9.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                SoforgeIcon(name = RunCopy.APPROVAL_ICON, size = 12.dp, tint = colors.text3)
                Text(text = approval.policy, color = colors.text3, style = ApprovalPolicyStyle)
            }
        }
        if (runPaused) {
            ApprovalPausedBody(onResume = actions.onResumeRun)
        } else {
            ApprovalActionRow(approval = approval, actions = actions)
            ApprovalMoreLink(onClick = { actions.onApprovalDetail(approval.id) })
        }
    }
}

/** `.risk-pill`（:190-195）：alert 图标 12dp + mono 8.5 琥珀串。 */
@Composable
private fun RiskPill(text: String, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors

    Row(
        modifier = modifier
            .height(22.dp)
            .clip(RiskShape)
            .background(colors.amberSoft, RiskShape)
            .border(1.dp, colors.amberLine, RiskShape)
            .padding(horizontal = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        SoforgeIcon(name = RunCopy.RISK_ICON, size = 12.dp, tint = colors.amber)
        Text(text = text, color = colors.amber, style = RiskStyle, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

/**
 * `.cmd-block`（:199-208）：`paramJson` 按行切、行首符号是空格；否则列 `commands`、行首是 `$`
 * （见 [cmdLinesOf]，对应 `screens.js:694`）。整块横向滚动且**不换行**（`white-space: nowrap`）。
 */
@Composable
private fun CmdBlock(approval: Approval, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val (lines, sig) = cmdLinesOf(approval)

    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(CmdShape)
            .background(colors.bgDeep, CmdShape)
            .border(1.dp, colors.border, CmdShape)
            .horizontalScroll(rememberScrollState())
            .padding(horizontal = 10.dp, vertical = 8.dp)
    ) {
        lines.forEach { line ->
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(7.dp)
            ) {
                Text(text = sig, color = colors.amber, style = CmdLineStyle, maxLines = 1, softWrap = false)
                Text(text = line, color = colors.text2, style = CmdLineStyle, maxLines = 1, softWrap = false)
            }
        }
    }
}

/** `.approval-actions`（:211-213）：拒绝（ghost-danger）/ 修改指令（secondary）/ 主按钮（primary，flex 1）。 */
@Composable
private fun ApprovalActionRow(approval: Approval, actions: TimelineActions, modifier: Modifier = Modifier) {
    val confirm = approval.confirmLabel.ifEmpty { RunCopy.APPROVAL_CONFIRM_FALLBACK }

    Row(
        modifier = modifier.fillMaxWidth().padding(top = 11.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Btn(
            text = RunCopy.APPROVAL_REJECT,
            onClick = { actions.onReject(approval.id) },
            variant = BtnVariant.GhostDanger,
            icon = RunCopy.APPROVAL_REJECT_ICON,
            minHeight = 40.dp,
            iconSize = 14.dp,
            textStyle = ApprovalBtnStyle
        )
        Btn(
            text = RunCopy.APPROVAL_MODIFY,
            onClick = { actions.onModify(approval.id) },
            variant = BtnVariant.Secondary,
            icon = RunCopy.APPROVAL_MODIFY_ICON,
            minHeight = 40.dp,
            iconSize = 14.dp,
            textStyle = ApprovalBtnStyle
        )
        Btn(
            text = confirm,
            onClick = { actions.onApprove(approval.id) },
            modifier = Modifier.weight(1f),
            variant = BtnVariant.Primary,
            icon = RunCopy.APPROVAL_CONFIRM_ICON,
            minHeight = 40.dp,
            iconSize = 14.dp,
            textStyle = ApprovalBtnStyle
        )
    }
}

/** `.approval-more`（styles-pages.css:387-392）：accent-text 链接式按钮 + 13dp chevron。 */
@Composable
private fun ApprovalMoreLink(onClick: () -> Unit, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val press = rememberPress(pressedScale = 1f)
    val alpha = if (press.pressed) 0.65f else 1f

    Row(
        modifier = modifier
            .padding(top = 6.dp)
            .then(press.modifier)
            .clip(RoundedCornerShape(8.dp))
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            )
            .padding(start = 2.dp, top = 6.dp, end = 2.dp, bottom = 2.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(2.dp)
    ) {
        Text(
            text = RunCopy.APPROVAL_MORE,
            color = colors.accentText.copy(alpha = alpha),
            style = ApprovalMoreStyle,
            maxLines = 1
        )
        SoforgeIcon(
            name = RunCopy.APPROVAL_MORE_ICON,
            size = 13.dp,
            tint = colors.accentText.copy(alpha = alpha)
        )
    }
}

/** `.approval-paused`（:215-219）：暂停时**不给**决策按钮，只给「恢复运行」（复用 composer-main）。 */
@Composable
private fun ApprovalPausedBody(onResume: () -> Unit, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val press = rememberPress(pressedScale = 1f)

    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(top = 11.dp)
            .clip(PausedShape)
            .background(colors.surface3, PausedShape)
            .padding(horizontal = 10.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Text(text = RunCopy.APPROVAL_PAUSED_BODY, color = colors.text2, style = ApprovalPausedStyle)
        Text(
            text = RunCopy.PAUSED_ACTION,
            modifier = Modifier
                .then(press.modifier)
                .clip(RoundedCornerShape(8.dp))
                .clickable(
                    interactionSource = press.interactionSource,
                    indication = null,
                    onClick = onResume
                )
                .padding(horizontal = 2.dp, vertical = 4.dp),
            color = colors.accentText,
            style = ApprovalPausedActionStyle,
            maxLines = 1
        )
    }
}

/**
 * `.approval-card.resolved`（:220-237）：padding 左 14、竖条按状态换色（approved green /
 * rejected text-3 / modified sky，:223-225），标题退到 text-2，备注带弯引号（`::before` / `::after`）。
 */
@Composable
private fun ResolvedApprovalCard(approval: Approval, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val meta = resolvedMetaOf(approval)
    val barColor = when (approval.status) {
        ApprovalStatus.Rejected -> colors.text3
        ApprovalStatus.Modified -> colors.sky
        else -> colors.green
    }.copy(alpha = 0.85f)
    val headColor = when (approval.status) {
        ApprovalStatus.Rejected -> colors.text2
        ApprovalStatus.Modified -> colors.sky
        else -> colors.green
    }

    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(CardShape)
            .background(colors.surface, CardShape)
            .drawBehind {
                drawRect(color = barColor, size = Size(3.dp.toPx(), size.height), topLeft = Offset.Zero)
            }
            .border(1.dp, colors.border, CardShape)
            .padding(start = 14.dp, top = 11.dp, end = 12.dp, bottom = 11.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(bottom = 5.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            SoforgeIcon(name = meta.icon, size = 15.dp, tint = headColor)
            Text(text = meta.label, color = headColor, style = ResolvedHeadStyle, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Spacer(modifier = Modifier.weight(1f))
            Text(
                text = approval.resolvedAt.ifEmpty { RunCopy.RESOLVED_TIME_FALLBACK },
                color = colors.text3,
                style = ApprovalTimeStyle,
                maxLines = 1
            )
        }
        Text(text = approval.title, color = colors.text2, style = ResolvedTitleStyle)
        if (approval.note.isNotEmpty()) {
            // `.resolved-note::before/::after` 的弯引号是 text-3、正文是 text-2 → 分段着色
            Text(
                text = buildAnnotatedString {
                    pushStyle(SpanStyle(color = colors.text3))
                    append('“')
                    pop()
                    pushStyle(SpanStyle(color = colors.text2))
                    append(approval.note)
                    pop()
                    pushStyle(SpanStyle(color = colors.text3))
                    append('”')
                    pop()
                },
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 7.dp)
                    .clip(NoteShape)
                    .background(colors.surface2, NoteShape)
                    .border(1.dp, colors.border, NoteShape)
                    .padding(horizontal = 9.dp, vertical = 7.dp),
                style = ResolvedNoteStyle
            )
        }
    }
}
